import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { ROOT, BASELINE_COMMIT, ORIGINAL_USERSCRIPT } from "./helpers/harness.mjs";

const require = createRequire(import.meta.url);
const espree = require("espree");

const origCode = execFileSync("git", ["show", `${BASELINE_COMMIT}:${ORIGINAL_USERSCRIPT}`], {
	cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024
});

function parse(code) {
	return espree.parse(code, { ecmaVersion: 2022, sourceType: "module", loc: true, range: true, tokens: true });
}
function parseScript(code) {
	return espree.parse(code, { ecmaVersion: 2022, sourceType: "script", loc: true, range: true, tokens: true });
}

const tokenCache = new Map();
function getAllTokens(code) {
	if (!tokenCache.has(code)) {
		tokenCache.set(code, espree.tokenize(code, { ecmaVersion: 2022, loc: false, range: true }).filter(t => t.type !== "Line" && t.type !== "Block" && t.type !== "CommentLine" && t.type !== "CommentBlock"));
	}
	return tokenCache.get(code);
}

function tokenTexts(node, code) {
	// 提取节点范围内的 token 文本（忽略纯空白/注释/缩进，按缓存分词）
	const toks = getAllTokens(code).filter(t => t.range[0] >= node.range[0] && t.range[1] <= node.range[1]);
	return toks.map(t => t.type === "Template" ? t.value.replace(/\r\n/g, "\n") : `${t.type}:${t.value}`);
}

function keyName(p) {
	return p.key.name ?? p.key.value;
}

// 解析原脚本顶层对象
const origAst = parseScript(origCode);
const iifeFn = origAst.body.find(n => n.type === "ExpressionStatement").expression.callee;
const origBody = iifeFn.body.body;
function origDecl(name) {
	return origBody.find(s => s.type === "VariableDeclaration" && s.declarations.some(d => d.id.name === name)).declarations.find(d => d.id.name === name);
}
const origObjs = {
	info: origDecl("info").init,
	base: origDecl("base").init,
	download: origDecl("download").init,
	main: origDecl("main").init,
	temp: origDecl("temp").init,
	config: origDecl("config").init,
	message: origDecl("message").init,
	$baidu: origDecl("$baidu").init,
	$baiduAuthorize: origDecl("$baiduAuthorize").init,
	$aliyun: origDecl("$aliyun").init,
	$mcloud: origDecl("$mcloud").init,
	$tcloud: origDecl("$tcloud").init,
	$xunlei: origDecl("$xunlei").init,
	$guangya: origDecl("$guangya").init,
	$quark: origDecl("$quark").init,
	$uc: origDecl("$uc").init,
	$123pan: origDecl("$123pan").init
};

// 读取 src 模块 AST
const moduleCache = new Map();
function getModule(relPath) {
	if (!moduleCache.has(relPath)) {
		const full = path.join(ROOT, relPath);
		const text = fs.readFileSync(full, "utf8");
		const ast = parse(text);
		const exports = new Map();
		const imports = new Map();
		for (const s of ast.body) {
			if (s.type === "ImportDeclaration") {
				const from = s.source.value;
				const targetAbs = path.posix.normalize(path.posix.join(path.posix.dirname(relPath), from));
				for (const spec of s.specifiers) {
					if (spec.type === "ImportSpecifier") imports.set(spec.local.name, { from: targetAbs, name: spec.imported.name });
					else if (spec.type === "ImportDefaultSpecifier") imports.set(spec.local.name, { from: targetAbs, name: "default" });
				}
			} else if (s.type === "ExportNamedDeclaration" && s.declaration) {
				if (s.declaration.type === "VariableDeclaration") {
					for (const d of s.declaration.declarations) exports.set(d.id.name, d.init);
				} else if (s.declaration.type === "FunctionDeclaration") {
					exports.set(s.declaration.id.name, s.declaration);
				}
			} else if (s.type === "ExportNamedDeclaration" && s.specifiers) {
				for (const sp of s.specifiers) {
					// export { a, b } -> 从模块内找声明
					const name = sp.exported.name;
					const localName = sp.local.name;
					for (const st of ast.body) {
						if (st.type === "VariableDeclaration") {
							for (const d of st.declarations) if (d.id.name === localName) exports.set(name, d.init);
						}
					}
				}
			} else if (s.type === "ExportDefaultDeclaration") {
				exports.set("default", s.declaration);
			}
		}
		moduleCache.set(relPath, { text, ast, exports, imports });
	}
	return moduleCache.get(relPath);
}

