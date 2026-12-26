import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";
import { setTimeout as nodeSetTimeout } from "node:timers";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "../..");
export const ORIGINAL_USERSCRIPT = "（改）网盘直链下载助手.user.js";
export const BASELINE_COMMIT = "4478b1c5666cfee076cfe80a84c5dd8c811ba1e8";

const jqueryCode = fs.readFileSync(path.join(ROOT, "node_modules/jquery/dist/jquery.js"), "utf8");
const md5Code = fs.readFileSync(path.join(ROOT, "node_modules/js-md5/build/md5.min.js"), "utf8");
const swalLightCss = fs.readFileSync(path.join(ROOT, "node_modules/sweetalert2/dist/sweetalert2.min.css"), "utf8");
const swalDarkCss = fs.readFileSync(path.join(ROOT, "node_modules/@sweetalert2/theme-dark/dark.min.css"), "utf8");

let cachedOriginalCode = null;
export function getOriginalSource() {
	if (!cachedOriginalCode) {
		cachedOriginalCode = execFileSync("git", ["show", `${BASELINE_COMMIT}:${ORIGINAL_USERSCRIPT}`], {
			cwd: ROOT,
			encoding: "utf8",
			maxBuffer: 64 * 1024 * 1024
		});
	}
	return cachedOriginalCode;
}

const INTERNALS_EXPR = `({ temp, base, config, download, message, toast, main, info, $doc, mount, adapters: { $baidu, $baiduAuthorize, $aliyun, $mcloud, $tcloud, $xunlei, $guangya, $quark, $uc, $123pan } })`;

export function getInstrumentedOriginalSource({ runInit = true } = {}) {
	const src = getOriginalSource();
	const needle = "main.init();";
	const count = src.split(needle).length - 1;
	if (count !== 1) throw new Error(`Expected exactly 1 'main.init();' in original source, got ${count}`);
	const replacement = `window.__testApp = ${INTERNALS_EXPR};${runInit ? " main.init();" : ""}`;
	return src.replace(needle, replacement);
}

let cachedRefactoredTestBundle = null;
export async function getRefactoredTestBundle() {
	if (!cachedRefactoredTestBundle) {
		const contents = `
import { shouldRun } from "./src/core/guard.js";
import { base } from "./src/core/base/index.js";
import { main } from "./src/app/main.js";
import { config } from "./src/core/config.js";
import { download } from "./src/download/index.js";
import { message, toast } from "./src/core/message.js";
import { temp, info, $doc, mount } from "./src/core/state.js";
import { $baidu } from "./src/pans/baidu/index.js";
import { $baiduAuthorize } from "./src/pans/baidu-authorize.js";
import { $aliyun } from "./src/pans/aliyun.js";
import { $mcloud } from "./src/pans/mcloud.js";
import { $tcloud } from "./src/pans/tcloud.js";
import { $xunlei } from "./src/pans/xunlei.js";
import { $guangya } from "./src/pans/guangya.js";
import { $quark } from "./src/pans/quark.js";
import { $uc } from "./src/pans/uc.js";
import { $123pan } from "./src/pans/pan123.js";

if (shouldRun) {
	unsafeWindow.console.clear = new Function(base.decodeBase("Y29uc29sZS5sb2coIiVj5bey5riF6Zmk5o6n5Yi25Y+wIiwgImNvbG9yOmdyYXk7Zm9udC1zdHlsZTppdGFsaWMiKTs="));
}
globalThis.__testApp = { temp, base, config, download, message, toast, main, info, $doc, mount, adapters: { $baidu, $baiduAuthorize, $aliyun, $mcloud, $tcloud, $xunlei, $guangya, $quark, $uc, $123pan } };
if (shouldRun && globalThis.__autoInit !== false) {
	main.init();
}
`;
		const result = await esbuild.build({
			stdin: { contents, resolveDir: ROOT, loader: "js" },
			bundle: true,
			format: "iife",
			platform: "browser",
			target: ["es2022"],
			charset: "utf8",
			write: false,
			minify: false,
			logLevel: "silent"
		});
		cachedRefactoredTestBundle = result.outputFiles[0].text;
	}
	return cachedRefactoredTestBundle;
}

export function getRefactoredProductionBundle() {
	return fs.readFileSync(path.join(ROOT, ORIGINAL_USERSCRIPT), "utf8");
}

