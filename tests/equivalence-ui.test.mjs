import test from "node:test";
import { runOriginal, runRefactored } from "./helpers/harness.mjs";
import { assertEqualAB, normalizeIntentionalAdditions } from "./helpers/compare.mjs";

async function compareUiScenario(name, options, scenarioFn) {
	const capture = (env, result) => ({
		result: env.serialize(result),
		logs: env.getLogs(),
		gm: env.getGmStorageSnapshot(),
		ls: env.getLocalStorageSnapshot(),
		dom: env.getDocumentSnapshot(),
		navCount: env.jsdomErrors.filter(e => e.includes("Not implemented: navigation")).length,
		cssParseErrors: env.jsdomErrors.filter(e => e.includes("Could not parse CSS stylesheet")).length,
		otherJsdomErrors: env.jsdomErrors.filter(e => !e.includes("Not implemented:") && !e.includes("Could not parse CSS stylesheet"))
	});

	const orig = await runOriginal(options);
	let ref = null;
	try {
		await orig.tick(5, 3);
		let origResult;
		try { origResult = scenarioFn ? await scenarioFn(orig) : null; } catch (e) { origResult = { __threw: String(e && e.message || e) }; }
		await orig.tick(30, 5);
		const origSnap = capture(orig, origResult);

		ref = await runRefactored(options);
		await ref.tick(5, 3);
		let refResult;
		try { refResult = scenarioFn ? await scenarioFn(ref) : null; } catch (e) { refResult = { __threw: String(e && e.message || e) }; }
		await ref.tick(30, 5);
		const refSnap = capture(ref, refResult);

		assertEqualAB(normalizeIntentionalAdditions(refSnap), normalizeIntentionalAdditions(origSnap), name);
	} finally {
		orig.cleanup();
		if (ref) ref.cleanup();
	}
}

function makeTarget(env, attrs = {}) {
	const $ = env.window.jQuery;
	const $el = $("<div></div>");
	for (const [k, v] of Object.entries(attrs)) $el.attr(k, v);
	return $el;
}

test("全部设置/美化/调试/更新/主对话框与消息提示参数完全一致", async () => {
	await compareUiScenario("所有弹窗静态参数一致性", { autoInit: false, url: "https://pan.quark.cn/list" }, async (env) => {
		const { base, message } = env.app;
		const w = env.window;
		base.initDefaultConfig();
		w.jQuery(w.document.body).append(env.app.temp.mount);
		base.createTip();
		base.createLoading();

		const target = makeTarget(env, { "data-back-to-downloads": "true" });
		const popups = [];
		const openAndRunDidOpen = async (fn) => {
			const before = w.__swalRaw.length;
			await fn();
			const raw = w.__swalRaw.slice(before);
			for (const opts of raw) {
				if (typeof opts.didOpen === "function") {
					try { opts.didOpen(w.Swal.getPopup()); } catch (e) { popups.push("didOpenErr:" + e.message); }
				}
			}
			popups.push(w.Swal.getPopup()?.innerHTML || "");
		};

		await openAndRunDidOpen(() => base.showSetting(target));
		await openAndRunDidOpen(() => base.showIDMSetting(target));
		await openAndRunDidOpen(() => base.showAria2Setting(target));
		await openAndRunDidOpen(() => base.showBitcometSetting(target));
		await openAndRunDidOpen(() => base.showABDMSetting(target));
		await openAndRunDidOpen(() => base.showBeautify());
		await openAndRunDidOpen(() => base.showDebug());
		await openAndRunDidOpen(() => base.showUpdate());
		await openAndRunDidOpen(() => base.showMainDialog("自定义标题", "<p>自定义正文 <b>加粗</b></p>", "自定义页脚"));

		message.success("成功消息");
		message.error("错误消息");
		message.warning("警告消息");
		message.info("信息消息");
		message.question("疑问消息");

		return { popups };
	});
});

