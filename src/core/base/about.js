/**
 * base 子模块：关于与更新日志弹窗
 * 所有方法与主对象通过组合挂载到同一个 base 实例上。
 */

import { UPDATE_BANNER_IMAGE } from "../../assets/update-banner.js";
import { mount, temp } from "../state.js";
import { createChangelogHtml } from "./changelog.js";

export const aboutMethods = {
		/**
		 * 显示版本更新日志
		 * @author hmjz100
		 * @description 按时间倒序展示所有历史版本更新内容
		 */
		async showUpdate() {
			await Swal.fire({
				...temp.swalDefault,
				title: "更新日志",
				imageUrl: UPDATE_BANNER_IMAGE,
				imageAlt: `喜马拉雅山脉，珠穆朗玛峰`,
				customClass: {
					image: 'swal2-banner',
					container: `${mount}-about`
				},
				html: createChangelogHtml(mount),
				allowOutsideClick: false,
				showCloseButton: true,
				confirmButtonText: `<svg class="pl-icon"><use xlink:href="#pl-icon-fa-check"/></svg> 我已阅`,
			});
		}
};
