/**
 * 增强多线程下载引擎
 *
 * 改进点（相比原 3 线程内存分片实现）：
 * 1. 线程数、全局并发上限、分片大小范围均可配置（默认 8 线程，设置中可调 1–64）；
 * 2. Range 探测使用 Range: bytes=0-0，逐分片严格校验 206 与分片字节长度；
 *    若服务器不支持 Range，自动回退到单流下载，避免把全文件重复拼接导致文件损坏；
 * 3. 无新数据看门狗：仅当连接连续 stallTimeout 秒没有任何新字节到达时才断开重连（正常传输不中断）；
 * 4. 全局 + 单任务双层 Promise 信号量调度，无空转 sleep；共享自适应分片大小并用高精度计时器测算速度；
 * 5. 支持 File System Access API 直写磁盘（按分片顺序流式写入，带背压，内存占用极小、突破 Blob 2GB 限制），
 *    不支持时自动回退内存 Blob；用户取消保存对话框则干净取消，不再强行触发浏览器下载。
 */

import { base } from "./index.js";
import { getEnhanceSettings, clampNumber } from "./enhance-settings.js";
import { temp } from "../state.js";

const nowMs = () => (typeof performance !== "undefined" && typeof performance.now === "function") ? performance.now() : Date.now();

function createSemaphore(initialMax) {
	const waiters = [];
	const makeRelease = () => {
		let released = false;
		return () => {
			if (released) return;
			released = true;
			sem.release();
		};
	};
	const sem = {
		max: initialMax,
		active: 0,
		acquire() {
			if (sem.active < sem.max) {
				sem.active++;
				return Promise.resolve(makeRelease());
			}
			return new Promise((resolve) => {
				waiters.push(() => resolve(makeRelease()));
			});
		},
		release() {
			if (waiters.length > 0) {
				// 许可直接移交给队首等待者，active 计数保持不变
				const next = waiters.shift();
				next();
			} else {
				sem.active = Math.max(0, sem.active - 1);
			}
		},
		drain() {
			while (waiters.length > 0 && sem.active < sem.max) {
				const next = waiters.shift();
				sem.active++;
				next();
			}
		}
	};
	return sem;
}

// 全局下载请求信号量（跨所有同时运行的增强下载任务共享）
const globalSemaphore = createSemaphore(64);

function sleepAbortable(ms, wakeSet) {
	return new Promise((resolve) => {
		let done = false;
		const finish = () => {
			if (done) return;
			done = true;
			clearTimeout(timer);
			wakeSet.delete(finish);
			resolve();
		};
		const timer = setTimeout(finish, ms);
		wakeSet.add(finish);
	});
}

function makeHttpError(load) {
	const err = new Error(`HTTP ${load?.status ?? 0}${load?.statusText ? " " + load.statusText : ""}`);
	err.status = load?.status;
	err.statusText = load?.statusText;
	err.response = load?.response;
	return err;
}

function getByteLength(data) {
	if (!data) return 0;
	if (typeof data.byteLength === "number") return data.byteLength;
	if (typeof data.size === "number") return data.size;
	return 0;
}

/**
 * 判断是否为百度网盘直链下载。
 * 百度非会员直链常按「单条 TCP 连接」限速（约 13–50 KB/s），多开独立连接可以叠加；
 * 通过请求头 UA 或下载域名识别，避免影响其他网盘。
 */
function isBaiduDownload(url, headers) {
	const ua = String(headers?.["User-Agent"] || headers?.["user-agent"] || "").trim().toLowerCase();
	if (ua === "pan.baidu.com") return true;
	try {
		const host = new URL(url, "https://pan.baidu.com").hostname.toLowerCase();
		return /(^|\.)(baidu\.com|baidupcs\.com|bdstatic\.com)$/.test(host);
	} catch {
		return false;
	}
}

function wakeAll(wakeSet) {
	for (const fn of Array.from(wakeSet)) {
		try { fn(); } catch { /* 唤醒回调不抛出 */ }
	}
}

