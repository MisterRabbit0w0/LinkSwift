/**
 * 全局运行时状态、脚本信息与公共配置
 */

import $ from "./jquery.js";
import { DEFAULT_SCRIPT_ICON } from "../assets/icons.js";
import { idontknow } from "../utils/random.js";

	// 全局参数
	const mount = idontknow("LinkSwift");
	const info = {
		author: GM_info.script?.author,
		name: GM_info.script?.name,
		version: (GM_info.script?.version || "1.1.4"),
		icon: (GM_info.script?.icon || DEFAULT_SCRIPT_ICON),
		mhandler: GM_info.scriptHandler,
		mversion: GM_info.version,
	};
	const $doc = $(document);
	const temp = {
		mount: $(`.${mount}`),
		main: {},
		page: "",
		mode: [],
		files: [],
		glinks: [],
		color: "",
		request: {},
		downing: {},
		colored: false,
		swalDefault: {
			position: "center",
			heightAuto: false,
			scrollbarPadding: false,
			confirmButtonText: `<svg class="pl-icon"><use xlink:href="#pl-icon-fa-check"/></svg> 确认`,
			denyButtonText: `<svg class="pl-icon"><use xlink:href="#pl-icon-fa-x-mark"/></svg> 拒绝`,
			cancelButtonText: `<svg class="pl-icon"><use xlink:href="#pl-icon-fa-x-mark"/></svg> 取消`
		},
		terminalType: {
			wc: "Microsoft Windows 命令提示符",
			wp: "Microsoft Windows PowerShell",
			lt: "Linux 终端",
			ls: "Linux Shell",
			mt: "Apple MacOS 终端"
		}
	};

export { mount, info, $doc, temp };