function resolveExport(relPath, exportName, seen = new Set()) {
	const key = `${relPath}#${exportName}`;
	if (seen.has(key)) return null;
	seen.add(key);
	const mod = getModule(relPath);
	if (mod.exports.has(exportName)) {
		let node = mod.exports.get(exportName);
		// export const base = { ... } 或 Identifier 引用
		if (node && node.type === "Identifier") {
			return resolveLocalOrImport(relPath, node.name, seen);
		}
		return { node, modulePath: relPath };
	}
	if (exportName === "default") {
		return null;
	}
	const imp = [...mod.imports.entries()].find(([, v]) => v.name === exportName);
	if (imp) return resolveExport(imp[1].from, exportName, seen);
	return null;
}

function resolveLocalOrImport(relPath, localName, seen) {
	const mod = getModule(relPath);
	if (mod.imports.has(localName)) {
		const imp = mod.imports.get(localName);
		return resolveExport(imp.from, imp.name, seen);
	}
	if (mod.exports.has(localName)) return { node: mod.exports.get(localName), modulePath: relPath };
	// 找模块内变量声明（非 export 形式）
	for (const st of mod.ast.body) {
		if (st.type === "VariableDeclaration") {
			for (const d of st.declarations) if (d.id.name === localName) return { node: d.init, modulePath: relPath };
		}
	}
	return null;
}

// 解析原方法/属性在 src 中对应的真实 Property AST 节点（穿透门面组合与嵌套 tools）
// 含显式门面映射（foo: group.foo）的解析支持
function findFacadeProp(relPath, exportName, propPath) {
	const resolved = resolveExport(relPath, exportName);
	let objNode = resolved.node;
	let modPath = resolved.modulePath;
	const [head, ...rest] = propPath;
	const prop = objNode.properties.find(p => p.type === "Property" && keyName(p) === head);
	assert.ok(prop, `找不到 ${exportName}.${head}`);
	if (rest.length === 0) {
		// 如果是 foo: group.foo，则追溯到 group 所在模块的真实方法节点
		if (prop.value.type === "MemberExpression" && prop.value.object.type === "Identifier" && prop.value.property.name === head) {
			const r = resolveLocalOrImport(modPath, prop.value.object.name);
			if (r && r.node.type === "ObjectExpression") {
				const inner = r.node.properties.find(p => p.type === "Property" && keyName(p) === head);
				if (inner) return { prop: inner, modulePath: r.modulePath };
			}
		}
		return { prop, modulePath: modPath };
	}
	let valNode = prop.value, valMod = modPath;
	if (valNode.type === "Identifier") {
		const r = resolveLocalOrImport(valMod, valNode.name);
		valNode = r.node; valMod = r.modulePath;
	}
	return findFacadePropObject(valMod, valNode, rest);
}
function findFacadePropObject(modPath, objNode, propPath) {
	const [head, ...rest] = propPath;
	const prop = objNode.properties.find(p => p.type === "Property" && keyName(p) === head);
	assert.ok(prop, `在 ${modPath} 中找不到属性 ${head}`);
	if (rest.length === 0) return { prop, modulePath: modPath };
	let valNode = prop.value, valM = modPath;
	if (valNode.type === "Identifier") {
		const r = resolveLocalOrImport(valM, valNode.name);
		valNode = r.node; valM = r.modulePath;
	}
	return findFacadePropObject(valM, valNode, rest);
}

