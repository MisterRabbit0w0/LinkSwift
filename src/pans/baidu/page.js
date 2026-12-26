/**
 * 百度网盘页面事件、界面精简与美化、页面类型识别
 */

import $ from "../../core/jquery.js";
import { base } from "../../core/base/index.js";
import { message } from "../../core/message.js";
import { $doc, mount, temp } from "../../core/state.js";

export const pageMethods = {
		addPageListener() {
			$doc.on("mouseenter mouseleave click", ".pl-button.g-dropdown-button", (e) => {
				if (e.type === "mouseleave") {
					$(e.currentTarget).removeClass("button-open");
				} else {
					$(e.currentTarget).addClass("button-open");
					$(e.currentTarget).find(".pl-dropdown-menu").show();
				}
			});
			$doc.on("mouseleave", ".pl-button.g-dropdown-button .pl-dropdown-menu", (e) => {
				$(e.currentTarget).hide();
			});
			$doc.on("click", ".pl-button-save", async (e) => {
				e.preventDefault();
				const selections = temp.main.getSelectedList();
				if (selections.length === 0) {
					return message.error("提示：<br/>请勾选要保存到网盘的文件哦~");
				}
				message.info("提示：<br/>因网盘限制，请保存到自己网盘后再去下载哦~");
				await base.sleep(500);
				document.querySelector(".tools-share-save-hb, .bottom-save-path-wrap").click();
			});
		},

		greenerPage() {
			temp.page = temp.main.detectPage();
			base.waitForKeyElements(".wp-s-header-user__vip-center", (tag) => {
				tag.remove();
			}, true);
			base.waitForKeyElements(".wp-s-header-user__create-team-content", (tag) => {
				tag.remove();
			}, true);
			base.waitForKeyElements(".app-user-vip-center-box.vip-center-type-2", (tag) => {
				tag.remove();
			}, true);
			base.waitForKeyElements(".wp-s-header__vip-btn-tip", (tag) => {
				tag.fadeOut();
			}, true);
			base.waitForKeyElements(".app-user-vip-center-tip", (tag) => {
				tag.fadeOut();
			}, true);
			base.waitForKeyElements("#web-header-text-s-45", (tag) => {
				tag.fadeOut();
			}, true);
			base.waitForKeyElements(".wp-s-header__vip-btn", (tag) => {
				tag.text("会员中心")
			}, true);
			base.waitForKeyElements(".KQcHyA", (tag) => {
				tag.text("会员中心")
			}, true);
			base.waitForKeyElements(".gOIbzPb", (tag) => {
				tag.fadeOut();
			}, true);
			base.waitForKeyElements(".wp-s-header-user__create-team-title", (tag) => {
				tag.fadeOut();
			}, true);
			base.waitForKeyElements(".web-header-ad-item", (tag) => {
				tag.fadeOut();
			});
			base.waitForKeyElements(".wp-s-header__game-entry", (tag) => {
				tag.fadeOut();
			}, true)
			base.waitForKeyElements(".btn-img-tips", (tag) => {
				tag.fadeOut();
			}, true)
			base.waitForKeyElements(".nd-operate-guidance", (tag) => {
				tag.fadeOut();
			}, true)
			base.waitForKeyElements(".module-operation-content", (tag) => {
				tag.fadeOut();
				document.querySelector(".operate-guide-close").click();
				document.querySelector(".module-canvas").click();
			}, true)
			base.waitForKeyElements(`[class*="module-"][class*="-box"]:not(.module-box), [class*="module-"][class*="-mask"]`, (tag) => {
				tag.fadeOut();
				tag.find(".close-mask").click();
			}, true)
			base.waitForKeyElements(".newIcon", (tag) => {
				tag.fadeOut();
			}, true);
			base.waitForKeyElements(".u-badge__content.is-dot", (tag) => {
				tag.fadeOut();
			}, true);
			base.waitForKeyElements(".wp-side-options.g-clearfix", (tag) => {
				tag.fadeOut();
			}, true);
			base.waitForKeyElements(".wp-s-header-user__drop-channel", (tag) => {
				tag.fadeOut();
			}, true);
			// 旧版分享页-工具栏-在手机查看
			base.waitForKeyElements(`.g-button[title*="手机"]`, (tag) => {
				tag.fadeOut();
			}, true)
			base.waitForKeyElements(".yike-entrance", (tag) => {
				tag.remove();
			}, true)
			base.waitForKeyElements("div.dialog-gray:has(.dialog-close):has(.tip-body):has(~ .module-canvas)", (tag) => {
				tag.find(".dialog-close").click();
				$(".module-canvas").click();
			}, true)

			// back pc motivate 回端激励
			base.waitForKeyElements(".wp-s-header ~ div:not([class]):has(.nd-custom-btn)", (tag) => {
				if (!tag.text().includes("客户端")) return;
				tag.remove();
			}, true)
			base.waitForKeyElements(".pc-client-fullscreen-modal", (tag) => {
				tag.hide();
				tag.find(".pc-client-modal-close").click();
			}, true)
			base.waitForKeyElements(".nd-bottom-right-popover:has(.nd-custom-popover-close)", (tag) => {
				tag.hide();
				tag.find(".nd-custom-popover-close").click();
			}, true)
			base.waitForKeyElements(".wp-s-aside-nav__sub-bottom > a.wp-aside-nav__pc-client-button", (tag) => {
				tag.remove();
			}, true)
			base.waitForKeyElements(".open-pc-menu-wrap, .menu-open-pc-wrap", (tag) => {
				tag.remove();
			}, true)
			base.waitForKeyElements(`.nd-invoke-app-btn > .nd-custom-btn-wrapper:has(img.BdPc[src*="Bdpc.png"])`, (tag) => {
				tag.remove();
			}, true)
			base.waitForKeyElements(`.wp-s-aside-nav__main-item.wp-s-aside-nav__nav-tooltip:has(img[src*="wAIUtHEN+698AAAAABJRU5ErkJggg=="])`, (tag) => {
				tag.remove();
			}, true)
			base.waitForKeyElements(`.client-popover-anchor > .new-disk-call-client-img`, (tag) => {
				tag.remove();
			}, true)
			base.waitForKeyElements(`.subscribe-guide-bubble__body > .subscribe-guide-bubble__close`, (tag) => {
				tag.click();
			}, true)

			base.waitForKeyElements("a.tools__item", (tag) => {
				if (tag.attr("linked")) return;
				if (tag.attr("href")) {
					try {
						const url = new URL(tag.closest("a").attr("href"));
						url.search;
						url.hash = url.hash.replace(/\?(.*?)(#|$)/, "$2")
						tag.attr("href", url.href)
					} catch { }
				}
				tag.attr("linked", true)
			}, true);
			base.waitForKeyElements("p.wp-s-aside-nav__main-item-text", (tag) => {
				if (tag.attr("linked")) return;
				if (tag.closest("a").attr("href")) {
					try {
						const url = new URL(tag.closest("a").attr("href"));
						url.search;
						url.hash = url.hash.replace(/\?(.*?)(#|$)/, "$2")
						tag.closest("a").attr("href", url.href)
					} catch { }
				}
				if (tag.is(`:contains("插件"), :contains("相册"), :contains("笔记")`) && tag.closest("a").attr("target") !== "_blank") {
					tag.closest("a").fadeOut();
				} else {
					tag.text(tag.text().replace("百度", ""));
				}
				tag.attr("linked", true)
			}, true);
			base.waitForKeyElements(`dd[node-type="header-link"]`, (tag) => {
				tag.children().each((_, element) => {
					const tag = $(element);
					if (!tag.attr("node-type")) return;
					const type = tag.attr("node-type");
					if (
						type !== "disk-home" &&
						type !== "mbox-homepage" &&
						type !== "find-apps"
					) {
						tag.fadeOut();
					}
				});
			}, true);
			base.waitForKeyElements(".__yunguanjia", (tag) => {
				tag.html(`<div class="yunguanjia-list __yunguanjia row g-clearfix _item sel">
					<span type="radio" class="radio-box _radioInput __yunguanjiaRadio">
						<span class="device-name">添加我的电脑</span>
					</span>
					<div class="__yunguanjiaTips radio-tips" style="display:block;">
						用电脑下载并登录最新百度网盘客户端，即自动完成添加。
						<a href="//pan.baidu.com/download" target="_blank">下载百度网盘客户端</a>
						<br/>由 <a href="https://github.com/hmjz100/LinkSwift/" target="_blank">LinkSwift</a> 修复该选项
					</div>
				</div>`);
			}, true)
			// 分享页
			if (temp.page === "share") {
				base.waitForKeyElements(`iframe[src^="/buy/ad"]`, (tag) => tag.remove(), true);
				base.addStyle(`${mount}-share-greener`, "style", `
					body,#init-new.init-new,#layoutApp{background-color:#FFF!important;background:#FFF!important}
					#app > #layoutApp #bd-main:has(.bd-left){display:flex;flex:1;justify-content:center}
					#app > #layoutApp #bd-main > .bd-aside-ad{display:none!important}
					iframe[src="/buy/ad/home"]{display:none!important}
				`, `.${mount}`);
			}
		},

		beautifyPage() {
			if (base.getValue("setting_ui_theme").custom.$baidu !== true) return;
			temp.page = temp.main.detectPage();
			// 一朵可爱捏
			if (temp.page === "share") base.addStyle(`${mount}-share-theme`, "style", `
				body,#init-new.init-new,#layoutApp{background-color:#DCEFFE!important;background:#DCEFFE url(https://nd-static.bdstatic.com/m-static/disk-share/widget/pageModule/init-new/image/init-bg_1708266.png) no-repeat center center!important}
				#init-new.init-new .init-new-content{display:block;background:#ffffff33;backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border-right: 1.5px solid #ffffff33;}
				#app > #layoutApp #bd-main:has(.bd-left){display:flex;flex:1;justify-content:center}
				#app > #layoutApp #bd-main > .bd-aside-ad{display:none!important}
				#app > #layoutApp #bd-main > .bd-left{background:#ffffffC0;backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);margin:0;flex:1;padding-top:20px}
				.module-share-bottom-bar,.share-list .module-list,.module-list-view .JS-list-view-item,.share-list-header:hover,.share-multi-list-toolbar-row>.share-list-toolbar{background:transparent}
				.module-list-view .JS-list-view-item:hover, .module-list-view .hover-item,.module-list-view .JS-item-active{background:var(--pl-c-15,#ffffff15)}
			`, `body`, "prepend");
			// 非旧版主页
			if (temp.main.detectPage() !== "home") {
				base.adaptiveThemeOverride([
					["#717fff", temp.color],
					["#717FFF", temp.color],
					["#06a8ff", temp.color],
					["#06A8FF", temp.color],
					["#06a7ff", temp.color],
					["#06A7FF", temp.color],
					["#dcdfe6", temp.color],
					["#DCDFE6", temp.color],
					["#0095ff", temp.color],
					["#0095FF", temp.color],
					["#09aaff", temp.color],
					["#09AAFF", temp.color],
					["#0ca6ff", temp.color],
					["#0CA6FF", temp.color],
					["#5040ff", temp.color],
					["#5040FF", temp.color],
					["#454d5a", temp.color],
					["#454D5A", temp.color],
					["#a2abbd", temp.color],
					["#A2ABBD", temp.color],
					["#030b1a", temp.color],
					["#030B1A", temp.color],
					["#afb3bf", temp.color],
					["#AFB3BF", temp.color],
					["#ff436a", temp.color],
					["#FF436A", temp.color],
					["#03081a", temp.color],
					["#03081A", temp.color],
					["#2974b6", temp.color],
					["#2974B6", temp.color],
					["#0596e6", temp.color],
					["#0596E6", temp.color],
					["#C3EAFF", temp.color],
					["#c0d9fe", `${temp.color}50`],
					["#0098EA", `${temp.color}D0`],
					["#38b9ff", `${temp.color}D0`],
					["#38B9FF", `${temp.color}D0`],
					["#42d8ff", `${temp.color}D0`],
					["#42D8FF", `${temp.color}D0`],
					["#a48dff", `${temp.color}D0`],
					["#A48DFF", `${temp.color}D0`],
					["#6b79f2", `${temp.color}D0`],
					["#6B79F2", `${temp.color}D0`],
					["#9c86f2", `${temp.color}90`],
					["#9C86F2", `${temp.color}90`],
					["#83d3ff", `${temp.color}90`],
					["#83D3FF", `${temp.color}90`],
					["#C4D8F4", `${temp.color}90`],
					["#fafafc", `${temp.color}20`],
					["#FAFAFC", `${temp.color}20`],
					["#f5fbff", `${temp.color}20`],
					["#F5FBFF", `${temp.color}20`],
					["#b4e5ff", `${temp.color}20`],
					["#B4E5FF", `${temp.color}20`],
					["#f0faff", `${temp.color}20`],
					["#F0FAFF", `${temp.color}20`],
					["#c4d8f4", `${temp.color}20`],
					["#f1f3f8", `${temp.color}15`],
					["#F1F3F8", `${temp.color}15`],
					["#f2faff", `${temp.color}10`],
					["#F2FAFF", `${temp.color}10`],
					["#eef9fe", `${temp.color}10`],
					["#EEF9FE", `${temp.color}10`],
					["#f7f9fc", `${temp.color}10`],
					["#F7F9FC", `${temp.color}10`],
					["#f5f6fa", `${temp.color}10`],
					["#F5F6FA", `${temp.color}10`],
					["#b4e5ff", `${temp.color}10`],
					["#B4E5FF", `${temp.color}10`],
					["#e6f6ff", `${temp.color}10`],
					["#E6F6FF", `${temp.color}10`],
					["0,149,255", base.hexToRgba(temp.color)],
					["30, 175, 255", base.hexToRgba(temp.color)],
					["6, 167, 255, 0.1", base.hexToRgba(`${temp.color}1a`)],
					["6,167,255,.1", base.hexToRgba(`${temp.color}1a`)],
					["6,167,255,.23", base.hexToRgba(`${temp.color}3b`)],
					["164,141,255,.2", base.hexToRgba(`${temp.color}30`)],
					["196,182,255,.2", base.hexToRgba(`${temp.color}20`)],
					["113,127,255,.2", base.hexToRgba(`${temp.color}40`)],
					["3,8,26,.6", base.hexToRgba(`${temp.color}D0`)],
					["255,32,102,.4", base.hexToRgba(`${temp.color}66`)],
					["72,166,248,.7", base.hexToRgba(`${temp.color}66`)],
					// disk_share_v2 --share-color-brand hover active disabled
					["#258aff", `${temp.color}`],
					["#469cff", `${temp.color}90`],
					["#1c68bf", `${temp.color}D0`],
					["#a8d0ff", `${temp.color}10`],
					["#e9f3ff", `${temp.color}20`], // --share-tonal-button-bg
					// gr-doc-reader
					["#e9f6fe", `${temp.color}20`], // .gr-icon-catalog.is-open-catalog
					["#d7eefc", `${temp.color}30`], // .gr-icon-catalog.is-open-catalog
				]);
			};
			if (["home", "share"].includes(temp.main.detectPage())) base.addStyle(`${mount}-baidu`, "style", `
				#layoutMain,.DxdbeCb{border-radius:10px;border-bottom-left-radius:0;border-bottom-right-radius:0;background:#ffffffA0!important}
				.KPDwCE,
				.DxdbeCb .OFaPaO .tanwePYr,
				.xGLMIab .fufHyA:hover,
				.module-search-timeline .form-box
				{background:#ffffffA0!important}
				.KPDwCE .JDeHdxb,
				.NHcGw .AuPKyz,
				.xGLMIab .tvPMvPb,
				.xGLMIab .FcQMwt,
				.cazEfA .yfHIsP,
				.hscjZ4QL .bbxnZ0Bq .ehnyLxWZ span,
				.module-topToolBar,
				.module-timeline-view .timeline-title-curday
				{background:transparent!important;border-bottom:0}
				.MdLxwM{background :#FFF!important}
				.aside-absolute-container{position:absolute!important}
				.aside-absolute-container .QGOvsxb .remainingSpaceUi_span{background:#8af248!important;border-radius:10px 0 0 10px;border-right:#FFF 1px solid;border-bottom:#FFF 1px solid}
				.xtJbHcb .CDaavKb .KQcHyA{background:rgb(244,207,0)!important;padding:8px 15px}
				.xtJbHcb .web-header-nav-new-version-inner{background:var(--pl-c)!important;padding:8px 15px;line-height:15px;width:auto;height:auto}
				a{transition:all.2s!important}
				.verify-input input{padding-left:0!important;text-align:center!important}
				.verify-input input:focus{border:2px solid ${temp.color}!important}
				[data-theme=light] .vp-video-page-card .vp-video-page-card__video-detail{color:#030b1a}
				dt.level-1{background:#fd6d65!important}
				dt.level-2{background:#f3a723!important}
				dt.level-1 i.desc-arrow{border-bottom:10px solid #dd6966!important}
				dt.level-2 i.desc-arrow{border-bottom:10px solid #d29633!important}
				`, `.${mount}`);
			base.adaptiveThemeOverride([
				["#717fff", temp.color],
				["#717FFF", temp.color],
				["#06a8ff", temp.color],
				["#06A8FF", temp.color],
				["#06a7ff", temp.color],
				["#06A7FF", temp.color],
				["#dcdfe6", temp.color],
				["#DCDFE6", temp.color],
				["#0095ff", temp.color],
				["#0095FF", temp.color],
				["#09aaff", temp.color],
				["#09AAFF", temp.color],
				["#0ca6ff", temp.color],
				["#0CA6FF", temp.color],
				["#5040ff", temp.color],
				["#5040FF", temp.color],
				["#454d5a", temp.color],
				["#454D5A", temp.color],
				["#a2abbd", temp.color],
				["#A2ABBD", temp.color],
				["#030b1a", temp.color],
				["#030B1A", temp.color],
				["#afb3bf", temp.color],
				["#AFB3BF", temp.color],
				["#ff436a", temp.color],
				["#FF436A", temp.color],
				["#03081a", temp.color],
				["#03081A", temp.color],
				["#2974b6", temp.color],
				["#2974B6", temp.color],
				["#0596e6", temp.color],
				["#0596E6", temp.color],
				["#C3EAFF", temp.color],
				["#c0d9fe", `${temp.color}50`],
				["#0098EA", `${temp.color}D0`],
				["#38b9ff", `${temp.color}D0`],
				["#38B9FF", `${temp.color}D0`],
				["#42d8ff", `${temp.color}D0`],
				["#42D8FF", `${temp.color}D0`],
				["#a48dff", `${temp.color}D0`],
				["#A48DFF", `${temp.color}D0`],
				["#6b79f2", `${temp.color}D0`],
				["#6B79F2", `${temp.color}D0`],
				["#9c86f2", `${temp.color}90`],
				["#9C86F2", `${temp.color}90`],
				["#83d3ff", `${temp.color}90`],
				["#83D3FF", `${temp.color}90`],
				["#C4D8F4", `${temp.color}90`],
				["#fafafc", `${temp.color}20`],
				["#FAFAFC", `${temp.color}20`],
				["#f5fbff", `${temp.color}20`],
				["#F5FBFF", `${temp.color}20`],
				["#b4e5ff", `${temp.color}20`],
				["#B4E5FF", `${temp.color}20`],
				["#f0faff", `${temp.color}20`],
				["#F0FAFF", `${temp.color}20`],
				["#c4d8f4", `${temp.color}20`],
				["#f1f3f8", `${temp.color}15`],
				["#F1F3F8", `${temp.color}15`],
				["#f2faff", `${temp.color}10`],
				["#F2FAFF", `${temp.color}10`],
				["#eef9fe", `${temp.color}10`],
				["#EEF9FE", `${temp.color}10`],
				["#f7f9fc", `${temp.color}10`],
				["#F7F9FC", `${temp.color}10`],
				["#f5f6fa", `${temp.color}10`],
				["#F5F6FA", `${temp.color}10`],
				["#b4e5ff", `${temp.color}10`],
				["#B4E5FF", `${temp.color}10`],
				["#e6f6ff", `${temp.color}10`],
				["#E6F6FF", `${temp.color}10`],
				["0,149,255", base.hexToRgba(temp.color)],
				["30, 175, 255", base.hexToRgba(temp.color)],
				["6, 167, 255, 0.1", base.hexToRgba(`${temp.color}1a`)],
				["6,167,255,.1", base.hexToRgba(`${temp.color}1a`)],
				["6,167,255,.23", base.hexToRgba(`${temp.color}3b`)],
				["164,141,255,.2", base.hexToRgba(`${temp.color}30`)],
				["196,182,255,.2", base.hexToRgba(`${temp.color}20`)],
				["113,127,255,.2", base.hexToRgba(`${temp.color}40`)],
				["3,8,26,.6", base.hexToRgba(`${temp.color}D0`)],
				["255,32,102,.4", base.hexToRgba(`${temp.color}66`)],
				["72,166,248,.7", base.hexToRgba(`${temp.color}66`)],
			], "other");
		},

		detectPage() {
			const path = location.pathname;
			if (/^\/disk\/home/.test(path)) return "home";
			if (/^\/disk\/main/.test(path)) return "main";
			if (/^\/youth\/pan\/main/.test(path)) return "youth";
			if (/^\/(s|share)\//.test(path)) return "share";
			return "";
		}
};
