/**
 * jQuery 实例：优先使用 Tampermonkey @require 注入的全局 $ / jQuery
 */

import $ from "./jquery.js";

export default (typeof $ !== "undefined" && $) ? $ : jQuery;