// 在 jsdom 窗口内注入的测试基座（同 realm，避免跨 realm instanceof 差异）
function buildPrelude({ seed, fixedNow }) {
	return `
(function() {
	"use strict";
	const realSetTimeout = window.setTimeout.bind(window);
	const realClearTimeout = window.clearTimeout.bind(window);
	window.__realSetTimeout = realSetTimeout;
	window.__realClearTimeout = realClearTimeout;

	// 虚拟时钟与可控定时器
	let virtualNow = ${fixedNow};
	const timers = new Map();
	let timerSeq = 0;
	function addTimer(type, fn, delay, args) {
		const id = ++timerSeq;
		const d = Math.max(0, Number(delay) || 0);
		timers.set(id, { id, type, fn, args, interval: d, due: virtualNow + d });
		return id;
	}
	function cancelTimer(id) { timers.delete(id); }
	window.setTimeout = (fn, delay, ...args) => addTimer("timeout", fn, delay, args);
	window.clearTimeout = (id) => cancelTimer(id);
	window.setInterval = (fn, delay, ...args) => addTimer("interval", fn, delay, args);
	window.clearInterval = (id) => cancelTimer(id);
	window.requestAnimationFrame = (cb) => addTimer("timeout", () => cb(virtualNow), 16, []);
	window.cancelAnimationFrame = (id) => cancelTimer(id);
	const RealDate = window.Date;
	function VirtualDate(...args) {
		if (!(this instanceof VirtualDate)) return new RealDate(virtualNow).toString();
		if (args.length === 0) return new RealDate(virtualNow);
		return new RealDate(...args);
	}
	VirtualDate.prototype = RealDate.prototype;
	VirtualDate.now = () => virtualNow;
	VirtualDate.UTC = RealDate.UTC.bind(RealDate);
	VirtualDate.parse = RealDate.parse.bind(RealDate);
	window.Date = VirtualDate;
	try { Object.defineProperty(window.performance, "now", { configurable: true, value: () => virtualNow }); } catch (e) {}

	window.__runDueTimers = function(limit = 5000) {
		let count = 0;
		while (count < limit) {
			let next = null;
			for (const t of timers.values()) {
				if (t.due <= virtualNow && (!next || t.due < next.due || (t.due === next.due && t.id < next.id))) next = t;
			}
			if (!next) break;
			if (next.type === "interval") next.due = virtualNow + Math.max(1, next.interval);
			else timers.delete(next.id);
			count++;
			try { next.fn(...next.args); } catch (e) { window.__testLogs.pageErrors.push("timer: " + String(e && e.message || e)); }
		}
		return count;
	};
	window.__advanceVirtualClock = (ms) => { virtualNow += Number(ms) || 0; };
	window.__pendingTimerCount = () => timers.size;
	window.__clearAllTimers = () => { timers.clear(); };

	// 可复现 PRNG
	let prngState = (${seed}) | 0;
	Math.random = function() {
		prngState = (prngState + 0x6D2B79F5) | 0;
		let t = Math.imul(prngState ^ (prngState >>> 15), 1 | prngState);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};

	// 深度序列化器（忽略函数体文本与循环引用，统一键排序，保证跨构建可对比）
	const seenDefault = new WeakSet();
	window.__serialize = function serialize(value, seen = new WeakSet(), depth = 0) {
		if (value === null) return null;
		const t = typeof value;
		if (t === "undefined") return { "$type": "undefined" };
		if (t === "number") {
			if (Number.isNaN(value)) return { "$type": "NaN" };
			if (value === Infinity) return { "$type": "Infinity" };
			if (value === -Infinity) return { "$type": "-Infinity" };
			return value;
		}
		if (t === "boolean" || t === "string") return value;
		if (t === "bigint") return { "$type": "bigint", value: value.toString() };
		if (t === "function") return { "$type": "function", name: value.name || "" };
		if (t !== "object") return String(value);
		if (value === window || value === document) return { "$type": "WindowOrDocument" };
		if (seen.has(value)) return { "$type": "circular" };
		if (depth > 18) return { "$type": "deep" };
		seen.add(value);
		try {
			if (value instanceof Error || (value && typeof value.name === "string" && typeof value.message === "string" && value.stack)) {
				return { "$type": "Error", name: value.name, message: String(value.message) };
			}
			if (value.jquery) {
				const items = [];
				value.each((_, el) => items.push(el && el.outerHTML ? el.outerHTML : String(el)));
				return { "$type": "jQuery", items };
			}
			if (typeof window.Node === "function" && value instanceof window.Node) {
				return { "$type": "Node", nodeType: value.nodeType, outerHTML: value.outerHTML || value.textContent || "" };
			}
			if (value instanceof Promise || (typeof value.then === "function" && typeof value.catch === "function" && typeof value.finally === "function" && Object.keys(value).length === 0)) {
				return { "$type": "PromiseLike" };
			}
			if (Array.isArray(value)) return value.map(v => serialize(v, seen, depth + 1));
			if (value instanceof Set) return { "$type": "Set", values: Array.from(value).map(v => serialize(v, seen, depth + 1)) };
			if (value instanceof Map) return { "$type": "Map", entries: Array.from(value.entries()).map(([k, v]) => [serialize(k, seen, depth + 1), serialize(v, seen, depth + 1)]) };
			if (value instanceof RegExp) return { "$type": "RegExp", source: value.source, flags: value.flags };
			if (value instanceof FormData) {
				const entries = [];
				value.forEach((v, k) => entries.push([k, typeof v === "string" ? v : { "$file": v && v.name }]));
				return { "$type": "FormData", entries };
			}
			if (value instanceof URLSearchParams) return { "$type": "URLSearchParams", text: value.toString() };
			if (value instanceof ArrayBuffer) return { "$type": "ArrayBuffer", byteLength: value.byteLength };
			if (ArrayBuffer.isView(value)) return { "$type": value.constructor.name, values: Array.from(value) };
			if (value instanceof Blob) return { "$type": "Blob", size: value.size, type: value.type };
			const out = {};
			for (const key of Object.keys(value).sort()) {
				try { out[key] = serialize(value[key], seen, depth + 1); }
				catch (e) { out[key] = { "$error": String(e && e.message || e) }; }
			}
			return out;
		} finally {
			seen.delete(value);
		}
	};

	const logs = {
		gmSet: [], gmDelete: [], gmMenu: [], clipboard: [], openInTab: [], windowOpen: [],
		gmXhr: [], fetch: [], swalFire: [], toastFire: [], swalMixin: [], swalStatic: [],
		anchors: [], alerts: [], confirms: [], pageErrors: [], navigationNotImplemented: 0,
		consoleErrors: [], gmResource: []
	};
	window.__testLogs = logs;

	const gmStorage = new Map();
	window.__gmStorage = gmStorage;
	window.__setGmInitial = function(obj) {
		gmStorage.clear();
		for (const k of Object.keys(obj || {})) gmStorage.set(k, JSON.parse(JSON.stringify(obj[k])));
	};

	window.__networkPlan = [];
	window.__networkCalls = [];
	let ruleHitCounters = [];
	window.__setNetworkPlan = function(plan) {
		window.__networkPlan = plan || [];
		ruleHitCounters = window.__networkPlan.map(() => 0);
	};

	function pickNetworkResponse(rec, opts) {
		const plan = window.__networkPlan;
		const rangeHeader = (opts && opts.headers && (opts.headers.Range || opts.headers.range)) || "";
		for (let i = 0; i < plan.length; i++) {
			const rule = plan[i];
			const methodOk = !rule.method || String(rec.method).toUpperCase() === String(rule.method).toUpperCase();
			const matchOk = !rule.match || (typeof rule.match === "string" ? String(opts && opts.url !== undefined ? opts.url : rec.url).includes(rule.match) : new RegExp(rule.match).test(String(opts && opts.url !== undefined ? opts.url : rec.url)));
			const rangeOk = (!rule.rangeMatch || rangeHeader.includes(rule.rangeMatch)) &&
				(!rule.exactRange || rangeHeader === rule.exactRange) &&
				(!rule.noRange || rangeHeader === "");
			if (methodOk && matchOk && rangeOk) {
				const callIdx = ruleHitCounters[i]++;
				const r = Array.isArray(rule.responses) ? rule.responses[Math.min(callIdx, rule.responses.length - 1)] : rule;
				return Object.assign({}, rule, r, { matchedRule: i, rangeHeader });
			}
		}
		return { status: 200, responseText: "{}", rangeHeader };
	}

	window.GM_info = {
		script: { author: "Hmjz100、油小猴", name: "LinkSwift", version: "1.1.4", icon: "", namespace: "github.com/hmjz100" },
		scriptHandler: "Tampermonkey",
		version: "5.3.3"
	};
	window.__resources = { SwalLigt: ${JSON.stringify(swalLightCss)}, SwalDark: ${JSON.stringify(swalDarkCss)} };
	window.GM_getResourceText = (name) => { logs.gmResource.push(name); return window.__resources[name] || ""; };

	window.GM_getValue = (key, def) => gmStorage.has(key) ? gmStorage.get(key) : def;
	window.GM_setValue = (key, value) => {
		gmStorage.set(key, value);
		logs.gmSet.push([key, window.__serialize(value)]);
	};
	window.GM_deleteValue = (key) => { gmStorage.delete(key); logs.gmDelete.push(key); };
	window.GM_listValues = () => Array.from(gmStorage.keys());
	window.GM_registerMenuCommand = (caption, handler) => {
		window.__menuHandlers = window.__menuHandlers || [];
		const idx = window.__menuHandlers.push(handler) - 1;
		logs.gmMenu.push(caption);
		return idx;
	};
	window.GM_unregisterMenuCommand = (id) => { logs.gmStatic = logs.gmStatic || []; logs.gmStatic.push(["unregister", id]); };
	window.GM_setClipboard = (text, info) => { logs.clipboard.push([String(text), info]); };
	window.GM_openInTab = (url, options) => {
		logs.openInTab.push([String(url), window.__serialize(options)]);
		return { close() { logs.gmStatic = logs.gmStatic || []; logs.gmStatic.push(["tabClose"]); }, closed: false };
	};
	window.GM = {
		setClipboard: (text, info) => { window.GM_setClipboard(text, info); return Promise.resolve(); },
		getValue: (k, d) => Promise.resolve(window.GM_getValue(k, d)),
		setValue: (k, v) => { window.GM_setValue(k, v); return Promise.resolve(); },
		deleteValue: (k) => { window.GM_deleteValue(k); return Promise.resolve(); },
		xmlHttpRequest: (opts) => window.GM_xmlhttpRequest(opts)
	};

	window.GM_xmlhttpRequest = function(opts) {
		const serializableOpts = Object.assign({}, opts);
		const rec = window.__serialize(serializableOpts);
		rec.url = String(opts.url);
		rec.dataLength = opts.data && typeof opts.data.byteLength === "number" ? opts.data.byteLength : undefined;
		logs.gmXhr.push(rec);
		const index = logs.gmXhr.length - 1;
		let aborted = false;
		let pendingTimer = null;
		const handle = {
			abort() {
				if (aborted) return;
				aborted = true;
				if (pendingTimer) window.clearTimeout(pendingTimer);
				logs.gmXhr[index].aborted = true;
				if (typeof opts.onabort === "function") opts.onabort({ type: "abort" });
			},
			get responseHeaders() { return ""; }
		};
		Promise.resolve().then(() => {
			if (aborted) return;
			if (typeof opts.onloadstart === "function") {
				try { opts.onloadstart({ lengthComputable: false, loaded: 0, total: 0 }); } catch (e) {}
			}
			const r = pickNetworkResponse(rec, opts);
			const deliver = () => {
				if (aborted) return;
			try {
				if (r.kind === "error") {
					if (typeof opts.onerror === "function") opts.onerror(Object.assign({ status: r.status || 0 }, r.payload || { error: "network error" }));
				} else if (r.kind === "timeout") {
					if (typeof opts.ontimeout === "function") opts.ontimeout({ type: "timeout" });
				} else {
					const status = r.status == null ? 200 : r.status;
					let responseHeaders = r.responseHeaders || "content-type: application/json; charset=utf-8\\r\\n";
					let responseText = r.responseText !== undefined
						? String(r.responseText)
						: (r.json !== undefined ? JSON.stringify(r.json) : "{}");
					let response = responseText;
					if (r.rangeBinary) {
						const m = String(r.rangeHeader).match(/bytes=(\\d+)-(\\d+)/);
						const totalSize = r.size || 65536;
						const start = m ? parseInt(m[1], 10) : 0;
						const end = m ? Math.min(parseInt(m[2], 10), totalSize - 1) : totalSize - 1;
						const len = Math.max(0, end - start + 1);
						const bytes = new Uint8Array(len);
						for (let i = 0; i < len; i++) bytes[i] = ((start + i) * 7) & 0xff;
						response = bytes.buffer;
						responseText = "";
						responseHeaders = "Accept-Ranges: bytes\\r\\nContent-Range: bytes " + start + "-" + end + "/" + totalSize + "\\r\\nContent-Length: " + len + "\\r\\n";
					} else if (opts.responseType === "blob") {
						response = new Blob([responseText], { type: "application/octet-stream" });
					} else if (opts.responseType === "arraybuffer") {
						response = new TextEncoder().encode(responseText).buffer;
					} else if (r.response !== undefined) {
						response = r.response;
					}
					const ev = {
						readyState: 4,
						status,
						statusText: r.statusText || (status >= 200 && status < 300 ? "OK" : "Error"),
						responseHeaders,
						responseText,
						response,
						finalUrl: r.finalUrl || opts.url,
						loaded: responseText.length,
						total: responseText.length,
						lengthComputable: true
					};
					if (opts.onprogress && r.progress !== false) {
						try { opts.onprogress(ev); } catch (e) {}
					}
					if (status >= 400 && r.httpErrorTriggersError && typeof opts.onerror === "function") {
						opts.onerror(ev);
					} else if (typeof opts.onload === "function") {
						opts.onload(ev);
					}
				}
			} catch (e) {
				logs.pageErrors.push("gmXhr callback: " + String(e && e.stack || e));
			}
			};
			if (r.delayMs > 0) {
				if (r.preloadBytes && typeof opts.onprogress === "function") {
					try { opts.onprogress({ loaded: r.preloadBytes, total: r.size || 0, lengthComputable: true }); } catch (e) {}
				}
				pendingTimer = window.setTimeout(deliver, r.delayMs);
			} else {
				deliver();
			}
		});
		return handle;
	};

	window.fetch = function(url, init) {
		const u = String(url);
		logs.fetch.push([u, window.__serialize(init || {})]);
		return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve("") });
	};

	// Swal Mock（维护可查询的弹窗 DOM 以支持 didOpen / preConfirm 等回调测试）
	let currentPopup = null;
	function ensurePopup(opts = {}) {
		if (currentPopup && currentPopup.isConnected) currentPopup.remove();
		const container = document.createElement("div");
		container.className = "swal2-container swal2-backdrop-show";
		const popupCls = "swal2-popup swal2-show" + (opts.customClass && opts.customClass.popup ? " " + opts.customClass.popup : "");
		container.innerHTML =
			'<div class="' + popupCls + '" role="dialog">' +
				'<div class="swal2-header"><h2 id="swal2-title" class="swal2-title">' + (opts.title || "") + '</h2></div>' +
				'<div class="swal2-content" id="swal2-content">' +
					'<div id="swal2-html-container" class="swal2-html-container">' + (typeof opts.html === "string" ? opts.html : "") + '</div>' +
					'<input id="swal2-input" class="swal2-input" style="display:' + (opts.input ? "block" : "none") + '" />' +
					'<div id="swal2-validation-message" class="swal2-validation-message" style="display:none"></div>' +
				'</div>' +
				'<div class="swal2-actions">' +
					'<button type="button" class="swal2-confirm swal2-styled">' + (opts.confirmButtonText || "确认") + '</button>' +
					'<button type="button" class="swal2-deny swal2-styled">' + (opts.denyButtonText || "拒绝") + '</button>' +
					'<button type="button" class="swal2-cancel swal2-styled">' + (opts.cancelButtonText || "取消") + '</button>' +
				'</div>' +
				'<div class="swal2-footer">' + (opts.footer || "") + '</div>' +
			'</div>';
		document.body.appendChild(container);
		currentPopup = container.querySelector(".swal2-popup");
		window.__currentSwalContainer = container;
		return currentPopup;
	}
	const qInPopup = (sel) => currentPopup ? currentPopup.querySelector(sel) : null;
	window.__swalRaw = [];
	window.Swal = {
		fire(...args) {
			const opts = (args.length === 1 && args[0] && typeof args[0] === "object") ? args[0] : { title: args[0], html: args[1], icon: args[2] };
			window.__swalRaw.push(opts);
			logs.swalFire.push(window.__serialize(opts));
			ensurePopup(opts);
			let result = { isConfirmed: false, isDenied: false, isDismissed: true, value: undefined };
			if (window.__swalQueue && window.__swalQueue.length) {
				result = JSON.parse(JSON.stringify(window.__swalQueue.shift()));
			}
			return Promise.resolve(result);
		},
		mixin(opts) {
			logs.swalMixin.push(window.__serialize(opts));
			const toastObj = {
				fire(o) {
					logs.toastFire.push(window.__serialize(o));
					return Promise.resolve({ isConfirmed: false, isDenied: false, isDismissed: true });
				},
				mixin(o) { logs.swalMixin.push(window.__serialize(o)); return toastObj; }
			};
			return toastObj;
		},
		showLoading() { logs.swalStatic.push(["showLoading"]); const a = qInPopup(".swal2-actions"); if (a) a.classList.add("swal2-loading"); },
		hideLoading() { logs.swalStatic.push(["hideLoading"]); const a = qInPopup(".swal2-actions"); if (a) a.classList.remove("swal2-loading"); },
		close() {
			logs.swalStatic.push(["close"]);
			if (window.__currentSwalContainer) { window.__currentSwalContainer.remove(); window.__currentSwalContainer = null; }
			currentPopup = null;
		},
		stopTimer() { logs.swalStatic.push(["stopTimer"]); },
		resumeTimer() { logs.swalStatic.push(["resumeTimer"]); },
		showValidationMessage(msg) {
			logs.swalStatic.push(["showValidationMessage", msg]);
			const el = qInPopup("#swal2-validation-message");
			if (el) { el.textContent = msg || ""; el.style.display = "block"; }
		},
		resetValidationMessage() {
			logs.swalStatic.push(["resetValidationMessage"]);
			const el = qInPopup("#swal2-validation-message");
			if (el) { el.textContent = ""; el.style.display = "none"; }
		},
		isVisible() { return !!currentPopup && currentPopup.isConnected; },
		getTimerLeft() { return 2500; },
		getPopup() { return currentPopup; },
		getContainer() { return window.__currentSwalContainer || document.body; },
		getTitle() { return qInPopup("#swal2-title"); },
		getHtmlContainer() { return qInPopup("#swal2-html-container"); },
		getContent() { return qInPopup("#swal2-content"); },
		getImage() { return qInPopup(".swal2-image"); },
		getIcon() { return qInPopup(".swal2-icon"); },
		getInput() { return qInPopup("#swal2-input"); },
		getConfirmButton() { return qInPopup(".swal2-confirm"); },
		getDenyButton() { return qInPopup(".swal2-deny"); },
		getCancelButton() { return qInPopup(".swal2-cancel"); },
		getActions() { return qInPopup(".swal2-actions"); },
		getFooter() { return qInPopup(".swal2-footer"); },
		getHeader() { return qInPopup(".swal2-header"); },
		clickConfirm() { logs.swalStatic.push(["clickConfirm"]); },
		clickDeny() { logs.swalStatic.push(["clickDeny"]); },
		clickCancel() { logs.swalStatic.push(["clickCancel"]); }
	};
	window.__swalQueue = [];

	// 浏览器 API 桩
	window.alert = (msg) => { logs.alerts.push(String(msg)); };
	window.confirm = (msg) => { logs.confirms.push(String(msg)); return window.__confirmResult !== undefined ? window.__confirmResult : true; };
	window.open = (url, target, features) => {
		logs.windowOpen.push([String(url), String(target), String(features)]);
		return { closed: false, close() {}, focus() {}, location: { href: String(url) } };
	};
	document.execCommand = (cmd) => { (logs.execCommand = logs.execCommand || []).push(cmd); return true; };
	let blobCounter = 0;
	if (!URL.createObjectURL) {
		URL.createObjectURL = () => "blob:mock-" + (++blobCounter);
	} else {
		URL.createObjectURL = () => "blob:mock-" + (++blobCounter);
	}
	URL.revokeObjectURL = (u) => { (logs.revokedUrls = logs.revokedUrls || []).push(String(u)); };
	window.HTMLAnchorElement.prototype.click = function() {
		logs.anchors.push({ href: this.getAttribute("href"), download: this.getAttribute("download"), rel: this.getAttribute("rel") });
	};
	window.navigator.clipboard = { writeText: async (text) => { logs.clipboard.push([String(text), "navigator"]); } };
	Object.defineProperty(window, "close", { configurable: true, writable: true, value: () => { logs.windowCloseCount = (logs.windowCloseCount || 0) + 1; } });

	window.matchMedia = window.matchMedia || function(query) {
		return { matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; } };
	};

	window.addEventListener("error", (e) => {
		if (e && e.message) logs.pageErrors.push("window.onerror: " + e.message);
	});
	window.addEventListener("unhandledrejection", (e) => {
		logs.pageErrors.push("unhandledrejection: " + String(e.reason && (e.reason.message || e.reason)));
	});

	// 控制台静音并记录（去除堆栈行号差异）
	const quietConsole = {};
	for (const m of ["log", "info", "warn", "error", "debug", "trace", "dir"]) {
		quietConsole[m] = (...args) => {
			if (m === "error" || m === "warn") {
				logs.consoleErrors.push(m + ": " + args.map(a => {
					if (typeof a === "string") return a.split("\\n堆栈")[0].slice(0, 300);
					return Object.prototype.toString.call(a);
				}).join(" "));
			}
		};
	}
	quietConsole.clear = () => {};
	window.console = quietConsole;
})();
`;
}