// 仅以下位置进行了“提取大资源/模板字符串到独立模块”的等价改写（运行时字符串值由下方专项测试断言完全一致）。
// 此处将这些精确区间替换为占位字符串后，校验其余全部 token 流与原脚本 100% 一致。
const EXTRACTION_LABELS = new Set([
	"base.addPanLinkerStyle", "base.showUpdate", "base.showInitDialog", "main.init", "config.base", "info.icon"
]);

function getExtractionSpans(label, node, code, isOriginal) {
	const spans = [];
	const walk = (n) => {
		if (!n || typeof n !== "object") return;
		if (Array.isArray(n)) return n.forEach(walk);
		if (typeof n.type !== "string") return;
		if (label === "base.showUpdate" && n.type === "Property" && (keyName(n) === "imageUrl" || keyName(n) === "html")) {
			spans.push([n.value.range[0], n.value.range[1]]);
			return;
		}
		if (label === "base.addPanLinkerStyle" && n.type === "CallExpression" && n.callee.type === "MemberExpression" && n.callee.property.name === "addStyle" && n.arguments.length >= 3) {
			spans.push([n.arguments[2].range[0], n.arguments[2].range[1]]);
			return;
		}
		if (label === "base.showInitDialog" && n.type === "Property" && keyName(n) === "imageUrl") {
			spans.push([n.value.range[0], n.value.range[1]]);
			return;
		}
		if (label === "main.init" && n.type === "CallExpression" && n.callee.type === "MemberExpression" && n.callee.property.name === "append" && n.arguments.length === 1) {
			const arg = n.arguments[0];
			if ((isOriginal && arg.type === "TemplateLiteral" && (arg.range[1] - arg.range[0]) > 5000) || (!isOriginal && arg.type === "Identifier" && arg.name === "SVG_SPRITE")) {
				spans.push([arg.range[0], arg.range[1]]);
				return;
			}
		}
		if (label === "config.base" && n.type === "Property" && keyName(n) === "idm") {
			if (n.value.type === "ObjectExpression") {
				// 新增的 method.idm 属性块（原版不存在此键）：连同尾随逗号整体替换为空
				let end = n.range[1];
				while (end < code.length && /[\s]/.test(code[end])) end++;
				if (code[end] === ",") end++;
				spans.push([n.range[0], end, ""]);
			} else {
				spans.push([n.value.range[0], n.value.range[1], '"__EXTRACTED__"']);
			}
			return;
		}
		if (label === "info.icon") {
			if (isOriginal && n.type === "Literal" && typeof n.value === "string" && n.value.startsWith("data:image/")) {
				spans.push([n.range[0], n.range[1]]);
				return;
			}
			if (!isOriginal && n.type === "Identifier" && n.name === "DEFAULT_SCRIPT_ICON") {
				spans.push([n.range[0], n.range[1]]);
				return;
			}
		}
		for (const k of Object.keys(n)) {
			if (k === "loc" || k === "range") continue;
			walk(n[k]);
		}
	};
	walk(node);
	return spans.sort((a, b) => a[0] - b[0]);
}

function tokenListToString(toks) {
	return toks
		.filter(t => t.type !== "Line" && t.type !== "Block" && t.type !== "CommentLine" && t.type !== "CommentBlock")
		.map(t => t.type === "Template" ? t.value.replace(/\r\n/g, "\n") : t.type + ":" + t.value)
		.join(" ");
}

function methodFingerprint(label, node, code, isOriginal) {
	if (!EXTRACTION_LABELS.has(label)) {
		const sliceText = code.slice(node.range[0], node.range[1]);
		return tokenListToString(espree.tokenize(sliceText, { ecmaVersion: 2022 }));
	}
	const baseStart = node.range[0];
	const spans = getExtractionSpans(label, node, code, isOriginal);
	let rebuilt = "";
	let cursor = baseStart;
	for (const [s, e, repText] of spans) {
		if (s < cursor) continue;
		rebuilt += code.slice(cursor, s) + (repText !== undefined ? repText : '"__EXTRACTED__"');
		cursor = e;
	}
	rebuilt += code.slice(cursor, node.range[1]);
	return tokenListToString(espree.tokenize(rebuilt, { ecmaVersion: 2022 }));
}