test("初始化点亮弹窗 preConfirm、直接注入与彩蛋分支等价（含 base64 彩蛋图片与 sleep 时序）", async () => {
	await compareUiScenario("初始化弹窗回调与彩蛋分支一致性", { autoInit: false }, async (env) => {
		const { base } = env.app;
		base.initDefaultConfig();
		const out = { preConfirm: [] };

		// 1. preConfirm 多输入测试
		const p = base.showInitDialog();
		await p;
		const raw1 = env.window.__swalRaw[env.window.__swalRaw.length - 1];
		for (const val of ["", "   ", "123456", "114514", "1919810", "1145141919810", "  1919810  "]) {
			try {
				out.preConfirm.push([val, await raw1.preConfirm(val)]);
			} catch (e) {
				out.preConfirm.push([val, "ERR:" + e.message]);
			}
		}
		env.window.Swal.close();

		// 2. 点击“懒得输入”直接点亮（isDenied）
		env.setSwalQueue([{ isDenied: true, isConfirmed: false }]);
		const denyResult = await env.settle(base.showInitDialog(), 15000);
		out.denyResult = denyResult;
		out.afterDenyInit = base.getValue("setting_init");

		// 3. 彩蛋数字确认分支（isConfirmed + value === "homo"）
		env.setSwalQueue([{ isConfirmed: true, isDenied: false, value: "homo" }]);
		const eggResult = await env.settle(base.showInitDialog(), 20000);
		out.eggResult = eggResult;
		out.afterEggInit = base.getValue("setting_init");
		return out;
	});
});

test("设置面板事件委托：RPC 增删改查/切换/测试、IDM 标识、主题色与开关、终端切换等价", async () => {
	const networkPlan = [
		{ match: "jsonrpc", responseText: JSON.stringify({ jsonrpc: "2.0", id: "1", result: { version: "1.36.0" } }) },
		{ match: "task_add", status: 200, responseText: "" },
		{ match: "15151", status: 200, responseText: "OK" }
	];
	await compareUiScenario("设置面板交互事件一致性", { autoInit: false, networkPlan }, async (env) => {
		const w = env.window;
		const $ = w.jQuery;
		const { base, temp } = env.app;
		base.initDefaultConfig();
		base.addPageListener();
		w.jQuery(w.document.body).append(temp.mount);
		w.GM_setValue("baidu_access_token", "tok_baidu_123");
		w.GM_setValue("quark_social_token", "tok_quark_456");

		const steps = {};
		const target = makeTarget(env, { "data-back-to-downloads": "true" });

		// IDM 设置
		base.showIDMSetting(target);
		const idmRaw = w.__swalRaw[w.__swalRaw.length - 1];
		idmRaw.didOpen(w.Swal.getPopup());
		const idmInput = $("[data-type='idm.id']").first();
		idmInput.val("7").trigger("input");
		steps.idmRpcAfterInput = base.getValue("setting_idm_rpc");
		idmInput.val("9").trigger("input");
		steps.idmRpcAfterInput2 = base.getValue("setting_idm_rpc");

		// Aria2 设置：新建配置、输入字段、切换、删除
		base.showAria2Setting(target);
		const ariaRaw = w.__swalRaw[w.__swalRaw.length - 1];
		ariaRaw.didOpen(w.Swal.getPopup());
		steps.ariaSelectInitial = $(".listener-rpc-select").first().html();
		$(".listener-rpc-select").first().val("new").trigger("change");
		for (const [field, value] of [["domain", "http://127.0.0.1"], ["port", "16800"], ["path", "/jsonrpc"], ["token", "tok"], ["dir", "/dl"]]) {
			$(`.listener-rpc-input[data-type='aria2.${field}']`).val(value).trigger("input");
		}
		steps.ariaAfterNew = base.getValue("setting_aria2_rpc");
		steps.ariaSelectAfterNew = $(".listener-rpc-select").first().html();

		// 切回第一项
		$(".listener-rpc-select").first().val("0").trigger("change");
		steps.ariaAfterSwitch0 = { list: base.getValue("setting_aria2_rpc"), inputs: $(".listener-rpc-input").map((_, i) => $(i).val()).get() };

		// 删除时 confirm 取消
		w.__confirmResult = false;
		$(".listener-rpc-delete").first().trigger("click");
		steps.ariaAfterCancelDelete = base.getValue("setting_aria2_rpc");

		// 删除时 confirm 确认
		w.__confirmResult = true;
		$(".listener-rpc-delete").first().trigger("click");
		steps.ariaAfterConfirmDelete = base.getValue("setting_aria2_rpc");
		w.__confirmResult = undefined;

		// 测试 RPC 按钮
		$(".listener-rpc-test[data-type='aria2']").trigger("click");
		await env.tick(2000, 10);

		// 美化：切换颜色与复选框
		base.showBeautify();
		$(".listener-color[data-color='#09AAFF']").trigger("click");
		steps.themeAfterColor = base.getValue("setting_ui_theme");
		steps.tempColor = temp.color;
		steps.plColorHtml = $(".pl-color").html();
		$(".listener-theme[data-type='$baidu']").prop("checked", false).trigger("change");
		$(".listener-theme[data-type='$quark']").prop("checked", false).trigger("change");
		steps.themeAfterCheckbox = base.getValue("setting_ui_theme");
		await env.tick(500, 5);

		// 终端切换事件
		const termSel = $("<select class='listener-terminal'><option value='lt'>Linux</option></select>").appendTo(w.document.body);
		termSel.val("lt").trigger("change");
		steps.terminalAfterChange = base.getValue("setting_curl_terminal");

		// 注销点亮（清除 token 并重置 setting_init，触发 reload）
		$(".listener-unregister");
		const unregBtn = $("<button class='listener-unregister'></button>").appendTo(w.document.body);
		unregBtn.trigger("click");
		await env.tick(500, 5);
		steps.afterUnregister = { init: base.getValue("setting_init"), baiduToken: base.getValue("baidu_access_token"), quarkToken: base.getValue("quark_social_token") };
		return steps;
	});
});

