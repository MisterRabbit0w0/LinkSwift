import test from "node:test";
import { runOriginal, runRefactored } from "./helpers/harness.mjs";
import { assertEqualAB, normalizeIntentionalAdditions } from "./helpers/compare.mjs";

function captureCoreSnapshot(env) {
	return {
		logs: env.getLogs(),
		gm: env.getGmStorageSnapshot(),
		ls: env.getLocalStorageSnapshot(),
		dom: env.getDocumentSnapshot()
	};
}

async function runBothScenario(name, options, scenarioFn) {
	const execScenario = async (env) => {
		if (!scenarioFn) return undefined;
		try {
			return await scenarioFn(env);
		} catch (e) {
			return { __scenarioThrew: String(e && e.message || e) };
		}
	};
	const orig = await runOriginal(options);
	let ref = null;
	try {
		await orig.tick(5, 3);
		const origResult = await execScenario(orig);
		await orig.tick(10, 3);
		const origSnap = { ...captureCoreSnapshot(orig), result: orig.serialize(origResult) };

		ref = await runRefactored(options);
		await ref.tick(5, 3);
		const refResult = await execScenario(ref);
		await ref.tick(10, 3);
		const refSnap = { ...captureCoreSnapshot(ref), result: ref.serialize(refResult) };

		assertEqualAB(normalizeIntentionalAdditions(refSnap), normalizeIntentionalAdditions(origSnap), name);
	} finally {
		orig.cleanup();
		if (ref) ref.cleanup();
	}
}

test("内部对象结构、属性集合、静态配置完全一致", async () => {
	await runBothScenario("对象结构一致性", { autoInit: false, url: "https://pan.baidu.com/disk/main" }, (env) => {
		const app = env.app;
		const objShape = (obj) => {
			const keys = Object.keys(obj).filter(k => k !== "showEnhanceSetting").sort();
			const keysInOrder = Object.keys(obj).filter(k => k !== "showEnhanceSetting");
			const nonFn = {};
			for (const k of keys) {
				if (typeof obj[k] !== "function") nonFn[k] = obj[k];
			}
			return { keys, keysInOrder, nonFn };
		};
		return {
			base: objShape(app.base),
			download: { keys: Object.keys(app.download).sort(), tools: Object.keys(app.download.tools).sort(), convertTo: Object.keys(app.download.tools.convertTo).sort(), sendTo: Object.keys(app.download.tools.sendTo).sort() },
			config: app.config,
			info: app.info,
			temp: app.temp,
			message: Object.keys(app.message).sort(),
			consoleKeys: Object.keys(app.base.console).sort(),
			adapters: Object.fromEntries(Object.entries(app.adapters).map(([k, v]) => [k, objShape(v)]))
		};
	});
});