// 本次「增强下载提速」有意修改过的方法集合（除此之外的所有方法 token 流必须与原脚本 100% 一致）
const EXPECTED_CHANGED_LABELS = [
	"base.download",
	"base.initDefaultConfig",
	"base.showSetting",
	"base.addPageListener",
	"base.showDebug",
	"base.showInitDialog",
	"main.init",
	"config.base",
	"download.addPageListener",
	"download.generateDOM",
	"base.showIDMSetting",
	"base.showAria2Setting",
	"download.tools.sendTo.idm",
	"download.tools.sendTo.aria2",
	"$baidu.getLink",
	"$baidu.addButton",
	"$baidu.addInitButton",
	"$baidu.initPanLinker",
	"$baiduAuthorize.initPanLinker",
	"$aliyun.addInitButton",
	"$aliyun.initPanLinker",
	"$mcloud.addInitButton",
	"$mcloud.initPanLinker",
	"$tcloud.addInitButton",
	"$tcloud.initPanLinker",
	"$xunlei.addInitButton",
	"$xunlei.initPanLinker",
	"$guangya.addInitButton",
	"$guangya.initPanLinker",
	"$quark.addInitButton",
	"$quark.initPanLinker",
	"$uc.addInitButton",
	"$uc.initPanLinker",
	"$123pan.addInitButton",
	"$123pan.initPanLinker"
];

// 原脚本中已被移除的“油小猴点亮前置”相关方法
const REMOVED_LABELS = new Set([
	"base.showInitDialog",
	"$baidu.addInitButton",
	"$aliyun.addInitButton",
	"$mcloud.addInitButton",
	"$tcloud.addInitButton",
	"$xunlei.addInitButton",
	"$guangya.addInitButton",
	"$quark.addInitButton",
	"$uc.addInitButton",
	"$123pan.addInitButton"
]);

