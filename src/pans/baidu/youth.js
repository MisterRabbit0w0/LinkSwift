/**
 * 百度网盘青春版不限速通道
 *
 * 原理：普通百度网盘对非会员的直链下载会限速；青春版是官方「无差别速率」产品，
 * 同账号可把普通网盘文件导入青春版（终身 3 次、独立 10GB 空间），再从青春版取直链下载。
 * 这里自动完成：检查导入次数/容量 → 创建导入任务 → 轮询完成 → 查询青春版文件 →
 * 调 locatedownload 签名接口换取青春版直链 → 复用 LinkSwift 的下载窗口。
 *
 * 接口参考 2026-12 青春版网页端（home.558a9085.js）与 Alist baidu_youth 驱动。
 */

import { base } from "../../core/base/index.js";
import { config } from "../../core/config.js";
import { $doc, temp } from "../../core/state.js";
import { download } from "../../download/index.js";

const YOUTH_BASE = "https://pan.baidu.com";
const YOUTH_REFERER = `${YOUTH_BASE}/youth/pan/main#/index?category=all`;
const YOUTH_PAGE_SIZE = 1000;
const YOUTH_MAX_PAGES = 20;
const YOUTH_MAX_BYTES = 10 * 1024 * 1024 * 1024;
const YOUTH_POLL_INTERVAL = 2000;
const YOUTH_IMPORT_TIMEOUT = 10 * 60 * 1000;
const YOUTH_COMMON_QUERY = Object.freeze({ app_id: "250528", clienttype: "0", web: "1" });

let dpLogCounter = 0;

function withQuery(url, params = {}) {
	const target = new URL(url);
	for (const [key, value] of Object.entries(params)) {
		if (value === undefined || value === null) continue;
		target.searchParams.set(key, String(value));
	}
	if (params.app_id && !target.searchParams.has("dp-logid")) {
		target.searchParams.set("dp-logid", `${Date.now()}${String(++dpLogCounter).padStart(3, "0")}`);
	}
	return target.href;
}

function youthHeaders(extra = {}) {
	return {
		"Accept": "application/json, text/plain, */*",
		"Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
		"Cache-Control": "no-cache",
		"Origin": YOUTH_BASE,
		"Pragma": "no-cache",
		"Referer": YOUTH_REFERER,
		"X-Requested-With": "XMLHttpRequest",
		...extra
	};
}

function getName(item) {
	return item?.server_filename || item?.filename || item?.name || String(item?.path || "").split("/").pop() || "";
}

function isDir(item) {
	return item?.isdir === 1 || item?.isdir === true || String(item?.isdir) === "1";
}

function getSize(item) {
	const value = Number(item?.size);
	return Number.isFinite(value) && value > 0 ? value : 0;
}

function getMtime(item) {
	const value = Number(item?.server_mtime || item?.local_mtime || item?.local_ctime || item?.mtime || item?.ctime || 0);
	return Number.isFinite(value) ? value : 0;
}

function joinPath(parent, name) {
	const root = String(parent || "").replace(/\/+$/, "");
	if (!name) return root || "/";
	return `${root}/${name}`;
}

function getPath(item, parent = "/") {
	if (item?.path) return String(item.path);
	return joinPath(parent, getName(item));
}

function errorMessage(res) {
	return res?.show_msg || res?.errmsg || res?.message || res?.msg || res?.error || "";
}

function assertErrno(res, label) {
	if (!res || (res.errno !== undefined && Number(res.errno) !== 0)) {
		let detail = errorMessage(res);
		if (res?.errno !== undefined) detail = detail ? `${res.errno} - ${detail}` : String(res.errno);
		throw new Error(`提示：<br/>${label}失败${detail ? "：" + detail : ""}${Number(res?.errno) === -6 || Number(res?.errno) === 9019 ? "（请确认已登录百度网盘）" : ""}~`);
	}
	return res;
}

