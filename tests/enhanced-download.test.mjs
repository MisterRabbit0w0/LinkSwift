import test from "node:test";
import assert from "node:assert/strict";
import { runRefactored, runOriginal } from "./helpers/harness.mjs";
const DEFAULT_ENHANCE_SETTINGS = {
	threads: 8,
	globalThreads: 64,
	minChunkMB: 1,
	maxChunkMB: 32,
	stallTimeoutSec: 15,
	maxRetry: 8,
	diskStream: true,
	diskBufferMB: 128,
	baiduBreak: true,
	baiduThreads: 64,
	baiduChunkMB: 0.25
};

function md5Win(win, bytes) {
	const view = ArrayBuffer.isView(bytes) ? new win.Uint8Array(bytes) : new win.Uint8Array(new win.Uint8Array(bytes));
	return win.md5(view);
}

function expectedPatternBytes(size) {
	const arr = new Uint8Array(size);
	for (let i = 0; i < size; i++) arr[i] = (i * 7) & 0xff;
	return arr;
}

function rangeHeaders(size, start = 0, end = null) {
	const e = end == null ? size - 1 : end;
	return `Accept-Ranges: bytes\r\nContent-Range: bytes ${start}-${e}/${size}\r\nContent-Length: ${e - start + 1}\r\n`;
}

function parseRangesFromLogs(logs, excludeProbe = true) {
	const intervals = [];
	for (const rec of logs.gmXhr) {
		const method = rec.method;
		if (method !== "GET") continue;
		const range = rec.headers && rec.headers.Range;
		if (!range || typeof range !== "string") continue;
		if (excludeProbe && range === "bytes=0-0") continue;
		const m = range.match(/^bytes=(\d+)-(\d+)$/);
		if (m) intervals.push({ start: Number(m[1]), end: Number(m[2]), aborted: !!rec.aborted });
	}
	return intervals;
}

test("增强下载默认配置写入与部分覆盖合并、非法值收敛", async () => {
	const env = await runRefactored({ autoInit: false, storage: {} });
	try {
		env.app.base.initDefaultConfig();
		assert.deepEqual(JSON.parse(JSON.stringify(env.app.base.getValue("setting_enhance_download"))), { ...DEFAULT_ENHANCE_SETTINGS });

		env.app.base.setValue("setting_enhance_download", { threads: 16, diskStream: false });
		env.app.base.initDefaultConfig();
		const merged = env.app.base.getValue("setting_enhance_download");
		assert.equal(merged.threads, 16);
		assert.equal(merged.diskStream, false);
		assert.equal(merged.stallTimeoutSec, DEFAULT_ENHANCE_SETTINGS.stallTimeoutSec);
		assert.equal(merged.maxRetry, DEFAULT_ENHANCE_SETTINGS.maxRetry);
	} finally {
		env.cleanup();
	}
});

test("多线程分片下载：Range 区间连续不重叠、线程可配置、字节流 md5 精确一致、无计数泄漏", async () => {
	const SIZE = 3 * 1024 * 1024; // 3MB
	const networkPlan = [
		{ match: "dl.test/multi.bin", method: "GET", exactRange: "bytes=0-0", status: 206, responseHeaders: rangeHeaders(SIZE) },
		{ match: "dl.test/multi.bin", status: 206, rangeBinary: true, size: SIZE }
	];
	const env = await runRefactored({
		autoInit: false,
		url: "https://pan.quark.cn/list",
		storage: { setting_enhance_download: { ...DEFAULT_ENHANCE_SETTINGS, threads: 6, minChunkMB: 0.25, maxChunkMB: 1, diskStream: false } },
		networkPlan
	});
	try {
		const progress = [];
		const res = await env.settle(env.app.base.download("https://dl.test/multi.bin", { "User-Agent": "pan.baidu.com" }, {
			index: "0", name: "multi.bin", size: SIZE, thread: 6,
			onProgress: (p) => progress.push(p)
		}), 60000);

		assert.equal(res.status, "fulfilled", JSON.stringify(res));
		const blob = res.value.response;
		assert.equal(blob.size, SIZE);
		const buf = await blob.arrayBuffer();
		const actualMd5 = md5Win(env.window, buf);
		const expectedMd5 = md5Win(env.window, expectedPatternBytes(SIZE));
		assert.equal(actualMd5, expectedMd5, "组装后的文件字节流必须与理论字节完全一致");

		const intervals = parseRangesFromLogs(env.getLogs(), true);
		// 无任何重试时应严格覆盖 [0, SIZE-1] 且互不重叠
		const sorted = intervals.slice().sort((a, b) => a.start - b.start);
		assert.ok(sorted.length >= 4, "应切分成多个分片并行下载");
		let cursor = 0;
		for (const iv of sorted) {
			assert.equal(iv.start, cursor, `分片区间起点应连续，期望 ${cursor} 实际 ${iv.start}`);
			assert.ok(iv.end >= iv.start);
			cursor = iv.end + 1;
		}
		assert.equal(cursor, SIZE, "分片末尾必须精确到达文件末尾");

		assert.equal(env.app.base.download.taskCount, 0, "任务计数归零");
		assert.equal(env.app.base.download.active, 0, "活跃连接计数归零");
		assert.equal(progress[progress.length - 1].progress, 100);
		assert.ok(progress.every(p => p.progress >= 0 && p.progress <= 100.0001), "进度始终处于 0-100 之间");
	} finally {
		env.cleanup();
	}
});

