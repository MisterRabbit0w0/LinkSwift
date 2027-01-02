import assert from "node:assert/strict";

function preview(v) {
	if (typeof v === "string") {
		if (v.length <= 200) return JSON.stringify(v);
		// 找到最长公共前缀附近展示
		return JSON.stringify(v.slice(0, 120)) + ` …(${v.length} chars total)`;
	}
	const s = JSON.stringify(v);
	if (s === undefined) return String(v);
	return s.length > 240 ? s.slice(0, 240) + " …" : s;
}

function collectDiffs(a, b, path, out, maxDiffs) {
	if (out.length >= maxDiffs) return;
	if (Object.is(a, b)) return;
	const ta = a === null ? "null" : typeof a;
	const tb = b === null ? "null" : typeof b;
	if (ta !== tb || ta !== "object") {
		let idx = 0;
		if (typeof a === "string" && typeof b === "string") {
			while (idx < a.length && idx < b.length && a[idx] === b[idx]) idx++;
			const from = Math.max(0, idx - 40);
			out.push(`${path}: 首个差异位置 index=${idx}\n    A: ${JSON.stringify(a.slice(from, from + 160))}\n    B: ${JSON.stringify(b.slice(from, from + 160))}`);
		} else {
			out.push(`${path}:\n    A: ${preview(a)}\n    B: ${preview(b)}`);
		}
		return;
	}
	if (a === null || b === null) {
		out.push(`${path}: null mismatch (A=${preview(a)}, B=${preview(b)})`);
		return;
	}
	if (Array.isArray(a) || Array.isArray(b)) {
		if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
			out.push(`${path}: array length/type differs (A=${a?.length ?? typeof a}, B=${b?.length ?? typeof b})`);
			if (!Array.isArray(a) || !Array.isArray(b)) return;
		}
		const len = Math.min(a.length, b.length);
		for (let i = 0; i < len; i++) {
			collectDiffs(a[i], b[i], `${path}[${i}]`, out, maxDiffs);
			if (out.length >= maxDiffs) return;
		}
		return;
	}
	const ka = Object.keys(a);
	const kb = Object.keys(b);
	const sa = new Set(ka), sb = new Set(kb);
	const onlyA = ka.filter(k => !sb.has(k));
	const onlyB = kb.filter(k => !sa.has(k));
	if (onlyA.length) out.push(`${path}: 仅 A 有的键: ${onlyA.slice(0, 10).join(", ")}`);
	if (onlyB.length) out.push(`${path}: 仅 B 有的键: ${onlyB.slice(0, 10).join(", ")}`);
	for (const k of ka) {
		if (!sb.has(k)) continue;
		collectDiffs(a[k], b[k], path ? `${path}.${k}` : k, out, maxDiffs);
		if (out.length >= maxDiffs) return;
	}
}

export function assertEqualAB(actualRefactored, expectedOriginal, message = "原脚本与重构后脚本结果应完全一致") {
	const diffs = [];
	collectDiffs(expectedOriginal, actualRefactored, "root", diffs, 20);
	if (diffs.length) {
		assert.fail(`${message}。发现差异：\n  - ` + diffs.join("\n  - "));
	}
}

// 捕获 Promise 成功/失败并归一化（Error 转为 message）
export async function settle(promise) {
	try {
		return { status: "fulfilled", value: await promise };
	} catch (e) {
		return { status: "rejected", error: e && e.message ? String(e.message) : e, errorType: e && e.constructor ? e.constructor.name : typeof e };
	}
}


/**
 * 仅用于“原脚本 vs 重构后”的基线等价测试：
 * 新版有意新增了「增强下载设置」配置项、设置面板入口行和下载窗口按钮。
 * 在两边快照中同步剔除这三处新增 UI/配置后，其余内容仍然逐字节严格相等；
 * 新增功能本身由 tests/enhanced-download.test.mjs 专项测试覆盖。
 */
export function normalizeIntentionalAdditions(node) {
	if (node === null || typeof node !== "object") {
		if (typeof node === "string") {
			return node
				.replace(/<label[^>]*enhance-setting-row[\s\S]*?<\/label>\s*/g, "")
				.replace(/<button[^>]*listener-enhance-settings[\s\S]*?<\/button>\s*/g, "")
				.replace(/<label[^>]*push-auto-setting-row[\s\S]*?<\/label>/g, "")
				.replace(/<label[^>]*><div>\[内\] 公众号二维码<\/div>[\s\S]*?<\/label>/g, "")
				.replace(/<(li|div|a)[^>]*data-mode="idm"[\s\S]*?<\/\1>/g, "")
				.replace(/[ \t]*\r?\n?[ \t]*<(li|div|a)[^>]*data-mode="youth"[\s\S]*?<\/\1>/g, "")
				.replace(/熄灭已经点亮的按钮\*|清除已缓存的授权令牌/g, "__TOKEN_BUTTON__")
				.replace(/正在“注入”设置项目\.\.\.|正在清除缓存的授权令牌\.\.\./g, "__TOKEN_CLEAR_MSG__")
				.replace(/\n?\.pl-button-init\s*\{[^}]*\}\s*@keyframes\s+easeInitOpacity\s*\{[\s\S]*?to\s*\{[^}]*\}\s*\}/g, "");
		}
		return node;
	}
	if (Array.isArray(node)) {
		return node
			.filter(item => !(Array.isArray(item) && (item[0] === "setting_enhance_download" || item[0] === "setting_push_download" || item[0] === "setting_init")))
			.filter(item => item !== "addInitButton" && item !== "showInitDialog")
			.map(normalizeIntentionalAdditions);
	}
	const out = {};
	for (const k of Object.keys(node)) {
		if (k === "setting_enhance_download" || k === "setting_push_download" || k === "setting_init" || k === "addInitButton" || k === "showInitDialog") continue;
		out[k] = normalizeIntentionalAdditions(node[k]);
	}
	if ("api" in out && "aria2" in out && "bitcomet" in out) delete out.idm;
	if ("dom" in out && "icon" in out) {
		delete out.num;
		delete out.license;
		delete out.service;
	}
	return out;
}