/**
 * 纯 JS SHA-1（青春版 locatedownload 的 rand 需要 SHA-1）
 */
function sha1Hex(input) {
	const text = unescape(encodeURIComponent(String(input)));
	const bytes = new Uint8Array(text.length + 1);
	for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0xff;
	bytes[text.length] = 0x80;
	const totalLength = bytes.length + 8;
	const paddedLength = Math.ceil(totalLength / 64) * 64;
	const padded = new Uint8Array(paddedLength);
	padded.set(bytes);
	const bitLength = text.length * 8;
	const view = new DataView(padded.buffer);
	view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000), false);
	view.setUint32(paddedLength - 4, bitLength >>> 0, false);

	let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
	const w = new Uint32Array(80);
	for (let offset = 0; offset < paddedLength; offset += 64) {
		for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
		for (let i = 16; i < 80; i++) {
			const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
			w[i] = ((x << 1) | (x >>> 31)) >>> 0;
		}
		let a = h0, b = h1, c = h2, d = h3, e = h4;
		for (let i = 0; i < 80; i++) {
			let f, k;
			if (i < 20) { f = (b & c) | ((~b) & d); k = 0x5a827999; }
			else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
			else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }
			else { f = b ^ c ^ d; k = 0xca62c1d6; }
			const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
			e = d; d = c; c = ((b << 30) | (b >>> 2)) >>> 0; b = a; a = t;
		}
		h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
	}
	return [h0, h1, h2, h3, h4].map(v => v.toString(16).padStart(8, "0")).join("");
}

function setLoading(title, html) {
	const popup = $doc.find(".loading-popup");
	if (!popup.length) return;
	popup.find(".loading-title").html(title);
	popup.find(".swal2-html-container").html(html);
}

async function getImportTimes() {
	const url = withQuery(`${YOUTH_BASE}/youth/import/usercheck`, YOUTH_COMMON_QUERY);
	const res = assertErrno(await base.get(url, youthHeaders(), "json", false), "读取青春版导入次数");
	const data = res.list || res.data || res;
	const total = Number(data?.mcount_total);
	const used = Number(data?.mcount_used);
	if (!Number.isFinite(total) || !Number.isFinite(used)) {
		throw new Error("提示：<br/>无法读取青春版导入次数，请确认已登录百度网盘后刷新重试~");
	}
	return { total, used, remain: Math.max(0, total - used) };
}

async function getYouthQuota() {
	try {
		const url = withQuery(`${YOUTH_BASE}/youth/api/quota`, YOUTH_COMMON_QUERY);
		const res = await base.get(url, youthHeaders(), "json", false);
		if (!res || Number(res.errno) !== 0) return null;
		const used = Number(res.used);
		const total = Number(res.total);
		if (!Number.isFinite(used) || !Number.isFinite(total)) return null;
		return { used, total, remain: Math.max(0, total - used) };
	} catch {
		return null;
	}
}

async function fetchYouthSk() {
	try {
		const url = withQuery(`${YOUTH_BASE}/youth/api/report/user`, {
			...YOUTH_COMMON_QUERY,
			action: "sapi_auth",
			timestamp: String(Date.now())
		});
		const res = await base.get(url, youthHeaders(), "json", false);
		return res?.uinfo || res?.data?.uinfo || "";
	} catch {
		return "";
	}
}