test("服务器忽略 Range 返回 200 全文件时自动回退单流下载，绝不拼接损坏文件", async () => {
	const content = "0123456789abcdefghijklmnopqrstuvwxyz".repeat(8192); // ~294KB
	const size = new TextEncoder().encode(content).length;
	const networkPlan = [
		// 探测时声称支持 206 Range
		{ match: "dl.test/norange.bin", exactRange: "bytes=0-0", status: 206, responseHeaders: rangeHeaders(size) },
		// 真正单流不带 Range 请求时返回完整文本
		{ match: "dl.test/norange.bin", noRange: true, method: "GET", status: 200, responseText: content },
		// 其他所有带 Range 的分片请求都忽略 Range 返回 200 全文件
		{ match: "dl.test/norange.bin", method: "GET", status: 200, responseText: content }
	];
	const env = await runRefactored({ autoInit: false, networkPlan });
	try {
		const res = await env.settle(env.app.base.download("https://dl.test/norange.bin", {}, {
			index: "nr", name: "norange.txt", size, thread: 4
		}), 60000);
		assert.equal(res.status, "fulfilled", JSON.stringify(res));
		assert.equal(res.value.streamedToDisk, false);
		const text = await res.value.response.text();
		assert.equal(text, content, "下载结果必须恰好是一份完整文件，而不是 N 份拼接");
		assert.equal(text.length, content.length);
	} finally {
		env.cleanup();
	}
});

test("不支持 Range 的服务器（探测返回 200）直接走单流并带进度回调", async () => {
	const content = "abcdefg".repeat(5000);
	const size = content.length;
	const networkPlan = [
		{ match: "dl.test/plain.bin", method: "GET", exactRange: "bytes=0-0", status: 200, responseHeaders: `Content-Length: ${size}\r\n`, responseText: "" },
		{ match: "dl.test/plain.bin", noRange: true, method: "GET", status: 200, responseText: content }
	];
	const env = await runRefactored({ autoInit: false, networkPlan });
	try {
		const res = await env.settle(env.app.base.download("https://dl.test/plain.bin", {}, {
			index: "p1", name: "plain.txt", size
		}), 30000);
		assert.equal(res.status, "fulfilled");
		assert.equal(await res.value.response.text(), content);
	} finally {
		env.cleanup();
	}
});

