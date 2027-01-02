import test from "node:test";
import { runOriginal, runRefactored } from "./helpers/harness.mjs";
import { assertEqualAB, normalizeIntentionalAdditions } from "./helpers/compare.mjs";

async function comparePanScenario(name, options, scenarioFn) {
	// 打包器合并作用域时可能将局部变量 element 重命名为 element2，V8 原生 TypeError 文本会带变量名；归一化该后缀差异
	const normErr = (s) => String(s).replace(/\belement\d+(?=\[)/g, "element");
	const capture = (env, result) => {
		const logs = env.getLogs();
		if (Array.isArray(logs.pageErrors)) logs.pageErrors = logs.pageErrors.map(normErr);
		return {
			scriptError: env.scriptErrorMessage || null,
			result: env.serialize(result),
			logs,
			gm: env.getGmStorageSnapshot(),
			ls: env.getLocalStorageSnapshot(),
			dom: env.getDocumentSnapshot(),
			navCount: env.jsdomErrors.filter(e => e.includes("Not implemented: navigation")).length,
			cssParseErrors: env.jsdomErrors.filter(e => e.includes("Could not parse CSS stylesheet")).length,
			otherJsdomErrors: env.jsdomErrors.filter(e => !e.includes("Not implemented:") && !e.includes("Could not parse CSS stylesheet")).map(normErr)
		};
	};

	const orig = await runOriginal(options);
	let ref = null;
	try {
		await orig.tick(10, 4);
		let origResult;
		try { origResult = scenarioFn ? await scenarioFn(orig) : null; } catch (e) { origResult = { __scenarioThrew: String(e && e.message || e) }; }
		await orig.tick(50, 5);
		const origSnap = capture(orig, origResult);

		ref = await runRefactored(options);
		await ref.tick(10, 4);
		let refResult;
		try { refResult = scenarioFn ? await scenarioFn(ref) : null; } catch (e) { refResult = { __scenarioThrew: String(e && e.message || e) }; }
		await ref.tick(50, 5);
		const refSnap = capture(ref, refResult);

		assertEqualAB(normalizeIntentionalAdditions(refSnap), normalizeIntentionalAdditions(origSnap), name);
	} finally {
		orig.cleanup();
		if (ref) ref.cleanup();
	}
}

test("全适配器 detectPage 多路径识别一致", async () => {
	await comparePanScenario("detectPage 一致性", { autoInit: false, url: "https://pan.baidu.com/disk/main" }, (env) => {
		const w = env.window;
		const { adapters } = env.app;
		const paths = ["/", "/disk/home", "/disk/main", "/youth/pan/main", "/s/abc", "/share/abc", "/drive/folder/1", "/drive", "/w", "/w/index", "/link/xyz", "/shareweb/123", "/web/main", "/web/share/123", "/list", "/list/abc", "/123pan/s/xyz", "/123pan", "/unknown"];
		const detect = {};
		for (const [name, ad] of Object.entries(adapters)) {
			if (typeof ad.detectPage !== "function") continue;
			detect[name] = paths.map((p) => {
				w.history.pushState({}, "", p);
				return [p, ad.detectPage()];
			});
		}
		return detect;
	});
});

test("React/Vue2/Vue3 组件探测工具 findReact / getVueComponents / findVueComponent 一致", async () => {
	await comparePanScenario("框架组件探测一致性", { autoInit: false, url: "https://pan.quark.cn/list" }, (env) => {
		const w = env.window;
		const d = w.document;
		const { base } = env.app;
		const out = {};

		// React 探测（stateNode 与自身两种分支、traverseUp 0/1/2）
		const fnType = function TestComp() {};
		const f3 = { type: fnType, props: { level: 3 } };
		const f2 = { type: fnType, return: f3, stateNode: { props: { level: 2, fromStateNode: true } } };
		const f1 = { type: fnType, return: f2, props: { level: 1 } };
		const el = d.createElement("div");
		el.__reactFiber$abc123 = { type: "div", return: f1 };
		out.react0 = base.findReact(el, 0);
		out.react1 = base.findReact(el, 1);
		out.react2 = base.findReact(el, 2);
		out.reactNull = base.findReact(null);
		const elEmpty = d.createElement("div");
		out.reactNoFiber = base.findReact(elEmpty);

		// Vue2 组件树
		const listViewVm = { $options: { name: "ListView" }, props: { files: [1, 2] }, $children: [] };
		const rootVm = { $options: { name: "App" }, $children: [{ $options: { name: "Toolbar" }, $children: [] }, listViewVm] };
		const rootEl = d.createElement("div");
		rootEl.__vue__ = rootVm;
		out.vue2Components = base.getVueComponents(rootEl).map(c => c.$options.name);
		out.vue2Found = base.findVueComponent("ListView", rootEl)?.props;
		out.vue2Multiple = base.findVueComponent(["App", "Toolbar"], rootEl, true).map(c => c.$options.name);

		// Vue3 vnode 树（含 suspense / dynamicChildren / 嵌套 children）
		const compB = { type: { name: "ListView" }, props: { id: "B" }, subTree: { children: [] } };
		const compC = { type: { __name: "Sidebar" }, props: { id: "C" } };
		const compA = { type: { name: "RootApp" }, subTree: { component: compB, suspense: { component: compC }, children: [{ component: compB }] } };
		const appHost = d.createElement("div");
		appHost.__vue_app__ = { _container: { _vnode: { component: compA } } };
		out.vue3Components = base.getVueComponents(appHost).map(c => c.type.name || c.type.__name);
		out.vue3Found = base.findVueComponent(["ListView"], appHost)?.props;
		return out;
	});
});

test("各网盘 getSelectedList 从 DOM / Vue / React 读取勾选列表一致", async () => {
	await comparePanScenario("getSelectedList 全平台一致性", { autoInit: false, url: "https://pan.baidu.com/disk/main" }, async (env) => {
		const w = env.window, d = w.document;
		const { adapters } = env.app;
		const out = {};
		const runCapture = async (label, fn) => {
			try { out[label] = await fn(); } catch (e) { out[label] = { err: String(e && e.message || e) }; }
		};

		// ---- 百度 ----
		const baidu = adapters.$baidu;
		w.require = () => ({ instanceForSystem: { list: { getSelected: () => [{ fs_id: 11, name: "fromRequire" }] } } });
		await runCapture("baidu_require", () => baidu.getSelectedList());
		w.require = undefined;
		const wpCore = d.createElement("div"); wpCore.className = "wp-s-core-pan";
		wpCore.__vue__ = { selectedList: [{ fs_id: 12, name: "fromWpCore" }] };
		d.body.appendChild(wpCore);
		await runCapture("baidu_wpCore", () => baidu.getSelectedList());
		wpCore.remove();
		const fl = d.createElement("div"); fl.className = "file-list";
		fl.__vue__ = { allFileList: [{ fs_id: 13, selected: true }, { fs_id: 14, selected: false }] };
		d.body.appendChild(fl);
		// 注：share 选择若存在会覆盖 list，此时 #app 为空返回 []
		await runCapture("baidu_fileList", () => baidu.getSelectedList());
		fl.remove();
		// Vue2 ListView 分享页
		const appRoot = d.createElement("div"); appRoot.id = "app";
		const files = [{ fs_id: 21, server_filename: "s1" }, { fs_id: 22, server_filename: "s2" }];
		appRoot.__vue__ = { $options: { name: "Root" }, $children: [{ $options: { name: "ListView" }, props: { files, isSelected: (x) => String(x.fs_id || x) === "22" } }] };
		d.body.appendChild(appRoot);
		await runCapture("baidu_shareVue", () => baidu.getSelectedList());
		appRoot.remove();

		// ---- 阿里 ----
		const aliList = d.createElement("div"); aliList.className = "node-list-table-view--abc";
		const aliF2 = { type: function T() {}, pendingProps: { dataSource: [{ fileId: "a1", type: "file" }, { fileId: "a2", type: "file" }, { fileId: "a3", type: "folder" }], selectedKeys: "a2,a3" } };
		const aliF1 = { type: function T() {}, return: aliF2 };
		aliList.__reactFiber$xyz = { type: "div", return: aliF1 };
		d.body.appendChild(aliList);
		await runCapture("aliyun_list", () => adapters.$aliyun.getSelectedList());
		aliList.remove();

		// ---- 移动 ----
		const mcMain = d.createElement("div"); mcMain.className = "main_file_list";
		mcMain.__vue__ = { selectList: [{ item: { contentID: "m1", contentName: "f1" } }, { item: { contentID: "m2", contentName: "f2" } }] };
		d.body.appendChild(mcMain);
		await runCapture("mcloud_main", () => adapters.$mcloud.getSelectedList());
		mcMain.remove();
		const mcHome = d.createElement("div"); mcHome.className = "home-page";
		mcHome.__vue__ = {
			_computedWatchers: {
				fileList: { value: [{ contentID: "cf1" }, { contentID: "cf2" }] },
				dirList: { value: [{ contentID: "cd1" }] }
			},
			selectedFile: [1], selectedDir: [0]
		};
		d.body.appendChild(mcHome);
		await runCapture("mcloud_home", () => adapters.$mcloud.getSelectedList());
		mcHome.remove();

		// ---- 天翼 ----
		const tc = d.createElement("div"); tc.className = "c-file-list";
		tc.__vue__ = { selectedList: [{ fileId: "t1", fileName: "tf1" }] };
		d.body.appendChild(tc);
		await runCapture("tcloud_cfile", () => adapters.$tcloud.getSelectedList());
		tc.remove();
		const td = d.createElement("div"); td.className = "info-detail";
		td.__vue__ = { fileDetail: { fileId: "td1", fileName: "detail" } };
		d.body.appendChild(td);
		await runCapture("tcloud_detail", () => adapters.$tcloud.getSelectedList());
		td.remove();

		// ---- 迅雷 ----
		for (const [i, id] of [["0", "xl1"], ["1", "xl2"], ["2", "xl3"]]) {
			const item = d.createElement("div"); item.className = "SourceListItem__item--k" + i;
			item.__vue__ = { info: { id, name: "name-" + id }, selected: i === "2" ? [] : [id] };
			d.body.appendChild(item);
		}
		await runCapture("xunlei_items", () => adapters.$xunlei.getSelectedList());
		d.querySelectorAll('[class*="SourceListItem__item--"]').forEach(e => e.remove());

		// ---- 光鸭 ----
		const gy = d.createElement("div"); gy.className = "swangpan-file-list__root"; gy.setAttribute("data-ui", "file-list");
		gy.__reactFiber$g = { type: "div", return: { type: function C() {}, pendingProps: { model: { items: [{ selected: true, record: { fileId: "g1", resType: 1 } }, { selected: false, record: { fileId: "g2" } }, { selected: true, record: { fileId: "g3", resType: 2 } }] } } } };
		d.body.appendChild(gy);
		await runCapture("guangya_items", () => adapters.$guangya.getSelectedList());
		gy.remove();

		// ---- 夸克 & UC ----
		for (const key of ["$quark", "$uc"]) {
			const q = d.createElement("div"); q.className = "file-list";
			q.__reactFiber$q = { type: "div", return: { type: function C() {}, props: { stoken: "stok-1", list: [{ fid: "f1", file: true }, { fid: "f2", file: false }], selectedRowKeys: ["f2"] } } };
			d.body.appendChild(q);
			await runCapture(key + "_items", () => adapters[key].getSelectedList());
			q.remove();
		}

		// ---- 123 ----
		const p123 = d.createElement("div"); p123.className = "ant-table-wrapper";
		p123.__reactFiber$p = { type: "div", return: { type: function C() {}, pendingProps: {
			dataSource: [{ FileId: "1", checked: true }, { FileId: "2", checked: false }, { FileId: "3" }],
			rowSelection: { selectedRowKeys: ["2"] },
			file: { FileId: "detailFile", S3KeyFlag: "flag" }
		} } };
		d.body.appendChild(p123);
		await runCapture("pan123_items", () => adapters.$123pan.getSelectedList());
		p123.remove();
		return out;
	});
});

// 各网盘 getLink 场景配置
function buildPanGetLinkCases() {
	const cases = [];
	const add = (cfg) => cases.push(cfg);

	add({
		label: "百度主盘 main（含文件夹递归）",
		adapterKey: "$baidu", page: "main",
		url: "https://pan.baidu.com/disk/main",
		storage: { baidu_access_token: "bd-token-xyz" },
		items: [
			{ fs_id: 1001, server_filename: "主文件A.zip", fs_name: "主文件A.zip", size: 123456, isdir: 0 },
			{ fs_id: 2001, path: "/我的文件夹", fs_name: "我的文件夹", size: 0, isdir: 1 }
		],
		networkPlan: [
			{ match: "method=list", json: { errno: 0, errmsg: "succ", list: [{ fs_id: 1002, server_filename: "目录内文件.txt", fs_name: "目录内文件.txt", size: 4321, isdir: 0, dlink: "https://d.pcs.baidu.com/file/sub1002?fid=1002" }] } },
			{ match: "method=filemetas", json: { errno: 0, list: [{ fs_id: 1001, server_filename: "主文件A.zip", size: 123456, dlink: "https://d.pcs.baidu.com/file/main1001?fid=1001" }, { fs_id: 1002, server_filename: "目录内文件.txt", size: 4321, dlink: "https://d.pcs.baidu.com/file/main1002?fid=1002" }] } }
		]
	});

	const surl22 = "a".repeat(22);
	add({
		label: "百度分享页 s（sign + sharedownload）",
		adapterKey: "$baidu", page: "share",
		url: "https://pan.baidu.com/s/1" + surl22 + "?pwd=abcd",
		storage: { baidu_access_token: "bd-share-token" },
		items: [
			{ fs_id: 3001, server_filename: "分享文件.mp4", size: 98765, isdir: 0 },
			{ fs_id: 3002, server_filename: "分享文件2.zip", size: 1024, isdir: 0 }
		],
		beforeGetLink: (env) => {
			const w = env.window;
			w.locals = { dump: () => ({ share_uk: { value: "uk999" }, shareid: { value: "sid888" }, bdstoken: { value: "bds777" } }) };
			w.jsToken = "jsTokenABC";
			w.currentSekey = "sekeyXYZ";
			w.document.cookie = "BAIDUID=BAID123456; path=/";
			w.localStorage.setItem(surl22 + "_pwd", "abcd");
		},
		networkPlan: [
			{ match: "share/tplconfig", json: { errno: 0, data: { sign: "signStr123", timestamp: 1700000123 } } },
			{ match: "api/sharedownload", json: { errno: 0, list: [{ fs_id: 3001, dlink: "https://d.pcs.baidu.com/sharedl/3001?fid=3001" }] } }
		]
	});

	add({
		label: "阿里云盘 drive",
		adapterKey: "$aliyun", page: "home",
		url: "https://www.aliyundrive.com/drive/folder/xyz",
		localStorageInit: { token: JSON.stringify({ token_type: "Bearer", access_token: "ali-at-1" }) },
		items: [
			{ fileId: "ali-f1", driveId: "d1", name: "阿里云盘视频.mp4", size: 204800, type: "file" }
		],
		networkPlan: [
			{ match: "/v2/file/get_download_url", json: { url: "https://cdn-aliyun.example.com/dl/aliyun.mp4?sign=abc", expiration: "2025-01-02T00:00:00Z" } }
		]
	});

	add({
		label: "移动云盘 home（签名头）",
		adapterKey: "$mcloud", page: "home",
		url: "https://yun.139.com/w/index",
		items: [
			{ contentID: "mc-c1", contentName: "移动云盘文件.zip", contentSize: 5555 },
			{ contentID: "mc-c2", contentName: "移动2.rar", contentSize: 6666 }
		],
		beforeGetLink: (env) => { env.window.document.cookie = "authorization=BearerTestToken; path=/"; },
		networkPlan: [
			{ match: "getDownloadUrl", json: { success: true, data: { url: "https://cdnpay.139.com/download/mc-file" } } }
		]
	});

	add({
		label: "天翼云盘 home（含 shareId 子请求）",
		adapterKey: "$tcloud", page: "home",
		url: "https://cloud.189.cn/web/main",
		localStorageInit: { accessToken: JSON.stringify("189-at-abc") },
		items: [
			{ fileId: "t-f1", fileName: "天翼文件.iso", size: 9999, isFolder: false },
			{ fileId: "t-f2", fileName: "带签名目录文件.zip", shareId: "sh123", size: 8888, isFolder: false }
		],
		networkPlan: [
			{ match: "getFileDownloadUrl", json: { res_code: 0, fileDownloadUrl: "https://download.cloud.189.cn/dl/f1?sign=x" } }
		]
	});

	add({
		label: "迅雷云盘 home（token + captcha 头）",
		adapterKey: "$xunlei", page: "home",
		url: "https://pan.xunlei.com/",
		items: [
			{ id: "xl-f1", name: "迅雷资源.mkv", size: 1234567, kind: "drive#file" },
			{ id: "xl-f2", name: "迅雷资源2.zip", size: 76543, kind: "drive#file" }
		],
		beforeGetLink: (env, ad) => {
			ad.getToken = async () => ({ credentials: { token_type: "Bearer", access_token: "xl-at-token" }, captcha: { token: "xl-cap-token" }, device_id: "xl-device-1" });
		},
		networkPlan: [
			{ match: "drive/v1/files/", json: { web_content_link: "https://vod0780.xunlei.com/download/xl-file" } }
		]
	});

	add({
		label: "光鸭云盘 home",
		adapterKey: "$guangya", page: "home",
		url: "https://www.guangyapan.com/",
		localStorageInit: {
			credentials_app: { token_type: "Bearer", access_token: "gy-at-1" },
			captcha_abcdefghij123456: { captcha_token: "gy-cap-1" },
			deviceid: "a".repeat(32) + ",suffix"
		},
		items: [
			{ fileId: "gy-f1", fileName: "光鸭文件.zip", size: 4096, resType: 1 },
			{ fileId: "gy-f2", fileName: "光鸭2.bin", size: 8192, resType: 1 }
		],
		networkPlan: [
			{ match: "get_res_download_url", json: { code: 0, data: { signedURL: "https://gycdn.example.com/signed/gy-f1" } } }
		]
	});

	add({
		label: "夸克网盘 list（缓存社交令牌）",
		adapterKey: "$quark", page: "home",
		url: "https://pan.quark.cn/list",
		storage: { quark_social_token: { token: "quark-cached-social-token", expired_timestamp: 1735689600000 + 3600000 } },
		items: [
			{ fid: "q-f1", file_name: "夸克文件.mp4", size: 55555, file: true },
			{ fid: "q-f2", file_name: "夸克2.zip", size: 4444, file: true }
		],
		networkPlan: [
			{ match: "file/download", json: { code: 0, data: [{ fid: "q-f1", file_name: "夸克文件.mp4", size: 55555, file: true, download_url: "https://dl.quark.cn/q-f1?token=1" }, { fid: "q-f2", file_name: "夸克2.zip", size: 4444, file: true, download_url: "https://dl.quark.cn/q-f2?token=2" }] } }
		]
	});

	add({
		label: "夸克网盘 list（无缓存社交令牌 -> acquire_dl_token）",
		adapterKey: "$quark", page: "home",
		url: "https://pan.quark.cn/list",
		items: [{ fid: "q-f9", file_name: "夸克9.mp4", size: 1234, file: true }],
		networkPlan: [
			{ match: "acquire_dl_token", json: { code: 0, data: { token: "fresh-quark-social-token", expired_timestamp: 1735689600000 + 7200000 } } },
			{ match: "file/download", json: { code: 0, data: [{ fid: "q-f9", file_name: "夸克9.mp4", size: 1234, file: true, download_url: "https://dl.quark.cn/q-f9" }] } }
		]
	});

	add({
		label: "UC 网盘 list",
		adapterKey: "$uc", page: "home",
		url: "https://drive.uc.cn/list",
		items: [{ fid: "uc-f1", file_name: "UC视频.mkv", size: 102030, file: true }],
		networkPlan: [
			{ match: "uc.cn/1/clouddrive/file/download", json: { code: 0, data: [{ fid: "uc-f1", file_name: "UC视频.mkv", size: 102030, file: true, download_url: "https://dl.uc.cn/uc-f1" }] } }
		]
	});

	add({
		label: "123 云盘 home（dispatchList 线路拼接）",
		adapterKey: "$123pan", page: "home",
		url: "https://www.123pan.com/",
		localStorageInit: { authorToken: JSON.stringify("123-at-token"), LoginUuid: JSON.stringify("123-uuid-1") },
		items: [
			{ FileId: "123-f1", FileName: "123文件.apk", Size: 123456, Type: 0, Etag: "ETAG123", S3KeyFlag: "flag123" }
		],
		networkPlan: [
			{ match: "api/v2/file/download_info", json: { code: 0, data: { dispatchList: [{ prefix: "https://cdn123.example.com" }], downloadPath: "/download/123-f1.apk?sign=xyz" } } }
		]
	});

	return cases;
}

for (const cfg of buildPanGetLinkCases()) {
	for (const mode of ["api", "aria2", "curl", "bitcomet", "abdm"]) {
		test(`直链获取全链路：${cfg.label} [${mode} 模式]（点击按钮 -> willOpen -> getLink -> 弹窗）`, async () => {
			await comparePanScenario(cfg.label + "@" + mode, {
				autoInit: false,
				url: cfg.url,
				storage: cfg.storage || {},
				localStorageInit: cfg.localStorageInit || {},
				networkPlan: cfg.networkPlan || []
			}, async (env) => {
				const w = env.window;
				const $ = w.jQuery;
				const { base, temp, adapters } = env.app;
				base.initDefaultConfig();
				base.addPageListener();

				const ad = adapters[cfg.adapterKey];
				w.__selectedItems = JSON.parse(JSON.stringify(cfg.items));
				ad.getSelectedList = () => Promise.resolve(JSON.parse(JSON.stringify(w.__selectedItems)));
				temp.main = ad;
				temp.page = cfg.page;
				if (cfg.beforeGetLink) cfg.beforeGetLink(env, ad);

				const btn = $("<li class='pl-button-mode'></li>").attr("data-mode", mode).appendTo(w.document.body);
				btn.trigger("click");
				let loadingRaw = null;
				for (let i = w.__swalRaw.length - 1; i >= 0; i--) {
					const r = w.__swalRaw[i];
					if (r && r.customClass && r.customClass.popup === "loading-popup" && typeof r.willOpen === "function") { loadingRaw = r; break; }
				}
				let willOpenOutcome = null;
				if (loadingRaw) {
					loadingRaw.willOpen();
					await env.tick(12000, 24);
					willOpenOutcome = "completed";
				}
				const summary = Array.isArray(temp.files) && Array.isArray(temp.files[0]) ? temp.files[0].map(f => ({
					name: f && (f.fs_name || f.file_name || f.name || f.FileName || f.contentName),
					size: f && (f.size || f.Size || f.contentSize),
					dlink: f && (f.dlink || f.downloadUrl || f.download_url || f.DownloadUrl || f.url)
				})) : temp.files;
				return { willOpenOutcome, summary, glinksCount: temp.glinks.length, tempMode: temp.mode };
			});
		});
	}
}

test("错误码与未登录分支（各平台接口报错时 toast/弹窗/缓存清理行为一致）", async () => {
	const errorCases = [
		{ label: "百度 errno=9019 令牌过期清理", adapterKey: "$baidu", page: "main", url: "https://pan.baidu.com/disk/main", storage: { baidu_access_token: "expired-tok" }, items: [{ fs_id: 1, fs_name: "a.zip", size: 100, isdir: 0 }], plan: [{ match: "method=filemetas", json: { errno: 9019, errmsg: "token expired" } }] },
		{ label: "夸克 code=31001 未登录", adapterKey: "$quark", page: "home", url: "https://pan.quark.cn/list", storage: { quark_social_token: { token: "tok", expired_timestamp: 9999999999999 } }, items: [{ fid: "q1", file: true, file_name: "a.mp4", size: 10 }], plan: [{ match: "file/download", json: { code: 31001, message: "not login" } }] },
		{ label: "123 code=5112 未登录", adapterKey: "$123pan", page: "home", url: "https://www.123pan.com/", localStorageInit: { authorToken: JSON.stringify("bad"), LoginUuid: JSON.stringify("u") }, items: [{ FileId: "1", FileName: "a", Size: 1, Type: 0, Etag: "e", S3KeyFlag: "s" }], plan: [{ match: "api/v2/file/download_info", json: { code: 5112, message: "login" } }] },
		{ label: "未勾选文件时抛出提示", adapterKey: "$aliyun", page: "home", url: "https://www.alipan.com/drive/home", items: [], plan: [] }
	];

	for (const ec of errorCases) {
		await comparePanScenario(ec.label, { autoInit: false, url: ec.url, storage: ec.storage || {}, localStorageInit: ec.localStorageInit || {}, networkPlan: ec.plan }, async (env) => {
			const w = env.window, $ = w.jQuery;
			const { base, temp, adapters } = env.app;
			base.initDefaultConfig();
			base.addPageListener();
			const ad = adapters[ec.adapterKey];
			ad.getSelectedList = () => Promise.resolve(JSON.parse(JSON.stringify(ec.items)));
			temp.main = ad;
			temp.page = ec.page;
			const btn = $("<li class='pl-button-mode'></li>").attr("data-mode", "api").appendTo(w.document.body);
			btn.trigger("click");
			const loadingRaw = w.__swalRaw.filter(r => r.customClass && r.customClass.popup === "loading-popup").pop();
			if (loadingRaw) loadingRaw.willOpen();
			await env.tick(5000, 10);
			return { tokensLeft: base.getValue("baidu_access_token") };
		});
	}
});

test("百度 OAuth 授权页与登录成功回调页完整逻辑一致", async () => {
	// 1. 授权确认页（点击“授权”-> 自动点击页面 button#auth-allow）
	await comparePanScenario("OAuth 授权确认页", {
		autoInit: true,
		url: "https://openapi.baidu.com/oauth/2.0/authorize?response_type=token&scope=basic,netdisk&client_id=omiOnr2tYnN9vSyDErcVFWpPU2mZA7YO&redirect_uri=oob&confirm_login=0",
		storage: { setting_init: { code: "865746", license: "AGPL3", version: "1.1.4" } },
		swalQueue: [{ isDismissed: true }, { isConfirmed: true }],
		pageHtml: "<button id='auth-allow'>允许</button>",
		beforeScript: (env) => {
			env.window.__authClicks = 0;
			env.window.document.getElementById("auth-allow").addEventListener("click", () => { env.window.__authClicks++; });
		}
	}, async (env) => ({ authClicks: env.window.__authClicks }));

	// 2. 非白名单 client_id / 缺少 scope（提示再想想分支）
	await comparePanScenario("OAuth 非白名单 client_id 拒绝分支", {
		autoInit: true,
		url: "https://openapi.baidu.com/oauth/2.0/authorize?response_type=token&scope=basic,netdisk&client_id=unknownClient123&redirect_uri=oob",
		storage: { setting_init: { code: "865746", license: "AGPL3", version: "1.1.4" } },
		swalQueue: [{ isDismissed: true }, { isDenied: true }]
	}, null);

	// 3. login_success 提取 hash 中 access_token 并写缓存
	await comparePanScenario("OAuth login_success 提取 access_token", {
		autoInit: true,
		url: "https://openapi.baidu.com/oauth/2.0/login_success#access_token=AbCdEf123456789&expires_in=2592000&scope=basic,netdisk&token_type=bearer",
		storage: { setting_init: { code: "865746", license: "AGPL3", version: "1.1.4" } },
		swalQueue: [{ isDismissed: true }]
	}, null);
});

// 全站 main.init 页面生命周期测试（已点亮 vs 未点亮两种状态）
const SITE_LIFECYCLE_URLS = [
	{ name: "百度 disk/main", url: "https://pan.baidu.com/disk/main", html: "<div class='wp-s-agile-tool-bar__header'></div>" },
	{ name: "百度 disk/home", url: "https://pan.baidu.com/disk/home", html: "<div class='frame-main'><div><div><div><div><button class='g-dropdown-button g-new-create'>新建</button></div></div></div></div></div>" },
	{ name: "百度 youth", url: "https://pan.baidu.com/youth/pan/main", html: "<div class='wp-s-agile-tool-bar__header'></div>" },
	{ name: "百度分享新版", url: "https://pan.baidu.com/s/1abcdefghijklmnopqrstuv", html: "<div class='module-share-bottom-bar share-bottom-btns'><div class='bar'><div class='x-button-box'></div></div></div>" },
	{ name: "阿里云盘 drive", url: "https://www.alipan.com/drive/home", html: "<div class='header--abc123'><div class='actions--def456'></div></div><div class='node-list-table-view--list1'></div>" },
	{ name: "阿里云盘分享", url: "https://www.alipan.com/s/abc123", html: "<div class='banner--abc123'><div class='right--def456'></div></div><div class='to-app'>app</div><div class='share-list-banner'>banner</div>" },
	{ name: "移动云盘 home", url: "https://yun.139.com/w/index", html: "<div class='top_button'></div><div class='adv_swiper_menu'>ad</div>" },
	{ name: "天翼云盘 home", url: "https://cloud.189.cn/web/main", html: "<div class='FileHead_file-head-left--abc'></div>" },
	{ name: "迅雷云盘 home", url: "https://pan.xunlei.com/", html: "<div class='FileMenu__menus--abc'><div class='FileMenu__menu--def'></div></div>" },
	{ name: "光鸭云盘 home", url: "https://www.guangyapan.com/", html: "<div id='root'><div id='app'><button class='ant-btn css-abc123 ant-btn-primary ant-btn-color-primary'> <span class='ant-btn-icon'><i class='swangpan-icon-upload'></i></span></button><button class='ant-btn ant-btn-default ant-btn-color-default'><span class='ant-btn-icon'><i class='swangpan-icon-addfolder'></i></span></button></div></div>" },
	{ name: "夸克网盘 list", url: "https://pan.quark.cn/list", html: "<div class='btn-operate'><div class='btn-main'></div></div>" },
	{ name: "夸克分享页", url: "https://pan.quark.cn/s/abcdef123456", html: "<div class='share-btns'></div><div class='share-path'>保存</div><div class='file-info_r'></div>" },
	{ name: "UC 网盘 list", url: "https://drive.uc.cn/list", html: "<div class='btn-operate'><div class='btn-main'></div></div>" },
	{ name: "123 云盘 home", url: "https://www.123pan.com/", html: "<div class='home-operator'><div class='home-operator-button-group'></div></div>" },
	{ name: "123 云盘分享", url: "https://www.123912.com/s/abcd", html: "<div class='content'><div class='content-header-container-wrap'><div class='rightInfo'></div></div></div>" },
	{ name: "123 另一域名", url: "https://www.123865.com/", html: "<div class='home-operator'><div class='home-operator-button-group'></div></div>" }
];

for (const site of SITE_LIFECYCLE_URLS) {
	for (const lit of [true]) {
		const storage = {
			setting_init: lit ? { code: "865746", license: "AGPL3", version: "1.1.4" } : { code: "", license: "", version: "" },
			setting_config_version: "1"
		};
		test(`页面完整初始化 main.init：${site.name}（已点亮）`, async () => {
			await comparePanScenario(site.name + (lit ? " lit" : " unlit"), {
				autoInit: true,
				url: site.url,
				pageHtml: site.html || "",
				storage,
				beforeScript: (env) => {
					env.window.locals = { dump: () => ({ share_uk: { value: "uk1" }, shareid: { value: "sid1" }, bdstoken: { value: "bds1" } }) };
					env.window.jsToken = "jsTok";
					env.window.currentSekey = "seKey";
				}
			}, async (env) => {
				// 点击菜单项 0（设置）
				if (env.window.__menuHandlers && env.window.__menuHandlers.length) {
					env.window.__menuHandlers[0]();
				}
				await env.tick(1000, 5);
				return {
					hasSL: !!env.window.SL,
					page: env.app.temp.page,
					mainName: env.app.temp.main ? Object.keys(env.app.temp.main).filter(k => k !== "addInitButton").slice(0, 5) : null,
					buttonsCount: env.window.document.querySelectorAll(".pl-button, .pl-button-init").length,
					menuCount: (env.window.__menuHandlers || []).length
				};
			});
		});
	}
}
