/**
 * 主入口逻辑：挂载根节点、识别网盘、初始化样式/事件/按钮与升级提示
 */

import $ from "../core/jquery.js";
import { SVG_SPRITE } from "../assets/svg-sprite.js";
import { base } from "../core/base/index.js";
import { info, mount, temp } from "../core/state.js";
import { download } from "../download/index.js";
import { $aliyun } from "../pans/aliyun.js";
import { $baiduAuthorize } from "../pans/baidu-authorize.js";
import { $baidu } from "../pans/baidu/index.js";
import { $guangya } from "../pans/guangya.js";
import { $mcloud } from "../pans/mcloud.js";
import { $123pan } from "../pans/pan123.js";
import { $quark } from "../pans/quark.js";
import { $tcloud } from "../pans/tcloud.js";
import { $uc } from "../pans/uc.js";
import { $xunlei } from "../pans/xunlei.js";

	// 主代码
	const main = {
		async init() {
			/**
			 * 控制台输出
			 * @author 油小猴
			 * @author hmjz100
			 * @description 来自【网盘智能识别助手】，有改动
			 */
			base.console.info(`%c %c LinkSwift\n一个基于 JavaScript 的网盘文件下载地址获取工具\n仓库：https://github.com/hmjz100/LinkSwift\n版本：${info.version}\n领域：${(window.self !== window.top ? "[iframe] " : "") + (document.title ? (document.title + " (" + location.origin + location.pathname + ")") : location.href)}`, `background:url(${info.icon}) center center no-repeat;background-size:12px;padding:3px`, `padding:2px`);

			// 创建挂载点
			const mountElem = $(`<${mount} class="${mount}" />`);
			temp.mount = mountElem;

			unsafeWindow.SL = { temp, base };

			base.waitForKeyElements(`html:not(:has(> .${mount})) head`, (element) => {
				if ($(`.${mount}`).length > 0) return;
				element.after(temp.mount);
			});

			// 判断页面地址，定义主执行
			if (/(pan|yun).baidu.com/.test(location.host)) temp.main = $baidu;
			else if (/openapi.baidu.com\/oauth/.test(location.href)) temp.main = $baiduAuthorize;
			else if (/www.(aliyundrive|alipan).com/.test(location.host)) temp.main = $aliyun;
			else if (/(yun|caiyun).139.com/.test(location.host)) temp.main = $mcloud;
			else if (/cloud.189.cn/.test(location.host)) temp.main = $tcloud;
			else if (/pan.xunlei.com/.test(location.host)) temp.main = $xunlei;
			else if (/www.guangyapan.com/.test(location.host)) temp.main = $guangya;
			else if (/pan.quark.cn/.test(location.host)) temp.main = $quark;
			else if (/drive.uc.cn/.test(location.host)) temp.main = $uc;
			else if (/(www|login|yun|user|share).(123(pan|684|865|952|912).com|123pan.cn)$/.test(location.host)) temp.main = $123pan;

			// 智能默认设置
			base.initDefaultConfig();
			// 创建美化样式
			base.addPanLinkerStyle();
			// 创建按钮事件
			base.addPageListener();
			download.addPageListener();
			// 创建提示信息用的隐藏 tip
			base.createTip();

			// 运行主程序
			if ("initPanLinker" in temp.main) temp.main.initPanLinker();
			// 运行绿化程序
			if ("greenerPage" in temp.main) temp.main.greenerPage();

			// 脚本更新后提示消息
			const storedVersion = base.getValue("setting_init").version;
			if (!storedVersion || base.isNewerVersion(info.version, storedVersion)) {
				base.waitForKeyElements("body:not(.swal2-shown)", async () => {
					await base.showUpdate();
					const list = base.getValue("setting_init");
					list.version = info.version;
					base.setValue("setting_init", list);
					return true;
				}, true);
			}
			// 创建图标
			temp.mount.append(SVG_SPRITE);
		}
	};

export { main };
