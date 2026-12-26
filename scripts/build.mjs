import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const METADATA_FILE = path.join(ROOT, "src/metadata.txt");
const ENTRY_FILE = path.join(ROOT, "src/index.js");
export const OUTPUT_FILE = path.join(ROOT, "（改）网盘直链下载助手.user.js");

const BUILD_BANNER = `/**
 * LinkSwift - 网盘文件下载地址获取工具
 * 作者：油小猴、hmjz100 及贡献者
 * 许可证：AGPL-3.0-or-later（保留原始版权声明，遵循开源协议）
 *
 * 本文件由 scripts/build.mjs 根据 src/ 下的模块化源码自动打包生成，可直接导入 Tampermonkey / ScriptCat。
 * 请勿直接手工编辑本产物；修改 src/ 后执行 npm run build 重新生成。
 */`;

function buildUserscriptText(bundleJs) {
	const metadata = fs.readFileSync(METADATA_FILE, "utf8").trimEnd().replace(/\r?\n/g, "\r\n");
	const body = bundleJs.replace(/\r?\n/g, "\r\n");
	return `${metadata}\r\n\r\n${BUILD_BANNER}\r\n\r\n${body}`;
}

const userscriptWriterPlugin = {
	name: "linkswift-userscript-writer",
	setup(build) {
		build.onEnd((result) => {
			if (result.errors && result.errors.length > 0) return;
			const output = result.outputFiles && result.outputFiles.find(f => f.path.endsWith(".js"));
			if (!output) return;
			const text = buildUserscriptText(output.text);
			fs.writeFileSync(OUTPUT_FILE, text, "utf8");
			console.log(`[linkswift] 已生成 ${path.relative(ROOT, OUTPUT_FILE)} (${(Buffer.byteLength(text) / 1024).toFixed(1)} KiB)`);
		});
	}
};

const options = {
	entryPoints: [ENTRY_FILE],
	outfile: OUTPUT_FILE,
	bundle: true,
	format: "iife",
	platform: "browser",
	target: ["es2022"],
	charset: "utf8",
	minify: false,
	sourcemap: false,
	legalComments: "inline",
	write: false,
	logLevel: "info",
	plugins: [userscriptWriterPlugin]
};

if (process.argv.includes("--watch")) {
	const ctx = await esbuild.context(options);
	await ctx.watch();
	console.log("[linkswift] 监听 src/ 变更中…");
} else {
	await esbuild.build(options);
}
