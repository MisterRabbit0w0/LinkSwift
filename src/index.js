/**
 * @name LinkSwift
 * @template （改）网盘直链下载助手
 * @author 油小猴
 * @author hmjz100
 * @namespace github.com/hmjz100
 * @description  一个基于 JavaScript 盘的文件下载地址获取工具  支持 百度网盘/阿里云盘/中国移动云盘/天翼云盘/迅雷云盘/夸克网盘/UC网盘/123云盘 九大网盘  代码改自 “网盘直链下载助手”，作者油小猴
 * @version 1.1.4
 * @license AGPL-3.0-or-later
 * @see {@link https://github.com/hmjz100/LinkSwift/ Github 仓库}
 */

import { shouldRun } from "./core/guard.js";
import { base } from "./core/base/index.js";
import { main } from "./app/main.js";

if (shouldRun) {
	unsafeWindow.console.clear = new Function(base.decodeBase("Y29uc29sZS5sb2coIiVj5bey5riF6Zmk5o6n5Yi25Y+wIiwgImNvbG9yOmdyYXk7Zm9udC1zdHlsZTppdGFsaWMiKTs="));
	main.init();
}
