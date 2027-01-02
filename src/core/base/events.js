/**
 * base 子模块：事件监听、菜单注册与元素等待
 * 所有方法与主对象通过组合挂载到同一个 base 实例上。
 */

import $ from "../jquery.js";
import { message } from "../message.js";
import { tryAutoPushOnDialog } from "../../download/push-batch.js";
import { $doc, mount, temp } from "../state.js";
import { base } from "./index.js";

export const eventMethods = {
		/**
		 * 注册 GreaseMonkey-Compatible-Manager 扩展菜单命令
		 * @author 油小猴
		 * @author hmjz100
		 * @description 包含 "设置"、"美化"、"更新" 和 "调试" 四个功能入口
		 */
		registerMenuCommand() {
			GM_registerMenuCommand("⚙️ 设置", () => {
				base.showSetting();
			});
			GM_registerMenuCommand("🍃️ 美化", () => {
				base.showBeautify();
			});
			GM_registerMenuCommand("📃 更新", () => {
				base.showUpdate();
			});
			GM_registerMenuCommand("🛠️ 调试", () => {
				base.showDebug();
			});
		},

		/**
		 * 添加页面元素监听
		 * @author 油小猴
		 * @author hmjz100
		 * @description 详见代码
		 */
		addPageListener() {
			$doc.on("click", `.${mount}[action="settings"][type]`, async (e) => {
				e.preventDefault();
				const target = $(e.currentTarget);
				const type = target.attr("type");
				if (!type) base.showSetting(target);
				switch (type) {
					case "idm": base.showIDMSetting(target); break;
					case "curl": base.showSetting(target); break;
					case "aria2": base.showAria2Setting(target); break;
					case "bitcomet": base.showBitcometSetting(target); break;
					case "abdm": base.showABDMSetting(target); break;
					case "enhance": base.showEnhanceSetting(target); break;
					default: break;
				}
			});
			$doc.on("change", ".listener-rpc-select", async (e) => {
				const target = $(e.currentTarget);
				const selectedIndex = target.val();
				const type = target.data("type");
				const list = base.getValue(`setting_${type}_rpc`);
				if (selectedIndex === "new") {
					return $(".listener-rpc-input").val("");
				} else if (list[selectedIndex]) {
					list.forEach(item => {
						if (item.default) delete item.default;
					});
					list[selectedIndex].default = true;
					base.setValue(`setting_${type}_rpc`, list);
					$(".listener-rpc-input").each((_, input) => {
						const type = $(input).data("type").split(".")[1];
						$(input).val(list[selectedIndex][type] || "");
					});
				}
			});
			$doc.on("input", ".listener-rpc-input", async (e) => {
				const target = $(e.currentTarget);
				let type = target.data("type");
				if (!type) return;
				type = type.split(".")
				const list = base.getValue(`setting_${type[0]}_rpc`);
				const value = target.val();
				let selectedIndex = $(".listener-rpc-select option:selected").val();
				if (selectedIndex === "new") {
					list.forEach((item) => {
						if (item.default) delete item.default;
					});
					list.push({
						domain: "",
						port: "",
						path: "",
						default: true
					});
					base.setValue(`setting_${type[0]}_rpc`, list);
					selectedIndex = list.length - 1
				}
				list[selectedIndex][type[1]] = value;
				base.setValue(`setting_${type[0]}_rpc`, list)
				const select = $(".listener-rpc-select");
				let options;
				if (type[0] === "idm") {
					options = list.map((item, index) => {
						return `<option value="${index}"${item.default ? " selected" : ""}>${item.id ? item.id : "0"}</option>`;
					}).join("")
				} else {
					options = list.map((item, index) => {
						return `<option value="${index}"${item.default ? " selected" : ""}>${item.domain ? item.domain : ""}:${item.port ? item.port : ""}${item.path ? item.path : ""}</option>`;
					}).join("")
				};
				select.html(`${options}<option value="new">+ 创建新项目</option>`);
			});
			$doc.on("click", ".listener-rpc-delete", async (e) => {
				e.preventDefault();
				const target = $(e.currentTarget);
				const type = target.data("type");
				let list = base.getValue(`setting_${type}_rpc`);
				const selectedIndex = parseInt($(".listener-rpc-select option:selected").val(), 10);
				if (selectedIndex === "new" || !confirm("您确定要删除此项目吗？")) return;
				list = list.filter((_, i) => i !== selectedIndex);
				if (list.length === 0) return alert("至少保留一个配置");
				const newDefaultIndex = selectedIndex === 0 ? 0 : selectedIndex - 1;
				list[newDefaultIndex].default = true;
				base.setValue(`setting_${type}_rpc`, list);
				const select = $(".listener-rpc-select");
				const options = list.map((item, index) => {
					return `<option value="${index}"${item.default ? " selected" : ""}>${item.domain ? item.domain : ""}:${item.port ? item.port : ""}${item.path ? item.path : ""}</option>`;
				}).join("");
				select.html(`${options}<option value="new">+ 创建新项目</option>`);
				$(".listener-rpc-input").each((_, input) => {
					const key = $(input).data("type").split(".")[1];
					$(input).val(list[newDefaultIndex][key] || "");
				});
			});
			$doc.on("click", ".listener-rpc-test", async (e) => {
				e.preventDefault();
				const target = $(e.currentTarget);
				const type = target.data("type");
				const selectedIndex = $(".listener-rpc-select option:selected").val();
				const list = base.getValue(`setting_${type}_rpc`);
				const text = target.find("span");
				const originalHtml = text.html();
				if (selectedIndex === "new" || target.data("testing") === "true") return;
				if (list[selectedIndex]) {
					target.data("testing", "true");
					text.html("等待");
					target.css({ "opacity": "0.9" });
					const selected = list.find(i => i.default);
					let result = "fail"
					if (type === "aria2") {
						const domain = selected.domain,
							port = selected.port,
							path = selected.path,
							token = selected.token;
						result = await base.testConnectToAria2(domain, port, path, token);
					} else if (type === "abdm") {
						const domain = selected.domain,
							port = selected.port;
						result = await base.testConnectToABDM(domain, port);
					}
					if (result === "success") {
						text.html("成功");
						target.css({ "background-color": "#52c41a" });
					} else {
						text.html("失败");
						target.css({ "background-color": "#cb1616" });
					}
					target.css({ "opacity": "" });
					await base.sleep(3000);
					target.data("testing", "false");
					text.html(originalHtml);
					target.css({ "background-color": "" });
				}
			});
			$doc.on("click", ".listener-open-setting", (e) => {
				base.showSetting(e);
			});
			$doc.on("click", ".listener-open-idm-setting", (e) => {
				base.showIDMSetting(e);
			});
			$doc.on("click", ".listener-open-aria2-setting", (e) => {
				base.showAria2Setting(e);
			});
			$doc.on("click", ".listener-open-bitcomet-setting", (e) => {
				base.showBitcometSetting(e);
			});
			$doc.on("click", ".listener-open-abdm-setting", (e) => {
				base.showABDMSetting(e);
			});
			$doc.on("click", ".listener-open-updatelog", () => {
				base.showUpdate();
			});
			$doc.on("click", ".listener-open-beautify", () => {
				base.showBeautify();
			});
			$doc.on("click", ".listener-unregister", async (e) => {
				e.preventDefault();
				message.warning("正在“注入”设置项目...");
				const list = base.getValue("setting_init");
				delete list.code;
				delete list.license;
				base.setValue("setting_init", list);
				base.delValue("baidu_access_token");
				base.delValue("quark_social_token");
				location.reload();
			});
			$doc.on("change", ".listener-terminal", async (e) => {
				base.setValue("setting_curl_terminal", e.currentTarget.value);
			});
			$doc.on("click", ".listener-color", async (e) => {
				const target = $(e.currentTarget).closest(".listener-color").length > 0 ? $(e.currentTarget).closest(".listener-color") : $(e.currentTarget);
				const parent = target.closest(".pl-color");
				const mask = target.find(".mask");
				const color = target.data("color");
				if (color && parent.length > 0 && mask.length > 0) {
					parent.find(".this").remove();
					mask.append(`<div class="this"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-check"></use></svg></div>`);
					const list = base.getValue("setting_ui_theme")
					list.color = color;
					base.setValue("setting_ui_theme", list);
					base.addPanLinkerStyle();
				}
			});
			$doc.on("change", ".listener-theme", async (e) => {
				const list = base.getValue("setting_ui_theme");
				list.custom[e.currentTarget.dataset.type] = e.currentTarget.checked;
				base.setValue("setting_ui_theme", list);
			});
			$doc.on("click", ".pl-button-mode", async (e) => {
				temp.mode = e.currentTarget.dataset.mode;
				console.info(e, temp, base.isType(temp.main?.getLink));
				if (!temp.mode) return;
				if (!base.isType(temp.main?.getLink).includes("function")) return;
				if (temp.mode === "youth") {
					const confirmed = await Swal.fire({
						...temp.swalDefault,
						title: "青春版不限速下载",
						html: "将把所选文件导入 <strong>百度网盘青春版</strong>（10GB 独立空间、官方不限速），再从青春版获取直链下载。<br/><br/><span style=\"color:#e6a23c\">注意：每次导入会消耗 1 次终身导入机会（每个账号共 3 次），导入后的文件占用青春版容量。</span>",
						icon: "warning",
						showCancelButton: true,
						confirmButtonText: "开始导入并下载",
						cancelButtonText: "取消"
					});
					if (!confirmed?.isConfirmed) return;
				}
				Swal.fire({
					...temp.swalDefault,
					showConfirmButton: false,
					allowOutsideClick: false,
					allowEscapeKey: false,
					allowEnterKey: false,
					title: "获取中",
					html: `...`,
					footer: "如果选的文件较多，请耐心等待获取完成哦！",
					customClass: {
						popup: "loading-popup",
						header: "loading-header",
						title: "loading-title",
						content: "loading-content",
						input: "loading-input",
						footer: "loading-footer"
					},
					willOpen: async () => {
						Swal.showLoading();
						await temp.main.getLink().catch(e => {
							// 错误信息和堆栈
							let msg = (e instanceof Error) ? e.message : String(e || "未知错误");
							let displayMsg = msg;
							// 如果已经包含格式化字符，则直接使用，否则补全格式
							if (!msg.includes("：<br/>")) {
								msg = displayMsg = `非常规错误：<br/>${msg}`;
								displayMsg += `<br/>请截图控制台的报错内容，向开发者反馈。`
							};
							message.error(displayMsg);

							const consoleMsg = msg.replaceAll("：<br/>", "：").replaceAll("<br/>", " ");
							const consoleStack = (e instanceof Error && e.stack) ? e.stack?.split?.('\n')?.slice?.(1)?.join?.('\n') : "无堆栈信息";
							base.console.error(`【LinkSwift】Error\n${consoleMsg}\n堆栈：\n${consoleStack}`);
							return;
						});
					},
				});
			});

			// 自动向各网盘下载助手下拉菜单注入「IDM 推送下载」入口（继承相邻 Aria2 项的标签与类名以适配各站样式）
			base.waitForKeyElements("div.pl-button-mode[data-mode=\"aria2\"], li.pl-button-mode[data-mode=\"aria2\"], a.pl-button-mode[data-mode=\"aria2\"]", (elements) => {
				elements.each((_, el) => {
					const $item = $(el);
					if ($item.data("lsIdmMenuDone")) return;
					const $parent = $item.parent();
					if ($parent.children("[data-mode=\"idm\"]").length > 0) { $item.data("lsIdmMenuDone", true); return; }
					const tag = el.tagName ? el.tagName.toLowerCase() : "li";
					const cls = $item.attr("class") || "pl-button-mode";
					const $idmItem = $(`<${tag} class="${cls}" data-mode="idm"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg><span>IDM 推送下载</span></${tag}>`);
					$item.after($idmItem);
					$item.data("lsIdmMenuDone", true);
				});
			}, false, undefined, "ls_inject_idm_push_menu_item");

			// 推送窗口按钮渲染到弹窗 DOM 后，按用户设置尝试自动触发批量推送
			base.waitForKeyElements(".swal2-html-container [action=\"sendto\"][type=\"idm\"], .swal2-html-container [action=\"sendto\"][type=\"aria2\"]", (elements) => {
				for (const t of ["idm", "aria2"]) {
					const typed = [];
					elements.each((_, el) => { if ($(el).attr("type") === t) typed.push(el); });
					if (typed.length) tryAutoPushOnDialog(t, typed);
				}
			}, false, undefined, "ls_auto_push_on_dialog_ready");
		},

		/**
		 * 等待指定元素加载完成并执行回调
		 * @author hmjz100
		 * @description 监听 DOM 元素是否出现，若未出现则每隔一段时间重试，直到找到为止。
		 * 支持在 iframe 内部查找元素，适用于异步加载场景。
		 * @param {String} selectorElem - 要等待的目标元素选择器
		 * @param {Function} actionFunction - 找到元素后执行的回调函数，接收 jQuery 元素作为参数，返回 true 可以不再继续寻找
		 * @param {Boolean} [bWaitOnce=false] - 是否只执行一次回调，默认为 false，如果不设置为 true 的话需要自行判断是否对元素进行操作
		 * @param {String} [iframeSelector] - 若目标元素位于 iframe 中，传入 iframe 的选择器
		 * @param {String} [controlKey] - 控制唯一性的键名，用于避免重复处理
		 */
		waitForKeyElements(selectorElem, actionFunction, bWaitOnce, iframeSelector, controlKey) {
			// 初始化管理器
			const manager = this.waitForKeyElements.manager || (
				this.waitForKeyElements.manager = {
					observers: new WeakMap(),
					tasks: new Map(),
					instanceCounter: 0
				}
			);
			const targetDoc = iframeSelector
				? $(iframeSelector).get(0)?.contentDocument
				: document;
			if (!targetDoc) return; // 无效文档直接返回
			// 生成唯一控制键
			controlKey = controlKey || `wkfe_${manager.instanceCounter++}`;
			// 清理重复任务
			const existingTask = manager.tasks.get(controlKey);
			if (existingTask) {
				existingTask.observer.disconnect();
				manager.tasks.delete(controlKey);
			}
			// 创建MutationObserver回调
			const processElements = () => {
				const elements = $(selectorElem, targetDoc);
				let foundActive = false;
				elements.each((_, el) => {
					const jEl = $(el);
					const isproc = jEl.data(controlKey);
					if (isproc) return true; // 跳过已处理元素
					const cancelAction = actionFunction(jEl);
					if (cancelAction) {
						foundActive = true;
					} else if (bWaitOnce) {
						jEl.data(controlKey, true); // 标记已处理
					}
				});
				// 一次性任务且找到有效元素时清理
				if (bWaitOnce && foundActive) {
					observer.disconnect();
					manager.tasks.delete(controlKey);
				}
			};
			// 创建Observer实例
			const observer = new MutationObserver(processElements);
			// 配置并启动观察
			observer.observe(targetDoc.documentElement, {
				childList: true,
				subtree: true,
				attributes: true,
				characterData: true
			});
			// 注册任务
			manager.tasks.set(controlKey, {
				observer,
				targetDoc
			});
			// 立即执行初始检查
			processElements();
		}
};