async function probeResource(url, headers, expectedSize) {
	let probe = await base.getFinal(url, { ...headers, Range: "bytes=0-0" }, true, false).catch(() => null);
	if (!probe || !(probe.status >= 200 && probe.status < 300)) {
		// 部分服务器不支持带 Range 的 GET 探测，回退普通 HEAD
		const headProbe = await base.getFinal(url, headers, false, false).catch(() => null);
		if (headProbe) probe = headProbe;
	}
	if (!probe) throw new Error("无法连接到下载服务器，请检查网络或链接是否有效~");
	if (!(probe.status >= 200 && probe.status < 300) || (probe.status == 204 && probe.statusText === "IDM")) {
		throw makeHttpError(probe);
	}

	const responseHeaders = probe.responseHeaders || {};
	const contentRange = responseHeaders["Content-Range"] || "";
	const contentLength = parseInt(responseHeaders["Content-Length"], 10);
	let size = expectedSize || 0;
	if (contentRange && /\/(\d+)$/.test(contentRange)) {
		size = parseInt(contentRange.match(/\/(\d+)$/)[1], 10);
	} else if (probe.status !== 206 && Number.isFinite(contentLength) && contentLength > 0) {
		size = contentLength;
	}
	if (expectedSize && size && Math.abs(size - expectedSize) > 1024) {
		const err = makeHttpError(probe);
		err.message = `服务器返回大小(${size})与文件信息(${expectedSize})相差过大，已中止`;
		throw err;
	}

	const supportRange = probe.status === 206 && (!!contentRange || String(responseHeaders["Accept-Ranges"] || "").toLowerCase().includes("bytes"));
	return { finalUrl: probe.finalUrl || url, size, supportRange };
}

/**
 * 下载单个分片并做完整性校验（支持无数据看门狗、外部中止）
 */
function fetchChunk(url, headers, start, end, totalSize, ctx, stallTimeout) {
	const expected = end - start + 1;
	return new Promise((resolve, reject) => {
		let finished = false;
		let handle = null;
		let stallTimer = null;
		let dataStartAt = 0;
		const reqStartAt = nowMs();
		let lastDataAt = Date.now();
		let lastLoaded = 0;
		const attemptKey = Symbol("chunkAttempt");

		const done = (err, value) => {
			if (finished) return;
			finished = true;
			if (stallTimer) clearInterval(stallTimer);
			ctx.requests.delete(handle);
			ctx.attemptAborts.delete(attemptKey);
			ctx.inflight.delete(attemptKey);
			base.download.active = Math.max(0, (base.download.active || 0) - 1);
			if (err) reject(err);
			else resolve(value);
		};

		handle = base.xmlHttpRequest({
			method: "GET",
			url,
			headers: { ...headers, Range: `bytes=${start}-${end}` },
			responseType: "arraybuffer",
			anonymous: false,
			onloadstart() {
				dataStartAt = nowMs();
				lastDataAt = Date.now();
			},
			onprogress(progress) {
				if (finished) return;
				const loaded = Number(progress.loaded) || 0;
				if (loaded > lastLoaded) lastDataAt = Date.now();
				lastLoaded = loaded;
				ctx.inflight.set(attemptKey, loaded);
			},
			onload(load) {
				if (finished) return;
				const status = load.status;
				if (status == 204 && load.statusText === "IDM") return done(makeHttpError(load));
				if (status === 200 && expected !== totalSize) {
					// 服务器忽略了 Range 头，返回了完整文件，绝不能作为分片拼接
					const err = new Error("服务器不支持分段 Range，切换单线程下载");
					err.code = "RANGE_NOT_SUPPORTED";
					return done(err);
				}
				if (status !== 206 && status !== 200) return done(makeHttpError(load));

				const buf = load.response;
				const actualLen = getByteLength(buf);
				if (actualLen !== expected) {
					const err = new Error(`分片长度校验失败：期望 ${expected} 字节，实际收到 ${actualLen} 字节`);
					if (actualLen === totalSize && totalSize > expected) err.code = "RANGE_NOT_SUPPORTED";
					return done(err);
				}
				const durationSec = Math.max((nowMs() - (dataStartAt || reqStartAt)) / 1000, 0.001);
				done(null, { data: buf, durationSec });
			},
			onerror() {
				done(new Error("分片网络请求失败"));
			},
			ontimeout() {
				done(new Error("分片请求超时"));
			},
			onabort() {
				done(Object.assign(new Error("分片请求被中止"), { abortedByRequest: true }));
			}
		});

		ctx.requests.add(handle);
		ctx.inflight.set(attemptKey, 0);
		base.download.active = (base.download.active || 0) + 1;

		ctx.attemptAborts.set(attemptKey, () => {
			try { handle?.abort?.(); } catch { /* 忽略 abort 异常 */ }
			done(Object.assign(new Error("下载已停止"), { abortedByRequest: true }));
		});

		const checkMs = Math.max(200, Math.min(2000, Math.floor(stallTimeout / 4)));
		stallTimer = setInterval(() => {
			if (!finished && Date.now() - lastDataAt >= stallTimeout) {
				try { handle?.abort?.(); } catch { /* 忽略 */ }
				done(new Error(`连接超过 ${Math.round(stallTimeout / 1000)} 秒无数据传输，已自动断开重连`));
			}
		}, checkMs);
	});
}