function setupDownloadFilesCode() {
	return `
		window.__fileItems = [
			{ id: "f1", fs_name: "电影 合集 (2026).mkv", size: 1073741824, dlink: "https://d.pcs.baidu.com/file/abc?fid=1", isdir: 0 },
			{ id: "f2", fs_name: "资料'单引号[]()$.zip", size: 2048, dlink: "https://d.pcs.baidu.com/file/def?fid=2", isdir: 0 },
			{ id: "f3", fs_name: "失败的文件.rar", size: 512, dlink: "获取失败：errno=-20", isdir: 0 }
		];
	`;
}

function setDownloadState(env, mode, extraDowning = false) {
	env.eval(setupDownloadFilesCode());
	env.app.temp.mode = mode;
	env.app.temp.files = [
		env.window.__fileItems,
		{
			get: {
				dir: (f) => !!f.isdir,
				name: (f) => f.fs_name,
				size: (f) => f.size,
				link: (f) => f.dlink,
				mirror: (link) => env.app.base.getMirrorList(link, ["mirror1.example.com", "mirror2.example.com"], 1).split("\n").slice(0, 2)
			},
			headers: { "User-Agent": "pan.baidu.com", Referer: "https://pan.baidu.com/disk/main" },
			dom: { tooltip: { enhance: "+额外增强提示", normal: "+额外普通提示", copy: "+复制提示", filename: "自定义文件名提示" } }
		}
	];
	if (extraDowning) {
		env.app.temp.downing = {
			0: { status: "downloading", progress: 45.5, text: "45.5% - 1.2MB/s" },
			1: { status: "error", text: "下载出错：<br/>测试错误", background: "#dc3741" }
		};
	}
}