test("base 纯函数工具（编码/时间/大小/文件名/颜色/序列化/版本等）大量输入下等价", async () => {
	await runBothScenario("纯函数工具一致性", { autoInit: false }, async (env) => {
		const b = env.app.base;
		const out = {};
		const record = (label, fn) => {
			try { out[label] = fn(); } catch (e) { out[label] = { thrown: String(e && e.message || e) }; }
		};

		const typeInputs = [undefined, null, {}, [], () => {}, "abc", 123, true, false, Symbol("x"), 10n, /re/g, new Date(0), new Map(), new Set(), new Uint8Array([1])];
		out.isType = typeInputs.map(v => b.isType(v));

		const strings = ["", "abc", "hello world", "中文测试", "🚀✨🔥", "a+b/c=d?e&f%20g", "<>&\"'`", "\n\t\r\n", "0".repeat(500), "The quick brown fox jumps over the lazy dog"];
		out.encodeBase = strings.map(s => { try { return b.encodeBase(s); } catch (e) { return "ERR:" + e.message; } });
		out.decodeBase = out.encodeBase.map(s => typeof s === "string" && !s.startsWith("ERR:") ? b.decodeBase(s) : s);
		out.decodeBaseDirect = ["", "aGVsbG8=", "5Lit5paH", "aGVsbG8gd29ybGQ=", "!!!invalid***"].map(s => { try { return b.decodeBase(s); } catch (e) { return "ERR:" + e.message; } });

		out.timeFormat = [0, 1, 59, 60, 61, 3599, 3600, 3661, 86400, -1, NaN, "65", "abc", null].map(v => { try { return b.timeFormat(v); } catch (e) { return "ERR:" + e.message; } });
		out.getExtension = ["a.zip", "archive.tar.gz", ".gitignore", "noext", "a.", ".", "", "中文.文件.MP4", "dir/name.txt", "dir.with.dot/file"].map(v => b.getExtension(v));
		out.sizeFormat = [0, 1, 100, 1023, 1024, 1536, 1048576, 1073741824, 1099511627776, -5, undefined, null, "2048", NaN, 1e20].map(v => b.sizeFormat(v));
		out.sizeFormatOptions = [[1024, 1], [1048576, 3], [2048, 0], [512, -1]].map(([v, d]) => { try { return b.sizeFormat(v, d); } catch (e) { return "ERR:" + e.message; } });
		out.rtimeFormat = [0, 1, 59, 60, 61, 3600, 3661, 86400, 90061, -1, undefined, NaN].map(v => { try { return b.rtimeFormat(v); } catch (e) { return "ERR:" + e.message; } });
		out.sortByName = [
			b.sortByName(["b.mp4", "a.mp4", "10.mp4", "2.mp4", "中文2", "中文10"]),
			b.sortByName([]),
			b.sortByName(["Z", "a", "A", "b", "_1", "-2"])
		];
		out.fixFilename = ["normal.mp4", "a/b\\c:d*e?f\"g<h>i|j.mp4", "  space  name  ", "con.txt", "", "文件 (1).zip"].map(v => b.fixFilename(v));

		out.hexToRgba = ["#574AB8", "#fff", "574AB8", "#09AAFF", "#000000", "invalid", null, undefined].map(v => { try { return b.hexToRgba(v); } catch (e) { return "ERR:" + e.message; } });
		out.rgbaToHex = ["rgba(87, 74, 184, 1)", "rgba(9, 170, 255, 0.5)", "rgb(255, 0, 0)", "rgba(0,0,0,0)", "invalid", null].map(v => { try { return b.rgbaToHex(v); } catch (e) { return "ERR:" + e.message; } });

		const stringifyInputs = [
			{}, [], { a: 1, b: "two", c: true, d: null, e: ["x", "y"], f: { nested: "值 1" } },
			{ "key with space": "a&b=c", arr: [1, 2, 3], empty: "", zero: 0, no: false },
			{ a: undefined }, "plain string", 12345, true, false, null, undefined,
			[[1, 2], ["a", "b"]], new URLSearchParams("a=1&b=2")
		];
		out.stringify = stringifyInputs.map(v => { try { return b.stringify(v); } catch (e) { return "ERR:" + e.message; } });

		const toStringInputs = [undefined, null, true, false, 0, 123, 1.5, NaN, "abc", "中 文", [1, "a", null], { a: 1, b: [2] }, new Date(0)];
		out.toString = toStringInputs.map(v => { try { return b.toString(v); } catch (e) { return "ERR:" + e.message; } });

		const verPairs = [["1.1.3", "1.1.4"], ["1.1.4", "1.1.4"], ["1.1.4", "1.1.3"], ["1.0.9.7", "1.0.9.10"], ["1.0.10", "1.0.9"], ["v1.2", "v1.10"], ["", "1.0"], ["2.0", "1.9.9"]];
		out.isNewerVersion = verPairs.map(([a, c]) => { try { return b.isNewerVersion(a, c); } catch (e) { return "ERR:" + e.message; } });
		out.getMajorVersion = ["1.1.4", "2.0", "v1.2.3", "", null, "10.20.30.40"].map(v => { try { return b.getMajorVersion(v); } catch (e) { return "ERR:" + e.message; } });

		const origObj = { a: [1, { b: "c" }], d: { e: null } };
		const cloned = b.clone(origObj);
		cloned.a[1].b = "changed";
		out.clone = { origObj, cloned };

		// sleep 与虚拟时钟
		let sleepDone = false;
		b.sleep(500).then(() => { sleepDone = true; });
		out.sleepBefore = sleepDone;
		await env.tick(200, 2);
		out.sleepAt200 = sleepDone;
		await env.tick(400, 4);
		out.sleepAt600 = sleepDone;

		record("unknownExtra", () => typeof b.nonExistentMethod);
		return out;
	});
});