export async function createEnvironment({
	url = "https://pan.baidu.com/disk/main",
	storage = {},
	localStorageInit = {},
	pageHtml = "",
	seed = 0x5eed1234,
	fixedNow = 1735689600000,
	networkPlan = [],
	swalQueue = [],
	resources = {},
	beforeScript = null
} = {}) {
	const jsdomErrors = [];
	const virtualConsole = new VirtualConsole();
	virtualConsole.on("jsdomError", (err) => {
		const msg = String(err && err.message || err);
		if (msg.includes("Not implemented:")) jsdomErrors.push(msg);
		else jsdomErrors.push("jsdomError: " + msg);
	});
	virtualConsole.on("error", (msg) => { jsdomErrors.push("console.error: " + msg); });

	const dom = new JSDOM(`<!DOCTYPE html><html><head></head><body>${pageHtml}</body></html>`, {
		url,
		runScripts: "outside-only",
		pretendToBeVisual: true,
		virtualConsole,
		resources: undefined
	});
	const { window } = dom;
	window.unsafeWindow = window;

	// 加载真实 jQuery 与 md5（与 @require 完全一致）
	window.eval(jqueryCode);
	window.eval(md5Code);
	// 浏览器常见辅助对象
	window.eval(buildPrelude({ seed, fixedNow }));
	if (resources && Object.keys(resources).length) {
		Object.assign(window.__resources, resources);
	}
	window.__setGmInitial(storage);
	window.__setNetworkPlan(networkPlan);
	window.__swalQueue.push(...swalQueue);
	for (const [k, v] of Object.entries(localStorageInit)) {
		window.localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
	}

	const env = {
		dom,
		window,
		jsdomErrors,
		app: null,
		eval(code) {
			return window.eval(code);
		},
		serialize(value) {
			return window.__serialize(value);
		},
		async tick(ms = 0, steps = 4) {
			const stepMs = ms / steps;
			for (let i = 0; i < steps; i++) {
				window.__advanceVirtualClock(stepMs);
				window.__runDueTimers();
				await new Promise((resolve) => nodeSetTimeout(resolve, 0));
			}
			window.__runDueTimers();
			await new Promise((resolve) => nodeSetTimeout(resolve, 0));
		},
		async settle(promise, maxMs = 10000) {
			let done = false;
			let out = null;
			Promise.resolve(promise).then(
				(v) => { done = true; out = { status: "fulfilled", value: v }; },
				(e) => { done = true; out = { status: "rejected", error: e && e.message ? String(e.message) : String(e) }; }
			);
			let elapsed = 0;
			while (!done && elapsed < maxMs) {
				await this.tick(50, 1);
				elapsed += 50;
			}
			if (!done) return { status: "pending-timeout" };
			return out;
		},
		setSwalQueue(queue) {
			window.__swalQueue.length = 0;
			window.__swalQueue.push(...queue);
		},
		getGmStorageSnapshot() {
			return window.__serialize(Object.fromEntries(Array.from(window.__gmStorage.entries())));
		},
		getLocalStorageSnapshot() {
			const out = {};
			for (let i = 0; i < window.localStorage.length; i++) {
				const k = window.localStorage.key(i);
				out[k] = window.localStorage.getItem(k);
			}
			return out;
		},
		getLogs() {
			return JSON.parse(JSON.stringify(window.__testLogs));
		},
		getDocumentSnapshot() {
			// 去除脚本动态注入标签之外的原生空白差异，保留整体 DOM 结构
			return window.document.documentElement.outerHTML;
		},
		cleanup() {
			try {
				window.__clearAllTimers();
				dom.window.close();
			} catch {
				// 忽略清理阶段异常
			}
		}
	};

	if (beforeScript) await beforeScript(env);
	return env;
}

