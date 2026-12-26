/**
 * base 子模块：字符串、编码、时间、大小、版本与对象格式化工具
 * 所有方法与主对象通过组合挂载到同一个 base 实例上。
 */

import { base } from "./index.js";

export const formatMethods = {
		/**
		 * 判断 JavaScript 对象类型
		 * @author 油小猴
		 * @description 通过 Object.prototype.toString 精确识别对象类型
		 * @param {*} obj - 待检测对象
		 * @returns {String} 类型名称（全小写），如：array/number/null/date 等
		 * @example
		 * isType([]) // => "array"
		 * isType(null) // => "null"
		 */
		isType(obj) {
			return Object.prototype.toString.call(obj).replace(/^\[object (.+)\]$/, "$1").toLowerCase();
		},

		/**
		 * Base64-URI 编码处理
		 * @author 油小猴
		 * @author hmjz100
		 * @description 自动执行 URI 兼容性编码转换
		 * @param {String} str - 待编码的字符串
		 * @returns {String} Base64 编码结果字符串
		 */
		encodeBase(str) {
			try { str = encodeURIComponent(str) } catch { }
			try { str = unescape(str) } catch { }
			try { str = btoa(str) } catch { }
			return str;
		},

		/**
		 * Base64-URI 解码处理
		 * @author 油小猴
		 * @author hmjz100
		 * @description 自动执行 URI 兼容性解码转换
		 * @param {String} str - Base64 编码字符串
		 * @returns {String} 解码后的原始字符串
		 */
		decodeBase(str) {
			try { str = decodeURIComponent(str) } catch { }
			try { str = atob(str) } catch { }
			try { str = escape(str) } catch { }
			try { str = decodeURIComponent(str) } catch { }
			return str;
		},

		/**
		 * 数字补零格式化
		 * @author hmjz100
		 * @description 对 1-9 的数字自动补前导零
		 * @param {Number} i - 待格式化的数字
		 * @returns {String} 格式化后的字符串（如"05"）
		 */
		timeFormat(i) {
			if (i >= 0 && i <= 9) {
				return "0" + i;
			} else {
				return i;
			}
		},

		/**
		 * 获取文件扩展名并转为大写
		 * @author 油小猴
		 * @author chyhtz
		 * @author hmjz100
		 * @description 仅识别最后一个点之后的扩展名；无扩展名、点文件及尾点返回空字符串
		 * @param {String} name - 完整文件名
		 * @returns {String} 大写的文件扩展名（如 `TXT`）
		 */
		getExtension(name) {
			if (typeof name !== "string" || name === "" || name.startsWith(".")) return "";
			const dot = name.lastIndexOf(".");
			if (dot <= 0) return "";
			const ext = name.slice(dot + 1);
			return ext !== "" && !/[^\w]/.test(ext) ? ext.toUpperCase() : "";
		},

		/**
		 * 文件大小格式化
		 * @author hmjz100
		 * @description 自动转换单位到最合适的存储单位（如 `1.2MB`），支持 1000/1024 进制切换
		 * @param {Number} value - 文件字节大小
		 * @returns {String} 可读格式的大小描述
		 */
		sizeFormat(value = 0) {
			const sizeUnitBase = 1024
			try { value = Number(value) } catch { }
			if (typeof value === "number" && !isNaN(value) && value >= 0) {
				const units = sizeUnitBase === 1024
					? ["B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB", "ZiB", "YiB"]
					: ["B", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"];

				const unitNames = ["字节", "千字节", "兆字节", "吉字节", "太字节", "拍字节", "艾字节", "泽字节", "尧字节"];

				if (value === 0) return "0B(字节)";

				// 计算单位层级（取整数部分）
				const index = Math.min(
					Math.floor(Math.log(value) / Math.log(sizeUnitBase)),
					units.length - 1
				);

				const size = value / Math.pow(sizeUnitBase, index);
				const formattedSize = size % 1 === 0 ? size.toFixed(0) : size.toFixed(2);

				return `${formattedSize}${unitNames[index]}(${units[index]})`;
			}
			return "";
		},

		/**
		 * 将剩余时间（秒）格式化为可读的时间字符串
		 *
		 * @param {Number} remainingTimeSeconds 剩余总秒数（支持小数）
		 * @returns {String} 格式化后的时间字符串，包含以下可能格式：
		 *   - "X天 HH时:MM分:SS秒"（超过1天）
		 *   - "HH时:MM分:SS秒"（超过1小时）
		 *   - "MM分:SS秒"（超过1分钟）
		 *   - "SS秒"（1分钟内）
		 *   - "计算中..."（无效输入时）
		 *
		 * @example
		 * formatRemainingTime(86400) // "1天 00时:00分:00秒"
		 * formatRemainingTime(3661.5) // "01时:01分:01秒"
		 * formatRemainingTime(0) // "即将完成"
		 * formatRemainingTime(-5) // "计算中..."
		 * formatRemainingTime(NaN) // "计算中..."
		 */
		rtimeFormat(remainingTimeSeconds) {
			if (!Number.isFinite(remainingTimeSeconds) || remainingTimeSeconds < 0) {
				return "计算中...";
			}
			const remainingDays = Math.floor(remainingTimeSeconds / (60 * 60 * 24));
			remainingTimeSeconds %= (60 * 60 * 24);
			const remainingHours = Math.floor(remainingTimeSeconds / (60 * 60));
			remainingTimeSeconds %= (60 * 60);
			const remainingMinutes = Math.floor(remainingTimeSeconds / 60);
			const remainingSeconds = Math.floor(remainingTimeSeconds % 60);
			if (remainingDays > 0) {
				return `${remainingDays}天 ${base.timeFormat(remainingHours)}时:${base.timeFormat(remainingMinutes)}分:${base.timeFormat(remainingSeconds)}秒`;
			} else if (remainingHours > 0) {
				return `${base.timeFormat(remainingHours)}时:${base.timeFormat(remainingMinutes)}分:${base.timeFormat(remainingSeconds)}秒`;
			} else if (remainingMinutes > 0) {
				return `${base.timeFormat(remainingMinutes)}分:${base.timeFormat(remainingSeconds)}秒`;
			} else if (remainingSeconds > 0) {
				return `${remainingSeconds}秒`;
			} else {
				return "0秒";
			}
		},

		/**
		 * 文件列表排序
		 * @author 油小猴
		 * @author hmjz100
		 * @description 按中文拼音顺序对文件数组进行排序
		 * @param {Array} arr - 包含文件对象的数组
		 * @param {String} arr[].filename - 文件名属性（兼容 server_filename）
		 */
		sortByName(arr) {
			arr.sort(() => {
				return (a, b) => {
					const p1 = a.filename ? a.filename : a.server_filename;
					const p2 = b.filename ? b.filename : b.server_filename;
					return p1.localeCompare(p2, "zh-CN");
				};
			});
		},

		/**
		 * 文件名安全处理
		 * @author 油小猴
		 * @description 替换非法字符为下划线
		 * @param {String} name - 原始文件名
		 * @returns {String} 修正后的安全文件名
		 */
		fixFilename(name) {
			const replace = /[!?&|`"'*\/:<>\\]/g
			return name.replace(replace, "_");
		},

		/**
		 * 将对象转换为 URL 编码字符串
		 * @author 油小猴
		 * @description 递归处理嵌套数组，自动进行 URI 编码
		 * @param {Object} obj - 待转换的键值对对象
		 * @returns {String} URL 编码格式字符串（如`key1=value1&key2=value2`）
		 */
		stringify(obj) {
			let str = "";
			for (const key in obj) {
				if (obj.hasOwnProperty(key)) {
					const value = obj[key];
					if (Array.isArray(value)) {
						for (let i = 0; i < value.length; i++) {
							str += encodeURIComponent(key) + "=" + encodeURIComponent(value[i]) + "&";
						}
					} else {
						str += encodeURIComponent(key) + "=" + encodeURIComponent(value) + "&";
					}
				}
			}
			return str.slice(0, -1); // 去掉末尾的 "&"
		},

		/**
		 * 将任意对象转换为字符串
		 * @author hmjz100
		 * @description 能够处理各种类型，返回可读字符串
		 * @param {Object} obj - 待转换的值
		 * @returns {String} 字符串表示
		 */
		toString(value) {
			const seen = new WeakSet();
			const type = base.isType(value);

			if (type === "string") return value;
			if (type === "null" || type === "undefined") return String(value);
			if (type === "symbol" || type === "bigint") return String(value);
			if (type === "error") return `${value.name}: ${value.message}\n${value.stack || ""}`.trim();

			try {
				return JSON.stringify(value, (key, val) => {
					const t = base.isType(val);

					switch (t) {
						case "undefined": return "[undefined]";
						case "bigint": return `${val}n`;
						case "symbol": return String(val);
						case "function": return `[Function${val.name ? `: ${val.name}` : ""}]`;
						case "date": return isNaN(val) ? "Invalid Date" : val.toISOString();
						case "regexp": return String(val);
						case "map": return { "[Map]": [...val] };
						case "set": return { "[Set]": [...val] };
						case "error": return {
							name: val.name,
							message: val.message,
							stack: val.stack,
							cause: val.cause
						};
						case "arraybuffer": return [...new Uint8Array(val)];
						case "dataview": return [...new Uint8Array(val.buffer, val.byteOffset, val.byteLength)];
					}

					if (val && typeof val === "object") {
						if (seen.has(val)) return "[Circular]";
						seen.add(val);
					}

					return val;
				}, 2);
			} catch (e) {
				try { return String(value); }
				catch { return "[Unprintable]"; }
			}
		},

		/**
		 * 延时执行
		 * @author 油小猴
		 * @description 仅可于 `async` 函数中执行，否则无法倒计时。
		 * @param {Number} time - 等待时间（毫秒）
		 * @returns {Promise<void>} 延时完成的 `Promise`
		 */
		sleep(time) {
			return new Promise(resolve => setTimeout(resolve, time));
		},

		/**
		 * 判断版本号新旧
		 * @author hmjz100
		 * @description 该函数将版本号按 `.` 分割为数字数组，逐段比较大小。
		 * 若某段 a 的数字大于 b，则 a 更新；
		 * 若所有段均相等，则版本相等（返回 false）。
		 * @param {String} a - 待比较的版本号
		 * @param {String} b - 基准版本号（如 "1.0.9.7"）
		 * @returns {Boolean} - 若 a 比 b 更新，返回 true；否则返回 false
		 */
		isNewerVersion(a, b) {
			const partsA = a.split(".").map(Number);
			const partsB = b.split(".").map(Number);
			const maxLength = Math.max(partsA.length, partsB.length);
			for (let i = 0; i < maxLength; i++) {
				const numA = partsA[i] || 0;
				const numB = partsB[i] || 0;
				if (numA > numB) return true;
				if (numA < numB) return false;
			}
			return false;
		},

		/**
		 * 提取版本号主版本
		 * @author 油小猴
		 * @param {String} version - 完整版本号（如 `1.2.3`）
		 * @returns {String|null} 主版本号（如 `1`）或 `null`（格式错误时）
		 */
		getMajorVersion(version) {
			const [major] = (version || "").split(".");
			return /^\d+$/.test(major) ? major : null;
		},

		/**
		 * 深拷贝
		 * @author hmjz100
		 * @description 完全复制某个东西
		 */
		clone(value) {
			try {
				if (this.isType(structuredClone) === "function") return structuredClone(value);
			} catch {
				if (value === null || value === undefined) return value;
				if (typeof value !== 'object') return value;
				if (value instanceof Date) return new Date(value);
				if (value instanceof RegExp) return new RegExp(value);
				if (Array.isArray(value)) return value.map(item => base.clone(item));
				const result = {};
				for (const key in value) {
					if (Object.prototype.hasOwnProperty.call(value, key)) result[key] = base.clone(value[key]);
				}
				return result;
			}
		}
};
