/**
 * 百度网盘适配器（主盘 / 分享页 / 文件夹递归）
 * 属性顺序与原版 $baidu 对象保持完全一致。
 */

import { apiMethods } from "./api.js";
import { pageMethods } from "./page.js";
import { buttonMethods } from "./button.js";

export const $baidu = {
	getToken: apiMethods.getToken,
	getShareData: apiMethods.getShareData,
	addPageListener: pageMethods.addPageListener,
	greenerPage: pageMethods.greenerPage,
	beautifyPage: pageMethods.beautifyPage,
	addButton: buttonMethods.addButton,
	addInitButton: buttonMethods.addInitButton,
	getFilesUrl: apiMethods.getFilesUrl,
	getShareFilesUrl: apiMethods.getShareFilesUrl,
	getFilesList: apiMethods.getFilesList,
	getLink: apiMethods.getLink,
	getSelectedList: apiMethods.getSelectedList,
	getShareSelectedList: apiMethods.getShareSelectedList,
	detectPage: pageMethods.detectPage,
	initPanLinker: buttonMethods.initPanLinker
};
