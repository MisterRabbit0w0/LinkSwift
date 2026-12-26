/**
 * LinkSwift 基础能力门面（聚合存储、网络、格式化、主题、设置、UI 等子模块）
 * 属性顺序与原版 base 对象保持完全一致，方法均为原方法引用（this 指向 base）。
 */

import { eventMethods } from "./events.js";
import { storageMethods } from "./storage.js";
import { formatMethods } from "./format.js";
import { fileMethods } from "./file.js";
import { httpMethods } from "./http.js";
import { enhancedDownloadMethods } from "./enhanced-downloader.js";
import { rpcTestMethods } from "./downloader.js";
import { themeMethods } from "./theme.js";
import { frameworkMethods } from "./framework.js";
import { settingsDataMethods } from "./settings-data.js";
import { settingsUiMethods } from "./settings-ui.js";
import { aboutMethods } from "./about.js";
import { tipMethods } from "./tip.js";
import { dialogMethods } from "./dialog.js";

export const base = {
	registerMenuCommand: eventMethods.registerMenuCommand,
	isType: formatMethods.isType,
	getValue: storageMethods.getValue,
	setValue: storageMethods.setValue,
	delValue: storageMethods.delValue,
	getStorage: storageMethods.getStorage,
	setStorage: storageMethods.setStorage,
	delStorage: storageMethods.delStorage,
	setClipboard: fileMethods.setClipboard,
	encodeBase: formatMethods.encodeBase,
	decodeBase: formatMethods.decodeBase,
	timeFormat: formatMethods.timeFormat,
	getExtension: formatMethods.getExtension,
	sizeFormat: formatMethods.sizeFormat,
	rtimeFormat: formatMethods.rtimeFormat,
	sortByName: formatMethods.sortByName,
	fixFilename: formatMethods.fixFilename,
	standCookies: httpMethods.standCookies,
	standHeaders: httpMethods.standHeaders,
	blobDownload: fileMethods.blobDownload,
	xmlHttpRequest: httpMethods.xmlHttpRequest,
	post: httpMethods.post,
	get: httpMethods.get,
	head: httpMethods.head,
	getFinal: httpMethods.getFinal,
	download: enhancedDownloadMethods.download,
	testConnectToAria2: rpcTestMethods.testConnectToAria2,
	testConnectToABDM: rpcTestMethods.testConnectToABDM,
	_resetAllData: storageMethods._resetAllData,
	_resetData: storageMethods._resetData,
	stringify: formatMethods.stringify,
	toString: formatMethods.toString,
	addStyle: themeMethods.addStyle,
	hexToRgba: themeMethods.hexToRgba,
	rgbaToHex: themeMethods.rgbaToHex,
	adaptiveStyleOverride: themeMethods.adaptiveStyleOverride,
	adaptiveThemeOverride: themeMethods.adaptiveThemeOverride,
	sleep: formatMethods.sleep,
	isNewerVersion: formatMethods.isNewerVersion,
	getMajorVersion: formatMethods.getMajorVersion,
	findReact: frameworkMethods.findReact,
	getVueComponents: frameworkMethods.getVueComponents,
	findVueComponent: frameworkMethods.findVueComponent,
	clone: formatMethods.clone,
	initConfigMigration: settingsDataMethods.initConfigMigration,
	_idmHotUpdate: settingsDataMethods._idmHotUpdate,
	initDefaultConfig: settingsDataMethods.initDefaultConfig,
	showSetting: settingsUiMethods.showSetting,
	showIDMSetting: settingsUiMethods.showIDMSetting,
	showAria2Setting: settingsUiMethods.showAria2Setting,
	showBitcometSetting: settingsUiMethods.showBitcometSetting,
	showABDMSetting: settingsUiMethods.showABDMSetting,
	showEnhanceSetting: settingsUiMethods.showEnhanceSetting,
	showBeautify: settingsUiMethods.showBeautify,
	showDebug: settingsUiMethods.showDebug,
	showUpdate: aboutMethods.showUpdate,
	createTip: tipMethods.createTip,
	createLoading: tipMethods.createLoading,
	getMirrorList: httpMethods.getMirrorList,
	addPageListener: eventMethods.addPageListener,
	addPanLinkerStyle: themeMethods.addPanLinkerStyle,
	showInitDialog: dialogMethods.showInitDialog,
	showMainDialog: dialogMethods.showMainDialog,
	waitForKeyElements: eventMethods.waitForKeyElements
};

base.console = Object.fromEntries(Object.entries(console).filter(([, value]) => typeof value === "function").map(([key, value]) => [key, value.bind(console)]));

export default base;
