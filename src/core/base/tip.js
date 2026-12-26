/**
 * base 子模块：鼠标悬停浮动提示与加载动画
 * 所有方法与主对象通过组合挂载到同一个 base 实例上。
 */

import $ from "../jquery.js";
import { mount, temp } from "../state.js";

export const tipMethods = {
		/**
		 * 创建浮动指示框
		 * @description 一个究极好用的指示框，支持监听元素悬停事件动态改变位置，亦能显示文件名与大小
		 * @author 油小猴
		 * @author hmjz100
		 * @fires .${mount}.tip - 鼠标移动事件触发指示框定位
		 * @see {@link temp.color} 使用全局主题色渲染文件大小信息
		 */
		createTip() {
			let tooltip = document.querySelector(`.${mount}.tooltip`);
			let ticking = false; // 用于 rAF 节流
			let currentTarget = null;

			// 更新位置
			const updatePosition = (x, y) => {
				if (!tooltip) return;
				let X = x + 10;
				let Y = y + 20;
				const clientWidth = document.documentElement.clientWidth;
				const clientHeight = document.documentElement.clientHeight;
				const scrollLeft = document.documentElement.scrollLeft || document.body.scrollLeft;
				const scrollTop = document.documentElement.scrollTop || document.body.scrollTop;
				if (X + tooltip.offsetWidth > clientWidth + scrollLeft) {
					X = clientWidth + scrollLeft - tooltip.offsetWidth;
				}
				if (X < scrollLeft) {
					X = scrollLeft;
				}
				if (Y + tooltip.offsetHeight > clientHeight + scrollTop) {
					Y = clientHeight + scrollTop - tooltip.offsetHeight;
				}
				if (Y < scrollTop) {
					Y = scrollTop;
				}
				// 使用 translate3d 的性能远高于 top/left，它不触发布局计算，还拥有 GPU 加速
				tooltip.style.transform = `translate3d(${X}px, ${Y}px, 0)`;
			};

			// 内容渲染
			const renderContent = (target) => {
				const { title, } = target.dataset;
				let html, dual = false;

				if (title) {
					html = `<span>${title}</span>`;
				} else {
					const nameEl = target.querySelector(".name");
					const sizeEl = target.querySelector(".size");
					const name = nameEl ? nameEl.textContent : "";
					const sizeText = sizeEl ? sizeEl.textContent : "";

					html = `<span>${name}</span>`;
					if (sizeText) {
						dual = true;
						html += `<span style="background-color:${temp.color}">${sizeText}</span>`;
					}
				}

				if (!tooltip) {
					tooltip = document.createElement("div");
					tooltip.className = "pl-tooltip";
					tooltip.style.position = "absolute";
					tooltip.style.willChange = "transform"; // 告知浏览器提前准备层合成
					tooltip.style.pointerEvents = "none"; // 防止指示框挡住鼠标导致抖动
					temp.mount[0].appendChild(tooltip);
				}

				if (dual) {
					tooltip.classList.add("dual");
				} else {
					tooltip.classList.remove("dual");
				}

				tooltip.innerHTML = html;
				tooltip.style.display = "flex";
			};

			// 事件处理
			const handleMove = (e) => {
				if (!currentTarget) return;

				// 获取坐标，PointerEvent 统一了 clientX/Y
				const x = e.pageX;
				const y = e.pageY;

				if (!ticking) {
					// 使用 requestAnimationFrame 节流，确保每帧只更新一次位置
					requestAnimationFrame(() => {
						updatePosition(x, y);
						ticking = false;
					});
					ticking = true;
				}
			};

			const handleOver = (e) => {
				const target = e.target.closest(`.${mount}.tip`);
				if (!target) return;

				currentTarget = target;
				renderContent(target);
				updatePosition(e.pageX, e.pageY);
			};

			const handleOut = (e) => {
				// 只有离开到非 tooltip/${mount}.tip 区域才隐藏
				const related = e.relatedTarget;
				if (!related || !related.closest(`.${mount}.tip, .${mount}.tooltip`)) {
					currentTarget = null;
					if (tooltip) tooltip.style.display = "none";
				}
			};

			// 事件监听
			document.addEventListener("pointerover", handleOver);
			document.addEventListener("pointermove", handleMove, { passive: true }); // 使用 passive: true 提升滚动性能
			document.addEventListener("pointerout", handleOut);
		},

		/**
		 * 创建加载状态弹窗
		 * @author 油小猴
		 * @description 生成包含旋转动画的加载容器
		 */
		createLoading() {
			return $(`<div class="pl-loading"><div class="pl-loading-box"><div><div></div><div></div></div></div></div>`);
		}
};