test("卡死看门狗：分片传输一部分后停滞超过阈值，自动断开重连并最终成功", async () => {
	const SIZE = 256 * 1024;
	const networkPlan = [
		{ match: "dl.test/stall.bin", exactRange: "bytes=0-0", status: 206, responseHeaders: rangeHeaders(SIZE) },
		{
			match: "dl.test/stall.bin", exactRange: "bytes=0-65535",
			responses: [
				{ status: 206, rangeBinary: true, size: SIZE, delayMs: 60000, preloadBytes: 1024 },
				{ status: 206, rangeBinary: true, size: SIZE }
			]
		},
		{ match: "dl.test/stall.bin", status: 206, rangeBinary: true, size: SIZE }
	];
	const env = await runRefactored({
		autoInit: false,
		storage: { setting_enhance_download: { ...DEFAULT_ENHANCE_SETTINGS, threads: 2, minChunkMB: 0.25, maxChunkMB: 1, stallTimeoutSec: 3, maxRetry: 5, diskStream: false } },
		networkPlan
	});
	try {
		const p = env.app.base.download("https://dl.test/stall.bin", {}, { index: "st", name: "stall.bin", size: SIZE });
		const res = await env.settle(p, 60000);
		assert.equal(res.status, "fulfilled", JSON.stringify(res));
		const buf = await res.value.response.arrayBuffer();
		assert.equal(md5Win(env.window, buf), md5Win(env.window, expectedPatternBytes(SIZE)));

		const ranges = parseRangesFromLogs(env.getLogs(), true);
		const firstRangeTries = ranges.filter(r => r.start === 0 && r.end === 65535);
		assert.equal(firstRangeTries.length, 2, "卡死的分片应当被请求两次（1 次中止 + 1 次成功）");
		assert.equal(firstRangeTries[0].aborted, true, "第一次卡死请求必须已被 abort");
		assert.equal(firstRangeTries[1].aborted, false);
		assert.equal(env.app.base.download.active, 0);
	} finally {
		env.cleanup();
	}
});

function installFakeFileSystem(env, { cancel = false } = {}) {
	const w = env.window;
	w.__diskLog = { pickerCalls: 0, suggestedNames: [], writeOrder: [], closed: 0, aborted: 0, buffers: [] };
	w.showSaveFilePicker = (opts) => {
		const log = w.__diskLog;
		log.pickerCalls++;
		log.suggestedNames.push(opts?.suggestedName);
		if (cancel) {
			return Promise.reject(Object.assign(new Error("User cancelled picker"), { name: "AbortError" }));
		}
		return Promise.resolve({
			createWritable: async () => ({
				write: async (data) => {
					// 模拟磁盘异步写入延迟，验证按序队列仍能严格顺序落盘
					await new Promise((r) => w.setTimeout(r, 2));
					const buf = data.slice ? data.slice(0) : data;
					log.buffers.push(buf);
				},
				close: async () => { log.closed++; },
				abort: async () => { log.aborted++; }
			})
		});
	};
}

function concatDiskBuffers(env) {
	const bufs = env.window.__diskLog.buffers;
	const total = bufs.reduce((s, b) => s + b.byteLength, 0);
	const out = new Uint8Array(total);
	let off = 0;
	for (const b of bufs) { out.set(new Uint8Array(b), off); off += b.byteLength; }
	return out;
}

test("直写磁盘模式：乱序完成的分片按精确顺序落盘、内容 md5 正确、不触发浏览器下载", async () => {
	const SIZE = 1024 * 1024; // 1MB
	const networkPlan = [
		{ match: "dl.test/disk.bin", exactRange: "bytes=0-0", status: 206, responseHeaders: rangeHeaders(SIZE) },
		{ match: "dl.test/disk.bin", status: 206, rangeBinary: true, size: SIZE }
	];
	const env = await runRefactored({
		autoInit: false,
		storage: { setting_enhance_download: { ...DEFAULT_ENHANCE_SETTINGS, threads: 6, minChunkMB: 0.25, maxChunkMB: 1, diskStream: true } },
		networkPlan,
		beforeScript: (e) => installFakeFileSystem(e)
	});
	try {
		const res = await env.settle(env.app.base.download("https://dl.test/disk.bin", {}, { index: "d1", name: "disk-test.bin", size: SIZE }), 60000);
		assert.equal(res.status, "fulfilled", JSON.stringify(res));
		assert.equal(res.value.streamedToDisk, true);
		assert.equal(res.value.response, null);

		const out = concatDiskBuffers(env);
		assert.equal(out.length, SIZE);
		assert.equal(md5Win(env.window, out), md5Win(env.window, expectedPatternBytes(SIZE)), "写入磁盘的字节流必须严格有序且字节精确");

		const log = env.window.__diskLog;
		assert.equal(log.pickerCalls, 1);
		assert.deepEqual(Array.from(log.suggestedNames), ["disk-test.bin"]);
		assert.equal(log.closed, 1, "写入完成后正常关闭文件流");
		assert.equal(log.aborted, 0, "正常完成不中止文件流");
		assert.equal(env.getLogs().anchors.length, 0, "直写磁盘模式不再触发 <a download> 弹浏览器下载");
		assert.equal(env.app.base.download.taskCount, 0);
	} finally {
		env.cleanup();
	}
});