test("下载窗口 generateDOM 五种模式与下载状态恢复 HTML 完全一致", async () => {
	await compareUiScenario("下载窗口 DOM 生成一致性", { autoInit: false, url: "https://pan.baidu.com/disk/main" }, async (env) => {
		const { download, base } = env.app;
		base.initDefaultConfig();
		const out = {};
		for (const mode of ["api", "curl", "aria2", "bitcomet", "abdm"]) {
			setDownloadState(env, mode, true);
			out[mode] = download.generateDOM(false);
			out[mode + "_keep"] = download.generateDOM(true);
		}
		// 边界输入
		setDownloadState(env, "api", false);
		env.app.temp.files = [[], {}];
		try { out.emptyFiles = download.generateDOM(); } catch (e) { out.emptyFiles = "ERR:" + e.message; }
		env.app.temp.files = null;
		try { out.nullFiles = download.generateDOM(); } catch (e) { out.nullFiles = "ERR:" + e.message; }
		out.stateBad = [download.state("abc"), download.state(99), download.state(0)];
		return out;
	});
});

test("下载窗口复制/全部复制/推送/打开管理页/普通 iframe 下载事件等价", async () => {
	const networkPlan = [
		{ match: "jsonrpc", responseText: JSON.stringify({ jsonrpc: "2.0", id: "1", result: "gid-123" }) },
		{ match: "task_add", status: 200, responseText: "" },
		{ match: "15151", status: 200, responseText: "OK" },
		{ match: "d.pcs.baidu.com", status: 200, responseText: "data" }
	];
	await compareUiScenario("下载窗口事件交互一致性", { autoInit: false, url: "https://pan.baidu.com/disk/main", networkPlan }, async (env) => {
		const w = env.window;
		const $ = w.jQuery;
		const { base, download, temp } = env.app;
		base.initDefaultConfig();
		download.addPageListener();
		// 挂载 mount 根节点以承载 iframe
		w.jQuery(w.document.body).append(temp.mount);

		const clickInContainer = async (selector, ticks = 300) => {
			const root = $(".download-test-root");
			const found = root.find(selector).first();
			if (!found.length) return "missing:" + selector;
			found.trigger("click");
			await env.tick(ticks, 5);
			return true;
		};

		for (const mode of ["api", "curl", "aria2", "bitcomet", "abdm"]) {
			setDownloadState(env, mode, false);
			const html = download.generateDOM(false);
			$(".download-test-root").remove();
			$("<div class='download-test-root'></div>").html(html).appendTo(w.document.body);

			await clickInContainer('[action="copy"][type="file.name"]', 2500);
			await clickInContainer('[action="copy"][type="file.link"]', 2500);
			await clickInContainer('[action="copy"][type="file.cmd.curl"]', 2500);
			await clickInContainer('[action="copy"][type="file.cmd.aria2"]', 2500);
			await clickInContainer('[action="copy"][type="all.file.link"]', 2500);
			await clickInContainer('[action="copy"][type="all.file.cmd.curl"]', 2500);
			await clickInContainer('[action="copy"][type="all.file.cmd.aria2"]', 2500);
			await clickInContainer('[action="copy"][type="all.file.cmd.bitcomet"]', 2500);
			await clickInContainer('[action="sendto"][type="idm"]', 500);
			await clickInContainer('[action="sendto"][type="aria2"]', 500);
			await clickInContainer('[action="sendto"][type="bitcomet"]', 500);
			await clickInContainer('[action="sendto"][type="abdm"]', 500);
			await clickInContainer('[action="aria2"][type="youxiaohou"]', 200);
			await clickInContainer('[action="aria2"][type="ariang"]', 200);

			// 普通 iframe 下载（触发 iframe 插入与 5s 定时清理）
			if (mode === "api") {
				await clickInContainer('[action="download"][type="normal"]', 200);
			}
		}
		return { tempDowning: temp.downing, tempGlinks: temp.glinks };
	});
});
