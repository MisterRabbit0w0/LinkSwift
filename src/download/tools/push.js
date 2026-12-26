/**
 * 第三方下载器推送器（IDM / Aria2 RPC / 比特彗星 / ABDM）
 */

import { base } from "../../core/base/index.js";

export const sendTo = {
				/**
				 * 发送地址到 IDM 下载器
				 * @author hmjz100
				 * @param {String} link - 下载地址
				 * @param {String} filename - 文件名
				 * @param {Number} filesize - 文件大小
				 * @param {Object} [headers] - 请求头对象（可选）
				 * @returns {Promise<"success"|"fail">} 发送态结果
				 */
				async idm(link, filename, filesize, headers = {}) {
					if (!this.idm.lock) this.idm.lock = Promise.resolve();
					const task = this.idm.lock.catch(() => { /* 忽略上一次失败，防止队列锁永久中毒 */ }).then(async () => {
						if (!link || typeof link !== "string") throw new Error("IDM 推送地址为空");
						const rawRpc = base.getValue("setting_idm_rpc");
						const rpc = (rawRpc && typeof rawRpc === "object") ? (rawRpc.id || "1") : (rawRpc || "1");
						headers = base.standHeaders(headers);
						if (!this.idm.seq || typeof this.idm.seq !== "number") this.idm.seq = 1;
						const seq = this.idm.seq;
						const time = Date.now();
						const url = `http://127.0.0.1:1001/client/${rpc}?seq=${seq}`;
						const ext = base.getExtension(filename);
						const headersText = Object.entries(headers).map(([key, value]) => `${key}: ${value}`).join("\n") + "\n";
						function format(key, val) {
							if (val === undefined || val === null) return "";
							const strVal = String(val);
							const len = new Blob([strVal]).size;
							let final = `${key}=${len}`;
							if (len > 0) final += `:${strVal}`;
							return final;
						};
						const fields = [
							format(4, ext),
							format(6, link),
							format(7, headers["Referer"] || location.origin),
							format(11, headersText),
							format(100, filename),
							format(122, 4),
						];
						const data = `MSG#${seq}#13#1#10241:${seq + 1000}:0:${time}:0:1:2:${filesize}:0,${fields.join(",")};`;
						const request = base.post(url, data, {}, "text", false);
						let timer = null;
						try {
							const timeout = new Promise((_, reject) => {
								timer = setTimeout(() => {
									if (request.abort) {
										try { request.abort(); } catch { /* 忽略 */ }
									}
									reject(new Error("IDM 本地服务响应超时"));
								}, 15 * 1000);
							});
							const res = await Promise.race([request, timeout]);
							if (typeof res === "string" && res.endsWith(`${seq}:3;`)) {
								this.idm.seq++;
								return "success";
							};
							return "fail";
						} finally {
							if (timer) clearTimeout(timer);
						}
					});
					this.idm.lock = task.catch(() => { /* 保持队列链始终可继续 */ });
					return task;
				},

				/**
				 * 发送地址到 Aria2 下载器
				 * @author 油小猴
				 * @author hmjz100
				 * @param {String} link - 下载地址
				 * @param {String} filename - 文件名
				 * @param {Array} [headers] - 请求头对象（可选）
				 * @returns {Promise<"success"|"fail">} 发送态结果
				 */
				async aria2(link, filename, headers) {
					if (!this.aria2.lock) this.aria2.lock = Promise.resolve();
					const task = this.aria2.lock.catch(() => { /* 上一次失败不影响后续推送 */ }).then(async () => {
						if (!link || typeof link !== "string") return "fail";
						headers = base.standHeaders(headers);
						const header_parts = [];
						for (const [key, value] of Object.entries(headers)) {
							const lower = key.toLowerCase();
							// UA 与 Referer 通过 aria2 专用选项传递，避免与 header 数组重复；页面 Origin 不带入下载请求防止 CDN 拒绝
							if (lower === "user-agent" || lower === "referer" || lower === "origin" || lower === "accept") continue;
							header_parts.push(`${key}: ${value}`);
						}
						const list = base.getValue("setting_aria2_rpc");
						const selected = (Array.isArray(list) ? list : []).find(i => i && i.default) || (Array.isArray(list) ? list[0] : null);
						if (!selected || !selected.domain) return "fail";
						const rawPath = String(selected.path || "/jsonrpc");
						const rpc = {
							domain: String(selected.domain).replace(/\/+$/, ""),
							port: selected.port,
							path: rawPath.startsWith("/") ? rawPath : "/" + rawPath,
							dir: selected.dir,
							token: selected.token
						};
						const url = `${rpc.domain}:${rpc.port}${rpc.path}`;
						const dir = (rpc.dir !== null && rpc.dir !== undefined && rpc.dir !== "") ? rpc.dir : undefined;
						const safeName = base.fixFilename(String(filename || "download")).replace(/[\/]/g, "_").trim() || "download";
						const data = {
							id: new Date().getTime(),
							jsonrpc: "2.0",
							method: "aria2.addUri",
							params: [[link], {
								...(dir !== undefined && dir !== "" ? { dir } : {}),
								...(headers?.["User-Agent"] ? { "user-agent": headers["User-Agent"] } : {}),
								...(headers?.["Referer"] ? { "referer": headers["Referer"] } : { "referer": `${location.origin}/` }),
								out: safeName,
								header: header_parts
							}]
						};
						if (rpc.token) data.params.unshift(`token:${rpc.token}`);

						let timer = null;
						try {
							const reqPromise = base.post(url, data, { "Accept": "application/json", "Content-Type": "application/json;charset=UTF-8" }, "json", false);
							const timeout = new Promise((_, reject) => {
								timer = setTimeout(() => {
									if (reqPromise.abort) {
										try { reqPromise.abort(); } catch { /* 忽略 */ }
									}
									reject(new Error("Aria2 RPC 响应超时"));
								}, 15 * 1000);
							});
							const res = await Promise.race([reqPromise, timeout]);
							if (res && res.result) return "success";
							if (res && res.error) base.console.error("【LinkSwift】Aria2 RPC 返回错误：", res.error?.code, res.error?.message || res.error);
							return "fail";
						} finally {
							if (timer) clearTimeout(timer);
						}
					});
					this.aria2.lock = task.catch(() => { /* 保持队列链始终可继续 */ });
					return task;
				},

				/**
				 * 发送地址到比特彗星下载器
				 * @author hmjz100
				 * @param {String} link - 下载地址
				 * @param {String} filename - 文件名
				 * @param {Array} [headers] - 请求头对象（可选）
				 * @param {Array} [config] - 自定义参数（可选）
				 * @returns {Promise<"success"|"fail">} 发送态结果
				 */
				async bitcomet(link, filename, headers, config) {
					if (!this.bitcomet.lock) this.bitcomet.lock = Promise.resolve();
					return this.bitcomet.lock = this.bitcomet.lock.then(async () => {
						headers = base.standHeaders(headers);
						const list = base.getValue("setting_bitcomet_rpc");
						const selected = list.find(i => i.default);
						const rpc = {
							domain: selected.domain,
							port: selected.port,
							path: selected.path,
							dir: selected.dir,
							authName: selected.authName,
							authPass: selected.authPass,
						};
						const url = `${rpc.domain}:${rpc.port}${rpc.path}`;
						const data = new URLSearchParams();
						data.set("url", link);
						if (rpc.dir !== null && rpc.dir !== "") data.set("save_path", rpc.dir);
						data.set("file_name", filename);
						data.set("connection", 200);
						if (headers && base.isType(headers) === "object") for (const [key, value] of Object.entries(headers)) {
							switch (key.toLowerCase()) {
								case "referer": data.set("referrer", value); break;
								case "user-agent": data.set("user_agent", value); break;
								case "cookie": data.set("cookie", value); break;
								default: break;
							}
						}
						if (config && base.isType(config) === "object") for (const [key, value] of Object.entries(config)) data.set(key, value);
						try {
							const res = await base.post(url, data, {
								"Authorization": `Basic ${base.encodeBase(rpc.authName + ":" + rpc.authPass)}`,
								"Content-Type": "application/x-www-form-urlencoded",
								"Cache-Control": "max-age=0",
								"Origin": `${rpc.domain}:${rpc.port}`,
								"Referer": `${rpc.domain}:${rpc.port}/panel/task_add_httpftp`,
							}, "text", false);
							if (res && res.includes("Add task failed!")) return "fail";
							else return "success";
						} catch {
							return "success";
						}
					});
				},

				/**
				 * 发送地址到 AB Download Manager 下载器
				 * @author hmjz100
				 * @param {String} link - 下载地址
				 * @param {String} filename - 文件名
				 * @param {Array} [headers] - 请求头对象（可选）
				 * @returns {Promise<"success"|"fail">} 发送态结果
				 */
				async abdm(link, filename, headers) {
					if (!this.abdm.lock) this.abdm.lock = Promise.resolve();
					return this.abdm.lock = this.abdm.lock.then(async () => {
						headers = base.standHeaders(headers);
						const list = base.getValue("setting_abdm_rpc");
						const selected = list.find(i => i.default);
						const rpc = {
							domain: selected.domain,
							port: selected.port,
							key: selected.key ?? "",
							dir: selected.dir
						};
						const url = `${rpc.domain}:${rpc.port}/start-headless-download`;
						const data = {
							"downloadSource": {
								"name": filename,
								"description": "LinkSwift",
								"link": link,
								"headers": headers
							},
							"name": filename,
							"startDownload": true
						}
						if (headers?.["Referer"]) data["downloadSource"]["downloadPage"] = headers["Referer"];
						if (rpc.dir) data.folder = rpc.dir;
						const res = await base.post(url, data, { "Content-Type": "application/json;charset=UTF-8", "X-Api-Key": rpc.key }, "text", false);
						if (res === "OK") return "success";
						return "fail";
					});
				}
};