async function getYouthSession() {
	let uk = 0;
	let sk = "";
	try {
		const url = withQuery(`${YOUTH_BASE}/youth/api/user/getinfo`, { ...YOUTH_COMMON_QUERY, need_selfinfo: "1" });
		const res = await base.get(url, youthHeaders(), "json", false);
		const record = res?.records?.[0] || res?.userInfo || res?.data?.records?.[0] || {};
		uk = Number(record.uk) || 0;
		sk = record.sk || "";
	} catch { /* 继续尝试其他会话接口 */ }
	if (!uk || !sk) {
		try {
			const url = withQuery(`${YOUTH_BASE}/api/gettemplatevariable`, {
				...YOUTH_COMMON_QUERY,
				fields: '["bdstoken","uk","sk"]'
			});
			const res = await base.get(url, youthHeaders(), "json", false);
			const result = res?.result || {};
			uk = uk || Number(result.uk) || 0;
			sk = sk || result.sk || "";
		} catch { /* 继续尝试 report/user */ }
	}
	if (uk && !sk) sk = await fetchYouthSk();
	if (!uk || !sk) {
		throw new Error("提示：<br/>无法获取青春版会话信息，请确认已登录百度网盘后刷新页面重试~");
	}
	return { uk, sk };
}

async function listYouthDir(dir = "/") {
	const all = [];
	for (let page = 1; page <= YOUTH_MAX_PAGES; page++) {
		const url = withQuery(`${YOUTH_BASE}/youth/api/list`, {
			...YOUTH_COMMON_QUERY,
			dir,
			order: "time",
			desc: "1",
			num: String(YOUTH_PAGE_SIZE),
			page: String(page),
			dlink: "1"
		});
		const res = assertErrno(await base.get(url, youthHeaders(), "json", false), "读取青春版文件列表");
		const list = Array.isArray(res.list) ? res.list : [];
		all.push(...list);
		if (list.length < YOUTH_PAGE_SIZE) break;
	}
	return all;
}

async function collectYouthFiles(dir = "/") {
	const list = await listYouthDir(dir);
	const files = [];
	for (const item of list) {
		if (isDir(item)) {
			const childPath = getPath(item, dir);
			files.push(...await collectYouthFiles(childPath));
		} else {
			files.push({ ...item, path: getPath(item, dir) });
		}
	}
	return files;
}

function pickLatest(items) {
	return items.slice().sort((a, b) => getMtime(b) - getMtime(a))[0];
}

