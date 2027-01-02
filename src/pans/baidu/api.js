/**
 * 百度网盘接口请求、文件列表递归与直链解析
 */

import { base } from "../../core/base/index.js";
import { config } from "../../core/config.js";
import { message } from "../../core/message.js";
import { $doc, temp } from "../../core/state.js";
import { download } from "../../download/index.js";
import { getYouthLink } from "./youth.js";

export const apiMethods = {
		async getToken() {
			$doc.find(".loading-popup .loading-title").html(`令牌获取中`);
			$doc.find(".loading-popup .swal2-html-container").html(`<div>正在获取授权状态~</div>`);
			// 获取授权状态
			const authorize = await base.getFinal(config.$baidu.api.getAccessToken, { Origin: "", Referer: "" }, true);
			let accessToken;
			// 判断授权情况
			if (authorize.includes("authorize")) {
				$doc.find(".loading-popup .loading-title").html(`授权获取中`);
				$doc.find(".loading-popup .swal2-html-container").html(`<div>正在获取授权页面~</div>`);
				// 没授权，先获取授权的页面
				const html = await base.get(config.$baidu.api.getAccessToken, {}, "text", false);
				// 提取页面的发送确认授权的参数
				const bdstoken = html.match(/name="bdstoken"\s+value="([^"]+)"/)?.[1];
				const client_id = html.match(/name="client_id"\s+value="([^"]+)"/)?.[1];
				const data = {
					grant_permissions_arr: "netdisk",
					bdstoken: bdstoken,
					client_id: client_id,
					response_type: "token",
					display: "page",
					grant_permissions: "basic,netdisk"
				};
				$doc.find(".loading-popup .swal2-html-container").html(`<div>正在自动确认授权~</div>`);
				// 发送请求达到自动进行授权
				await base.post(config.$baidu.api.getAccessToken, base.stringify(data), { Origin: "", Referer: "", "Content-Type": "application/x-www-form-urlencoded" });
				// 再次获取授权状态
				const res2 = await base.getFinal(config.$baidu.api.getAccessToken, { Origin: "", Referer: "" }, true);
				accessToken = res2.match(/access_token=([^&]+)/)?.[1];
			} else if (authorize.includes("access_token=")) {
				accessToken = authorize.match(/access_token=([^&]+)/)?.[1];
			}
			// 统一处理令牌结果
			$doc.find(".loading-popup .loading-title").html(`令牌获取中`);
			if (accessToken) {
				$doc.find(".loading-popup .swal2-html-container").html(`<div>授权成功，令牌已缓存~</div>`);
				base.setValue("baidu_access_token", accessToken);
				return accessToken;
			} else {
				return ""
			};
		},

		async getShareData() {
			// 前置
			const url = new URL(location.href);
			const locals = unsafeWindow?.locals?.dump?.();

			// 参数们
			const surl = url.pathname.split('/').pop().replace(/^1(.{22})$/, '$1');
			const pwd = localStorage.getItem(`${surl}_pwd`) || localStorage.getItem(`1${surl}_pwd`) || url.searchParams.get('pwd');
			const baidu_id = document?.cookie?.split?.('BAIDUID=')?.[1]?.split?.(';')?.[0];
			const share_uk = locals?.share_uk?.value;
			const share_id = locals?.shareid?.value;
			const bds_token = locals?.bdstoken?.value;
			const js_token = unsafeWindow?.jsToken;
			const se_key = unsafeWindow?.currentSekey || unsafeWindow?.cache?.list?.config?.params?.sekey;

			return {
				share: {
					id: share_id,
					url: surl,
					pwd: pwd,
					uk: share_uk,
				},
				baidu: {
					id: baidu_id,
					token: bds_token
				},
				jsToken: js_token,
				sekey: se_key
			}
		},

		async getFilesUrl(items, token) {
			if (base.isType(items) !== "array") return [];
			items = items.filter(item => !item.isdir);

			const size = 50;
			let proc = 0;

			const pending = items.filter(item => {
				const idx = temp.glinks.findIndex(c => c.id == item.fs_id);
				if (idx === -1) return true;

				const cached = temp.glinks[idx];
				if (cached.expires > Date.now()) {
					Object.assign(item, cached.data);
					proc++;
					return false;
				}

				temp.glinks.splice(idx, 1); // 过期删除
				return true;
			});

			for (let i = 0; i < pending.length; i += size) {
				// 当前批次
				const batch = pending.slice(i, i + size);
				const fsids = JSON.stringify(batch.map(item => item.fs_id));

				const url = new URL(config.$baidu.api.getLink);
				url.searchParams.set("fsids", fsids);
				url.searchParams.set("access_token", token);

				const res = await base.get(url, { "User-Agent": config.$baidu.api.ua.downloadLink });

				if (!res || res.errno !== 0 || !res.list) {
					if (res.errno === 112) throw new Error("提示：<br/>页面已过期，请刷新后重试~<br/>代码：" + res.errno);
					if (res.errno === 9013) throw new Error("提示：<br/>您的账号已被限制获取直链。<br/>可尝试修改密码以解除~<br/>代码：" + res.errno);
					if (res.errno === 9019) {
						base.delValue("baidu_access_token");
						throw new Error("提示：<br/>访问令牌已过期，再获取一次吧~<br/>代码：" + res.errno);
					}
					if (res.errno || res.errmsg) {
						batch.forEach(item => item.dlink = `获取下载地址失败，${(res.errno || res.errmsg) ? "服务器说：" + (res.errno && res.errmsg ? res.errno + " - " + res.errmsg : (res.errmsg || res.errno)) + "。" : "刷新后再试试吧~"}`);
					} else {
						throw new Error("提示：<br/>获取下载地址失败，刷新网页后再试试吧~");
					}
				}

				batch.forEach(_item => {
					const item = res?.list?.find?.(li => li.fs_id == _item.fs_id);
					if (item) {
						Object.assign(_item, item);
						temp.glinks.push({ id: _item.fs_id, expires: (Date.now() + 4 * 60 * 60 * 1000), data: item });
					}
				});

				proc += res.list.length;
				$doc.find(".swal2-html-container").html(`已获取 ${proc} / ${items.length} 个地址`);

				// 批次间休息
				if (i + size < pending.length) await base.sleep(1000);
			}
			return base.clone(items);
		},

		async getShareFilesUrl(items, sData) {
			if (base.isType(items) !== "array") return [];
			items = items.filter(item => !item.isdir);

			let proc = 0;

			const pending = items.filter(item => {
				const idx = temp.glinks.findIndex(c => c.id == item.fs_id);
				if (idx === -1) return true;

				const cached = temp.glinks[idx];
				if (cached.expires > Date.now()) {
					Object.assign(item, cached.data);
					proc++;
					return false;
				}

				temp.glinks.splice(idx, 1); // 过期删除
				return true;
			});

			for (const item of pending) {
				const url = new URL(config.$baidu.api.getShareLink);
				url.searchParams.set("sign", sData?.sign);
				url.searchParams.set("timestamp", sData?.timestamp);
				url.searchParams.set("bdstoken", sData.baidu.token);
				url.searchParams.set("logid", base.encodeBase(sData.baidu.id));
				url.searchParams.set("jsToken", sData.jsToken);

				const data = new URLSearchParams({
					"encrypt": 0,
					"product": "share",
					"uk": sData.share.uk,
					"primaryid": sData.share.id,
					"fid_list": JSON.stringify([item.fs_id])
				});
				if (sData.sekey) data.set("extra", JSON.stringify({ "sekey": sData.sekey }));

				const res = await base.post(url, data);

				if (!res || Number(res.errno) !== 0 || base.isType(res.list) == "undefined") {
					if (res.errno === -20) item.dlink = `<span>获取下载地址失败，服务器说：此文件大小超过可获取限制，需要<b>保存到网盘</b>后于网盘中下载。</span>`; // 验证码输入错误，请重试。
					if (res.errno === 112) throw new Error("提示：<br/>页面已过期，请刷新后重试~<br/>代码：" + res.errno);
					if (res.errno === 9019) {
						base.delValue("baidu_access_token");
						throw new Error("提示：<br/>访问令牌已过期，再获取一次吧~<br/>代码：" + res.errno);
					}
					if (res.errno || res.errmsg || res.show_msg) {
						item.dlink = `获取下载地址失败，${(res.errno || res.errmsg || res.show_msg) ? "服务器说：" + (res.errno && (res.errmsg || res.show_msg) ? res.errno + " - " + (res.errmsg || res.show_msg) : (res.errmsg || res.show_msg || res.errno)) + "。" : "刷新后再试试吧~"}`;
					} else {
						throw new Error("提示：<br/>获取下载地址失败，刷新网页后再试试吧~");
					}
				}

				if (base.isType(res.list) === "string") item.dlink = `<span>获取下载地址失败，服务器说：此文件大小超过可获取限制，需要<b>保存到网盘</b>后于网盘中下载。</span>`;
				if (base.isType(res.list) === "array") {
					Object.assign(item, res.list[0]);
					if (item.dlink?.startsWith?.("http")) temp.glinks.push({ "id": item.fs_id, "expires": (Date.now() + 4 * 60 * 60 * 1000), "data": res.list[0] });
				};
				proc++
				$doc.find(".swal2-html-container").html(`已获取 ${proc} / ${items.length} 个地址`);

				// 批次间休息
				if (proc < pending.length) await base.sleep(1000);
			}
			return base.clone(items);
		},

		async getFilesList(dirs, accessToken, proc = 0) {
			let cnt = 0;
			async function get(targets) {
				let files = [];
				for (const dir of targets) {
					$doc.find(".loading-popup .loading-title").html(`文件获取中`);
					const url = `${config.$baidu.api.getFiles}&dir=${encodeURIComponent(dir.path)}&access_token=${accessToken}`;
					const res = await base.get(url, { "User-Agent": config.$baidu.api.ua.downloadLink });
					cnt++;
					if (res.list?.length && (res.errno === 0 || res.errmsg === "succ")) {
						const subFiles = res.list.filter(f => !f.isdir);
						proc += subFiles.length;
						$doc.find(".loading-popup .swal2-html-container").html(`<div>已获取 ${proc} 个文件~</div><div>${dir.path}</div>`);
						files = files.concat(subFiles);
						const subDirs = res.list.filter(f => f.isdir);
						if (subDirs.length > 0) {
							files = files.concat(await get(subDirs));
						}
					}
					if (cnt >= 50) {
						$doc.find(".loading-popup .swal2-html-container").html(`<div>已获取 ${proc} 个文件~</div><div>休息 3 秒...</div>`);
						await base.sleep(3000);
						cnt = 0;
					}
				}
				return files;
			};
			return await get(dirs);
		},

		async getLink() {
			// 青春版不限速通道：把普通网盘文件导入青春版，再取青春版直链
			if (temp.mode === "youth") {
				if (temp.page !== "home" && temp.page !== "main") {
					throw new Error("提示：<br/>青春版不限速仅支持在百度网盘主页勾选文件后使用，请先将分享文件保存到网盘~");
				}
				return await getYouthLink(this);
			}

			let token = base.getValue("baidu_access_token") || await this.getToken().catch(e => {
				if (e instanceof Error) throw e;
				throw new Error(e?.message || base.toString(e) || "[百度网盘] 获取令牌失败");
			});

			// 回退授权
			if (!token) {
				message.info("提示：<br/>稍后请在新标签页中授权助手哦~");
				base.delValue("baidu_access_token");
				await base.sleep(3300);
				GM_openInTab(config.$baidu.api.getAccessToken, { active: true, insert: true, setParent: true });
				let attempts = 0;
				const interval = setInterval(() => {
					if (base.getValue("baidu_access_token")) {
						clearInterval(interval);
						token = base.getValue("baidu_access_token")
					}
					attempts++;
					if (attempts > 120) {
						clearInterval(interval);
						throw new Error("提示：<br/>时间太长，我先撤下啦~");
					}
				}, 1000);
				return;
			}

			// 获取选择的文件列表
			const selects = await this.getSelectedList();
			if (selects.length === 0) throw new Error("提示：<br/>请先勾选要下载的文件哦~");

			$doc.find(".loading-popup .loading-title").html(`地址获取中`);
			$doc.find(".loading-popup .swal2-html-container").html(`<div>正在获取文件对应的下载地址~</div>`);

			let files = selects.filter(f => !f.isdir);
			const dirs = selects.filter(f => f.isdir);
			if (temp.page === "home" || temp.page === "main") {
				if (dirs.length > 0) files = files.concat(await this.getFilesList(dirs, token, files.length));
				if (!files.length) throw new Error("提示：<br/>文件夹是空的哦~");

				$doc.find(".loading-popup .loading-title").html(`地址获取中`);
				$doc.find(".loading-popup .swal2-html-container").html(`<div>正在获取文件对应的下载地址~</div>`);

				files = await this.getFilesUrl(files, token).catch(e => {
					if (e instanceof Error) throw e;
					throw new Error(e?.message || base.toString(e) || "[百度网盘] 获取下载地址失败");
				});
			} else if (temp.page === "share") {
				if (files.every(item => item.isdir === 1)) throw new Error("提示：<br/>请打开文件夹后再勾选文件~");
				const shareData = await this.getShareData();
				const sign = await base.get(`${config.$baidu.api.getShareSign}&surl=1${shareData.share.url}$bdstoken=${shareData.baidu.token}&logid=${base.encodeBase(shareData.baidu.id)}`);
				if (sign?.data?.sign && sign?.data?.timestamp) {
					shareData.sign = sign.data.sign;
					shareData.timestamp = sign.data.timestamp;
				}
				files = await this.getShareFilesUrl(files, shareData, token).catch(e => {
					if (e instanceof Error) throw e;
					throw new Error(e?.message || base.toString(e) || "[百度网盘] 获取分享下载地址失败");
				});
			} else {
				throw new Error("提示：<br/>页面错误~");
			}

			temp.files = [files, {
				get: {
					dir: v => v.isdir === 1,
					name: v => (v.server_filename || v.filename),
					size: v => v.size,
					link: v => {
						if (!v.dlink || !v.dlink.startsWith("http")) return v.dlink;
						const url = new URL(v.dlink);
						url.searchParams.set("access_token", token);
						return url.href;
					},
				},
				headers: { "User-Agent": config.$baidu.api.ua.downloadLink },
				convert: {},
				dom: {
					tooltip: config.$baidu.dom,
					download: {
						error: (error) => {
							if (!error?.status) return ` 服务器未返回状态，若是下载一段时间后中断，可能是服务器返回文件长度不匹配，请重试；若是直接中断，请检查您的网络、脚本管理器扩展或浏览器~`;
							if (error?.status == 403) return ` 服务器说：链接已过期，关闭窗口重新获取试试吧~`;
							if (error?.status == 204 || error?.statusText === "IDM") return ` 服务说：链接已被 IDM 捕获~`;
						}
					}
				}
			}];
			base.showMainDialog(config.base.dom.method[temp.mode].title, download.generateDOM(), config.base.dom.method[temp.mode].footer);
		},

		async getSelectedList() {
			try {
				let list = [];
				// 3
				const fileList = unsafeWindow.document.querySelector(".file-list");
				if (fileList?.__vue__?.allFileList?.[0]) list = fileList.__vue__.allFileList.filter(item => !!item.selected);

				// 2
				const wpCore = unsafeWindow.document.querySelector(".wp-s-core-pan");
				if (wpCore?.__vue__?.selectedList?.[0]) list = wpCore.__vue__.selectedList;

				// 1
				const context = unsafeWindow.require?.("system-core:context/context.js");
				if (context?.instanceForSystem?.list?.getSelected?.()?.[0]) list = context.instanceForSystem.list.getSelected();

				// 0
				const share = this.getShareSelectedList();
				if (share?.[0]) list = share;

				return base.clone(list);
			} catch (e) {
				if (e instanceof Error) throw e;
				throw new Error(e?.message || base.toString(e) || "[百度网盘] 获取已勾选文件列表失败");
			}
		},

		getShareSelectedList() {
			try {
				const toArray = (x) => {
					if (x && typeof x === 'object' && 'value' in x) x = x.value;
					return x ? Array.from(x) : [];
				};
				const root = unsafeWindow.document.querySelector('#app');

				// 有 ListView，多文件页
				const listView = base.findVueComponent('ListView', root);
				if (listView) {
					const { files, isSelected } = listView.props;
					return toArray(files).filter((f) => {
						try {
							return isSelected(f) || isSelected(String(f.fs_id)) || isSelected(f.fs_id);
						} catch (e) {
							return false;
						}
					});
				}

				// 无 ListView，单文件页；先看 ShareHeader 的 context
				const shareHeader = base.findVueComponent('ShareHeader', root);
				const context = shareHeader?.props?.context;
				if (context?.pageKind === 'single') {
					const file = toArray(context.files)[0];
					if (file) return [file];
				}

				// 无 ListView，单文件页；兜底，从预览组件拿 props.file
				const previewComp = base.findVueComponent(['DocViewer', 'FileInfoPreview', 'PicturePreview', 'AudioPreview', 'VideoPreview'], root);
				if (previewComp?.props?.file) return [previewComp.props.file];

				return [];
			} catch (e) {
				if (e instanceof Error) throw e;
				throw new Error(e?.message || base.toString(e) || "[百度网盘][分享] 获取已勾选文件列表失败");
			}
		}
};
