/**
 * IDM / Aria2 智能推送工具：顺序批量推送、逐项状态反馈、结果汇总与可选自动推送
 */

import $ from "../core/jquery.js";
import { base } from "../core/base/index.js";
import { message } from "../core/message.js";
import { temp } from "../core/state.js";
import { download } from "./index.js";

const runningTypes = new Set();

function typeLabelOf(pushType) {
	if (pushType === "idm") return "IDM";
	if (pushType === "aria2") return "Aria2";
	if (pushType === "bitcomet") return "比特彗星";
	if (pushType === "abdm") return "ABDM";
	return pushType;
}

function isPushSuccess(res) {
	return res === "success" || (res && typeof res === "object" && res.ok === true);
}

async function invokePush(pushType, link, name, size, headers) {
	const sendTo = download.tools && download.tools.sendTo;
	if (!sendTo) throw new Error("推送模块不可用");
	if (pushType === "idm") return sendTo.idm(link, name, size, headers);
	if (pushType === "aria2") return sendTo.aria2(link, name, headers);
	if (pushType === "bitcomet") return sendTo.bitcomet(link, name, headers);
	if (pushType === "abdm") return sendTo.abdm(link, name, headers);
	throw new Error(`不支持的推送目标：${pushType}`);
}

function getDialogScope() {
	const container = document.querySelector(".swal2-html-container");
	return $(container || document.body);
}

function findItemPushBtn(scope, index, pushType) {
	return scope.find(`.item[data-index="${index}"] [action="sendto"][type="${pushType}"]`).first();
}

/**
 * 顺序批量推送到指定下载器（IDM / Aria2），逐项更新状态并弹出汇总提示
 * @param {"idm"|"aria2"} pushType 推送目标
 * @param {JQuery|null} [batchButton] 批量按钮元素（用于显示进行中文本并在结束后恢复）
 * @returns {Promise<{total:number, ok:number, fail:number, running?:boolean}>}
 */
export async function runBatchPush(pushType, batchButton = null) {
	const label = typeLabelOf(pushType);
	if (runningTypes.has(pushType)) {
		return { total: 0, ok: 0, fail: 0, running: true };
	}

	const state = download.state(0);
	if (!state || !Array.isArray(state.files) || !state.files.length) {
		message.error("没有可推送的文件，请先获取下载地址~");
		return { total: 0, ok: 0, fail: 0 };
	}
	const { files, get, headers } = state;

	const indices = [];
	for (let i = 0; i < files.length; i++) {
		if (get.dir && get.dir(files[i])) continue;
		const link = get.link(files[i]);
		if (!link || typeof link !== "string" || !link.startsWith("http")) continue;
		indices.push(i);
	}
	if (!indices.length) {
		message.warning("没有有效的下载地址可推送~");
		return { total: 0, ok: 0, fail: 0 };
	}

	runningTypes.add(pushType);
	const $btn = batchButton && batchButton.length ? batchButton : $();
	const originalBtnHtml = $btn.length ? $btn.html() : null;
	if ($btn.length) {
		$btn.data("state", "processing").html(`<svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg> 正在推送 0/${indices.length}…`);
	}

	const scope = getDialogScope();
	let okCount = 0;
	let failCount = 0;

	try {
		const rawSettings = base.getValue("setting_push_download") || {};
		const intervalMs = Math.max(0, Math.min(2000, Number(rawSettings.batchIntervalMs ?? 200) || 0));

		for (let k = 0; k < indices.length; k++) {
			const idx = indices[k];
			const file = files[idx];
			const link = get.link(file);
			const name = get.name(file);
			const size = get.size(file);
			const itemBtn = findItemPushBtn(scope, idx, pushType);
			if ($btn.length) {
				$btn.html(`<svg class="pl-icon"><use xlink:href="#pl-icon-fa-cloud-arrow-up"/></svg> 正在推送 ${k + 1}/${indices.length}…`);
			}
			if (itemBtn.length) {
				itemBtn.removeClass("danger success").html(`推送中 ${k + 1}/${indices.length}…`);
			}

			let res = "fail";
			try {
				res = await invokePush(pushType, link, name, size, headers);
			} catch (e) {
				base.console.error(`【LinkSwift】${label} 推送异常：`, e);
				res = "fail";
			}

			if (isPushSuccess(res)) {
				okCount++;
				if (itemBtn.length) {
					itemBtn.removeClass("danger").addClass("success").html(`<svg class="pl-icon"><use xlink:href="#pl-icon-fa-check"/></svg> 已推送`);
				}
			} else {
				failCount++;
				if (itemBtn.length) {
					itemBtn.removeClass("success").addClass("danger").html(`<svg class="pl-icon"><use xlink:href="#pl-icon-fa-x-mark"/></svg> 重试推送`);
				}
			}

			if (k < indices.length - 1 && intervalMs > 0) {
				await base.sleep(intervalMs);
			}
		}

		if (failCount === 0) {
			message.success(`${label} 推送完成：成功 ${okCount} 个`);
		} else if (okCount > 0) {
			message.warning(`${label} 推送完成：成功 ${okCount} 个，失败 ${failCount} 个（可点击红色按钮重试）`);
		} else {
			const hints = {
				idm: "请确认 IDM 已启动、浏览器扩展集成已开启，且客户端标识设置正确",
				aria2: "请检查 Aria2 是否已启动，以及 RPC 地址、端口与密钥设置是否正确",
				bitcomet: "请检查比特彗星远程下载 Web API 设置",
				abdm: "请检查 ABDM 是否运行以及 API Key / 端口配置"
			};
			message.error(`${label} 推送全部失败：${hints[pushType] || "请检查下载器与配置"}`);
		}

		return { total: indices.length, ok: okCount, fail: failCount };
	} finally {
		runningTypes.delete(pushType);
		if ($btn.length) {
			$btn.removeData("state").html(originalBtnHtml).css("opacity", "");
		}
	}
}

/**
 * 当推送弹窗出现在 DOM 中时，若开启了对应自动推送开关则自动触发一次批量推送
 * @param {"idm"|"aria2"} pushType
 * @param {HTMLElement[]} elements 匹配到的弹窗内按钮元素
 */
export function tryAutoPushOnDialog(pushType, elements) {
	if (!elements || !elements.length) return false;
	if (temp.mode !== pushType) return false;

	const settings = base.getValue("setting_push_download") || {};
	const enabled = pushType === "idm" ? settings.autoPushIdm !== false : settings.autoPushAria2 === true;
	if (!enabled) return false;

	const $els = $(elements);
	if ($els.first().data("lsAutoPushDone")) return false;
	$els.data("lsAutoPushDone", true);

	// 稍作延迟，确保弹窗 DOM 与 loading 遮罩已就绪
	setTimeout(() => {
		const scope = getDialogScope();
		const batchBtn = scope.find(`button[action="push-batch"][type="${pushType}"]`).first();
		runBatchPush(pushType, batchBtn.length ? batchBtn : null).catch(e => {
			base.console.error("【LinkSwift】自动推送失败：", e);
		});
	}, 150);
	return true;
}
