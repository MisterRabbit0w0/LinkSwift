/**
 * base 子模块：初始化点亮与主功能对话框
 * 所有方法与主对象通过组合挂载到同一个 base 实例上。
 */

import { config } from "../config.js";
import { message } from "../message.js";
import { mount, temp } from "../state.js";
import { base } from "./index.js";

export const dialogMethods = {
		/**
		 * 显示主对话框
		 * @author 油小猴
		 * @author hmjz100
		 * @description 使用 SweetAlert2 显示一个自定义样式的对话框，用于展示信息或操作提示。
		 * @param {String} title - 对话框标题
		 * @param {String} html - 对话框内容的 HTML 字符串
		 * @param {String} footer - 对话框底部说明文字
		 */
		showMainDialog(title, html, footer) {
			Swal.fire({
				...temp.swalDefault,
				title,
				html,
				footer: `${footer}<p>${config.base.dom.footer}</p>`,
				customClass: {
					popup: "pl-popup",
					header: "pl-header",
					title: "pl-title",
					closeButton: "pl-close",
					content: "pl-content",
					input: `${mount} input`,
					footer: "pl-footer"
				},
				confirmButtonText: `<svg class="pl-icon"><use xlink:href="#pl-icon-fa-x-mark"/></svg> 关闭`,
				showCloseButton: true,
				allowOutsideClick: false,
				allowEscapeKey: false,
				allowEnterKey: false,
				willClose: () => {
					base._resetAllData();
				},
			});
		}
};