export async function runOriginal(opts = {}) {
	const env = await createEnvironment(opts);
	const code = getInstrumentedOriginalSource({ runInit: opts.autoInit !== false });
	try {
		env.window.eval(code);
	} catch (e) {
		env.scriptError = String(e && e.stack || e);
		env.scriptErrorMessage = String(e && e.message || e);
	}
	env.app = env.window.__testApp || (env.window.SL ? { temp: env.window.SL.temp, base: env.window.SL.base, main: null } : null);
	return env;
}

export async function runRefactored(opts = {}) {
	const env = await createEnvironment(opts);
	if (opts.useProductionBundle) {
		try { env.window.eval(getRefactoredProductionBundle()); }
		catch (e) { env.scriptError = String(e && e.stack || e); env.scriptErrorMessage = String(e && e.message || e); }
		const app = env.window.unsafeWindow.SL ? { temp: env.window.unsafeWindow.SL.temp, base: env.window.unsafeWindow.SL.base, main: null } : null;
		env.app = app;
		return env;
	}
	const code = await getRefactoredTestBundle();
	if (opts.autoInit === false) {
		env.window.__autoInit = false;
	}
	try {
		env.window.eval(code);
	} catch (e) {
		env.scriptError = String(e && e.stack || e);
		env.scriptErrorMessage = String(e && e.message || e);
	}
	env.app = env.window.__testApp || (env.window.SL ? { temp: env.window.SL.temp, base: env.window.SL.base, main: null } : null);
	return env;
}

