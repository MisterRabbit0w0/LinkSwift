/**
 * base 子模块：剪贴板复制与 Blob 文件保存
 * 所有方法与主对象通过组合挂载到同一个 base 实例上。
 */

import { base } from "./index.js";

export const fileMethods = {
		/**
		 * 剪贴板写入
		 * @author 油小猴
		 * @param {String} text - 要复制的文本内容
		 */
		async setClipboard(text) {
			if (typeof text !== 'string') text = String(text);

			// 尝试 GreaseMonkey-Compatible-Manager API，这种方式权限最高，通常能绕过浏览器对“必须由用户手势触发”的限制
			if (typeof GM_setClipboard === 'function') {
				try {
					GM_setClipboard(text, "text");
					return true;
				} catch (e) {
					base.console.error('无法复制内容到剪贴板:', e);
				}
			}

			// 尝试异步的 GreaseMonkey-Compatible-Manager API
			if (typeof GM !== 'undefined' && GM.setClipboard) {
				try {
					await GM.setClipboard(text, "text");
					return true;
				} catch (e) {
					base.console.error('无法复制内容到剪贴板:', e);
				}
			}

			// 尝试现代原生 Clipboard API
			// 注意：此 API 通常要求在安全上下文 (HTTPS) 下运行
			if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
				try {
					await navigator.clipboard.writeText(text);
					return true;
				} catch (e) {
					base.console.error('无法复制内容到剪贴板:', e);
				}
			}

			// 传统 execCommand('copy')
			// 虽然被标记为废弃，但在旧浏览器或非 HTTPS 环境下依然是最稳妥的垫片
			try {
				const textArea = document.createElement("textarea");
				textArea.value = text;

				// 防止页面跳动
				textArea.style.position = "fixed";
				textArea.style.left = "-9999px";
				textArea.style.top = "0";

				document.body.appendChild(textArea);
				textArea.focus();
				textArea.select();

				const successful = document.execCommand('copy');
				document.body.removeChild(textArea);

				if (successful) return true;
			} catch (e) {
				base.console.error('无法复制内容到剪贴板:', e);
			}

			return false;
		},

		/**
		 * Blob 文件下载
		 * @author 油小猴
		 * @description 通过创建临时地址实现文件下载
		 * @param {Blob} blob - 要下载的 Blob 对象
		 * @param {String} filename - 下载时提示保存的文件名
		 */
		blobDownload(blob, filename) {
			if (blob instanceof Blob) {
				const url = URL.createObjectURL(blob);
				const a = document.createElement("a");
				a.href = url;
				a.download = filename;
				a.rel = "noopener"
				a.click();
				URL.revokeObjectURL(url);
			}
		}
};
