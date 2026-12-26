import test from "node:test";
import assert from "node:assert/strict";
import { runRefactored } from "./helpers/harness.mjs";

async function waitUntil(env, predicate, maxMs = 20000) {
	let elapsed = 0;
	while (elapsed < maxMs) {
		const v = predicate();
		if (v) return v;
		await env.tick(100, 2);
		elapsed += 100;
	}
	return predicate();
}

function findSummaryToast(env, keyword) {
	const logs = env.getLogs();
	return logs.toastFire.find(t => t && typeof t.title === "string" && t.title.includes(keyword));
}

test("IDM 推送协议帧包含 UA/链接/文件名长度字段、seq 成功递增失败保持、超时定时器清理", async () => {
	const networkPlan = [
		{ match: "127.0.0.1:1001", responses: [
			{ status: 200, responseText: "IDM:1:3;" },
			{ status: 200, responseText: "IDM:2:3;" },
			{ status: 200, responseText: "IDM:2:3;" } // seq 应为 3，不匹配 -> fail
		] }
	];
	const env = await runRefactored({
		autoInit: false,
		storage: { setting_idm_rpc: "7" },
		networkPlan
	});
	try {
		const s = env.app.download.tools.sendTo;
		const beforeTimers = env.window.__pendingTimerCount();

		const r1 = await s.idm("https://dl.test/a.zip?token=1", "测试文件.zip", 2048, { "User-Agent": "pan.baidu.com", Referer: "https://pan.baidu.com/disk/main" });
		const r2 = await s.idm("https://dl.test/b.zip", "b.zip", 1024, { "User-Agent": "pan.baidu.com" });
		const r3 = await s.idm("https://dl.test/c.zip", "c.zip", 1024, { "User-Agent": "pan.baidu.com" });

		assert.equal(r1, "success");
		assert.equal(r2, "success");
		assert.equal(r3, "fail", "返回尾缀与当前 seq 不匹配时应判定失败");
		assert.equal(s.idm.seq, 3, "seq 前两次成功递增到 3，第三次失败保持 3");

		const gmXhr = env.getLogs().gmXhr;
		assert.equal(gmXhr.length, 3);
		assert.ok(gmXhr[0].url.includes("/client/7?seq=1"), "使用设置的客户端标识 7 与 seq 1");
		assert.ok(gmXhr[1].url.includes("seq=2"), "第二次 seq=2");
		assert.ok(gmXhr[2].url.includes("seq=3"), "失败后 seq 仍为 3");

		const data0 = gmXhr[0].data;
		assert.ok(data0.startsWith("MSG#1#13#1#"), "IDM MSG 协议帧头正确");
		assert.ok(data0.includes("User-Agent: pan.baidu.com"), "IDM 请求头包含指定下载 UA");
		assert.ok(data0.includes("https://dl.test/a.zip?token=1"), "IDM 帧包含下载地址");
		const nameByteLen = Buffer.byteLength("测试文件.zip");
		assert.ok(data0.includes(`100=${nameByteLen}:测试文件.zip`), "文件名长度按 UTF-8 字节数计算");
		assert.ok(data0.endsWith(";\"") || data0.endsWith(";"), "字段串以分号收尾");

		// 给微任务与清理一点时间
		await env.tick(100, 2);
		assert.equal(env.window.__pendingTimerCount(), beforeTimers, "15s 超时定时器在完成后已被 clearTimeout 清理");
	} finally {
		env.cleanup();
	}
});