test("直写磁盘：用户取消保存对话框则干净取消，不发请求、不触发浏览器下载", async () => {
	const env = await runRefactored({
		autoInit: false,
		networkPlan: [{ match: "dl.test/cancel.bin", status: 206, rangeBinary: true, size: 1024 }],
		beforeScript: (e) => installFakeFileSystem(e, { cancel: true })
	});
	try {
		const res = await env.settle(env.app.base.download("https://dl.test/cancel.bin", {}, { index: "c1", name: "c.bin", size: 1024 }), 10000);
		assert.equal(res.status, "fulfilled");
		assert.equal(res.value.cancelled, true);
		assert.equal(env.getLogs().gmXhr.length, 0, "取消保存后不应再发起任何网络请求");
		assert.equal(env.getLogs().anchors.length, 0, "取消保存后不应再弹浏览器下载");
		assert.equal(env.app.base.download.taskCount, 0);
	} finally {
		env.cleanup();
	}
});

test("手动取消（promise.abort / stop 按钮）干净中止并回收全局计数", async () => {
	const SIZE = 512 * 1024;
	const networkPlan = [
		{ match: "dl.test/abort.bin", exactRange: "bytes=0-0", status: 206, responseHeaders: rangeHeaders(SIZE) },
		{ match: "dl.test/abort.bin", status: 206, rangeBinary: true, size: SIZE, delayMs: 20000 }
	];
	const env = await runRefactored({
		autoInit: false,
		url: "https://pan.baidu.com/disk/main",
		storage: { setting_enhance_download: { ...DEFAULT_ENHANCE_SETTINGS, diskStream: false, stallTimeoutSec: 30 } },
		networkPlan
	});
	try {
		const b = env.app.base;
		b.initDefaultConfig();
		const p = b.download("https://dl.test/abort.bin", {}, { index: "ab", name: "a.bin", size: SIZE });
		await env.tick(300, 3);
		assert.ok(b.download.taskCount > 0);
		p.abort();
		const res = await env.settle(p, 10000);
		assert.equal(res.status, "fulfilled");
		assert.equal(res.value.aborted, true);
		await env.tick(1000, 4);
		assert.equal(b.download.taskCount, 0, "取消后任务计数归零");
		assert.equal(b.download.active, 0, "取消后活跃连接计数归零");
	} finally {
		env.cleanup();
	}
});

