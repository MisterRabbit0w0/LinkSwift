/**
 * Aria2 / AB Download Manager RPC 服务连接测试
 * （增强多线程下载引擎已独立至 enhanced-downloader.js）
 */

import { base } from "./index.js";

export const rpcTestMethods = {
		/**
		 * Aria2 RPC 服务测试
		 * @author hmjz100
		 * @description 验证 `JSON-RPC` 接口可用性
		 * @param {String} domain - 服务域名
		 * @param {String} port - 服务端口
		 * @param {String} path - RPC 路径
		 * @param {String} token - 认证令牌
		 * @returns {Promise<"success"|"fail">} 连接状态结果
		 */
		async testConnectToAria2(domain, port, path, token) {
			return new Promise((resolve) => {
				const rpc = { domain, port, path, token };
				const url = `${rpc.domain}:${rpc.port}${rpc.path}`;
				const rpcData = {
					id: new Date().getTime(),
					jsonrpc: "2.0",
					method: "aria2.getVersion",
					params: [`token:${rpc.token}`]
				};
				base.xmlHttpRequest({
					method: "POST", url, headers: {}, data: JSON.stringify(rpcData), responseType: "json", anonymous: false,
					onloadstart() {
						base.console.info("【LinkSwift】Post(start) Aria2Test\n请求地址：" + url + "\n请求内容：", rpcData);
					},
					onload(res) {
						base.console.info("【LinkSwift】Post(load) Aria2Test\n请求地址：" + url + "\n请求结果：", res);
						if (!res.response) return resolve("fail");
						if (res.response?.error) {
							resolve("fail");
						} else {
							resolve("success");
						}
					},
					onerror(error) {
						base.console.error("【LinkSwift】Post(error) Aria2Test\n请求失败", error);
						resolve("fail");
					},
				});
			});
		},

		/**
		 * AB Download Manager RPC 服务测试
		 * @author hmjz100
		 * @description 验证 `JSON-RPC` 接口可用性
		 * @param {String} domain - 服务域名
		 * @param {String} port - 服务端口
		 * @returns {Promise<"success"|"fail">} 连接状态结果
		 */
		async testConnectToABDM(domain, port) {
			return new Promise((resolve) => {
				const rpc = { domain, port };
				const url = `${rpc.domain}:${rpc.port}/ping`;
				base.xmlHttpRequest({
					method: "POST", url, headers: {}, data: new Date().getTime(), responseType: "text", anonymous: false,
					onloadstart() {
						base.console.info("【LinkSwift】Post(start) ABDMTest\n请求地址：" + url + "\n请求内容：", new Date().getTime());
					},
					onload(res) {
						base.console.info("【LinkSwift】Post(load) ABDMTest\n请求地址：" + url + "\n请求结果：", res);
						if (!res.response || res.response !== "pong") return resolve("fail");
						resolve("success");
					},
					onerror(error) {
						base.console.error("【LinkSwift】Post(error) ABDMTest\n请求失败", error);
						resolve("fail");
					},
				});
			});
		}
};