/**
 * 不支持 Range 时的单流回退（同样带卡死重连与进度统计）
 */
function fetchWholeBlob(url, headers, ctx, stallTimeout) {
	return new Promise((resolve, reject) => {
		let finished = false;
		let handle = null;
		let stallTimer = null;
		let lastDataAt = Date.now();
		let lastLoaded = 0;
		const attemptKey = Symbol("streamAttempt");

		const done = (err, value) => {
			if (finished) return;
			finished = true;
			if (stallTimer) clearInterval(stallTimer);
			ctx.requests.delete(handle);
			ctx.attemptAborts.delete(attemptKey);
			base.download.active = Math.max(0, (base.download.active || 0) - 1);
			if (err) reject(err);
			else resolve(value);
		};

		handle = base.xmlHttpRequest({
			method: "GET",
			url,
			headers,
			responseType: "blob",
			anonymous: false,
			onloadstart() {
				lastDataAt = Date.now();
			},
			onprogress(progress) {
				if (finished) return;
				const loaded = Number(progress.loaded) || 0;
				if (loaded > lastLoaded) lastDataAt = Date.now();
				lastLoaded = loaded;
				ctx.completedBytes = loaded;
			},
			onload(load) {
				if (finished) return;
				if (!(load.status >= 200 && load.status < 300) || (load.status == 204 && load.statusText === "IDM")) {
					return done(makeHttpError(load));
				}
				done(null, { response: load.response, status: load.status, finalUrl: load.finalUrl || url });
			},
			onerror() { done(new Error("下载网络请求失败")); },
			ontimeout() { done(new Error("下载请求超时")); },
			onabort() { done(Object.assign(new Error("下载已中止"), { abortedByRequest: true })); }
		});

		ctx.requests.add(handle);
		base.download.active = (base.download.active || 0) + 1;
		ctx.attemptAborts.set(attemptKey, () => {
			try { handle?.abort?.(); } catch { /* 忽略 */ }
			done(Object.assign(new Error("下载已停止"), { abortedByRequest: true }));
		});

		const checkMs = Math.max(200, Math.min(2000, Math.floor(stallTimeout / 4)));
		stallTimer = setInterval(() => {
			if (!finished && Date.now() - lastDataAt >= stallTimeout) {
				try { handle?.abort?.(); } catch { /* 忽略 */ }
				done(new Error("下载连接长时间无数据，已自动断开重试"));
			}
		}, checkMs);
	});
}

function getInitialChunkSize(size, threads, minChunk, maxChunk) {
	const target = Math.floor(size / Math.max(1, threads * 4));
	const lower = Math.min(minChunk, Math.max(64 * 1024, Math.floor(size / Math.max(1, threads * 8))));
	return Math.max(1, Math.floor(clampNumber(target, Math.min(lower, size), Math.max(1, Math.min(maxChunk, size)))));
}

