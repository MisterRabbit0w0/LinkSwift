import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { runRefactored } from "./helpers/harness.mjs";

const FILE_MD5 = "0123456789abcdef0123456789abcdef";
const YOUTH_DLINK = "https://d.pcs.baidu.com/youth/a.pdf?sign=xyz";

function youthPlan({ total = 3, used = 1, quotaUsed = 100, quotaTotal = 1024 * 1024 * 1024, status = "success" } = {}) {
	return [
		{ match: "youth/import/usercheck", json: { errno: 0, list: { mcount_total: total, mcount_used: used } } },
		{ match: "youth/api/quota", json: { errno: 0, used: quotaUsed, total: quotaTotal } },
		{ match: "youth/import/create", method: "POST", json: { errno: 0, data: { taskid: "task-1" } } },
		{ match: "youth/import/query", json: { errno: 0, status, progress: 100, data: { filelist: [] } } },
		{
			match: "youth/api/list",
			json: {
				errno: 0,
				list: [
					{ fs_id: 99, server_filename: "a.pdf", size: 1000, isdir: 0, md5: FILE_MD5, path: "/a.pdf", server_mtime: 1700000000, dlink: "" }
				]
			}
		},
		{ match: "youth/api/user/getinfo", json: { errno: 0, records: [{ uk: 12345, bdstoken: "bd-token", sk: "test-sk" }] } },
		{ match: "youth/api/locatedownload", json: { errno: 0, url: YOUTH_DLINK } }
	];
}

async function setupYouth(env, selected, page = "main") {
	const { base, temp } = env.app;
	const baidu = env.app.adapters.$baidu;
	base.initDefaultConfig();
	temp.main = baidu;
	temp.page = page;
	temp.mode = "youth";
	baidu.getSelectedList = () => selected;
	return baidu.getLink();
}

test("青春版不限速通道：检查次数/容量 → 创建导入 → 轮询成功 → locatedownload 签名取直链", async () => {
	const selected = [{ fs_id: 11, server_filename: "a.pdf", size: 1000, isdir: 0, path: "/a.pdf" }];
	const env = await runRefactored({
		autoInit: false,
		url: "https://pan.baidu.com/disk/main",
		networkPlan: youthPlan()
	});
	try {
		const res = await env.settle(setupYouth(env, selected), 60000);
		assert.equal(res.status, "fulfilled", JSON.stringify(res));

		const { temp } = env.app;
		assert.equal(temp.mode, "api", "取到青春版直链后切换到标准 API 下载窗口");
		assert.equal(temp.files[0].length, 1);
		assert.equal(temp.files[0][0].dlink, `${YOUTH_DLINK}&response-cache-control=private`, "直链补上私有缓存参数");
		assert.equal(temp.files[1].headers.Referer, "https://pan.baidu.com/");
		assert.equal(temp.files[1].get.link(temp.files[0][0]), temp.files[0][0].dlink);

		const logs = env.getLogs().gmXhr;
		const createReq = logs.find(r => r.url.includes("youth/import/create"));
		const createBody = new URLSearchParams(createReq.data);
		assert.equal(createReq.headers["Content-Type"], "application/x-www-form-urlencoded");
		assert.deepEqual(JSON.parse(createBody.get("filelist")), [{ path: "/a.pdf" }], "导入接口提交原始网盘路径");

		const locateReq = logs.find(r => r.url.includes("youth/api/locatedownload"));
		const params = new URL(locateReq.url).searchParams;
		const now = Number(params.get("time"));
		const expectRand = createHash("sha1").update(`12345test-sk${now}0`).digest("hex");
		const expectSign = createHash("md5").update(`${FILE_MD5}_12345_99_${now}`).digest("hex");
		assert.equal(params.get("rand"), expectRand, "locatedownload rand 与青春版算法一致");
		assert.equal(params.get("sign"), expectSign, "locatedownload sign 与青春版算法一致");
		assert.equal(params.get("path"), "/a.pdf");
		assert.ok(env.window.__swalRaw.some(opts => opts.title === "API 下载"), "复用标准下载窗口展示青春版直链");
	} finally {
		env.cleanup();
	}
});

test("青春版不限速通道：导入次数用尽与容量不足时给出明确提示且不创建导入任务", async () => {
	const selected = [{ fs_id: 11, server_filename: "a.pdf", size: 1000, isdir: 0, path: "/a.pdf" }];

	const envTimes = await runRefactored({
		autoInit: false,
		url: "https://pan.baidu.com/disk/main",
		networkPlan: youthPlan({ used: 3 })
	});
	try {
		const res = await envTimes.settle(setupYouth(envTimes, selected), 10000);
		assert.equal(res.status, "rejected");
		assert.match(res.error, /导入次数已用尽/);
		assert.ok(!envTimes.getLogs().gmXhr.some(r => r.url.includes("youth/import/create")));
	} finally {
		envTimes.cleanup();
	}

	const envQuota = await runRefactored({
		autoInit: false,
		url: "https://pan.baidu.com/disk/main",
		networkPlan: youthPlan({ quotaUsed: 1024 * 1024 * 1024 - 100, quotaTotal: 1024 * 1024 * 1024, used: 1 })
	});
	try {
		const res = await envQuota.settle(setupYouth(envQuota, selected), 10000);
		assert.equal(res.status, "rejected");
		assert.match(res.error, /超过青春版剩余容量/);
		assert.ok(!envQuota.getLogs().gmXhr.some(r => r.url.includes("youth/import/create")));
	} finally {
		envQuota.cleanup();
	}
});

test("青春版不限速通道：分享页提示先保存到网盘，不发起青春版请求", async () => {
	const env = await runRefactored({
		autoInit: false,
		url: "https://pan.baidu.com/s/1abcdefghijklmnopqrstuv",
		networkPlan: youthPlan()
	});
	try {
		const res = await env.settle(setupYouth(env, [{ fs_id: 1, server_filename: "a.pdf", size: 1, isdir: 0 }], "share"), 10000);
		assert.equal(res.status, "rejected");
		assert.match(res.error, /请先将分享文件保存到网盘/);
		assert.equal(env.getLogs().gmXhr.length, 0);
	} finally {
		env.cleanup();
	}
});

test("百度网盘主页菜单注入「青春版不限速」入口，旧版主页同样可用", async () => {
	for (const [url, html, selector] of [
		["https://pan.baidu.com/disk/main", "<div class='wp-s-agile-tool-bar__header'></div>", "li[data-mode='youth']"],
		["https://pan.baidu.com/disk/home", "<div class='frame-main'><div><div><div><div><button class='g-dropdown-button g-new-create'>新建</button></div></div></div></div></div>", "div[data-mode='youth']"]
	]) {
		const env = await runRefactored({
			autoInit: true,
			url,
			pageHtml: html,
			storage: { setting_init: { code: "865746", license: "AGPL3", version: "1.1.4" }, setting_config_version: "1" }
		});
		try {
			await env.tick(1000, 5);
			const item = env.window.document.querySelector(selector);
			assert.ok(item, `页面 ${url} 应注入青春版菜单项`);
			assert.match(item.textContent, /青春版不限速/);
			assert.match(item.getAttribute("title"), /10GB/);
		} finally {
			env.cleanup();
		}
	}
});