async function resolveYouthFiles(selected) {
	const rootList = await listYouthDir("/");
	const result = [];
	for (const src of selected) {
		const name = getName(src);
		if (!name) continue;
		if (isDir(src)) {
			const candidates = rootList.filter(item => isDir(item) && getName(item) === name);
			const dir = pickLatest(candidates);
			if (!dir) throw new Error(`提示：<br/>青春版中未找到导入后的文件夹「${name}」，请稍后重试~`);
			const files = await collectYouthFiles(getPath(dir, "/"));
			if (!files.length) throw new Error(`提示：<br/>导入后的青春版文件夹「${name}」为空~`);
			result.push(...files);
			continue;
		}
		let candidates = rootList.filter(item => !isDir(item) && getName(item) === name);
		const size = getSize(src);
		if (size > 0) {
			const sized = candidates.filter(item => Math.abs(getSize(item) - size) <= 1);
			if (sized.length) candidates = sized;
		}
		const file = pickLatest(candidates);
		if (!file) throw new Error(`提示：<br/>青春版中未找到导入后的文件「${name}」，请稍后重试~`);
		result.push({ ...file, path: getPath(file, "/") });
	}
	const seen = new Set();
	return result.filter(file => {
		const key = file.path || file.fs_id;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

async function createYouthImportTask(selected) {
	const filelist = selected.map(item => {
		const name = getName(item);
		return { path: item?.path ? String(item.path) : joinPath("/", name) };
	}).filter(item => item.path && item.path !== "/");
	if (!filelist.length) throw new Error("提示：<br/>所选文件缺少路径信息，请刷新网盘页面后重试~");

	const url = withQuery(`${YOUTH_BASE}/youth/import/create`, YOUTH_COMMON_QUERY);
	const body = new URLSearchParams({ filelist: JSON.stringify(filelist) }).toString();
	const res = assertErrno(await base.post(
		url,
		body,
		youthHeaders({ "Content-Type": "application/x-www-form-urlencoded" }),
		"json",
		false
	), "创建青春版导入任务");
	const taskid = res?.data?.taskid || res?.taskid;
	if (!taskid) throw new Error("提示：<br/>创建青春版导入任务成功，但未返回 taskid~");
	return taskid;
}

async function waitYouthImportTask(taskid) {
	const startedAt = Date.now();
	while (true) {
		const url = withQuery(`${YOUTH_BASE}/youth/import/query`, { ...YOUTH_COMMON_QUERY, taskid: String(taskid) });
		const res = assertErrno(await base.get(url, youthHeaders(), "json", false), "查询青春版导入进度");
		const status = String(res.status || "").toLowerCase();
		if (status === "success") {
			const failed = (Array.isArray(res?.data?.filelist) ? res.data.filelist : [])
				.filter(file => file && file.error_code)
				.map(file => getName(file) || file.path)
				.filter(Boolean);
			if (failed.length) throw new Error(`提示：<br/>青春版导入失败：${failed.join("、")}~`);
			return res;
		}
		if (["fail", "failed", "error"].includes(status)) throw new Error("提示：<br/>青春版导入任务失败，请重新尝试~");
		if (Date.now() - startedAt > YOUTH_IMPORT_TIMEOUT) throw new Error("提示：<br/>青春版导入超时，请稍后到青春版页面查看~");
		const progress = Number(res.progress);
		if (Number.isFinite(progress) && progress > 0) {
			setLoading("青春版导入中", `<div>正在导入青春版... ${Math.min(100, Math.round(progress))}%</div><div>导入期间请勿关闭页面</div>`);
		}
		await base.sleep(YOUTH_POLL_INTERVAL);
	}
}

function normalizeYouthUrl(rawUrl) {
	let url = String(rawUrl || "");
	if (!url) return "";
	if (!/^https?:\/\//i.test(url)) url = YOUTH_BASE + (url.startsWith("/") ? url : `/${url}`);
	if (!url.includes("response-cache-control=")) url += `${url.includes("?") ? "&" : "?"}response-cache-control=private`;
	return url;
}

async function requestYouthLocatedownload(file, session) {
	const filePath = file?.path || "";
	const fileId = String(file?.fs_id || file?.fsId || "");
	const fileMd5 = String(file?.md5 || "");
	if (!filePath || !fileId || !fileMd5) return { url: "", errno: undefined };
	const now = Date.now();
	const rand = sha1Hex(`${session.uk}${session.sk}${now}0`);
	const sign = md5(`${fileMd5}_${session.uk}_${fileId}_${now}`);
	const dpLogId = `${now}${String(++dpLogCounter).padStart(3, "0")}`;
	const url = withQuery(`${YOUTH_BASE}/youth/api/locatedownload`, {
		...YOUTH_COMMON_QUERY,
		devuid: "0",
		"dp-logid": dpLogId,
		path: filePath,
		rand,
		sign,
		time: String(now)
	});
	const res = await base.get(url, youthHeaders(), "json", false);
	if (res && Number(res.errno) === 0 && res.url) return { url: normalizeYouthUrl(res.url), errno: 0 };
	return { url: "", errno: res?.errno, message: errorMessage(res) };
}

async function getYouthDlink(file, session) {
	let current = session;
	let result = await requestYouthLocatedownload(file, current);
	if (!result.url && Number(result.errno) === -30006) {
		const sk = await fetchYouthSk();
		if (sk) {
			current = { ...current, sk };
			result = await requestYouthLocatedownload(file, current);
		}
	}
	if (result.url) return result.url;
	if (file?.dlink && /^https?:\/\//i.test(String(file.dlink))) return normalizeYouthUrl(file.dlink);
	let detail = result.message || "";
	if (result.errno !== undefined) detail = detail ? `${result.errno} - ${detail}` : String(result.errno);
	throw new Error(`提示：<br/>获取青春版直链失败${detail ? "：" + detail : ""}~`);
}

function buildYouthDownloadConfig() {
	return {
		get: {
			dir: value => isDir(value),
			name: value => getName(value),
			size: value => Number(value?.size) || 0,
			link: value => {
				if (!value?.dlink) return value?.dlinkMessage || "获取青春版直链失败";
				return value.dlink;
			}
		},
		headers: {
			"User-Agent": navigator.userAgent,
			"Referer": "https://pan.baidu.com/"
		},
		convert: {},
		dom: {
			tooltip: { enhance: config.$baidu.dom.enhance },
			download: {
				error: (error) => {
					if (!error?.status) return ` 若是下载一段时间后中断，可能是服务器返回文件长度不匹配，请重试；若是直接中断，请检查您的网络、脚本管理器扩展或浏览器~`;
					if (error?.status == 403) return ` 服务器说：链接已过期，关闭窗口重新获取试试吧~`;
					if (error?.status == 204 || error?.statusText === "IDM") return ` 服务说：链接已被 IDM 捕获~`;
				}
			}
		}
	};
}

/**
 * 一键导入青春版并获取青春版不限速直链（由 $baidu.getLink 在 temp.mode === "youth" 时调用）
 * @param {Object} adapter $baidu 适配器（用于读取已勾选文件）
 */
export async function getYouthLink(adapter) {
	setLoading("青春版不限速", "<div>正在检查青春版导入次数与剩余容量~</div>");
	const rawSelected = await adapter.getSelectedList();
	const selected = (Array.isArray(rawSelected) ? rawSelected : []).filter(Boolean);
	if (!selected.length) throw new Error("提示：<br/>请先勾选要导入青春版的文件哦~");

	const [times, quota] = await Promise.all([getImportTimes(), getYouthQuota()]);
	if (times.remain <= 0) throw new Error(`提示：<br/>青春版导入次数已用尽（终身 ${times.total} 次）~<br/>可改用“增强下载”的破壁多连接模式，或保存到本地后上传青春版~`);

	const selectedBytes = selected.reduce((sum, item) => sum + (isDir(item) ? 0 : getSize(item)), 0);
	const remainBytes = quota ? quota.remain : YOUTH_MAX_BYTES;
	if (selectedBytes > remainBytes) {
		throw new Error(`提示：<br/>所选文件大小（${base.sizeFormat(selectedBytes)}）超过青春版剩余容量（${base.sizeFormat(remainBytes)}）~<br/>请删减文件或到青春版页面清理空间后重试~`);
	}

	setLoading("青春版导入中", `<div>正在导入 ${selected.length} 个项目到青春版...</div><div>本次消耗 1 次导入机会，当前剩余 ${times.remain} 次</div>`);
	const taskid = await createYouthImportTask(selected);
	await waitYouthImportTask(taskid);

	setLoading("青春版直链获取中", "<div>导入完成，正在青春版中定位文件~</div>");
	let youthFiles = null;
	let lastError = null;
	for (let attempt = 0; attempt < 5 && !youthFiles; attempt++) {
		try {
			youthFiles = await resolveYouthFiles(selected);
		} catch (e) {
			lastError = e;
			if (attempt < 4) await base.sleep(1000);
		}
	}
	if (!youthFiles) throw lastError || new Error("提示：<br/>青春版中未找到导入后的文件，请稍后重试~");

	const session = await getYouthSession();
	let done = 0;
	for (const file of youthFiles) {
		setLoading("青春版直链获取中", `<div>正在获取青春版不限速直链... ${++done} / ${youthFiles.length}</div>`);
		try {
			file.dlink = await getYouthDlink(file, session);
		} catch (e) {
			file.dlink = "";
			file.dlinkMessage = e instanceof Error ? e.message : String(e || "获取青春版直链失败");
		}
	}

	temp.files = [youthFiles, buildYouthDownloadConfig()];
	temp.mode = "api";
	base.showMainDialog(config.base.dom.method.api.title, download.generateDOM(), config.base.dom.method.api.footer);
}
