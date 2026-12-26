import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import { JSDOM, VirtualConsole } from "jsdom";
import {
	ROOT,
	ORIGINAL_USERSCRIPT,
	getOriginalSource,
	getRefactoredProductionBundle
} from "./helpers/harness.mjs";

function extractMetadata(code) {
	const norm = code.replace(/\r\n/g, "\n");
	const start = norm.indexOf("// ==UserScript==");
	const end = norm.indexOf("// ==/UserScript==");
	assert.ok(start >= 0 && end > start, "必须包含合法的 UserScript 元数据头");
	return norm.slice(start, end + "// ==/UserScript==".length);
}

test("构建产物存在于原路径，元数据头与原脚本完全一致", () => {
	const prod = getRefactoredProductionBundle();
	assert.equal(extractMetadata(prod), extractMetadata(getOriginalSource()), "Tampermonkey 元数据（@require/@resource/@match/@grant/@connect/@run-at 等）不得改变");
	assert.ok(prod.startsWith("// ==UserScript=="), "首行必须为 ==UserScript==，确保 Tampermonkey 直接识别");
});

test("src/metadata.txt 与打包产物元数据一致", () => {
	const metaFile = fs.readFileSync(path.join(ROOT, "src/metadata.txt"), "utf8").trim();
	assert.equal(metaFile.replace(/\r\n/g, "\n"), extractMetadata(getRefactoredProductionBundle()));
});