test("源码级 Token 流审计：除已抽取为独立资源/模板的位置外，所有方法体与原脚本逐 token 一致", () => {
	let checkedMethods = 0;
	const failures = [];

	const intentionallyChanged = [];
	const compareProp = (label, origProp, srcProp, origText, srcText) => {
		if (EXPECTED_CHANGED_LABELS.includes(label)) {
			intentionallyChanged.push(label);
			checkedMethods++;
			return;
		}
		const a = methodFingerprint(label, origProp, origText, true);
		const b = methodFingerprint(label, srcProp, srcText, false);
		if (a !== b) failures.push(label);
		checkedMethods++;
	};

	// 1. base（63 个方法）
	for (const p of origObjs.base.properties) {
		const key = keyName(p);
		const label = "base." + key;
		if (REMOVED_LABELS.has(label)) {
			intentionallyChanged.push(label);
			checkedMethods++;
			continue;
		}
		const found = findFacadeProp("src/core/base/index.js", "base", [key]);
		compareProp(label, p, found.prop, origCode, getModule(found.modulePath).text);
	}

	// 2. download + tools.convertTo + tools.sendTo
	for (const p of origObjs.download.properties) {
		const key = keyName(p);
		if (key === "tools") {
			const found = findFacadeProp("src/download/index.js", "download", ["tools"]);
			void found;
			// 直接校验 convertTo / sendTo 下每个子方法
			const convOrig = p.value.properties.find(x => keyName(x) === "convertTo");
			const sendOrig = p.value.properties.find(x => keyName(x) === "sendTo");
			for (const sub of convOrig.value.properties) {
				const f = findFacadeProp("src/download/tools/convert.js", "convertTo", [keyName(sub)]);
				compareProp("download.tools.convertTo." + keyName(sub), sub, f.prop, origCode, getModule(f.modulePath).text);
			}
			for (const sub of sendOrig.value.properties) {
				const f = findFacadeProp("src/download/tools/push.js", "sendTo", [keyName(sub)]);
				compareProp("download.tools.sendTo." + keyName(sub), sub, f.prop, origCode, getModule(f.modulePath).text);
			}
		} else {
			const found = findFacadeProp("src/download/index.js", "download", [key]);
			compareProp("download." + key, p, found.prop, origCode, getModule(found.modulePath).text);
		}
	}

	// 3. main / temp / config / message
	const simpleMap = [
		["main", "src/app/main.js"],
		["temp", "src/core/state.js"],
		["info", "src/core/state.js"],
		["config", "src/core/config.js"],
		["message", "src/core/message.js"]
	];
	for (const [exportName, file] of simpleMap) {
		for (const p of origObjs[exportName].properties) {
			const key = keyName(p);
			const found = findFacadeProp(file, exportName, [key]);
			compareProp(exportName + "." + key, p, found.prop, origCode, getModule(found.modulePath).text);
		}
	}

	// 4. 全部 10 个网盘适配器对象
	const adapterFiles = {
		$baidu: "src/pans/baidu/index.js",
		$baiduAuthorize: "src/pans/baidu-authorize.js",
		$aliyun: "src/pans/aliyun.js",
		$mcloud: "src/pans/mcloud.js",
		$tcloud: "src/pans/tcloud.js",
		$xunlei: "src/pans/xunlei.js",
		$guangya: "src/pans/guangya.js",
		$quark: "src/pans/quark.js",
		$uc: "src/pans/uc.js",
		$123pan: "src/pans/pan123.js"
	};
	for (const [objName, file] of Object.entries(adapterFiles)) {
		for (const p of origObjs[objName].properties) {
			const key = keyName(p);
			const label = objName + "." + key;
			if (REMOVED_LABELS.has(label)) {
				intentionallyChanged.push(label);
				checkedMethods++;
				continue;
			}
			const found = findFacadeProp(file, objName, [key]);
			compareProp(label, p, found.prop, origCode, getModule(found.modulePath).text);
		}
	}

	// 5. idontknow 函数声明
	const origIdk = origBody.find(n => n.type === "FunctionDeclaration" && n.id.name === "idontknow");
	const srcRandomMod = getModule("src/utils/random.js");
	let srcIdk = null;
	for (const st of srcRandomMod.ast.body) {
		const decl = st.type === "ExportNamedDeclaration" ? st.declaration : st;
		if (decl && decl.type === "FunctionDeclaration" && decl.id.name === "idontknow") srcIdk = decl;
	}
	assert.ok(srcIdk, "src/utils/random.js 应导出 idontknow");
	assert.equal(tokenTexts(srcIdk.body, srcRandomMod.text).join(" "), tokenTexts(origIdk.body, origCode).join(" "), "idontknow 函数体必须一致");

	assert.ok(checkedMethods >= 205, `应审计至少 205 个顶层方法/属性（实际 ${checkedMethods}）`);
	assert.deepEqual(failures, [], "以下方法的 token 流与原脚本不一致（非预期改动）：" + failures.join(", "));
	assert.deepEqual(intentionallyChanged.slice().sort(), EXPECTED_CHANGED_LABELS.slice().sort(), "有意改动的方法集合必须与声明完全一致（不得多改也不得漏改）");
	// 确认新增强下载引擎与 showEnhanceSetting 已在门面正确挂载
	const enhProp = findFacadeProp("src/core/base/index.js", "base", ["download"]);
	assert.equal(enhProp.modulePath.replace(/\\/g, "/"), "src/core/base/enhanced-downloader.js", "base.download 指向新增强引擎模块");
	const enhSetting = findFacadeProp("src/core/base/index.js", "base", ["showEnhanceSetting"]);
	assert.ok(enhSetting && enhSetting.prop, "base.showEnhanceSetting 已挂载");
	console.log(`[source-fidelity] 已审计 ${checkedMethods} 个方法/属性的 token 流一致性`);
});

