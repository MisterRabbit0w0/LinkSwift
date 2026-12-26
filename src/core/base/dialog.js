/**
 * base 子模块：初始化点亮与主功能对话框
 * 所有方法与主对象通过组合挂载到同一个 base 实例上。
 */

import { EASTER_EGG_PRIMARY_IMAGE, EASTER_EGG_SECONDARY_IMAGE } from "../../assets/easter-egg.js";
import { config } from "../config.js";
import { message } from "../message.js";
import { mount, temp } from "../state.js";
import { base } from "./index.js";

export const dialogMethods = {
		/**
		 * 初始化引导弹窗
		 * @author 油小猴
		 * @author hmjz100
		 * @description 显示初始化对话框，引导用户进行配置或跳过流程。
		 * 支持输入特定数字触发彩蛋，并自动注入默认设置点亮功能。
		 * @returns {Promise<void>} 弹窗关闭后返回空值，可能触发页面刷新
		 */
		async showInitDialog() {
			const dialog = await Swal.fire({
				...temp.swalDefault,
				title: `(◍•ᴗ•◍)/ 你好呀`,
				html: `<div class="pl-init-content">
					<p>
						我就直说了吧…<br/>你可以按下下方的 <span style="color:red">红色按钮</span> 跳过这一有趣的流程<br/>
						或者继续输入一些神秘的 <span class="${mount} tip" data-title="乙烯一克，一克一克一克……锕！<br/>　　　　　　▃▃▆█▇▄▖<br/>　　　　▟◤▖　　　　◥█▎<br/>　　◢◤　　▐　　　　　▐▉<br/>　▗◤　　▂　　▗▖　　　▕█▎<br/>　◤　▗▅▖◥▄　▀◣　　　　█▊<br/>▐　▕▎◥▖◣◤　　　　　◢██<br/>█◣　◥▅█▀　　　　　▐██◤<br/>▐█▙▂　　　　　　◢██◤<br/>　◥██◣　　　　◢▄◤<br/>　　　▀██▅▇▀" style="font-style:italic;color:#412300;background-color:#d0b164">“恶臭数字”</span><br/>解锁隐藏（大嘘）彩蛋
					</p>
					<p>
						如果您喜欢这个脚本的话<br/>
						请支持原版作者 <a class="${mount} anchor tip" target="_blank" href="https://www.youxiaohou.com" data-title='${config.base.service.account ? `的微信公众号……<br/><img style="width:250px" src="${config.base.service.account}">` : ""}'><svg class="pl-icon"><use xlink:href="#pl-icon-si-tampermonkey"></use></svg> 油小猴</a><br/>
						并给此改版点个 <a class="${mount} anchor tip" target="_blank" href="https://github.com/hmjz100/LinkSwift/" data-title="来看看此项目的 Github 页面吧~"><svg class="pl-icon"><use xlink:href="#pl-icon-fa-star"></use></svg> Star</a>？
					</p>
					<p>脚本不仅能精简网盘界面<br/>点亮后还能修改多个网盘的主题色哦！</p>
				</div><style>.pl-init-content p{margin:10px 0!important}</style>`,
				input: "text",
				inputAttributes: {
					autocapitalize: "off",
					placeholder: "输入内容..."
				},
				customClass: {
					input: "center-input"
				},
				showLoaderOnConfirm: true,
				preConfirm: async (code) => {
					try {
						if (!code?.trim?.()) return Swal.showValidationMessage("错误：提取码不能为空");
						code = code.trim();
						if (["114514", "1919810", "1145141919810"].includes(code)) return "homo";
						return Swal.showValidationMessage(`错误：错误的神秘数字`);
					} catch (e) {
						return Swal.showValidationMessage(`错误：${e}`);
					}
				},
				showCloseButton: true,
				showDenyButton: true,
				denyButtonText: `<svg class="pl-icon"><use xlink:href="#pl-icon-fa-unlock-keyhole"></use></svg> 懒得输入...我要直接点亮！`,
				allowOutsideClick: false,
			});
			if (dialog.isDenied) {
				message.warning("正在“注入”设置项目...");
				await base.sleep(2500);
				const list = base.getValue("setting_init");
				list.code = config.base.num;
				list.license = config.base.license;
				base.setValue("setting_init", list);
				message.success("“注入”成功啦!");
				await base.sleep(1500);
				location.reload();
			};
			if (dialog.isConfirmed && dialog.value === "homo") {
				// https://pic1.zhimg.com/v2-1b97a088e156c015108dec663bba8b04.avis
				await Swal.fire({
					...temp.swalDefault,
					icon: "error",
					title: "1145141919810",
					html: "<span>homo特有的数字当然不行啦<br/>哼哼哼啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊啊</span>",
					timer: 4000,
					imageUrl: EASTER_EGG_PRIMARY_IMAGE,
					allowOutsideClick: false,
					timerProgressBar: true,
					showConfirmButton: false,
					showDenyButton: true,
					denyButtonText: "哼哼哼啊啊啊啊啊啊啊啊啊啊",
				});
				message.info("成就：你触发了一个homo特有的彩蛋！");
				await base.sleep(4000)
				// https://lh1.hetaousercontent.com/img/7d4c1c0b4adb0e95.jpg
				Swal.fire({
					...temp.swalDefault,
					title: "1145141919810",
					text: "homo特有的数字当然不行啦...吗？",
					icon: "question",
					imageUrl: EASTER_EGG_SECONDARY_IMAGE,
					showConfirmButton: false,
					allowOutsideClick: false,
				});
				await base.sleep(3000)
				const list = base.getValue("setting_init");
				list.code = config.base.num;
				list.license = config.base.license;
				base.setValue("setting_init", list);
				message.success("成就：哼哼哼啊啊啊啊啊啊啊啊地注入成功(喜)");
				await base.sleep(1500)
				location.reload();
			}
		},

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
