/**
 * 下载窗口状态、链接展示界面、事件处理与下载工具入口
 */

import { tools } from "./tools/index.js";
import $ from "../core/jquery.js";
import { base } from "../core/base/index.js";
import { config } from "../core/config.js";
import { message } from "../core/message.js";
import { runBatchPush } from "./push-batch.js";
import { $doc, mount, temp } from "../core/state.js";

export const download = {
		state(index) {
			index = Number(index);
			const configs = temp.files;
			if (isNaN(index) || base.isType(configs) !== "array" || configs?.length !== 2) return false;
			const files = (Array.isArray(configs[0]) ? configs[0] : []);
			if (!files.length || !files?.[index]) return false;
			return base.isType(configs[1]) === "object" ? { files, ...configs[1] } : {};
		},

		async copy(target, content) {
			const originalHtml = target.html();
			if (content) {
				await base.setClipboard(content);
				target.html(`<svg class="pl-icon"><use xlink:href="#pl-icon-fa-check"/></svg>复制成功`).animate({ opacity: "0.5" }, "slow");
				await base.sleep(2000);
				target.css("opacity", "");
				target.html(originalHtml);
			}
		},

		/**
		 * 添加页面元素监听
		 * @author 油小猴
		 * @author hmjz100
		 * @description 详见代码
		 */
		addPageListener() {
			$doc.on("click", `.${mount}.btn[action="download"]`, async (e) => {
				e.preventDefault();
				const target = $(e.currentTarget);
				const item = target.closest(".item");
				const index = Number(item.data("index"));
				const type = target.attr("type");
				const downing = item.find(".downing");

				switch (type) {
					case "normal": {
						// 直接下载：通过隐形 iframe 访问下载链接
						if (target.data("state") === "processing") return;
						target.data("state", "processing");
						const state = download.state(index);
						if (!state) { target.removeData("state"); return; }
						const { files, get } = state;
						const link = get.link(files[index]);
						if (!link) { target.removeData("state"); return; }
						// 在 ${mount}.${mount} 元素中追加隐形 iframe
						const iframe = $("<iframe/>", { src: link, css: { display: "none" } });
						temp.mount.append(iframe);
						let cleaned = false;
						const cleanup = () => { if (cleaned) return; cleaned = true; iframe.remove(); target.removeData("state"); };
						iframe.on("load", cleanup);
						setTimeout(cleanup, 5000);
						break;
					}
					case "enhance": {
						// 增强下载：带进度跟踪的分块下载
						if (target.data("state") === "processing") return;
						target.data("state", "processing");
						const state = download.state(index);
						if (!state) { target.removeData("state"); return; }
						const { files, get, headers, dom } = state;
						const file = files[index];
						const link = get.link(file);
						const name = get.name(file);
						const size = get.size(file);
						base._resetData(index);
						const $downing = () => $(`.${mount}.main .item[data-index="${index}"] .downing`);  // 通过 index 实时查找 downing 元素（兼容 DOM 重建后的异步回调）
						temp.downing[index] = { status: "downloading", progress: 0, text: "正在加载..." };  // 记录下载状态，供 generateDOM 重建后恢复
						// UI 初始化：隐藏按钮、显示进度条
						item.find(`[action="download"][type="enhance"], [action="download"][type="normal"], [action="sendto"][type="idm"], [action="copy"]`).hide();
						$downing().find('[type="stop"]').show();
						$downing().show();
						base.download(link, headers, {
							index: String(index), name, size,
							onProgress: (data) => {
								const dprog = Math.min(data.progress, 100);
								const text = `${dprog.toFixed(2)}% | 已载:${base.sizeFormat(data.loaded)} | 速度:${data.speedText} | 剩余:${data.etaText}`;
								$downing().find(".progress-bar").css("--width", `${dprog}%`);
								$downing().find(".text").text(text);
								temp.downing[index] = { status: "downloading", progress: dprog, loaded: data.loaded, speedText: data.speedText, etaText: data.etaText, text };
							}
						}).then(async (res) => {
							if (res?.aborted) return; // 用户主动取消时由 stop 事件流程恢复界面
							if (res?.cancelled) {
								delete temp.downing[index];
								downing.hide().find(".text").text("正在加载...").css("white-space", "");
								downing.find('[type="stop"], [type="back"]').hide();
								item.find(`[action="download"][type="enhance"], [action="download"][type="normal"]`).show().removeData("state");
								item.find(`[action="sendto"][type="idm"], [action="copy"]`).show();
								message.info("已取消保存位置选择，下载未开始");
								return;
							}
							const doneText = res?.streamedToDisk ? "下载完成~ 文件已直接保存到指定位置！" : "下载完成~ 浏览器下载框应该弹出来了哦~";
							temp.downing[index] = { status: "done", text: doneText, background: "#55af28" };
							$downing().find(".foreground").css("background", "#55af28");
							$downing().find(".progress-bar").css("--width", "100%");
							if (!res?.streamedToDisk && res?.response) base.blobDownload(res.response, name);
							await base.sleep(1000);
							$downing().find('[type="stop"]').hide();
							$downing().find('[type="back"]').show();
							$downing().find(".text").html(doneText);
						}).catch(async (error) => {
							base.console.error("【LinkSwift】Download(load)", error);
							$downing().find('[type="stop"]').hide();
							$downing().find('[type="back"]').show();
							$downing().find(".progress-bar").css("--width", "100%");
							$downing().find(".foreground").css("background", "#cc3235");
							let estatus = `QAQ 下载出错~`;
							if (dom?.download?.error) estatus += dom.download.error(error);
							temp.downing[index] = { status: "error", text: estatus, background: "#cc3235", whiteSpace: "break-spaces" };
							$downing().find(".text").html(estatus).css("white-space", "break-spaces");
						});
						break;
					}
					case "stop": {
						// 取消下载
						if (temp.request[index]) {
							temp.request[index].abort();
							downing.find(".text").text("正在取消...");
							downing.find(".progress-bar").css("--width", "100%");
							await base.sleep(1050);
							downing.find('[type="back"]').click();
						}
						break;
					}
					case "back": {
						// 返回：恢复 UI 至初始状态
						delete temp.downing[index];  // 用户主动返回，清除状态记录
						downing.find(".text").text("正在加载...").css("white-space", "");
						downing.find(".foreground").css("background", "");
						downing.find(".progress-bar").css("--width", "");
						item.find(`[action="download"][type="enhance"], [action="download"][type="normal"]`).show().removeData("state");
						downing.hide();
						downing.find('[type="stop"], [type="back"]').hide();
						item.find(`[action="sendto"][type="idm"], [action="copy"]`).show();
						break;
					}
					default: break;
				}
			});

			$doc.on("click", `.${mount}.btn[action="sendto"][type]`, async (e) => {
				e.preventDefault();
				const target = $(e.currentTarget);
				const item = target.closest(".item");
				const index = Number(item.data("index"));
				const type = target.attr("type");
				const originalHtml = target.html();
				const state = download.state(index);
				if (!state || target.data("state") === "processing") return;
				target.data("state", "processing");

				target.find(".pl-icon").remove();
				target.find(".pl-loading").remove();
				target.prepend(base.createLoading());

				const { files, get, headers } = state;
				const file = files[index];
				const link = get.link(file);
				const name = get.name(file);
				const size = get.size(file);

				let res = "fail";
				try {
					switch (type) {
						case "idm": res = await download.tools.sendTo.idm(link, name, size, headers); break;
						case "aria2": res = await download.tools.sendTo.aria2(link, name, headers); break;
						case "bitcomet": res = await download.tools.sendTo.bitcomet(link, name, headers); break;
						case "abdm": res = await download.tools.sendTo.abdm(link, name, headers); break;
						default: break;
					}
				} catch (e) {
					// 错误信息和堆栈
					const msg = (e instanceof Error) ? e.message : String(e || "未知错误");
					const consoleStack = (e instanceof Error && e.stack) ? e.stack?.split?.('\n')?.slice?.(1)?.join?.('\n') : "无堆栈信息";
					base.console.error(`【LinkSwift】Error\n${msg}\n堆栈：\n${consoleStack}`);
					res = "fail";
				}
				if (res === "success") {
					target.removeClass("danger success").addClass("success").html(`<svg class="pl-icon"><use xlink:href="#pl-icon-fa-check"></use></svg> 发送成功啦~`).animate({ opacity: "0.5" }, "slow");
				} else {
					target.addClass("danger").text("发送失败！请检查网络及配置").animate({ opacity: "0.5" }, "slow");
				}
				await base.sleep(3000);
				target.removeClass("danger success").removeData("state").html(originalHtml).css("opacity", "");
			});

			$doc.on("click", `.${mount}.btn[action="aria2"][type]`, (e) => {
				e.preventDefault();
				const target = $(e.currentTarget);
				const type = target.attr("type");
				const server = base.getValue("setting_aria2_rpc").find(i => i.default);
				const isHttps = server.domain.startsWith("https://");
				switch (type) {
					case "youxiaohou": {
						const url = `${isHttps ? "https" : "http"}://d.youxiaohou.com/?rpc=${base.encodeBase(JSON.stringify({ domain: server.domain, port: server.port }))}#${server.token}`;
						GM_openInTab(url, { active: true, insert: true, setParent: true });
						break;
					}
					case "ariang": {
						const url = `${isHttps ? "https" : "http"}://ariang.mayswind.net/latest/#!/settings/rpc/set?protocol=${isHttps ? "wss" : "ws"}&host=${server.domain.replace(/^(https?:\/\/)/, "")}&port=${server.port}&interface=${server.path.replace(/^\//, "")}&secret=${server.token}`;
						GM_openInTab(url, { active: true, insert: true, setParent: true });
						break;
					}
					default: break;
				}
			});
			$doc.on("click", `.${mount}.btn[action="all"][type]`, async (e) => {
				e.preventDefault();
				const target = $(e.currentTarget);
				const originalHtml = target.html();
				const _type = target.attr("type");
				const action = _type.split(".")[0];
				const type = _type.split(".")?.[1] || "";
				if (target.data("state") === "processing") return;
				if (_type.startsWith("sendto.")) {
					await runBatchPush(type, target);
					return;
				}
				target.data("state", "processing");
				const targets = $(`[action="${action}"][type="${type}"]`);
				if (targets.length) targets.each(async (index, element) => {
					if ($(element).css("display") !== "none" && $(element).data("state") !== "processing") $(element).click();
					if (index < targets.length - 1) await base.sleep(100);
				});
				target.html(`<svg class="pl-icon"><use xlink:href="#pl-icon-fa-check"></use></svg> 开始执行，详情见上方哦~`).animate({ opacity: "0.5" }, "slow");
				await base.sleep(2000);
				target.removeData("state").css("opacity", "").html(originalHtml);
			});

			$doc.on("click", "button[action='push-batch'][type]", async (e) => {
				e.preventDefault();
				const target = $(e.currentTarget);
				const pushType = target.attr("type");
				if (!["idm", "aria2", "bitcomet", "abdm"].includes(pushType)) return;
				await runBatchPush(pushType, target);
			});

			$doc.on("click", `.${mount}[action="copy"][type]`, async (e) => {
				e.preventDefault();
				const target = $(e.currentTarget);
				const item = target.closest(".item");
				const index = Number(item.data("index"));
				const _type = target.attr("type");
				const originalHtml = target.html();

				// 仅处理以 "file" 或 "all.file" 开头的类型
				const isAll = _type.startsWith("all.file");
				if (!isAll && !_type.startsWith("file")) return;

				const state = download.state(isAll ? 0 : index);
				if (!state || target.data("state") === "processing") return;
				target.data("state", "processing");
				const { files, get, headers } = state;

				// 解析子类型，确定待处理的文件索引列表（all 时为全部非目录文件）
				const subType = isAll ? _type.replace(/^all\.file\./, "") : _type.replace(/^file\./, "");
				const indices = isAll ? files.map((v, i) => i).filter(i => !get.dir(files[i])) : [index];

				// 按子类型生成每行内容（每行一个）
				const lines = [];
				for (const i of indices) {
					const file = files[i];
					const link = get.link(file);
					const name = get.name(file);
					let line = "";
					switch (subType) {
						case "link": line = link; break;
						case "name": line = name; break;
						case "cmd.curl": line = download.tools.convertTo.curl(link, name, headers); break;
						case "cmd.aria2": line = download.tools.convertTo.aira2(link, name, headers); break;
						case "cmd.bitcomet": line = download.tools.convertTo.bitcomet(link, name, headers); break;
						default: break;
					}
					if (line) lines.push(line);
				}

				if (lines.length) {
					await base.setClipboard(lines.join("\r\n"));
					target.html(`<svg class="pl-icon"><use xlink:href="#pl-icon-fa-check"/></svg> 复制成功`).animate({ opacity: "0.5" }, "slow");
					await base.sleep(2000);
				}
				target.removeData("state").css("opacity", "").html(originalHtml);
			});
		},

		/**
		 * 创建用于下载页面的 HTML
		 * @author 油小猴
		 * @author hmjz100
		 * @returns {String} 生成的 HTML 内容
		 * @description 详见代码
		 */
		generateDOM(keepDowning = false) {
			const state = this.state(false);
			if (!state) throw new Error("提示：<br/>配置解析失败~");
			const { files, get, headers, dom } = state;
			if (!files.length) throw new Error("提示：<br/>获取下载地址失败，刷新网页后再试试吧~");
			if (!keepDowning) base._resetAllData(true);

			const content = $(`<div><div class="${mount} main"></div><div class="${mount} extra"></div></div>`);
			let allLink = [];
			files.forEach((v, i) => {
				if (get.dir(v)) return;
				const name = get.name(v);
				const size = get.size(v);
				const link = get.link(v);
				const mirrors = base.isType(get.mirror) !== "undefined" ? get.mirror(get.link(v)) : undefined;
				if (!link || !link.includes("http")) {
					content.find(`.${mount}.main`).append(`<div class="item">
						<div class="name ${mount} tip" data-size="${size}"><div class="name">${name}</div><div class="size">${base.sizeFormat(size)}</div></div>

						<div class="message">${link ? link : "获取下载地址失败，刷新网页后再试试吧~"}</div>
					</div>`)
				} else {
					if (temp.mode === "api") {
						allLink.push(link);
						content.find(`.${mount}.main`).append(`<div class="item" data-index="${i}" data-link="${link}" data-name="${name}" data-size="${size}">
							<div class="name ${mount} tip"><div class="name">${name}</div><div class="size">${base.sizeFormat(size)}</div></div>

							<button action="download" type="enhance" class="link ${mount} btn default mini tip" data-title="${config.base.dom.method.api.enhance}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-downward"/></svg>增强下载 (Beta)</button>

							<button action="download" type="normal" class="link ${mount} btn info mini tip" data-title="${config.base.dom.method.api.normal}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-downward"/></svg>直接下载</button>

							<button action="sendto" type="idm" class="${mount} btn default mini tip" data-title="${config.base.dom.method.api.idm}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg><span>推送至 IDM (Beta)</span></button>

							<button action="copy" type="file.name" class="${mount} btn success mini tip" data-title="${config.base.dom.copy.name}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制名称</button>

							<button action="copy" type="file.link" class="${mount} btn warning mini tip" data-title="${config.base.dom.copy.link}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制地址</button>

							<div class="downing" style="display:none">
								<div class="${mount} progress-bar">
									<div class="foreground"><span class="text">正在加载...</span></div>
									<div class="background"><span class="text">正在加载...</span></div>
								</div>
								<button action="download" type="stop" class="${mount} btn danger mini"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-x-mark"/></svg>取消下载</button>
								<button action="download" type="back" class="${mount} btn info mini" style="display:none"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-x-mark"/></svg>返回</button>
							</div>
						</div>`);
					}
					if (temp.mode === "idm") {
						content.find(`.${mount}.main`).append(`<div class="item ls-idm-push-item" data-index="${i}">
							<div class="name ${mount} tip" data-size="${size}"><div class="name">${name}</div><div class="size">${base.sizeFormat(size)}</div></div>

							<button action="sendto" type="idm" class="link ${mount} btn default mini tip" data-title="${config.base.dom.method.idm.pushTip}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg><span>推送到 IDM</span></button>

							<button action="copy" type="file.link" class="${mount} btn success mini tip" data-title="${config.base.dom.copy.link}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制地址</button>
						</div>`);
					}
					if (temp.mode === "curl") {
						const finalink = download.tools.convertTo.curl(link, name, headers);
						allLink.push(finalink);
						content.find(`.${mount}.main`).append(`<div class="item" data-index="${i}">
							<div class="name ${mount} tip" data-size="${size}"><div class="name">${name}</div><div class="size">${base.sizeFormat(size)}</div></div>

							<a action="copy" type="file.cmd.curl" class="link ${mount} tip" data-title="${config.base.dom.copy.curl}">${finalink}<br/><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制 ${name} 下载命令行</a>
						</div>`);
					}
					if (temp.mode === "aria2") {
						const finalink = download.tools.convertTo.aira2(link, name, headers);
						allLink.push(finalink);
						content.find(`.${mount}.main`).append(`<div class="item" data-index="${i}">
							<div class="name ${mount} tip" data-size="${size}"><div class="name">${name}</div><div class="size">${base.sizeFormat(size)}</div></div>

							<button action="sendto" type="aria2" class="link ${mount} btn default mini"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg><span>推送地址到 Aria2 下载器</span></button>

							<button action="copy" type="file.cmd.aria2" class="${mount} btn info mini tip" data-title="${config.base.dom.copy.aria2}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制下载命令行</button>
						</div>`);
					}
					if (temp.mode === "bitcomet") {
						const finalink = download.tools.convertTo.bitcomet(link, name, headers);
						allLink.push(finalink);
						content.find(`.${mount}.main`).append(`<div class="item" data-index="${i}">
							<div class="name ${mount} tip" data-size="${size}"><div class="name">${name}</div><div class="size">${base.sizeFormat(size)}</div></div>

							<a href="${finalink}" class="link ${mount} btn default mini tip" data-title="${config.base.dom.method.bitcomet.normal}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-downward"/></svg>使用 BC 地址下载</a>

							${mirrors ? `<button action="copy" type="file.link.mirrors" class="${mount} btn success mini tip" data-title="${config.base.dom.copy.mirrors}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制镜像</button>` : ""}

							<button action="sendto" type="bitcomet" class="${mount} btn info mini tip" data-title="${config.base.dom.method.bitcomet.sendto}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg><span>推送至下载器</span></button>
						</div>`);
					}
					if (temp.mode === "abdm") {
						content.find(`.${mount}.main`).append(`<div class="item" data-index="${i}">

							<div class="${mount} name tip" data-size="${size}"><div class="name">${name}</div><div class="size">${base.sizeFormat(size)}</div></div>

							<button action="sendto" type="abdm" class="link ${mount} btn default mini"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg><span>推送地址到 ABDM 下载器</span></button>
						</div>`);
					}
				}
			});
			allLink = (allLink ? allLink.join("\r\n") : "")
			if (temp.mode === "api") {
				const rpc = base.getValue("setting_idm_rpc");
				if (files.length >= 2) content.find(`.${mount}.extra`).append(`<button action="all" type="download.enhance" class="${mount} btn default mini tip" data-title="${config.base.dom.method.api.enhance}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-downward"/></svg>全部增强下载 (Beta)</button>

					<button action="all" type="sendto.idm" class="${mount} btn default mini tip" data-title="${config.base.dom.method.api.idm}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg>全部推送至 IDM (Beta)</button>`);

				content.find(`.${mount}.extra`).append(`<button action="settings" type="idm" class="${mount} btn warning mini tip" data-title="${rpc}" data-back-to-downloads="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-gear"/></svg>修改 IDM 服务参数</button>`);
				content.find(`.${mount}.extra`).append(`<button action="settings" type="enhance" class="${mount} btn warning mini tip listener-enhance-settings" data-title="线程数、分片大小、卡死重连与磁盘直写设置" data-back-to-downloads="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-gear"/></svg>增强下载设置</button>`);

				if (files.length >= 2) content.find(`.${mount}.extra`).append(`<button action="copy" type="all.file.link" class="${mount} btn warning mini api tip" data-title="${config.base.dom.copy.all.link}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制全部地址</button>`);
			} else if (temp.mode === "idm") {
				content.find(`.${mount}.extra`).append(`<button action="push-batch" type="idm" class="${mount} btn default mini tip ls-push-batch-btn" data-title="将本页所有有效链接按顺序推送到 IDM"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg>全部推送至 IDM</button>`);
				content.find(`.${mount}.extra`).append(`<button action="settings" type="idm" class="${mount} btn warning mini tip" data-title="配置 IDM 客户端标识与自动推送" data-back-to-downloads="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-gear"/></svg>IDM 参数与自动推送设置</button>`);
				if (files.length >= 2) content.find(`.${mount}.extra`).append(`<button action="copy" type="all.file.link" class="${mount} btn warning mini tip" data-title="${config.base.dom.copy.all.link}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制全部地址</button>`);
			} else if (temp.mode === "curl") {
				content.find(`.${mount}.extra`).append(`<button action="settings" type="curl" class="${mount} btn warning mini tip" data-title="${temp.terminalType[base.getValue("setting_curl_terminal")]}" data-back-to-downloads="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-gear"/></svg>修改终端类型</button>`);

				if (files.length >= 2) content.find(`.${mount}.extra`).append(`<button action="copy" type="all.file.cmd.curl" class="${mount} btn default mini curl tip" data-title="${config.base.dom.copy.all.curl}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制全部命令行</button>`);
			} else if (temp.mode === "aria2") {
				const rpc = base.getValue("setting_aria2_rpc").find(i => i.default);

				content.find(`.${mount}.extra`).append(`<button action="settings" type="aria2" class="${mount} btn warning mini tip" data-title="${rpc.domain + ":" + rpc.port + rpc.path}" data-back-to-downloads="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-gear"/></svg>修改服务参数</button>`);

				content.find(`.${mount}.extra`).append(`<button action="aria2" type="youxiaohou" class="${mount} btn success mini tip" data-title="${config.base.dom.method.aria2.manager.youxiaohou}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-list-check"/></svg>查看任务 (油小猴)</button>`);

				content.find(`.${mount}.extra`).append(`<button action="aria2" type="ariang" class="${mount} btn success mini tip" data-title="${config.base.dom.method.aria2.manager.ariang}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-list-check"/></svg>查看任务 (AriaNg)</button>`);

				if (files.length >= 2) content.find(`.${mount}.extra`).append(`<button action="all" type="sendto.aria2" class="${mount} btn default mini"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg>全部推送至下载器</button>`);

				if (files.length >= 2) content.find(`.${mount}.extra`).append(`<button action="copy" type="all.file.cmd.aria2" class="${mount} btn info mini tip" data-title="${config.base.dom.copy.all.aria2}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制全部命令行</button>`);
			} else if (temp.mode === "bitcomet") {
				const rpc = base.getValue("setting_bitcomet_rpc").find(i => i.default);

				content.find(`.${mount}.extra`).append(`<button class="${mount} btn warning mini tip" data-title="${rpc.domain + ":" + rpc.port + rpc.path}" data-back-to-downloads="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-gear"/></svg>修改服务参数</button>`);

				if (files.length >= 2) content.find(`.${mount}.extra`).append(`<button action="copy" type="all.file.cmd.bitcomet" class="${mount} btn default mini tip" data-title="${config.base.dom.copy.all.bitcomet}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-copy"/></svg>复制全部 BC 地址</button>`);
				if (files.length >= 2) content.find(`.${mount}.extra`).append(`<button action="all" type="sendto.bitcomet" class="${mount} btn info mini tip" data-title="${config.base.dom.method.bitcomet.sendto}"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg>全部推送至下载器</button>`);
			} else if (temp.mode === "abdm") {
				const rpc = base.getValue("setting_abdm_rpc").find(i => i.default);

				content.find(`.${mount}.extra`).append(`<button action="settings" type="abdm" class="${mount} btn warning mini tip" data-title="${rpc.domain + ":" + rpc.port}" data-back-to-downloads="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-gear"/></svg>修改服务参数</button>`);
				if (files.length >= 2) content.find(`.${mount}.extra`).append(`<button action="all" type="sendto.abdm" class="${mount} btn default mini"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg>全部推送至下载器</button>`);
			}
			function updateTooltip($element, value) {
				if (!value) return;
				$element.addClass(`${mount} tip`);
				if (value.startsWith("+")) {
					// 追加模式：去掉开头的 "+"，然后拼接到现有 data-title
					const newValue = value.substring(1);
					const existingTitle = $element.attr("data-title") || "";
					$element.attr("data-title", existingTitle + newValue);
				} else {
					// 替换模式
					$element.attr("data-title", value);
				}
			}
			if (dom?.tooltip?.enhance) updateTooltip(content.find(`[action="download"][type="enhance"]`), dom.tooltip.enhance);
			if (dom?.tooltip?.normal) updateTooltip(content.find(`[action="download"][type="normal"]`), dom.tooltip.normal);
			if (dom?.tooltip?.copy) updateTooltip(content.find(`[action="copy"]`), dom.tooltip.copy);
			if (dom?.tooltip?.filename) updateTooltip(content.find(`[action="copy"][type="file.name"]`), dom.tooltip.filename);
			// 恢复下载状态：遍历 temp.downing，对每个 index 重建 UI 状态
			const restoreDowning = (idx, st) => {
				const $item = content.find(`.item[data-index="${idx}"]`);
				if (!$item.length) return;
				$item.find(`[action="download"][type="enhance"], [action="download"][type="normal"], [action="sendto"][type="idm"], [action="copy"]`).hide();
				$item.find(".downing").show();
				if (st.status === "downloading") {
					$item.find('[type="stop"]').show();
					$item.find('[type="back"]').hide();
					$item.find(".progress-bar").css("--width", `${st.progress}%`);
					$item.find(".text").text(st.text);
				} else if (st.status === "done") {
					$item.find('[type="stop"]').hide();
					$item.find('[type="back"]').show();
					$item.find(".foreground").css("background", st.background);
					$item.find(".text").html(st.text);
				} else if (st.status === "error") {
					$item.find('[type="stop"]').hide();
					$item.find('[type="back"]').show();
					$item.find(".progress-bar").css("--width", "100%");
					$item.find(".foreground").css("background", st.background);
					$item.find(".text").html(st.text).css("white-space", st.whiteSpace || "break-spaces");
				}
			};
			Object.entries(temp.downing).forEach(([idx, st]) => restoreDowning(idx, st));
			const html = content.html();
			content.remove();
			return html;
		},

		tools
};