function adaptChunkSize(currentChunk, chunkLen, durationSec, minChunk, maxChunk, targetDuration) {
	const speed = chunkLen / Math.max(durationSec, 0.001); // Bytes/s
	let next = speed * targetDuration;
	next = Math.min(next, currentChunk * 3);
	next = Math.max(next, currentChunk / 3);
	const smoothed = Math.floor(currentChunk * 0.4 + next * 0.6);
	return Math.max(minChunk, Math.min(maxChunk, Math.max(1, smoothed)));
}

function tryOpenSavePicker(filename) {
	try {
		const host = (typeof unsafeWindow !== "undefined" && unsafeWindow && typeof unsafeWindow.showSaveFilePicker === "function")
			? unsafeWindow
			: (typeof window !== "undefined" ? window : null);
		if (!host || typeof host.showSaveFilePicker !== "function") return null;
		// 在同步点击调用栈中直接调用原生方法，确保 transient user activation 有效
		return host.showSaveFilePicker.call(host, { suggestedName: filename });
	} catch (e) {
		base.console.info("【LinkSwift】增强下载：当前环境不支持直接选择保存位置，回退内存 Blob 模式", e?.message || e);
		return null;
	}
}

export const enhancedDownloadMethods = {
	/**
	 * 增强多线程下载文件（返回带 .abort() 的 Promise，兼容原 extra 参数与返回结构）
	 * @param {String} url 下载地址
	 * @param {Object} headers 请求头
	 * @param {Object} extra { index, name, size, thread?, minChunk?, maxChunk?, retry?, duration?, onProgress? }
	 * @returns {Promise<Object>} { response, streamedToDisk, cancelled?, aborted?, finalUrl, status }
	 */
	download(url, headers, extra) {
		headers = base.standHeaders(headers);
		base.download.active = base.download.active || 0;
		base.download.taskCount = base.download.taskCount || 0;

		if (!extra || extra.index === undefined || extra.index === null || !extra.name || !extra.size) {
			return Promise.reject(new Error("extra 缺少内容。"));
		}

		const settings = getEnhanceSettings();
		if (extra.thread) settings.threads = Math.round(clampNumber(extra.thread, 1, 64, settings.threads));
		if (extra.minChunk) settings.minChunk = clampNumber(extra.minChunk, 32 * 1024, 128 * 1024 * 1024, settings.minChunk);
		if (extra.maxChunk) settings.maxChunk = Math.max(settings.minChunk, clampNumber(extra.maxChunk, 32 * 1024, 512 * 1024 * 1024, settings.maxChunk));
		if (extra.retry) settings.maxRetry = Math.round(clampNumber(extra.retry, 1, 50, settings.maxRetry));
		const targetDuration = extra.duration || 2.0;

		// 百度网盘破壁模式：默认 64 路独立连接 + 256KB 短分片。
		// 非会员直链按单连接限速时，每条新连接都能吃到初始突发额度，多连接叠加后榨干可用带宽；
		// 若服务端对账号总量封顶（约 150 KB/s），则并发会自动填满该上限而不会更慢。
		if (settings.baiduBreak && isBaiduDownload(url, headers)) {
			settings.threads = Math.max(settings.threads, settings.baiduThreads);
			settings.globalThreads = Math.max(settings.globalThreads, settings.threads);
			settings.minChunk = settings.baiduChunk;
			settings.maxChunk = settings.baiduChunk;
			if (!headers["Cache-Control"]) headers["Cache-Control"] = "no-cache";
		}

		globalSemaphore.max = settings.globalThreads;
		globalSemaphore.drain();
		const taskSemaphore = createSemaphore(settings.threads);
		const wakeSet = new Set();

		const ctx = {
			aborted: false,
			requests: new Set(),
			attemptAborts: new Map(),
			inflight: new Map(),
			completedBytes: 0
		};

		let userAborted = false;
		let writable = null;
		let currentSize = extra.size;
		let currentUrl = url;
		let lastSampleTime = Date.now();
		let lastSampleLoaded = 0;
		let currentSpeed = 0;
		let progressTimer = null;
		let taskFinished = false;

		const sumInFlight = () => {
			let s = 0;
			for (const v of ctx.inflight.values()) s += v;
			return s;
		};

		const emitProgress = (override) => {
			if (typeof extra.onProgress !== "function") return;
			try {
				if (override) {
					extra.onProgress(override);
					return;
				}
				const now = Date.now();
				const loaded = Math.max(0, Math.min(currentSize, ctx.completedBytes + sumInFlight()));
				const dt = (now - lastSampleTime) / 1000;
				if (dt > 0.05) {
					const instant = Math.max(0, (loaded - lastSampleLoaded) / dt);
					currentSpeed = currentSpeed === 0 ? instant : currentSpeed * 0.4 + instant * 0.6;
					lastSampleTime = now;
					lastSampleLoaded = loaded;
				}
				const remain = Math.max(0, currentSize - loaded);
				extra.onProgress({
					progress: currentSize > 0 ? Math.min(100, loaded * 100 / currentSize) : 0,
					loaded,
					total: currentSize,
					speed: currentSpeed,
					speedText: `${base.sizeFormat(currentSpeed)}/s`,
					etaText: base.rtimeFormat(currentSpeed > 0 ? remain / currentSpeed : NaN)
				});
			} catch { /* 外部进度回调异常不影响下载流程 */ }
		};

		const abortInFlight = () => {
			for (const fn of Array.from(ctx.attemptAborts.values())) {
				try { fn(); } catch { /* 忽略中止回调异常 */ }
			}
			wakeAll(wakeSet);
		};

		const cleanupTask = () => {
			if (taskFinished) return;
			taskFinished = true;
			if (progressTimer) clearInterval(progressTimer);
			wakeAll(wakeSet);
			base.download.taskCount = Math.max(0, (base.download.taskCount || 1) - 1);
		};

		const abortWritableQuietly = async () => {
			if (writable && typeof writable.abort === "function") {
				try { await writable.abort(); } catch { /* 忽略清理异常 */ }
			}
		};

		const runSingleStream = async () => {
			let attempt = 0;
			while (true) {
				if (userAborted || ctx.aborted) {
					return { aborted: true, streamedToDisk: false, response: null, finalUrl: currentUrl, status: 200 };
				}
				try {
					const res = await fetchWholeBlob(currentUrl, headers, ctx, settings.stallTimeout);
					if (userAborted || ctx.aborted) {
						return { aborted: true, streamedToDisk: false, response: null, finalUrl: currentUrl, status: 200 };
					}
					const len = getByteLength(res.response);
					ctx.completedBytes = currentSize || len;
					return {
						status: res.status || 200,
						statusText: "Ok!",
						readyState: 4,
						response: res.response,
						streamedToDisk: false,
						finalUrl: res.finalUrl || currentUrl
					};
				} catch (e) {
					if (userAborted || ctx.aborted) {
						return { aborted: true, streamedToDisk: false, response: null, finalUrl: currentUrl, status: 200 };
					}
					attempt++;
					if (e && (e.status === 401 || e.status === 403 || e.status === 404)) throw e;
					if (attempt > settings.maxRetry) throw e;
					ctx.completedBytes = 0;
					lastSampleLoaded = 0;
					await sleepAbortable(Math.min(300 * attempt, 2000), wakeSet);
				}
			}
		};

		const runMultiChunk = async () => {
			let offset = 0;
			let seqCounter = 0;
			let currentChunk = getInitialChunkSize(currentSize, settings.threads, settings.minChunk, settings.maxChunk);
			const results = [];
			const pendingWrites = new Map();
			let writeChain = Promise.resolve();
			let writeError = null;
			let nextWriteIdx = 0;
			let writtenBytes = 0;
			let bufferedBytes = 0;
			let rangeUnsupported = null;
			let localFatal = null;

			const flushPending = async () => {
				while (writable && pendingWrites.has(nextWriteIdx)) {
					const data = pendingWrites.get(nextWriteIdx);
					pendingWrites.delete(nextWriteIdx);
					await writable.write(data);
					const len = getByteLength(data);
					bufferedBytes -= len;
					writtenBytes += len;
					nextWriteIdx++;
				}
			};

			const enqueueDiskWrite = (idx, data) => {
				pendingWrites.set(idx, data);
				bufferedBytes += getByteLength(data);
				writeChain = writeChain.then(flushPending).catch((e) => {
					writeError = e;
					localFatal = e;
					ctx.aborted = true;
					abortInFlight();
				});
			};

			const worker = async () => {
				while (!ctx.aborted && !rangeUnsupported) {
					if (writeError || localFatal) break;
					// 磁盘背压：未落盘缓冲超过阈值时暂停领取新分片，控制内存占用
					while (writable && !ctx.aborted && !rangeUnsupported && bufferedBytes > settings.diskBufferBytes) {
						await sleepAbortable(100, wakeSet);
					}
					if (ctx.aborted || rangeUnsupported || writeError || localFatal) break;

					// 同步代码段内原子领取区间，不会与其他 worker 重叠
					const start = offset;
					if (start >= currentSize) break;
					const len = Math.max(1, Math.min(currentChunk, currentSize - start));
					const end = start + len - 1;
					offset = end + 1;
					const seq = seqCounter++;

					let attempt = 0;
					let ok = false;
					let lastErr = null;

					while (attempt <= settings.maxRetry && !ctx.aborted && !rangeUnsupported && !ok) {
						let relTask = null;
						let relGlobal = null;
						try {
							relTask = await taskSemaphore.acquire();
							if (ctx.aborted || rangeUnsupported) break;
							relGlobal = await globalSemaphore.acquire();
							if (ctx.aborted || rangeUnsupported) break;

							const res = await fetchChunk(currentUrl, headers, start, end, currentSize, ctx, settings.stallTimeout);
							ctx.completedBytes += len;
							if (writable) enqueueDiskWrite(seq, res.data);
							else results[seq] = res.data;

							currentChunk = adaptChunkSize(currentChunk, len, res.durationSec, settings.minChunk, settings.maxChunk, targetDuration);
							ok = true;
						} catch (e) {
							lastErr = e;
							if (ctx.aborted || userAborted || rangeUnsupported) break;
							if (e && e.code === "RANGE_NOT_SUPPORTED") {
								rangeUnsupported = e;
								// 通知其他分片尽快退出，由外层统一回退到单流下载
								abortInFlight();
								break;
							}
							attempt++;
							currentChunk = Math.max(settings.minChunk, Math.floor(currentChunk * 0.6));
							if (attempt <= settings.maxRetry && !ctx.aborted && !rangeUnsupported) {
								const backoff = Math.min(250 * Math.pow(2, Math.min(attempt - 1, 4)), 3000);
								await sleepAbortable(backoff, wakeSet);
							}
						} finally {
							if (relGlobal) relGlobal();
							if (relTask) relTask();
						}
					}

					if (!ok) {
						if (rangeUnsupported || userAborted || writeError) break;
						if (localFatal || ctx.aborted) break;
						localFatal = lastErr || new Error("分片下载失败");
						ctx.aborted = true;
						abortInFlight();
						break;
					}
				}
			};

			const workers = [];
			for (let i = 0; i < Math.max(1, settings.threads); i++) {
				workers.push(worker().catch(e => {
					if (!localFatal) localFatal = e;
					ctx.aborted = true;
					abortInFlight();
				}));
			}
			await Promise.all(workers);

			if (userAborted) {
				return { aborted: true, streamedToDisk: false, response: null, finalUrl: currentUrl, status: 200 };
			}
			if (rangeUnsupported) throw rangeUnsupported;
			if (writeError || localFatal) throw (writeError || localFatal);
			if (ctx.aborted) throw new Error("下载已中止");

			if (writable) {
				await writeChain;
				if (writeError) throw writeError;
				if (writtenBytes !== currentSize || nextWriteIdx !== seqCounter) {
					throw new Error(`磁盘写入校验失败：已写入 ${writtenBytes}/${currentSize} 字节`);
				}
				await writable.close();
				return {
					status: 200,
					statusText: "Ok!",
					readyState: 4,
					response: null,
					streamedToDisk: true,
					finalUrl: currentUrl
				};
			}

			return {
				status: 200,
				statusText: "Ok!",
				readyState: 4,
				response: new Blob(results),
				streamedToDisk: false,
				finalUrl: currentUrl
			};
		};

		const innerPromise = new Promise((resolve, reject) => {
			(async () => {
				base.download.taskCount++;
				try {
					// 必须在首个 await 之前同步触发保存位置选择器，保留用户点击手势
					const pickerPromise = settings.diskStream ? tryOpenSavePicker(extra.name) : null;
					let saveHandle = null;
					if (pickerPromise) {
						try {
							saveHandle = await pickerPromise;
						} catch (e) {
							if (e && e.name === "AbortError") {
								resolve({ cancelled: true, streamedToDisk: false, response: null, finalUrl: url, status: 200 });
								return;
							}
							base.console.info("【LinkSwift】增强下载：无法获取保存文件句柄，回退内存 Blob 模式：", e?.message || e);
							saveHandle = null;
						}
					}
					if (saveHandle) {
						try {
							writable = await saveHandle.createWritable();
						} catch (e) {
							base.console.info("【LinkSwift】增强下载：创建文件写入流失败，回退内存 Blob 模式：", e?.message || e);
							writable = null;
						}
					}

					const probe = await probeResource(currentUrl, headers, extra.size);
					if (userAborted) {
						await abortWritableQuietly();
						resolve({ aborted: true, streamedToDisk: false, response: null, finalUrl: currentUrl, status: 200 });
						return;
					}
					currentUrl = probe.finalUrl || currentUrl;
					currentSize = probe.size || extra.size;

					emitProgress({
						progress: 0,
						loaded: 0,
						total: currentSize,
						speed: 0,
						speedText: `${base.sizeFormat(0)}/s`,
						etaText: base.rtimeFormat(NaN)
					});
					progressTimer = setInterval(() => emitProgress(false), 200);

					let result;
					if (!probe.supportRange || currentSize <= 0) {
						result = await runSingleStream();
					} else {
						try {
							result = await runMultiChunk();
						} catch (e) {
							if (e && e.code === "RANGE_NOT_SUPPORTED" && !userAborted) {
								base.console.info("【LinkSwift】增强下载：服务器不支持 Range 分段，已自动切换单线程完整下载");
								await abortWritableQuietly();
								writable = null;
								ctx.aborted = false;
								ctx.inflight.clear();
								ctx.completedBytes = 0;
								result = await runSingleStream();
							} else {
								throw e;
							}
						}
					}

					if (!result || result.aborted || userAborted) {
						await abortWritableQuietly();
						resolve({ aborted: true, streamedToDisk: false, response: null, finalUrl: currentUrl, status: 200 });
						return;
					}
					emitProgress({
						progress: 100,
						loaded: currentSize,
						total: currentSize,
						speed: 0,
						speedText: `${base.sizeFormat(0)}/s`,
						etaText: base.rtimeFormat(0)
					});
					resolve(result);
				} catch (e) {
					await abortWritableQuietly();
					if (userAborted) {
						resolve({ aborted: true, streamedToDisk: false, response: null, finalUrl: currentUrl, status: 200 });
					} else {
						reject(e);
					}
				} finally {
					cleanupTask();
				}
			})();
		});

		innerPromise.abort = () => {
			if (taskFinished) return;
			userAborted = true;
			ctx.aborted = true;
			abortInFlight();
		};

		if (extra.index !== undefined && extra.index !== null) temp.request[extra.index] = innerPromise;
		return innerPromise;
	}
};