test("增强下载设置界面：入口按钮、参数修改即时保存、边界钳制、恢复默认与返回逻辑", async () => {
	const env = await runRefactored({ autoInit: false, url: "https://pan.baidu.com/disk/main" });
	try {
		const w = env.window;
		const $ = w.jQuery;
		const b = env.app.base;
		b.initDefaultConfig();
		b.addPageListener();

		assert.equal(typeof b.showEnhanceSetting, "function", "base.showEnhanceSetting 已挂载");

		// 从设置总面板点击增强下载配置按钮
		b.showSetting();
		const rowBtn = $('[action="settings"][type="enhance"]').first();
		assert.equal(rowBtn.length, 1, "设置面板包含增强下载设置入口");
		rowBtn.trigger("click");

		let lastSwal = w.__swalRaw[w.__swalRaw.length - 1];
		assert.equal(lastSwal.title, "增强下载设置");
		lastSwal.didOpen(w.Swal.getPopup());

		const $input = (key) => $(`[data-enhance-key="${key}"]`).first();
		assert.equal(String($input("threads").val()), "8", "默认线程数回填为 8");
		assert.equal($input("diskStream").prop("checked"), true);

		$input("threads").val("16").trigger("input");
		assert.equal(b.getValue("setting_enhance_download").threads, 16);
		$input("threads").val("999").trigger("input");
		assert.equal(b.getValue("setting_enhance_download").threads, 64, "超上限自动钳制到 64");
		$input("threads").val("").trigger("input");
		assert.equal(b.getValue("setting_enhance_download").threads, 64, "清空输入框不误写 0");

		$input("diskStream").prop("checked", false).trigger("change");
		assert.equal(b.getValue("setting_enhance_download").diskStream, false);

		$(".reset-enhance-btn").first().trigger("click");
		assert.equal(b.getValue("setting_enhance_download").threads, DEFAULT_ENHANCE_SETTINGS.threads);
		assert.equal(b.getValue("setting_enhance_download").diskStream, true);
		assert.equal(String($input("threads").val()), "8");

		// 从下载窗口进入增强设置并触发 willClose 返回下载窗口
		b.addPageListener(); // 已绑定过不重复影响结果
		env.app.temp.mode = "api";
		env.app.temp.files = [[{ fs_name: "a.zip", size: 100, dlink: "https://d.example.com/a" }], {
			get: { dir: () => false, name: f => f.fs_name, size: f => f.size, link: f => f.dlink }, headers: {}
		}];
		const { download } = env.app;
		const html = download.generateDOM(false);
		assert.ok(html.includes("listener-enhance-settings"), "下载窗口包含增强下载设置按钮");

		const openPromise = b.showEnhanceSetting($("<div data-back-to-downloads='true'></div>"));
		await openPromise;
		lastSwal = w.__swalRaw[w.__swalRaw.length - 1];
		const swalBefore = w.__testLogs.swalFire.length;
		lastSwal.willClose();
		assert.equal(w.__testLogs.swalFire.length, swalBefore + 1, "关闭增强设置后自动返回原下载窗口");
		assert.equal(w.__swalRaw[w.__swalRaw.length - 1].title, "API 下载");
	} finally {
		env.cleanup();
	}
});

test("界面按钮点击增强下载：直写磁盘成功时不触发 <a download> 且提示已保存", async () => {
	const SIZE = 256 * 1024;
	const networkPlan = [
		{ match: "dl.test/ui-disk.bin", exactRange: "bytes=0-0", status: 206, responseHeaders: rangeHeaders(SIZE) },
		{ match: "dl.test/ui-disk.bin", status: 206, rangeBinary: true, size: SIZE }
	];
	const env = await runRefactored({
		autoInit: false,
		url: "https://pan.baidu.com/disk/main",
		networkPlan,
		beforeScript: (e) => installFakeFileSystem(e)
	});
	try {
		const w = env.window, $ = w.jQuery;
		const { base, download, temp } = env.app;
		base.initDefaultConfig();
		download.addPageListener();
		w.jQuery(w.document.body).append(temp.mount);

		temp.mode = "api";
		temp.files = [[{ fs_name: "ui磁盘.bin", size: SIZE, dlink: "https://dl.test/ui-disk.bin" }], {
			get: { dir: () => false, name: f => f.fs_name, size: f => f.size, link: f => f.dlink },
			headers: {}
		}];
		const html = download.generateDOM(false);
		$("<div class='dl-ui-root'></div>").html(html).appendTo(w.document.body);
		$(".dl-ui-root .item").first().find('[action="download"][type="enhance"]').trigger("click");

		// 等待增强下载完成（直写磁盘）与 UI 更新
		for (let i = 0; i < 20 && temp.downing[0]?.status !== "done"; i++) {
			await env.tick(500, 5);
		}
		await env.tick(1200, 5);
		assert.equal(temp.downing[0]?.status, "done", "UI 状态记录为完成");
		assert.ok(String(temp.downing[0]?.text).includes("直接保存"), "UI 文本提示已直接保存到磁盘");
		assert.equal(env.getLogs().anchors.length, 0, "直写磁盘模式未触发浏览器 Blob 下载");
	} finally {
		env.cleanup();
	}
});

test("原始旧版脚本在同一分片 mock 下能正常初始化（测试环境自检）", async () => {
	const env = await runOriginal({ autoInit: false });
	try {
		assert.equal(typeof env.app.base.download, "function");
	} finally {
		env.cleanup();
	}
});