test("构建产物为经典单文件脚本（无 ESM import/export、可编译、无 Node 依赖）", () => {
	const prod = getRefactoredProductionBundle();
	// vm.Script 以非模块脚本模式编译：若含 import/export、顶层 await 或顶层 return 会直接抛 SyntaxError
	assert.doesNotThrow(() => new vm.Script(prod, { filename: ORIGINAL_USERSCRIPT }));
	assert.ok(!/\brequire\s*\(\s*["'][^"']+["']\s*\)/.test(prod.replace(/"data:image[^"]+"/g, "")), "产物不应依赖 Node require");
	assert.ok(!prod.includes("module.exports"), "产物不应包含 CommonJS module.exports");
});

test("真实 SweetAlert2 + jQuery + md5 环境下可正常初始化、打开弹窗并防重复执行", async () => {
	const jquerySrc = fs.readFileSync(path.join(ROOT, "node_modules/jquery/dist/jquery.js"), "utf8");
	const swalSrc = fs.readFileSync(path.join(ROOT, "node_modules/sweetalert2/dist/sweetalert2.min.js"), "utf8");
	const md5Src = fs.readFileSync(path.join(ROOT, "node_modules/js-md5/build/md5.min.js"), "utf8");
	const swalCss = fs.readFileSync(path.join(ROOT, "node_modules/sweetalert2/dist/sweetalert2.min.css"), "utf8");
	const swalDarkCss = fs.readFileSync(path.join(ROOT, "node_modules/@sweetalert2/theme-dark/dark.min.css"), "utf8");

	const vc = new VirtualConsole();
	const unexpectedJsdomErrors = [];
	vc.on("jsdomError", (e) => {
		if (!String(e.message).includes("Not implemented")) unexpectedJsdomErrors.push(String(e.message));
	});

	const dom = new JSDOM("<!DOCTYPE html><html><head></head><body><div class='wp-s-agile-tool-bar__header'></div></body></html>", {
		url: "https://pan.baidu.com/disk/main",
		runScripts: "outside-only",
		pretendToBeVisual: true,
		virtualConsole: vc
	});
	const { window } = dom;
	try {
		window.unsafeWindow = window;
		window.eval(jquerySrc);
		window.eval(swalSrc);
		window.eval(md5Src);
		assert.equal(typeof window.Swal.fire, "function");
		assert.equal(typeof window.md5, "function");

		// matchMedia 桩（Swal 需要）
		window.matchMedia = window.matchMedia || ((q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));

		const gmStore = new Map(Object.entries({
			setting_init: { code: "865746", license: "AGPL3", version: "1.1.4" },
			setting_config_version: "1",
			setting_ui_theme: { color: "#574AB8", custom: { $baidu: true } },
			setting_idm_rpc: "1",
			setting_aria2_rpc: [{ domain: "http://localhost", port: "16800", path: "/jsonrpc", token: "", dir: "", default: true }],
			setting_bitcomet_rpc: [{ domain: "http://localhost", port: "8080", path: "/panel/task_add_httpftp_result", default: true }],
			setting_abdm_rpc: [{ domain: "http://localhost", port: "15151", key: "", dir: "", default: true }],
			setting_curl_terminal: "wc"
		}));
		let menuCount = 0;
		window.GM_info = { script: { author: "Hmjz100、油小猴", name: "LinkSwift", version: "1.1.4", icon: "" }, scriptHandler: "Tampermonkey", version: "5.3.3" };
		window.GM_getValue = (k, d) => gmStore.has(k) ? gmStore.get(k) : d;
		window.GM_setValue = (k, v) => gmStore.set(k, v);
		window.GM_deleteValue = (k) => gmStore.delete(k);
		window.GM_getResourceText = (name) => name === "SwalLigt" ? swalCss : swalDarkCss;
		window.GM_registerMenuCommand = () => { menuCount++; };
		window.GM_setClipboard = () => {};
		window.GM_openInTab = () => ({ close() {} });
		window.GM_xmlhttpRequest = (opts) => {
			setTimeout(() => opts.onload && opts.onload({ status: 200, responseText: "{}", responseHeaders: "" }), 0);
			return { abort() {} };
		};
		window.GM = { setClipboard: async () => {} };

		const prod = getRefactoredProductionBundle();
		window.eval(prod);

		// 给 DOM 变更与 Promise 链留出执行时间
		await new Promise((r) => setTimeout(r, 60));
		await window.Swal.close();
		await new Promise((r) => setTimeout(r, 50));

		assert.ok(window.SL && window.SL.base && window.SL.temp, "main.init 执行后应通过 unsafeWindow.SL 暴露运行时");
		assert.equal(typeof window.SL.base.get, "function");
		assert.equal(typeof window.SL.base.download, "function");
		assert.equal(typeof window.md5, "function");
		assert.equal(window.md5("linkswift"), crypto.createHash("md5").update("linkswift").digest("hex"), "js-md5 与原算法一致");
		assert.equal(window.md5("abc"), "900150983cd24fb0d6963f7d28e17f72", "js-md5 正常工作");
		assert.equal(gmStore.get("setting_init").code, "865746", "已点亮设置保留");
		assert.equal(menuCount, 4, "首次初始化应注册 4 个菜单");

		// 样式注入检查（addStyle 用随机挂载类名作为属性名标记样式 ID）
		const hasMainStyle = Array.from(window.document.querySelectorAll("style")).some((s) =>
			Array.from(s.attributes).some((a) => a.value.endsWith("-main-style")) && s.textContent.includes("--pl-c")
		);
		assert.ok(hasMainStyle, "应注入主样式表");

		// 打开真实主对话框
		const openPromise = window.SL.base.showMainDialog("测试标题", "<p id='inner-test'>正文内容</p>", "页脚");
		await new Promise((r) => setTimeout(r, 50));
		const isDialogShown = () => !!window.document.querySelector(".swal2-popup.swal2-show");
		assert.ok(isDialogShown(), "SweetAlert2 弹窗应真实渲染并带有 swal2-show");
		assert.equal(window.document.querySelector(".swal2-title")?.textContent, "测试标题");
		assert.ok(window.document.getElementById("inner-test"), "弹窗正文已渲染");
		await window.Swal.close();
		await openPromise;

		// 打开更新日志（含 216KB base64 横幅与完整更新日志 HTML）
		const updatePromise = window.SL.base.showUpdate();
		await new Promise((r) => setTimeout(r, 50));
		assert.ok(isDialogShown());
		assert.equal(window.document.querySelector(".swal2-title")?.textContent, "更新日志");
		assert.ok((window.document.querySelector(".swal2-banner") || window.document.querySelector(".swal2-image"))?.getAttribute("src").startsWith("data:image/jpeg;base64,"), "更新横幅 base64 图片完整渲染");
		await window.Swal.close();
		await updatePromise;

		// 重复执行同一脚本，防重复注入守卫应阻止第二次初始化
		window.eval(prod);
		assert.equal(menuCount, 4, "重复注入时不应重复注册菜单");
		assert.deepEqual(unexpectedJsdomErrors, [], "不应出现意外 jsdom 错误");
	} finally {
		window.Swal.close();
		dom.window.close();
	}
});

test("Tampermonkey 函数包装执行模拟（仅 jQuery 全局、无 $ 全局；传入 unsafeWindow 与 GM_* 形参）", async () => {
	const { JSDOM: DomCtor } = await import("jsdom");
	const jquerySrc = fs.readFileSync(path.join(ROOT, "node_modules/jquery/dist/jquery.js"), "utf8");
	const swalSrc = fs.readFileSync(path.join(ROOT, "node_modules/sweetalert2/dist/sweetalert2.min.js"), "utf8");
	const md5Src = fs.readFileSync(path.join(ROOT, "node_modules/js-md5/build/md5.min.js"), "utf8");
	const swalCss = fs.readFileSync(path.join(ROOT, "node_modules/sweetalert2/dist/sweetalert2.min.css"), "utf8");
	const swalDarkCss = fs.readFileSync(path.join(ROOT, "node_modules/@sweetalert2/theme-dark/dark.min.css"), "utf8");

	const dom = new DomCtor("<!DOCTYPE html><html><head></head><body><div class='btn-operate'><div class='btn-main'></div></div></body></html>", {
		url: "https://pan.quark.cn/list",
		runScripts: "outside-only",
		pretendToBeVisual: true
	});
	const w = dom.window;
	try {
		w.eval(jquerySrc);
		w.eval(swalSrc);
		w.eval(md5Src);
		// 删除 $ 全局，仅保留 jQuery（检验 jquery.js 兼容分支）
		w.eval("delete window.$");
		assert.equal(w.$, undefined);
		assert.equal(typeof w.jQuery, "function");

		w.matchMedia = w.matchMedia || ((q) => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
		const store = new Map([
			["setting_init", { code: "865746", license: "AGPL3", version: "1.1.4" }],
			["setting_ui_theme", { color: "#574AB8", custom: {} }]
		]);
		let menus = 0;
		w.GM_info = { script: { author: "Hmjz100、油小猴", name: "LinkSwift", version: "1.1.4", icon: "" }, scriptHandler: "Tampermonkey", version: "5.3.3" };
		w.GM_getValue = (k, d) => store.has(k) ? store.get(k) : d;
		w.GM_setValue = (k, v) => store.set(k, v);
		w.GM_deleteValue = (k) => store.delete(k);
		w.GM_getResourceText = (n) => n === "SwalLigt" ? swalCss : swalDarkCss;
		w.GM_registerMenuCommand = () => { menus++; };
		w.GM_setClipboard = () => {};
		w.GM_openInTab = () => ({ close() {} });
		w.GM_xmlhttpRequest = (opts) => { setTimeout(() => opts.onload && opts.onload({ status: 200, responseText: "{}", responseHeaders: "" }), 0); return { abort() {} }; };
		w.GM = { setClipboard: async () => {} };

		const prod = getRefactoredProductionBundle();
		// Tampermonkey 以包装函数注入 sandbox 参数执行脚本
		const wrapper = new w.Function(
			"unsafeWindow", "GM_info", "GM_getValue", "GM_setValue", "GM_deleteValue", "GM_getResourceText",
			"GM_registerMenuCommand", "GM_setClipboard", "GM_openInTab", "GM_xmlhttpRequest", "GM", "window", "document",
			`\n${prod}\n//# sourceURL=LinkSwift.user.js`
		);
		wrapper(
			w, w.GM_info, w.GM_getValue, w.GM_setValue, w.GM_deleteValue, w.GM_getResourceText,
			w.GM_registerMenuCommand, w.GM_setClipboard, w.GM_openInTab, w.GM_xmlhttpRequest, w.GM, w, w.document
		);
		await new Promise((r) => setTimeout(r, 60));
		await w.Swal.close();
		assert.equal(menus, 4, "包装函数执行后正常注册 4 个菜单");
		assert.ok(w.SL && w.SL.base, "unsafeWindow.SL 正常运行时对象存在");
		assert.ok(w.document.querySelector(".pl-button"), "夸克工具栏成功注入下载助手按钮");
	} finally {
		w.Swal.close();
		dom.window.close();
	}
});

test("npm run build 可重复执行并产出一致文件", () => {
	const before = getRefactoredProductionBundle();
	execFileSync("npm", ["run", "build"], { cwd: ROOT, stdio: "pipe" });
	const after = fs.readFileSync(path.join(ROOT, ORIGINAL_USERSCRIPT), "utf8");
	assert.equal(after, before, "构建结果应具有确定性（幂等）");
});