test("GM 存储、路径写入、localStorage 与剪贴板/文件下载等价", async () => {
	const opts = {
		autoInit: false,
		storage: { existKey: { x: 1 }, arrKey: [1, 2] },
		localStorageInit: { rawJson: JSON.stringify({ a: 1, b: [2] }), rawStr: "plain-text-value", badJson: "{broken" }
	};
	await runBothScenario("存储与剪贴板一致性", opts, async (env) => {
		const b = env.app.base;
		const results = {};
		results.getExist = b.getValue("existKey");
		results.getMissing = b.getValue("missing", "fallback");

		b.setValue("newKey", { nested: { ok: true }, list: [1, "2"] });
		const setResults = [];
		for (const path of [["nestedRoot", "leaf"], ["nestedRoot", "sub", "leaf"], ["nestedRoot", "sub2"]]) {
			try { b.setValue(path, 42); setResults.push({ path, ok: true }); }
			catch (e) { setResults.push({ path, error: String(e.message || e) }); }
		}
		results.setResults = setResults;
		results.getNew = b.getValue("newKey");
		results.getNested = b.getValue("nestedRoot");
		b.delValue("existKey");
		results.afterDel = b.getValue("existKey");

		results.storageJson = b.getStorage("rawJson");
		results.storageStr = b.getStorage("rawStr");
		results.storageBad = b.getStorage("badJson");
		b.setStorage("setObj", { hello: "世界", n: 3 });
		b.setStorage("setStr", "hello world");
		results.getSetObj = b.getStorage("setObj");
		results.getSetStr = b.getStorage("setStr");
		b.delStorage("rawStr");
		results.deletedLs = env.window.localStorage.getItem("rawStr");

		results.clip1 = await b.setClipboard("要复制的文本");
		results.clip2 = await b.setClipboard(12345);

		b.blobDownload(new env.window.Blob(["file-content"], { type: "text/plain" }), "测试 文件.txt");
		b.blobDownload("not a blob", "ignored.txt");
		return results;
	});
});

test("standCookies 与 standHeaders 各组合等价", async () => {
	await runBothScenario("Cookie 与 Header 标准化一致性", { autoInit: false, url: "https://pan.quark.cn/list" }, (env) => {
		const b = env.app.base;
		const cookieInputs = [
			"a=1; b=2; c=hello=world",
			["a=1; Path=/; HttpOnly", "b=2; Expires=Wed, 21 Oct 2026 07:28:00 GMT; Path=/"],
			"foo=bar, bar=baz; Path=/, sessionid=xyz123; Secure",
			"",
			null,
			undefined
		];
		const standCookies = [];
		for (const input of cookieInputs) {
			for (const type of [undefined, "cookie", "set-cookie", "Set-Cookie", "Cookie"]) {
				try { standCookies.push([input, type, b.standCookies(input, type)]); }
				catch (e) { standCookies.push([input, type, "ERR:" + e.message]); }
			}
		}

		const headerInputs = [
			{ "user-agent": "TestUA", cookie: "a=1; b=2", referer: "https://example.com/" },
			"Content-Type: application/json\r\nX-Test: 1\r\nx-test: 2\r\nSet-Cookie: sid=abc; Path=/",
			{ Cookie: "x=1", "Content-Type": "application/x-www-form-urlencoded" },
			null,
			{}
		];
		const standHeaders = [];
		for (const input of headerInputs) {
			for (const ws of [true, false]) {
				for (const wo of [true, false]) {
					for (const wc of [true, false]) {
						try { standHeaders.push(b.standHeaders(input, ws, wo, wc)); }
						catch (e) { standHeaders.push("ERR:" + e.message); }
					}
				}
			}
		}
		return { standCookies, standHeaders };
	});
});