test("IDM 推送队列锁不中毒：网络报错、超时失败后，后续推送仍然正常执行", async () => {
	const networkPlan = [
		{ match: "127.0.0.1:1001", method: "POST", url: undefined, responses: [
			{ kind: "error" }, // 第 1 次网络错误
			{ status: 200, responseText: "IDM:1:3;" }, // 第 2 次 seq 仍为 1 -> 成功
			{ status: 200, responseText: "IDM:2:3;" }, // 第 3 次 seq=2 -> 成功
			{ status: 200, responseText: "IDM:3:3;" }
		] }
	];
	const env = await runRefactored({ autoInit: false, networkPlan });
	try {
		const s = env.app.download.tools.sendTo;
		// 第 1 次抛错
		let firstThrew = false;
		try { await s.idm("https://dl.test/1", "1.zip", 10, {}); } catch { firstThrew = true; }
		assert.equal(firstThrew, true, "第一次网络错误抛出异常");

		const r2 = await s.idm("https://dl.test/2", "2.zip", 10, {});
		assert.equal(r2, "success", "第一次失败后队列链未中毒，第二次仍正常执行并推送成功");
		const r3 = await s.idm("https://dl.test/3", "3.zip", 10, {});
		assert.equal(r3, "success");

		// 超时测试：下一次请求延迟 20 秒才返回（IDM 超时阈值 15 秒）
		env.window.__setNetworkPlan([
			{ match: "127.0.0.1:1001", responses: [
				{ status: 200, delayMs: 20000, responseText: "IDM:3:3;" },
				{ status: 200, responseText: "IDM:3:3;" }
			] }
		]);
		const timeoutSettled = await env.settle(s.idm("https://dl.test/slow", "slow.zip", 10, {}), 30000);
		assert.equal(timeoutSettled.status, "rejected", "15 秒无响应应超时拒绝");
		assert.ok(timeoutSettled.error.includes("超时"));
		// 超时后请求已 abort，且 seq 未增加，紧接着再次推送应使用 seq=3 成功
		const afterTimeout = await s.idm("https://dl.test/after", "after.zip", 10, {});
		assert.equal(afterTimeout, "success", "超时失败后下一次推送仍正常成功");
		assert.ok(env.getLogs().gmXhr.at(-1).url.includes("seq=3"), "超时未消费 seq，仍使用 seq=3");
	} finally {
		env.cleanup();
	}
});

