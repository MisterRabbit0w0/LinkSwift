import js from "@eslint/js";
import globals from "globals";

const tampermonkeyGlobals = {
	unsafeWindow: "readonly",
	GM: "readonly",
	GM_info: "readonly",
	GM_getValue: "readonly",
	GM_setValue: "readonly",
	GM_deleteValue: "readonly",
	GM_listValues: "readonly",
	GM_addStyle: "readonly",
	GM_xmlhttpRequest: "readonly",
	GM_registerMenuCommand: "readonly",
	GM_openInTab: "readonly",
	GM_setClipboard: "readonly",
	GM_getResourceText: "readonly",
	// 由 @require 注入的全局库
	$: "readonly",
	jQuery: "readonly",
	Swal: "readonly",
	md5: "readonly"
};

export default [
	{
		ignores: ["node_modules/**", "temp/**", "dist/**", "**/*.user.js"]
	},
	js.configs.recommended,
	{
		files: ["src/**/*.js"],
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: "module",
			globals: {
				...globals.browser,
				...tampermonkeyGlobals
			}
		},
		rules: {
			"no-undef": "error",
			"no-import-assign": "error",
			"prefer-const": "warn",
			"preserve-caught-error": "off",
			"no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }],
			"no-empty": "off",
			"no-useless-escape": "off",
			"no-prototype-builtins": "off",
			"no-control-regex": "off",
			"no-irregular-whitespace": "off",
			"no-fallthrough": "off",
			"no-constant-condition": "off",
			"no-cond-assign": "off",
			"no-self-assign": "off",
			"no-case-declarations": "off",
			"no-unreachable": "warn",
			"getter-return": "off"
		}
	},
	{
		files: ["scripts/**/*.mjs", "tests/**/*.mjs", "eslint.config.mjs"],
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: "module",
			globals: {
				...globals.node
			}
		}
	}
];