test("HTTP get/post/head/getFinal/xmlHttpRequest 在多种响应与错误场景下等价", async () => {
	const networkPlan = [
		{ match: "api.test/ok-json", json: { errno: 0, list: [1, 2, 3], msg: "ok" } },
		{ match: "api.test/chinese-json", responseText: JSON.stringify({ message: "中文测试 🚀", code: 200 }) },
		{ match: "api.test/base64-body", responseText: btoa("{\"encoded\":true,\"v\":123}") },
		{ match: "api.test/plain-text", responseText: "plain text response 123" },
		{ match: "api.test/redirect", status: 200, responseText: "{\"redirected\":true}", finalUrl: "https://api.test/final-landing?x=1" },
		{ match: "api.test/redir302", status: 302, responseText: "", finalUrl: "https://api.test/ok-json" },
		{ match: "api.test/forbidden", status: 403, responseText: "{\"error\":403,\"msg\":\"forbidden\"}" },
		{ match: "api.test/server-error", status: 500, responseText: "Internal Server Error" },
		{ match: "api.test/timeout", kind: "timeout" },
		{ match: "api.test/net-error", kind: "error" }
	];

	await runBothScenario("HTTP 请求方法一致性", { autoInit: false, networkPlan }, async (env) => {
		const b = env.app.base;
		const out = {};
		const s = (p, ms) => env.settle(p, ms);
		out.getJson = await s(b.get("https://api.test/ok-json", { "X-Test": "yes" }, "json"));
		out.getWithOriginFalse = await s(b.get("https://api.test/ok-json", {}, "json", false));
		out.getText = await s(b.get("https://api.test/plain-text", {}, "text"));
		out.getChinese = await s(b.get("https://api.test/chinese-json", {}, "json"));
		out.get403 = await s(b.get("https://api.test/forbidden", {}, "json"));
		out.get403Text = await s(b.get("https://api.test/forbidden", {}, "text"));
		out.getNetError = await s(b.get("https://api.test/net-error", {}, "json"));

		out.postObj = await s(b.post("https://api.test/ok-json", { hello: "世界", arr: [1, 2] }, { "Content-Type": "application/json" }, "json"));
		out.postStr = await s(b.post("https://api.test/plain-text", "rawbody=1&b=2", {}, "text"));
		out.postUsp = await s(b.post("https://api.test/plain-text", new env.window.URLSearchParams("x=1&y=hello world"), {}, "text", false));
		out.postBase64 = await s(b.post("https://api.test/base64-body", null, {}, "json"));
		out.postChinese = await s(b.post("https://api.test/chinese-json", {}, {}, "json"));
		out.post500 = await s(b.post("https://api.test/server-error", "x", {}, "text"));
		out.postFull = await s(b.post("https://api.test/ok-json", { a: 1 }, {}, "json", true, true));

		out.head = await s(b.head("https://api.test/plain-text", { Referer: "https://pan.baidu.com/" }));
		out.headGet = await s(b.head("https://api.test/redirect", {}, true));
		out.headForbidden = await s(b.head("https://api.test/forbidden", {}, false));
		out.getFinal1 = await s(b.getFinal("https://api.test/redirect"));
		out.getFinal2 = await s(b.getFinal("https://api.test/redirect", {}, true, true));
		out.getFinalFull = await s(b.getFinal("https://api.test/redirect", {}, false, false));
		out.getFinalRedirect = await s(b.getFinal("https://api.test/redir302", {}, true, true));
		out.getMirrorList = [
			b.getMirrorList("https://example.com/file.zip?token=abc", ["m1.example.com", "m2.example.com"], 2),
			b.getMirrorList("https://example.com/file.zip", ["m1.example.com"], 1),
			b.getMirrorList("https://example.com/file.zip", [], 2)
		];
		out.directXhr = await new Promise((resolve) => {
			b.xmlHttpRequest({
				method: "GET", url: "https://api.test/plain-text",
				onload: (r) => resolve({ type: "load", status: r.status, text: r.responseText }),
				onerror: () => resolve({ type: "error" })
			});
			setTimeout(() => resolve({ type: "timeout-callback-fallback" }), 500);
		});
		return out;
	});
});

