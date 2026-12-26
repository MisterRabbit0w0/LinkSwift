/**
 * 运行环境兼容与防重复执行守卫。
 * 必须在所有业务模块之前导入执行。
 */

if (typeof (unsafeWindow) === "undefined") window.unsafeWindow = window;
const key = encodeURIComponent("LinkSwift:主代码");
export const shouldRun = !window[key];
if (shouldRun) window[key] = true;