test("百度破壁模式：默认 64 路并发 + 256KB 短分片，短时间发起全部独立连接并正确拼装", async () => {
	const SIZE = 8 * 1024 * 1024; // 8MB -> 32 个 256KB 分片
	const networkPlan = [
		{ match: "dl.test/baidu-break.bin", exactRange: "bytes=0-0", status: 206, responseHeaders: rangeHeaders(SIZE) },
		// 每次响应固定 2 秒（虚拟时钟）：按 2s 自适应周期计算，分片大小稳定在 0.25MB
		{ match: "dl.test/baidu-break.bin", status: 206, rangeBinary: true, size: SIZE, delayMs: 2000 }
	];
	const env = await runRefactored({
		autoInit: false,
		url: "https://pan.baidu.com/disk/main",
		storage: { setting_enhance_download: { ...DEFAULT_ENHANCE_SETTINGS, diskStream: false } },
		networkPlan
	});
	try {
		const b = env.app.base;
		b.initDefaultConfig();
		const p = b.download("https://dl.test/baidu-break.bin", { "User-Agent": "pan.baidu.com" }, {
			index: "bd", name: "baidu-break.bin", size: SIZE
		});
		// 给探针与各 worker 足够的微任务/虚拟时钟启动，但远不到分片响应时间
		await env.tick(100, 8);
		const started = parseRangesFromLogs(env.getLogs(), true);
		assert.ok(started.length >= 64, `百度破壁模式应同时发起 64 路独立连接（实际首批 ${started.length} 个）`);

		const res = await env.settle(p, 60000);
		assert.equal(res.status, "fulfilled", JSON.stringify(res));
		assert.equal(res.value.response.size, SIZE, "拼装后的文件大小必须完整");

		const intervals = parseRangesFromLogs(env.getLogs(), true);
		assert.ok(intervals.length > 32, `8MB 应被切成大量小分片（实际 ${intervals.length} 片）`);
		const sorted = intervals.slice().sort((a, b) => a.start - b.start);
		let cursor = 0;
		for (const iv of sorted) {
			const len = iv.end - iv.start + 1;
			assert.ok(len <= 256 * 1024, `分片大小不得超过 256KB（实际 ${len}）`);
			assert.equal(iv.start, cursor, "分片区间必须连续不重叠");
			cursor = iv.end + 1;
		}
		assert.equal(cursor, SIZE, "分片末尾必须精确到达文件末尾");

		const chunkReq = env.getLogs().gmXhr.find(rec => rec.headers?.Range && rec.headers.Range !== "bytes=0-0" && String(rec.url).includes("baidu-break.bin"));
		assert.equal(String(chunkReq.headers["Cache-Control"] || "").toLowerCase(), "no-cache", "百度直链分片请求附带 no-cache");
		assert.equal(env.app.base.download.taskCount, 0);
		assert.equal(env.app.base.download.active, 0);
	} finally {
		env.cleanup();
	}
});

test("关闭百度破壁模式后恢复用户设置的 8 线程 / 1MB 分片", async () => {
	const SIZE = 4 * 1024 * 1024;
	const networkPlan = [
		{ match: "dl.test/normal.bin", exactRange: "bytes=0-0", status: 206, responseHeaders: rangeHeaders(SIZE) },
		{ match: "dl.test/normal.bin", status: 206, rangeBinary: true, size: SIZE, delayMs: 2000 }
	];
	const env = await runRefactored({
		autoInit: false,
		storage: { setting_enhance_download: { ...DEFAULT_ENHANCE_SETTINGS, baiduBreak: false, diskStream: false } },
		networkPlan
	});
	try {
		const p = env.app.base.download("https://dl.test/normal.bin", { "User-Agent": "pan.baidu.com" }, {
			index: "nb", name: "normal.bin", size: SIZE
		});
		await env.tick(100, 8);
		const started = parseRangesFromLogs(env.getLogs(), true);
		assert.ok(started.length <= 8, `关闭破壁模式后仅按默认 8 线程启动（实际 ${started.length} 个）`);
		const res = await env.settle(p, 60000);
		assert.equal(res.status, "fulfilled", JSON.stringify(res));
		const intervals = parseRangesFromLogs(env.getLogs(), true);
		assert.ok(Math.max(...intervals.map(iv => iv.end - iv.start + 1)) > 256 * 1024, "关闭破壁模式后分片会自适应增大到远大于 256KB");
	} finally {
		env.cleanup();
	}
});