test("Aria2 推送队列锁不中毒与请求参数规范（无重复 UA/Origin、path 补斜杠、out 清洗、token、dir）", async () => {
	const networkPlan = [
		{ match: "jsonrpc", responses: [
			{ json: { jsonrpc: "2.0", id: 1, error: { code: 1, message: "unauthorized" } } }, // 第 1 次 RPC 业务失败
			{ json: { jsonrpc: "2.0", id: 2, result: "gid-111" } },                          // 第 2 次成功
			{ kind: "error" },                                                             // 第 3 次网络异常
			{ json: { jsonrpc: "2.0", id: 4, result: "gid-444" } }                         // 第 4 次成功
		] }
	];
	const env = await runRefactored({
		autoInit: false,
		storage: {
			setting_aria2_rpc: [{ domain: "http://localhost/", port: "6800", path: "jsonrpc", dir: "D:\\Downloads", token: "mySecret", default: true }]
		},
		networkPlan
	});
	try {
		const s = env.app.download.tools.sendTo;
		const badLink = 'https://dl.example.com/a.zip?x=1';
		const r1 = await s.aria2(badLink, "a.mkv", {});
		assert.equal(r1, "fail", "Aria2 返回 error 字段时返回 fail 而不是把 undefined 当成功");

		const headers = { "User-Agent": "pan.baidu.com", Referer: "https://pan.baidu.com/disk/main", Cookie: "BDUSS=abc123", "X-Extra": "yes" };
		const r2 = await s.aria2(badLink, '电影/名称:*?".mkv', headers);
		assert.equal(r2, "success", "业务失败后下一次推送成功");

		let r3Threw = false;
		try { await s.aria2(badLink, "c.mkv", headers); } catch { r3Threw = true; }
		assert.equal(r3Threw, true, "网络错误时抛出由调用方捕获");
		const r4 = await s.aria2(badLink, "d.mkv", headers);
		assert.equal(r4, "success", "网络异常抛出后队列链仍未中毒，第四次推送成功");

		const body = JSON.parse(env.getLogs().gmXhr[1].data);
		assert.equal(body.method, "aria2.addUri");
		assert.deepEqual(body.params[0], "token:mySecret");
		assert.deepEqual(Array.from(body.params[1]), [badLink]);
		const opts = body.params[2];
		assert.equal(opts["user-agent"], "pan.baidu.com");
		assert.equal(opts.referer, "https://pan.baidu.com/disk/main");
		assert.equal(opts.dir, "D:\\Downloads");
		assert.ok(!/[\\/:*?"<>|]/.test(opts.out), "out 文件名不含路径分隔符与非法字符");
		assert.ok(opts.out.endsWith(".mkv"), "保留扩展名");
		assert.ok(opts.header.includes("Cookie: BDUSS=abc123"));
		assert.ok(opts.header.includes("X-Extra: yes"));
		assert.ok(!opts.header.some(h => /^user-agent:/i.test(h)), "header 数组不重复包含 User-Agent");
		assert.ok(!opts.header.some(h => /^referer:/i.test(h)), "header 数组不重复包含 Referer");
		assert.ok(!opts.header.some(h => /^origin:/i.test(h)), "header 数组不携带页面 Origin 防止 CDN 403");

		const reqUrl = env.getLogs().gmXhr[1].url;
		assert.equal(reqUrl, "http://localhost:6800/jsonrpc", "domain 尾斜杠去除、path 自动补前导斜杠");
	} finally {
		env.cleanup();
	}
});

test("IDM 推送模式 generateDOM 包含推送项与全部推送/设置入口，智能批量推送状态与汇总正确", async () => {
	const networkPlan = [
		{ match: "127.0.0.1:1001", responses: [
			{ status: 200, responseText: "IDM:1:3;" }, // 文件 0 成功，seq -> 2
			{ kind: "error" },                        // 文件 1 失败，seq 保持 2
			{ status: 200, responseText: "IDM:2:3;" }, // 文件 2 成功（seq=2 正确匹配）
			{ status: 200, responseText: "IDM:3:3;" }  // 单独重试文件 1 时 seq=3 -> 成功
		] }
	];
	const env = await runRefactored({
		autoInit: false,
		url: "https://pan.baidu.com/disk/main",
		networkPlan
	});
	try {
		const w = env.window, $ = w.jQuery;
		const { base, download, temp } = env.app;
		base.initDefaultConfig();
		download.addPageListener();

		temp.mode = "idm";
		temp.files = [
			[
				{ id: 1, name: "f1.mkv", size: 100, link: "https://dl.test/f1" },
				{ id: 2, name: "f2.mkv", size: 200, link: "https://dl.test/f2" },
				{ id: 3, name: "f3.mkv", size: 300, link: "https://dl.test/f3" },
				{ id: 4, name: "dir1", size: 0, link: "", isdir: true },
				{ id: 5, name: "bad.mkv", size: 10, link: "获取失败：errno=-20" }
			],
			{
				get: {
					dir: (f) => !!f.isdir,
					name: (f) => f.name,
					size: (f) => f.size,
					link: (f) => f.link
				},
				headers: { "User-Agent": "pan.baidu.com" }
			}
		];

		const html = download.generateDOM(false);
		assert.ok(html.includes('action="push-batch"'), "包含批量推送按钮");
		// 通过 Swal.fire 渲染到弹窗 DOM 中（模拟真实打开对话框）
		w.Swal.fire({ title: "IDM 推送下载", html });

		const batchBtn = $('button[action="push-batch"][type="idm"]').first();
		assert.equal(batchBtn.length, 1);
		batchBtn.trigger("click");

		// 等待汇总 toast 出现
		const summary = await waitUntil(env, () => findSummaryToast(env, "IDM 推送完成"), 15000);
		assert.ok(summary, "批量推送结束后弹出汇总提示");
		assert.equal(summary.title, "IDM 推送完成：成功 2 个，失败 1 个（可点击红色按钮重试）");
		assert.equal(summary.icon, "warning");

		// 目录项与无效链接项不推送，仅发起 3 次有效推送请求
		const idmRequests = env.getLogs().gmXhr.filter(r => r.url.includes("1001"));
		assert.equal(idmRequests.length, 3);

		assert.ok($('.item[data-index="0"] [action="sendto"][type="idm"]').hasClass("success"));
		assert.ok($('.item[data-index="1"] [action="sendto"][type="idm"]').hasClass("danger"), "失败项标红并可重试");
		assert.ok($('.item[data-index="1"] [action="sendto"][type="idm"]').text().includes("重试"));
		assert.ok($('.item[data-index="2"] [action="sendto"][type="idm"]').hasClass("success"));

		// 单独点击失败项“重试推送”按钮，走原有单推送逻辑并成功
		$('.item[data-index="1"] [action="sendto"][type="idm"]').trigger("click");
		const singleOk = await waitUntil(env, () => {
			const t = $('.item[data-index="1"] [action="sendto"][type="idm"]').text();
			return t.includes("发送成功");
		}, 10000);
		assert.ok(singleOk, "失败项点击重试后显示发送成功");
	} finally {
		env.cleanup();
	}
});

test("Aria2 批量推送防并发重入：连续点两次只推送一轮，全部成功汇总", async () => {
	const networkPlan = [
		{ match: "jsonrpc", json: { jsonrpc: "2.0", id: 1, result: "gid-xyz" } }
	];
	const env = await runRefactored({
		autoInit: false,
		storage: {
			setting_aria2_rpc: [{ domain: "http://localhost", port: "6800", path: "/jsonrpc", token: "", dir: "", default: true }],
			setting_push_download: { autoPushAria2: false, autoPushIdm: true, batchIntervalMs: 10 }
		},
		networkPlan
	});
	try {
		const w = env.window, $ = w.jQuery;
		const { base, download, temp } = env.app;
		base.initDefaultConfig();
		download.addPageListener();

		temp.mode = "aria2";
		const items = [1, 2, 3].map(i => ({ fid: "f" + i, file_name: "文件" + i + ".zip", size: 100 * i, download_url: "https://dl.test/" + i, file: true }));
		temp.files = [items, {
			get: { dir: f => !f.file, name: f => f.file_name, size: f => f.size, link: f => f.download_url },
			headers: {}
		}];
		w.Swal.fire({ title: "Aria2 下载", html: download.generateDOM(false) });

		const allBtn = $('button[action="all"][type="sendto.aria2"]').first();
		assert.equal(allBtn.length, 1);
		allBtn.trigger("click");
		allBtn.trigger("click"); // 立即再点一次：应被重入锁拦截，不会重复推送

		const summary = await waitUntil(env, () => findSummaryToast(env, "Aria2 推送完成"), 15000);
		assert.ok(summary, "Aria2 批量推送出现汇总提示");
		assert.equal(summary.title, "Aria2 推送完成：成功 3 个");
		assert.equal(summary.icon, "success");

		const rpcCalls = env.getLogs().gmXhr.filter(r => r.url.includes("jsonrpc"));
		assert.equal(rpcCalls.length, 3, "防重入后仅发起 3 次 RPC addUri，没有因双击翻倍");
		assert.equal($('.item [action="sendto"][type="aria2"].success').length, 3, "三个文件推送按钮均显示成功");
	} finally {
		env.cleanup();
	}
});

test("所有网盘下拉菜单自动注入 IDM 推送下载项（同标签同类名、不重复注入、支持后渲染菜单）", async () => {
	const env = await runRefactored({
		autoInit: true,
		url: "https://pan.quark.cn/list",
		storage: { setting_init: { code: "865746", license: "AGPL3", version: "1.1.4" }, setting_config_version: "1" }
	});
	try {
		const w = env.window, d = w.document;
		void w;
		await env.tick(200, 4);

		// 预置两个不同风格的菜单（模拟不同网盘的标签与类名）
		const ul1 = d.createElement("ul");
		ul1.innerHTML = '<li class="pl-button-mode" data-mode="api">API</li><li class="pl-button-mode sub cursor-p" data-mode="aria2">Aria2</li><li class="pl-button-mode" data-mode="curl">cURL</li>';
		d.body.appendChild(ul1);

		const divMenu = d.createElement("div");
		divMenu.innerHTML = '<div class="g-button-menu pl-button-mode" data-mode="aria2">Aria2</div>';
		d.body.appendChild(divMenu);

		await env.tick(300, 4);

		const items1 = ul1.querySelectorAll('[data-mode="idm"]');
		assert.equal(items1.length, 1, "菜单 1 注入 1 个 IDM 推送项");
		assert.equal(items1[0].tagName.toLowerCase(), "li", "标签与相邻项一致为 li");
		assert.ok(items1[0].classList.contains("sub") && items1[0].classList.contains("cursor-p"), "继承相邻菜单项样式类名");
		assert.ok(items1[0].textContent.includes("IDM 推送下载"));
		assert.equal(ul1.children[2], items1[0], "插入位置紧跟在 Aria2 菜单项之后（在 cURL 之前）");

		assert.equal(divMenu.querySelectorAll('[data-mode="idm"]').length, 1, "div 菜单同样注入成功");
		assert.equal(divMenu.querySelector('[data-mode="idm"]').tagName.toLowerCase(), "div", "div 菜单保持 div 标签");

		// 触发多次无关 DOM 变动不应重复注入
		d.body.appendChild(d.createElement("span"));
		await env.tick(200, 4);
		assert.equal(ul1.querySelectorAll('[data-mode="idm"]').length, 1, "重复监听回调不产生重复菜单项");
	} finally {
		env.cleanup();
	}
});

test("端到端一键推送：开启默认自动推送后，点击 IDM 菜单项获取链接即自动推送到 IDM", async () => {
	const surlToken = "auto-push-bd-token";
	const networkPlan = [
		{ match: "method=filemetas", json: { errno: 0, list: [
			{ fs_id: 501, server_filename: "自动1.mkv", size: 1024, dlink: "https://d.pcs.baidu.com/file/501?fid=501" },
			{ fs_id: 502, server_filename: "自动2.mkv", size: 2048, dlink: "https://d.pcs.baidu.com/file/502?fid=502" }
		] } },
		{ match: "127.0.0.1:1001", responses: [
			{ status: 200, responseText: "IDM:1:3;" },
			{ status: 200, responseText: "IDM:2:3;" }
		] }
	];
	const env = await runRefactored({
		autoInit: false,
		url: "https://pan.baidu.com/disk/main",
		storage: { baidu_access_token: surlToken },
		networkPlan
	});
	try {
		const w = env.window, $ = w.jQuery;
		const { base, temp, adapters } = env.app;
		base.initDefaultConfig();
		base.addPageListener();

		const baidu = adapters.$baidu;
		baidu.getSelectedList = () => [
			{ fs_id: 501, server_filename: "自动1.mkv", size: 1024, isdir: 0 },
			{ fs_id: 502, server_filename: "自动2.mkv", size: 2048, isdir: 0 }
		];
		temp.main = baidu;
		temp.page = "main";

		// 模拟菜单中已有点击项（由真实 .pl-button-mode 事件驱动）
		const btn = $('<li class="pl-button-mode" data-mode="idm">IDM 推送下载</li>').appendTo(w.document.body);
		btn.trigger("click");
		assert.equal(temp.mode, "idm");

		// 执行 loading 弹窗的 willOpen 获取链接
		const loadingRaw = w.__swalRaw.filter(r => r.customClass && r.customClass.popup === "loading-popup" && typeof r.willOpen === "function").pop();
		assert.ok(loadingRaw, "点击菜单项后弹出获取链接 loading 弹窗");
		loadingRaw.willOpen();

		const summary = await waitUntil(env, () => findSummaryToast(env, "IDM 推送完成"), 20000);
		assert.ok(summary, "自动推送完成后出现汇总 toast");
		assert.equal(summary.title, "IDM 推送完成：成功 2 个", "自动获取链接并推送 2 个文件到 IDM 成功");

		const idmReqs = env.getLogs().gmXhr.filter(r => r.url.includes("127.0.0.1:1001"));
		assert.equal(idmReqs.length, 2, "自动发起了 2 次 IDM 本地服务推送请求");
		assert.ok(idmReqs[0].data.includes("自动1.mkv") && idmReqs[1].data.includes("自动2.mkv"), "推送到 IDM 的是真实获取到的文件与链接");
	} finally {
		env.cleanup();
	}
});

test("自动推送开关控制行为：IDM 关闭时不自动推、手动批推正常；Aria2 开启后自动推", async () => {
	const idmPlan = [{ match: "127.0.0.1:1001", responseText: "IDM:1:3;" }];
	const envIdm = await runRefactored({
		autoInit: false,
		storage: { setting_push_download: { autoPushIdm: false, autoPushAria2: false, batchIntervalMs: 10 } },
		networkPlan: idmPlan
	});
	try {
		const { base } = envIdm.app;
		base.initDefaultConfig();
		// initDefaultConfig 应保留用户已有的 autoPushIdm=false
		assert.equal(base.getValue("setting_push_download").autoPushIdm, false);
	} finally {
		envIdm.cleanup();
	}

	// 干净环境逐个场景验证（避免重复绑定委托监听）
	for (const scenario of [
		{ label: "IDM 关闭自动推送", mode: "idm", type: "idm", autoIdm: false, autoAria2: false, expectAuto: false },
		{ label: "Aria2 开启自动推送", mode: "aria2", type: "aria2", autoIdm: false, autoAria2: true, expectAuto: true }
	]) {
		const networkPlan = scenario.type === "idm"
			? [{ match: "127.0.0.1:1001", responseText: "IDM:1:3;" }]
			: [{ match: "jsonrpc", json: { jsonrpc: "2.0", id: 1, result: "gid" } }];
		const env = await runRefactored({
			autoInit: false,
			storage: {
				setting_push_download: { autoPushIdm: scenario.autoIdm, autoPushAria2: scenario.autoAria2, batchIntervalMs: 10 },
				setting_aria2_rpc: [{ domain: "http://localhost", port: "6800", path: "/jsonrpc", token: "", dir: "", default: true }]
			},
			networkPlan
		});
		try {
			const w = env.window, $ = w.jQuery;
			const { base, download, temp } = env.app;
			base.initDefaultConfig();
			download.addPageListener();
			base.addPageListener();

			temp.mode = scenario.mode;
			temp.files = [[{ name: "only.bin", size: 1024, link: "https://dl.test/only" }], {
				get: { dir: () => false, name: f => f.name, size: f => f.size, link: f => f.link },
				headers: {}
			}];
			if (scenario.type === "aria2") {
				temp.files[0] = [{ fid: "x", file_name: "only.bin", size: 1024, download_url: "https://dl.test/only", file: true }];
				temp.files[1].get = { dir: () => false, name: f => f.file_name, size: f => f.size, link: f => f.download_url };
			}

			w.Swal.fire({ title: "推送弹窗", html: download.generateDOM(false) });
			await env.tick(3000, 10);

			const summaryEarly = findSummaryToast(env, "推送完成");
			if (scenario.expectAuto) {
				assert.ok(summaryEarly, `${scenario.label}：弹窗出现后自动完成推送并提示`);
			} else {
				assert.equal(summaryEarly, undefined, `${scenario.label}：未开启自动推送时不应自动推送`);
				// 手动点击推送按钮后应成功
				const pushBtn = scenario.type === "idm"
					? $('button[action="push-batch"][type="idm"]').first()
					: $('button[action="sendto"][type="idm"]').first();
				pushBtn.trigger("click");
				const summaryAfter = await waitUntil(env, () => findSummaryToast(env, "推送完成"), 10000);
				assert.ok(summaryAfter, "手动点击批量推送后正常完成并提示");
			}
		} finally {
			env.cleanup();
		}
	}
});

test("IDM / Aria2 设置弹窗中的自动推送开关可正确读写配置", async () => {
	const env = await runRefactored({ autoInit: false, storage: { setting_aria2_rpc: [{ domain: "http://localhost", port: "16800", path: "/jsonrpc", default: true }] } });
	try {
		const w = env.window, $ = w.jQuery;
		const b = env.app.base;
		b.initDefaultConfig();

		b.showIDMSetting($("<div></div>"));
		let raw = w.__swalRaw[w.__swalRaw.length - 1];
		raw.didOpen(w.Swal.getPopup());
		let $idmBox = $(".listener-push-auto[data-push-type='idm']").first();
		assert.equal($idmBox.prop("checked"), true, "IDM 默认开启自动推送");
		$idmBox.prop("checked", false).trigger("change");
		assert.equal(b.getValue("setting_push_download").autoPushIdm, false);

		b.showAria2Setting($("<div></div>"));
		raw = w.__swalRaw[w.__swalRaw.length - 1];
		raw.didOpen(w.Swal.getPopup());
		const $ariaBox = $(".listener-push-auto[data-push-type='aria2']").first();
		assert.equal($ariaBox.prop("checked"), false, "Aria2 默认关闭自动推送");
		$ariaBox.prop("checked", true).trigger("change");
		assert.equal(b.getValue("setting_push_download").autoPushAria2, true);
	} finally {
		env.cleanup();
	}
});