test("命令行转换与下载器 RPC 推送（IDM/Aria2/比特彗星/ABDM）等价", async () => {
	const rpcStorage = {
		setting_curl_terminal: "wc",
		setting_idm_rpc: "1",
		setting_aria2_rpc: [{ domain: "http://localhost", port: "6800", path: "/jsonrpc", token: "secretToken", dir: "/downloads", default: true }],
		setting_bitcomet_rpc: [{ domain: "http://localhost", port: "8080", path: "/panel/task_add_httpftp_result", authName: "admin", authPass: "pass123", dir: "/dl", default: true }],
		setting_abdm_rpc: [{ domain: "http://localhost", port: "15151", key: "abdmkey", dir: "/abdm", default: true }]
	};
	const networkPlan = [
		{ match: "jsonrpc", responseText: JSON.stringify({ jsonrpc: "2.0", id: "1", result: "2089b05ecca3d829" }) },
		{ match: "task_add", status: 200, responseText: "" },
		{ match: "15151", status: 200, responseText: "OK" }
	];

	await runBothScenario("下载器命令与推送一致性", { autoInit: false, storage: rpcStorage, networkPlan }, async (env) => {
		const { download } = env.app;
		const out = { convert: {}, push: {} };
		const link = "https://dl.example.com/path/file.zip?token=abc&x=1";
		const names = ["普通文件.zip", "file with spaces & 'quotes' (1).rar", "a\"b$c`d.mp4"];
		const headers = { "User-Agent": "pan.baidu.com", Referer: "https://pan.baidu.com/disk/main", Cookie: "BDUSS=xxx; STOKEN=yyy" };

		for (const term of ["wc", "wp", "lt", "ls", "mt"]) {
			env.window.GM_setValue("setting_curl_terminal", term);
			out.convert[term] = names.map(n => ({
				curl: download.tools.convertTo.curl(link, n, headers),
				aria2: download.tools.convertTo.aira2(link, n, headers),
				bc: download.tools.convertTo.bitcomet(link, n, headers)
			}));
		}



		out.push.bitcomet = [
			await env.settle(download.tools.sendTo.bitcomet(link, names[0], headers)),
			await env.settle(download.tools.sendTo.bitcomet(link, names[1], {}))
		];
		out.push.abdm = [
			await env.settle(download.tools.sendTo.abdm(link, names[0], headers)),
			await env.settle(download.tools.sendTo.abdm(link, names[1], {}))
		];
		out.rpcTests = {
			aria2Ok: await env.settle(env.app.base.testConnectToAria2("localhost", "6800", "/jsonrpc", "secretToken")),
			aria2EmptyPath: await env.settle(env.app.base.testConnectToAria2("localhost", "6800", "", "secretToken")),
			abdmOk: await env.settle(env.app.base.testConnectToABDM("localhost", "15151"))
		};
		return out;
	});
});

test("配置迁移、默认配置合并与热更新等价", async () => {
	const legacyStorage = {
		setting_rpc_domain: "http://192.168.1.100",
		setting_rpc_port: "6800",
		setting_rpc_path: "/jsonrpc",
		setting_rpc_token: "tok123",
		setting_rpc_dir: "/nas/dl",
		setting_terminal_type: "wp",
		setting_init_code: "865746",
		setting_init_license: "AGPL3",
		setting_init_version: "1.0.9",
		setting_theme_color: "#09AAFF",
		setting_theme_baidu: "no",
		setting_theme_ali: "yes",
		setting_theme_quark: true,
		setting_idm_rpc: JSON.stringify([{ id: "old1", default: false }, { id: "old2", default: true }])
	};
	await runBothScenario("配置迁移一致性", { autoInit: false, storage: legacyStorage }, async (env) => {
		env.app.base.initDefaultConfig();
		// 再次执行应幂等
		env.app.base.initDefaultConfig();
		return {
			idm: env.app.base.getValue("setting_idm_rpc"),
			aria2: env.app.base.getValue("setting_aria2_rpc"),
			theme: env.app.base.getValue("setting_ui_theme"),
			init: env.app.base.getValue("setting_init")
		};
	});

	const partialStorage = {
		setting_config_version: "1",
		setting_idm_rpc: [{ id: "1", default: false }, { id: "2", default: true }],
		setting_aria2_rpc: [{ domain: "http://custom", port: 1234, customField: "keepMe" }],
		setting_ui_theme: { color: "#ff0000" }
	};
	await runBothScenario("部分配置合并一致性", { autoInit: false, storage: partialStorage }, async (env) => {
		env.app.base.initDefaultConfig();
		env.app.base._idmHotUpdate();
		return { idm: env.app.base.getValue("setting_idm_rpc") };
	});
});
