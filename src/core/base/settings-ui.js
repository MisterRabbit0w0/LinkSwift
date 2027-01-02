/**
 * base 子模块：设置中心各子页面弹窗
 * 所有方法与主对象通过组合挂载到同一个 base 实例上。
 */

import $ from "../jquery.js";
import { download } from "../../download/index.js";
import { config, DEFAULT_ENHANCE_SETTINGS } from "../config.js";
import { message } from "../message.js";
import { info, mount, temp } from "../state.js";
import { base } from "./index.js";

export const settingsUiMethods = {
		/**
		 * 显示设置界面
		 * @author 油小猴
		 * @author hmjz100
		 * @description 构建包含 RPC 配置、终端类型等设置项的交互界面
		 * @see {@link https://www.youxiaohou.com/zh-cn/motrix.html#使用指南 RPC 配置说明}、 {@link https://www.youxiaohou.com/zh-cn/curl.html cURL 使用教程}
		 */
		showSetting(target) {
			const setting = $(`<div>
				<label class="${mount} setting-item tip idm" data-title="有关 IDM 服务的配置">
					<div>IDM 服务器</div>
					<button action="settings" type="idm" class="${mount} btn default" data-back-to-setting="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-plug"/></svg><span>配置</span></button>
				</label>
				<label class="${mount} setting-item tip aria2" data-title="有关 Aria2 远程服务的配置">
					<div>Aria2 服务器</div>
					<button action="settings" type="aria2" class="${mount} btn default" data-back-to-setting="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-plug"/></svg><span>配置</span></button>
				</label>
				<label class="${mount} setting-item tip bitcomet" data-title="有关比特彗星远程服务的配置">
					<div>比特彗星服务器</div>
					<button action="settings" type="bitcomet" class="${mount} btn default" data-back-to-setting="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-plug"/></svg><span>配置</span></button>
				</label>
				<label class="${mount} setting-item tip abdm" data-title="有关 AB Download Manager 远程服务的配置">
					<div>AB Download Manager 服务器</div>
					<button action="settings" type="abdm" class="${mount} btn default" data-back-to-setting="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-plug"/></svg><span>配置</span></button>
				</label>
				<label class="${mount} setting-item tip enhance enhance-setting-row" data-title="配置浏览器增强下载的线程数、分片策略、断线重连与磁盘直写">
					<div>增强下载（多线程）</div>
					<button action="settings" type="enhance" class="${mount} btn default" data-back-to-setting="true"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-plug"/></svg><span>配置</span></button>
				</label>
				<label class="${mount} setting-item curl">
					<div>终端类型</div>
					<select name="terminal" class="${mount} input swal2-select">
					${Object.keys(temp.terminalType).map(i => `<option value="${i}" ${base.getValue("setting_curl_terminal") === i ? "selected" : ""}>${temp.terminalType[i]}</option>`).join("")}
					</select>
				</label>
				<div class="curl" style="display:flex;justify-content:flex-end;"><a href="https://www.youxiaohou.com/zh-cn/curl.html" target="_blank" class="pl-a" data-no-instant="1"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-link"></use></svg> cURL使用教程</a>，适用于 cURL 下载👆</div>
				<div class="other" style="display:flex;justify-content:center;margin-top:20px"><button class="${mount} btn unregister danger tip" data-title="仅会清除已存储的百度令牌及夸克令牌，其余设置项目无影响，仍会保留"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-x-mark"/></svg><span>熄灭已经点亮的按钮*</span></button></div>
			</div>`);
			Swal.fire({
				...temp.swalDefault,
				title: "(｡•ᴗ•｡) 助手设置",
				html: setting.html(),
				icon: "info",
				iconHtml: "⚙︎",
				allowOutsideClick: false,
				showCloseButton: true,
				showConfirmButton: false,
				footer: `<p><a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;&#47;&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;" target="_blank" class="pl-a"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-star"></use></svg>&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;</a>&#32;&#30001;&#32;<a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;" target="_blank" class="pl-a">&#104;&#109;&#106;&#122;&#49;&#48;&#48;</a>&#32;&#21046;&#20316;</p><p>${config.base.dom.footer}</p>`,
				didOpen: (toast) => {
					const element = $(toast);
					if (target?.data?.().some(key => key.startsWith("backTo"))) element.find(".swal2-close").addClass(`${mount} tip`).attr("data-title", "返回上页").css({ "left": "10px", "right": "auto" }).text("◃");
					if (target?.data?.("back-to-downloads")) element.find(".aria2, .bitcomet, .abdm, .other").hide();
				},
				willClose: () => {
					if (target?.data?.("back-to-downloads")) base.showMainDialog(config.base.dom.method[temp.mode].title, download.generateDOM(true), config.base.dom.method[temp.mode].footer);
				},
			});
		},

		/**
		 * 显示 IDM 服务设置界面
		 * @author hmjz100
		 * @description 包含 RPC 配置的交互界面
		 */
		showIDMSetting(target) {
			const IDMValue = base.getValue("setting_idm_rpc");
			const IDMSetting = `<div style="text-align:center;">适用于 IDM 推送下载</div>
				<label class="${mount} setting-item">
					<div>客户端标识</div>
					<input type="number" autocomplete="off" placeholder="用于标识 IDM 客户端扩展的标识" class="${mount} input swal2-input" data-type="idm.id" value="">
				</label>
				<p style="text-align:start">小提示：Client ID（即客户端标识）是 IDM 客户端用于标识不同浏览器 IDM 捕获扩展的唯一 ID。<br/>如果您有多个浏览器，每个浏览器都需要配置不同的客户端标识。<br/>如果填写了错误的客户端标识，将会导致 “推送到 IDM” 功能无法正常推送。</p>
				<div style="margin-top:1em;text-align:start">
					<p>Chromium 类浏览器标识请使用以下方法获取：</p>
					<ol class="list">
						<li>确保已打开扩展管理页面的 “开发人员模式”；</li>
						<li>确保已安装好 IDM 以及 IDM 浏览器扩展；</li>
						<li>右键 IDM 扩展图标，进入 “管理扩展”；</li>
						<li>在打开的浏览器的管理页面，滚动到下方；</li>
						<li>选择 “检查视图” 右侧的任意一个选项进入；</li>
						<li>在打开的 “DevTools” 窗口中，点击 “应用程序（Application）” 标签；</li>
						<li>在左侧栏中找到 “扩展存储（Extension Storage）”，展开；</li>
						<li>在展开的子项中选择 “本地（Local）”；</li>
						<li>在右侧主视图中显示的表格中找到 “client” 对应数字值；</li>
						<li>复制数字值，粘贴到上方的 “客户标识” 里；</li>
						<li>去试着获取地址，选择发送到 IDM 看看吧！</li>
					</ol>
				</div><div style="margin-top:1em;text-align:start">
					<p>Firefox 类浏览器标识请使用以下方法获取：</p>
					<ol class="list">
						<li>确保已安装好 IDM 以及 IDM 浏览器扩展；</li>
						<li>右键 IDM 扩展图标，进入 “管理扩展”；</li>
						<li>在打开的浏览器的管理页面，找到并点击 <svg class="pl-icon"><use xlink:href="#pl-icon-firefox-setting"></use></svg>（小齿轮），选择 “调试附加组件”；</li>
						<li>在打开的 “调试/运行时” 页面中，找到 “IDM Integration Module”，然后点击右侧的 “检查”；</li>
						<li>在打开的 “DevTools” 窗口中，点击 “存储（Storage）” 标签；</li>
						<li>在左侧栏中找到 “扩展存储（Extension Storage）”，展开；</li>
						<li>在展开的子项中选择 “moz-extension://” 开头的项目；</li>
						<li>在右侧主视图中显示的表格中找到 “client” 对应数字值；</li>
						<li>复制数字值，粘贴到上方的 “客户标识” 里；</li>
						<li>去试着获取地址，选择发送到 IDM 看看吧！</li>
					</ol>
				</div><div style="margin-top:1em;text-align:start">
					<p>知识拓展：配置捕获的文件扩展名</p>
					<ol class="list">
						<li>在 IDM 的 “设置” > “文件类型” > “接管下载文件扩展名” 里添加您需要捕获的文件扩展名；</li>
						<li>例如：.mp4, .avi, .mkv 等</li>
					</ol>
				</div><label class="${mount} setting-item push-auto-setting-row"><div>获取链接后自动全部推送到 IDM</div><input type="checkbox" class="${mount} input swal2-checkbox listener-push-auto" data-push-type="idm" style="width:20px;height:20px"></label><style>ol.list{list-style:inside decimal-leading-zero!important;margin:0;padding:0}ol.list li{list-style:inherit}ol.list:before{content:"";display:none}</style>`;
			Swal.fire({
				...temp.swalDefault,
				title: "IDM 服务设置",
				html: IDMSetting,
				icon: "success",
				iconHtml: `<img src="${config.base.icon.idm}" alt="Internet Download Manager" style="width:.8em;height:.8em;" />`,
				allowOutsideClick: false,
				showCloseButton: true,
				showConfirmButton: false,
				footer: `<p><a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;&#47;&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;" target="_blank" class="pl-a"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-star"></use></svg>&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;</a>&#32;&#30001;&#32;<a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;" target="_blank" class="pl-a">&#104;&#109;&#106;&#122;&#49;&#48;&#48;</a>&#32;&#21046;&#20316;</p><p>${config.base.dom.footer}</p>`,
				didOpen: (toast) => {
					const element = $(toast);
					if (Object.keys(target.data()).some(key => key.startsWith("backTo"))) element.find(".swal2-close").addClass(`${mount} tip`).attr("data-title", "返回上页").css({ "left": "10px", "right": "auto" }).text("◃");
					if (IDMValue) element.find(`[data-type="idm.id"]`).val(IDMValue);
					element.find(`[data-type="idm.id"]`).on("input", (e) => {
						e.preventDefault();
						base.setValue("setting_idm_rpc", String($(e.currentTarget).val()));
					});
						const idmPushCfg = base.getValue("setting_push_download") || {};
						const $idmAuto = element.find(".listener-push-auto").first();
						$idmAuto.prop("checked", idmPushCfg.autoPushIdm !== false);
						$idmAuto.on("change", (e) => {
							const cur = base.getValue("setting_push_download") || {};
							cur.autoPushIdm = !!e.currentTarget.checked;
							base.setValue("setting_push_download", cur);
						});
				},
				willClose: () => {
					if (target?.data?.("back-to-setting")) base.showSetting();
					if (target?.data?.("back-to-downloads")) base.showMainDialog(config.base.dom.method[temp.mode].title, download.generateDOM(true), config.base.dom.method[temp.mode].footer);
				},
			});
		},

		/**
		 * 显示 Aria2 服务设置界面
		 * @author hmjz100
		 * @description 包含 RPC 配置的交互界面
		 * @see {@link https://www.youxiaohou.com/zh-cn/motrix.html#使用指南 RPC 配置说明}
		 */
		showAria2Setting(target) {
			const AriaList = base.getValue("setting_aria2_rpc");
			const AriaOptions = AriaList.map((item, index) => {
				return `<option value="${index}"${item.default ? " selected" : ""}>${item.domain ? item.domain : ""}:${item.port ? item.port : ""}${item.path ? item.path : ""}</option>`;
			}).join("");
			let AriaSelected = AriaList.find(i => i.default);
			const Aria2Setting = `<div style="text-align:center;"><a href="https://www.youxiaohou.com/zh-cn/motrix.html#使用指南" target="_blank" class="pl-a" data-no-instant="1"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-link"></use></svg> RPC配置说明</a>，适用于 Aria2 推送下载</div>
				<label class="${mount} setting-item">
					<div>默认配置</div>
					<div>
						<select class="${mount} input swal2-select listener-rpc-select" data-type="aria2" style="max-width:50%;min-width:auto">
							${AriaOptions}<option value="new">+ 创建新项目</option>
						</select>
						<button class="${mount} btn danger listener-rpc-delete" data-type="aria2"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-x-mark"/></svg><span>删除</span></button>
						<button class="${mount} btn listener-rpc-test" data-type="aria2" style="margin-left:0"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-plug"/></svg><span>测试</span></button>
					</div>
				</label>
				<label class="${mount} setting-item">
					<div>服务主机</div>
					<input type="text" autocomplete="off" placeholder="主机名，仅支持以及需带上 http(s)://，不支持 ws" class="${mount} input swal2-input listener-rpc-input" data-type="aria2.domain" value="">
				</label>
				<label class="${mount} setting-item">
					<div>服务端口</div>
					<input type="text" autocomplete="off" placeholder="端口号，例如 Motrix 为 16800，Aria2 为 6800" class="${mount} input swal2-input listener-rpc-input" data-type="aria2.port" value="">
				</label>
				<label class="${mount} setting-item">
					<div>服务路径</div>
					<input type="text" autocomplete="off" placeholder="访问路径，一般是 /jsonrpc" class="${mount} input swal2-input listener-rpc-input" data-type="aria2.path" value="">
				</label>
				<label class="${mount} setting-item">
					<div>服务密钥</div>
					<input type="text" autocomplete="off" placeholder="无密钥无需填写" class="${mount} input swal2-input listener-rpc-input" data-type="aria2.token" value="">
				</label>
				<label class="${mount} setting-item">
					<div>存储路径</div>
					<input type="text" autocomplete="off" placeholder="文件下载后保存路径，例如 D:\\Downloads\\，留空则默认" class="${mount} input swal2-input listener-rpc-input" data-type="aria2.dir" value="">
				</label><label class="${mount} setting-item push-auto-setting-row"><div>获取链接后自动全部推送到 Aria2</div><input type="checkbox" class="${mount} input swal2-checkbox listener-push-auto" data-push-type="aria2" style="width:20px;height:20px"></label>`;
			Swal.fire({
				...temp.swalDefault,
				title: "Aria2 服务设置",
				html: Aria2Setting,
				icon: "info",
				iconHtml: "⚙︎",
				allowOutsideClick: false,
				showCloseButton: true,
				showConfirmButton: false,
				footer: `<p><a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;&#47;&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;" target="_blank" class="pl-a"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-star"></use></svg>&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;</a>&#32;&#30001;&#32;<a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;" target="_blank" class="pl-a">&#104;&#109;&#106;&#122;&#49;&#48;&#48;</a>&#32;&#21046;&#20316;</p><p>${config.base.dom.footer}</p>`,
				didOpen: (toast) => {
					const element = $(toast);
					if (Object.keys(target.data()).some(key => key.startsWith("backTo"))) element.find(".swal2-close").addClass(`${mount} tip`).attr("data-title", "返回上页").css({ "left": "10px", "right": "auto" }).text("◃");
					if (AriaSelected) {
						element.find(".listener-rpc-input").each((_, input) => {
							const type = $(input).data("type").split(".")[1];
							$(input).val(AriaSelected[type] || "");
						});
					} else {
						AriaList[0].default = true;
						base.setValue("setting_aria2_rpc", AriaList);
						AriaSelected = AriaList[0];
					}
					const ariaPushCfg = base.getValue("setting_push_download") || {};
					const $ariaAuto = element.find(".listener-push-auto").first();
					$ariaAuto.prop("checked", ariaPushCfg.autoPushAria2 === true);
					$ariaAuto.on("change", (e) => {
						const cur = base.getValue("setting_push_download") || {};
						cur.autoPushAria2 = !!e.currentTarget.checked;
						base.setValue("setting_push_download", cur);
					});
				},
				willClose: () => {
					if (target?.data?.("back-to-setting")) base.showSetting();
					if (target?.data?.("back-to-downloads")) base.showMainDialog(config.base.dom.method[temp.mode].title, download.generateDOM(true), config.base.dom.method[temp.mode].footer);
				},
			});
		},

		/**
		 * 显示比特彗星服务设置界面
		 * @author hmjz100
		 * @description 包含 RPC 配置的交互界面
		 */
		showBitcometSetting(target) {
			const BCList = base.getValue("setting_bitcomet_rpc");
			const BCOptions = BCList.map((item, index) => {
				return `<option value="${index}"${item.default ? " selected" : ""}>${item.domain ? item.domain : ""}:${item.port ? item.port : ""}${item.path ? item.path : ""}</option>`;
			}).join("");
			let BCSelected = BCList.find(i => i.default);
			const BitcometSetting = `<div style="text-align:center;">适用于比特彗星推送下载</div>
				<label class="${mount} setting-item">
					<div>默认配置</div>
					<div>
						<select class="${mount} input swal2-select listener-rpc-select" data-type="bitcomet" style="max-width:75%;min-width:auto">
							${BCOptions}<option value="new">+ 创建新项目</option>
						</select>
						<button class="${mount} btn danger listener-rpc-delete" data-type="bitcomet"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-x-mark"/></svg><span>删除</span></button>
					</div>
				</label>
				<label class="${mount} setting-item">
					<div>服务主机</div>
					<input type="text" autocomplete="off" placeholder="主机地址，需带上 http(s)://，但不需要写端口与路径" class="${mount} input swal2-input listener-rpc-input" data-type="bitcomet.domain" value="">
				</label>
				<label class="${mount} setting-item">
					<div>服务端口</div>
					<input type="text" autocomplete="off" placeholder="服务器端口号，一般为 8080" class="${mount} input swal2-input listener-rpc-input" data-type="bitcomet.port" value="">
				</label>
				<label class="${mount} setting-item">
					<div>服务路径</div>
					<input type="text" autocomplete="off" placeholder="一般是 /panel/task_add_httpftp_result" class="${mount} input swal2-input listener-rpc-input" data-type="bitcomet.path" value="">
				</label>
				<label class="${mount} setting-item">
					<div>服务账号</div>
					<input type="text" autocomplete="off" placeholder="本地服务器账号，无账号无需填写" class="${mount} input swal2-input listener-rpc-input" data-type="bitcomet.authName" value="">
				</label>
				<label class="${mount} setting-item">
					<div>服务密码</div>
					<input type="text" autocomplete="off" placeholder="本地服务器密码，无密码无需填写" class="${mount} input swal2-input listener-rpc-input" data-type="bitcomet.authPass" value="">
				</label>
				<label class="${mount} setting-item">
					<div>存储路径</div>
					<input type="text" autocomplete="off" placeholder="文件下载后保存路径，例如 D:\\Downloads\\，留空则默认" class="${mount} input swal2-input listener-rpc-input" data-type="bitcomet.dir" value="">
				</label>`;
			Swal.fire({
				...temp.swalDefault,
				title: "比特彗星服务设置",
				html: BitcometSetting,
				icon: "info",
				iconHtml: "⚙︎",
				allowOutsideClick: false,
				showCloseButton: true,
				showConfirmButton: false,
				footer: `<p><a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;&#47;&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;" target="_blank" class="pl-a"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-star"></use></svg>&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;</a>&#32;&#30001;&#32;<a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;" target="_blank" class="pl-a">&#104;&#109;&#106;&#122;&#49;&#48;&#48;</a>&#32;&#21046;&#20316;</p><p>${config.base.dom.footer}</p>`,
				didOpen: (toast) => {
					const element = $(toast);
					if (Object.keys(target.data()).some(key => key.startsWith("backTo"))) element.find(".swal2-close").addClass(`${mount} tip`).attr("data-title", "返回上页").css({ "left": "10px", "right": "auto" }).text("◃");
					if (BCSelected) {
						element.find(".listener-rpc-input").each((_, input) => {
							const type = $(input).data("type").split(".")[1];
							$(input).val(BCSelected[type] || "");
						});
					} else {
						BCSelected[0].default = true;
						base.setValue("setting_bitcomet_rpc", BCSelected);
						BCSelected = BCList[0];
					}
				},
				willClose: () => {
					if (target?.data?.("back-to-setting")) base.showSetting();
					if (target?.data?.("back-to-downloads")) base.showMainDialog(config.base.dom.method[temp.mode].title, download.generateDOM(true), config.base.dom.method[temp.mode].footer);
				},
			});
		},

		/**
		 * 显示 AB Download Manager 服务设置界面
		 * @author hmjz100
		 * @description 包含 RPC 配置的交互界面
		 */
		showABDMSetting(target) {
			const ABList = base.getValue("setting_abdm_rpc");
			const ABOptions = ABList.map((item, index) => {
				return `<option value="${index}"${item.default ? " selected" : ""}>${item.domain}:${item.port}</option>`;
			}).join("");
			let ABSelected = ABList.find(i => i.default);
			const ABSetting = `<div style="text-align:center;">适用于 AB Download Manager 推送下载</div>
				<label class="${mount} setting-item">
					<div>默认配置</div>
					<div>
						<select class="${mount} input swal2-select listener-rpc-select" data-type="abdm" style="max-width:50%;min-width:auto">
							${ABOptions}<option value="new">+ 创建新项目</option>
						</select>
						<button class="${mount} btn danger listener-rpc-delete" data-type="abdm"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-x-mark"/></svg><span>删除</span></button>
						<button class="${mount} btn listener-rpc-test" data-type="abdm" style="margin-left:0"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-plug"/></svg><span>测试</span></button>
					</div>
				</label>
				<label class="${mount} setting-item">
					<div>服务主机</div>
					<input type="text" autocomplete="off" placeholder="主机地址，需带上 http(s)://，但不需要写端口与路径" class="${mount} input swal2-input listener-rpc-input" data-type="abdm.domain" value="">
				</label>
				<label class="${mount} setting-item">
					<div>服务端口</div>
					<input type="text" autocomplete="off" placeholder="服务器端口号，一般为 15151" class="${mount} input swal2-input listener-rpc-input" data-type="abdm.port" value="">
				</label>
				<label class="${mount} setting-item">
					<div>服务密钥</div>
					<input type="text" autocomplete="off" placeholder="服务器密钥，需从客户端设置的 API Key 中获取" class="${mount} input swal2-input listener-rpc-input" data-type="abdm.key" value="">
				</label>
				<p style="text-align:start">小提示：ABDM 无头推送接口强制要求提供服务器密钥；该要求不受 “使用 API Key” 选项是否关闭的影响。</p>
				<label class="${mount} setting-item">
					<div>存储路径</div>
					<input type="text" autocomplete="off" placeholder="文件下载后保存路径，例如 D:\\Downloads\\，留空则默认" class="${mount} input swal2-input listener-rpc-input" data-type="abdm.dir" value="">
				</label>
				<p style="margin-top:1em;text-align:start">小提示：将客户端的“显示下载进度对话框”与“显示下载完成对话框”设置项关闭后可实现与 Aria2 类似的无感下载。</p>`;
			Swal.fire({
				...temp.swalDefault,
				title: "ABDM 服务设置",
				html: ABSetting,
				icon: "info",
				iconHtml: "⚙︎",
				allowOutsideClick: false,
				showCloseButton: true,
				showConfirmButton: false,
				footer: `<p><a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;&#47;&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;" target="_blank" class="pl-a"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-star"></use></svg>&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;</a>&#32;&#30001;&#32;<a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;" target="_blank" class="pl-a">&#104;&#109;&#106;&#122;&#49;&#48;&#48;</a>&#32;&#21046;&#20316;</p><p>${config.base.dom.footer}</p>`,
				didOpen: (toast) => {
					const element = $(toast);
					if (Object.keys(target.data()).some(key => key.startsWith("backTo"))) element.find(".swal2-close").addClass(`${mount} tip`).attr("data-title", "返回上页").css({ "left": "10px", "right": "auto" }).text("◃");
					if (ABSelected) {
						element.find(".listener-rpc-input").each((_, input) => {
							const type = $(input).data("type").split(".")[1];
							$(input).val(ABSelected[type] || "");
						});
					} else {
						ABSelected[0].default = true;
						base.setValue("setting_abdm_rpc", ABSelected);
						ABSelected = ABList[0];
					}
				},
				willClose: () => {
					if (target?.data?.("back-to-setting")) base.showSetting();
					if (target?.data?.("back-to-downloads")) base.showMainDialog(config.base.dom.method[temp.mode].title, download.generateDOM(true), config.base.dom.method[temp.mode].footer);
				},
			});
		},

		/**
		 * 增强下载参数设置界面
		 * @author hmjz100
		 * @description 配置多线程数量、分片大小范围、卡死自动重连超时、重试次数与磁盘直写开关；修改即时保存
		 * @param {JQuery} [target] 来源按钮元素，用于“返回上页”逻辑
		 */
		showEnhanceSetting(target) {
			const getCurrent = () => ({ ...DEFAULT_ENHANCE_SETTINGS, ...(base.getValue("setting_enhance_download") || {}) });
			const settingHtml = $(`<div>
				<label class="${mount} setting-item tip" data-title="单任务同时下载的分片线程数（1–64）。若网盘按账号总带宽限速，盲目调大无效，反而可能触发风控">
					<div>单任务下载线程数</div>
					<input type="number" min="1" max="64" step="1" class="${mount} input swal2-input" data-enhance-key="threads" data-min="1" data-max="64">
				</label>
				<label class="${mount} setting-item tip" data-title="同时下载多个文件时，所有任务加起来允许的最大并发连接数">
					<div>全局最大并发连接数</div>
					<input type="number" min="4" max="256" step="1" class="${mount} input swal2-input" data-enhance-key="globalThreads" data-min="4" data-max="256">
				</label>
				<label class="${mount} setting-item tip" data-title="每个分片的最小体积，避免过快网络下分片过碎、请求开销过大">
					<div>最小分片大小 (MB)</div>
					<input type="number" min="0.25" max="32" step="0.25" class="${mount} input swal2-input" data-enhance-key="minChunkMB" data-min="0.25" data-max="32">
				</label>
				<label class="${mount} setting-item tip" data-title="每个分片的最大体积，会根据实测网速在最小与最大分片之间自动调整">
					<div>最大分片大小 (MB)</div>
					<input type="number" min="1" max="128" step="1" class="${mount} input swal2-input" data-enhance-key="maxChunkMB" data-min="1" data-max="128">
				</label>
				<label class="${mount} setting-item tip" data-title="仅当某条连接连续这么久完全没有新字节到达时才断开重连，正常传输中的连接不会被误杀">
					<div>卡死自动重连 (秒)</div>
					<input type="number" min="3" max="300" step="1" class="${mount} input swal2-input" data-enhance-key="stallTimeoutSec" data-min="3" data-max="300">
				</label>
				<label class="${mount} setting-item tip" data-title="单个分片遇到网络错误时的最大自动重试次数">
					<div>失败最大重试次数</div>
					<input type="number" min="1" max="30" step="1" class="${mount} input swal2-input" data-enhance-key="maxRetry" data-min="1" data-max="30">
				</label>
				<label class="${mount} setting-item tip" data-title="支持 File System Access API 的浏览器会在开始时让你选择保存位置，边下边按顺序写入硬盘，不占大内存且不受 Blob 2GB 限制；不支持时自动回退内存 Blob">
					<div>优先直写硬盘（低内存占用）</div>
					<input type="checkbox" class="${mount} input swal2-checkbox" data-enhance-key="diskStream" style="width:20px;height:20px">
				</label>
				<label class="${mount} setting-item tip enhance-setting-row" data-title="自动对百度网盘直链启用破壁模式：多路独立连接 + 短分片持续新建连接，突破百度按单连接限速；若账号被总量封顶（约 150KB/s）则只能吃满上限">
					<div>百度网盘破壁模式（多连接 + 短分片）</div>
					<input type="checkbox" class="${mount} input swal2-checkbox" data-enhance-key="baiduBreak" style="width:20px;height:20px">
				</label>
				<label class="${mount} setting-item tip enhance-setting-row" data-title="百度破壁模式的单任务并发连接数（4–64）。连接越多越能叠加单连接限速额度，但过高可能触发百度风控">
					<div>百度模式连接数</div>
					<input type="number" min="4" max="64" step="1" class="${mount} input swal2-input" data-enhance-key="baiduThreads" data-min="4" data-max="64">
				</label>
				<label class="${mount} setting-item tip enhance-setting-row" data-title="百度破壁模式的分片大小上限（0.25–8 MB）。越小则新建连接越频繁，越容易吃到每条新连接的初始突发额度，但请求开销也越大">
					<div>百度模式分片大小上限 (MB)</div>
					<input type="number" min="0.25" max="8" step="0.25" class="${mount} input swal2-input" data-enhance-key="baiduChunkMB" data-min="0.25" data-max="8">
				</label>
				<div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:10px">
					<button type="button" class="${mount} btn default reset-enhance-btn">恢复默认</button>
					<span style="font-size:12px;opacity:.75">修改即时自动保存，下次下载生效</span>
				</div>
			</div>`);
			Swal.fire({
				...temp.swalDefault,
				title: "增强下载设置",
				html: settingHtml.html(),
				icon: "info",
				iconHtml: "🚀",
				allowOutsideClick: false,
				showCloseButton: true,
				showConfirmButton: false,
				footer: `<p><a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;&#47;&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;" target="_blank" class="pl-a"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-star"></use></svg>&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;</a>&#32;&#30001;&#32;<a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;" target="_blank" class="pl-a">&#104;&#109;&#106;&#122;&#49;&#48;&#48;</a>&#32;&#21046;&#20316;</p><p>${config.base.dom.footer}</p>`,
				didOpen: (popupEl) => {
					const element = $(popupEl);
					if (target && Object.keys(target.data()).some(key => key.startsWith("backTo"))) {
						element.find(".swal2-close").addClass(`${mount} tip`).attr("data-title", "返回上页").css({ "left": "10px", "right": "auto" }).text("◃");
					}
					const fillInputs = () => {
						const cur = getCurrent();
						element.find("[data-enhance-key]").each((_, input) => {
							const key = input.dataset.enhanceKey;
							if (input.type === "checkbox") $(input).prop("checked", cur[key] !== false);
							else $(input).val(cur[key]);
						});
					};
					fillInputs();
					element.find("[data-enhance-key]").on("change input", (e) => {
						const input = e.currentTarget;
						const key = input.dataset.enhanceKey;
						const cur = getCurrent();
						if (input.type === "checkbox") {
							cur[key] = !!input.checked;
						} else {
							const raw = $(input).val();
							if (raw === "" || raw === null || raw === undefined) return;
							const num = Number(raw);
							if (!Number.isFinite(num)) return;
							cur[key] = Math.min(Number(input.dataset.max), Math.max(Number(input.dataset.min), num));
						}
						base.setValue("setting_enhance_download", cur);
						if (input.type !== "checkbox") $(input).val(cur[key]);
					});
					element.find(".reset-enhance-btn").on("click", (e) => {
						e.preventDefault();
						e.stopPropagation();
						base.setValue("setting_enhance_download", { ...DEFAULT_ENHANCE_SETTINGS });
						fillInputs();
						message.success("增强下载设置已恢复默认");
					});
				},
				willClose: () => {
					if (target?.data?.("back-to-setting")) base.showSetting();
					if (target?.data?.("back-to-downloads")) {
						const method = config.base.dom.method[temp.mode] || config.base.dom.method.api;
						base.showMainDialog(method.title, download.generateDOM(true), method.footer);
					}
				}
			});
		},

		/**
		 * 显示美化设置界面
		 * @author hmjz100
		 * @description 提供主题颜色选择器和各网盘界面美化配置
		 * @fires .listener-color - 主题色选择事件
		 * @fires .listener-theme - 网盘主题配置变更事件
		 */
		showBeautify() {
			function changeColor() {
				temp.color = base.getValue("setting_ui_theme").color;
				return config.base.dom.themes.map(item => {
					return `<div class="listener-color" style="--color:${item.color}" data-color="${item.color}">
						<div class="mask">
							${item.name.split("|").map(part => `<div>${part}</div>`).join("")}
							${item.color === temp.color ? `<div class="this"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-check"></use></svg></div>` : ""}
						</div>
					</div>`;
				}).join("")
			}
			function changeTheme() {
				const themeList = [
					{ name: "百度网盘", key: "$baidu" },
					{ name: "阿里云盘", key: "$aliyun" },
					{ name: "移动云盘", key: "$mcloud" },
					{ name: "天翼云盘", key: "$tcloud" },
					{ name: "迅雷云盘", key: "$xunlei" },
					{ name: "光鸭云盘", key: "$guangya" },
					{ name: "夸克网盘", key: "$quark" },
					{ name: "UC 网盘", key: "$uc" },
					{ name: "123 云盘", key: "$123pan" }
				];
				return themeList.map(item => {
					return `<label class="${mount} setting-item">
						<div>${item.name}</div>
						<input type="checkbox" class="${mount} input swal2-checkbox listener-theme" data-type="${item.key}" ${base.getValue("setting_ui_theme").custom[item.key] === true ? "checked" : ""}>
					</label>`;
				}).join("");
			}
			const beautify = $(`<div>
				<label class="${mount} setting-item" style="justify-content:center"><div class="pl-color">${changeColor()}</div></label>
				<div class="${mount} setting-item"><div>替换界面配色为主题颜色<br/>*将在网页刷新后生效</div><div class="right checkboxies">${changeTheme()}</div></div>
				<style>
					.pl-color{display:grid!important;grid-template-columns:repeat(5, var(--pl-color-width));gap:10px;--pl-color-width:55px}
					.pl-color > div{background-color:var(--color);width:var(--pl-color-width);height:var(--pl-color-width);box-sizing:border-box;cursor:pointer}
					.pl-color .mask{width:calc(var(--pl-color-width) - 2px);height:calc(var(--pl-color-width) - 2px);opacity:0;transition:opacity.2s;color:#FFF;font-size:13px;display:flex;align-items:center;justify-content:center;flex-direction:column}
					.pl-color > div:hover .mask{opacity:1}
					.right.checkboxies{display:grid!important;grid-template-columns:repeat(2, 98px);gap:10px}
					.${mount}.input[type=checkbox]{height:20px;width:20px;padding:0!important;background-image:none!important}
				</style>
			</div>`)
			Swal.fire({
				...temp.swalDefault,
				title: "(✿ᴗ‿ᴗ) 助手美化",
				html: beautify.html(),
				icon: "success",
				iconHtml: "🍃︎",
				allowOutsideClick: false,
				showCloseButton: true,
				showConfirmButton: false,
				footer: `<p><a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;&#47;&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;" target="_blank" class="pl-a"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-star"></use></svg>&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;</a>&#32;&#30001;&#32;<a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;" target="_blank" class="pl-a">&#104;&#109;&#106;&#122;&#49;&#48;&#48;</a>&#32;&#21046;&#20316;</p><p>${config.base.dom.footer}</p>`,
			});
		},

		/**
		 * 显示调试信息面板
		 * @description 展示脚本运行时环境、版本信息及依赖状态
		 * @author hmjz100
		 * @property{String} manageHandler - 外部管理器名称
		 * @property{String} manageVersion - 外部管理器版本
		 */
		showDebug() {
			let debugInfo;
			debugInfo += `<span>以下内容均为脚本自检信息<br/>本页面仅作为调试使用<span>`;
			debugInfo += `<label class="${mount} setting-item"><div>[外] 管理器名称</div>${info.mhandler ? info.mhandler : "无法获取"}</label>`;
			debugInfo += `<label class="${mount} setting-item"><div>[外] 管理器版本</div>${info.mversion ? info.mversion : "无法获取"}</label>`;
			debugInfo += `<label class="${mount} setting-item"><div>[内] 脚本挂载点</div>${mount ? `${mount.toLowerCase()}.${mount}` : "无法获取"}</label>`;
			debugInfo += `<label class="${mount} setting-item"><div>[外] 脚本名称</div>${info.name ? info.name : "无法获取"}</label>`;
			debugInfo += `<label class="${mount} setting-item"><div>[外] 脚本作者</div>${info.author ? info.author : "无法获取"}</label>`;
			debugInfo += `<label class="${mount} setting-item"><div>[外/内] 脚本版本</div>${info.version ? info.version : "无法获取"}</label>`;
			debugInfo += `<label class="${mount} setting-item"><div>[外/内] 脚本图标</div>${info.icon ? `<img style="max-width:30%" src="${info.icon}"></img>` : "无法获取"}</label>`;
			debugInfo += `<label class="${mount} setting-item"><div>[内] 公众号二维码</div>${config.base?.service?.account ? `<img style="max-width:30%" src="${config.base.service.account}"></img>` : "无法获取"}</label>`;
			debugInfo = "<div>" + debugInfo + "</div>";
			Swal.fire({
				...temp.swalDefault,
				icon: "info",
				title: "调试信息",
				html: debugInfo,
				allowOutsideClick: false,
				showCloseButton: true,
				footer: `<p><a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;&#47;&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;" target="_blank" class="pl-a"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-star"></use></svg>&#76;&#105;&#110;&#107;&#83;&#119;&#105;&#102;&#116;</a>&#32;&#30001;&#32;<a href="&#104;&#116;&#116;&#112;&#115;&#58;&#47;&#47;&#103;&#105;&#116;&#104;&#117;&#98;&#46;&#99;&#111;&#109;&#47;&#104;&#109;&#106;&#122;&#49;&#48;&#48;" target="_blank" class="pl-a">&#104;&#109;&#106;&#122;&#49;&#48;&#48;</a>&#32;&#21046;&#20316;</p><p>${config.base.dom.footer}</p>`,
			});
		}
};