export async function compareScenario(name, options, scenarioFn) {
	const orig = await runOriginal(options);
	let ref = null;
	try {
		await orig.tick(0, 2);
		const origResult = scenarioFn ? await scenarioFn(orig, "original") : null;
		await orig.tick(20, 4);

		ref = await runRefactored(options);
		await ref.tick(0, 2);
		const refResult = scenarioFn ? await scenarioFn(ref, "refactored") : null;
		await ref.tick(20, 4);

		const origSnapshot = {
			result: orig.serialize(origResult),
			logs: orig.getLogs(),
			gmStorage: orig.getGmStorageSnapshot(),
			localStorage: orig.getLocalStorageSnapshot(),
			docHtml: orig.getDocumentSnapshot(),
			jsdomNotImplementedNavCount: orig.jsdomErrors.filter(e => e.includes("Not implemented: navigation")).length,
			jsdomOtherErrors: orig.jsdomErrors.filter(e => !e.includes("Not implemented:"))
		};
		const refSnapshot = {
			result: ref.serialize(refResult),
			logs: ref.getLogs(),
			gmStorage: ref.getGmStorageSnapshot(),
			localStorage: ref.getLocalStorageSnapshot(),
			docHtml: ref.getDocumentSnapshot(),
			jsdomNotImplementedNavCount: ref.jsdomErrors.filter(e => e.includes("Not implemented: navigation")).length,
			jsdomOtherErrors: ref.jsdomErrors.filter(e => !e.includes("Not implemented:"))
		};
		// 附带标签名以便失败时定位
		return { name, orig: origSnapshot, ref: refSnapshot };
	} finally {
		orig.cleanup();
		if (ref) ref.cleanup();
	}
}
