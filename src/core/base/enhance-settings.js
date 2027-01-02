/**
 * 增强下载参数读取与合法性收敛
 */

import { DEFAULT_ENHANCE_SETTINGS } from "../config.js";
import { base } from "./index.js";

export function clampNumber(value, min, max, fallback) {
	const n = Number(value);
	if (!Number.isFinite(n)) return fallback;
	return Math.min(max, Math.max(min, n));
}

export function getEnhanceSettings(extra = {}) {
	let stored = {};
	try {
		const raw = base.getValue("setting_enhance_download");
		if (raw && typeof raw === "object" && !Array.isArray(raw)) stored = raw;
	} catch {
		stored = {};
	}
	const merged = { ...DEFAULT_ENHANCE_SETTINGS, ...stored, ...extra };
	const minChunkMB = clampNumber(merged.minChunkMB, 0.25, 32, DEFAULT_ENHANCE_SETTINGS.minChunkMB);
	const maxChunkMB = clampNumber(merged.maxChunkMB, 1, 128, DEFAULT_ENHANCE_SETTINGS.maxChunkMB);
	const minChunk = minChunkMB * 1024 * 1024;
	const maxChunk = Math.max(minChunk, maxChunkMB * 1024 * 1024);

	return {
		threads: Math.round(clampNumber(merged.threads, 1, 64, DEFAULT_ENHANCE_SETTINGS.threads)),
		globalThreads: Math.round(clampNumber(merged.globalThreads, 4, 256, DEFAULT_ENHANCE_SETTINGS.globalThreads)),
		minChunk,
		maxChunk,
		stallTimeout: clampNumber(merged.stallTimeoutSec, 3, 300, DEFAULT_ENHANCE_SETTINGS.stallTimeoutSec) * 1000,
		maxRetry: Math.round(clampNumber(merged.maxRetry, 1, 30, DEFAULT_ENHANCE_SETTINGS.maxRetry)),
		diskStream: merged.diskStream !== false,
		diskBufferBytes: clampNumber(merged.diskBufferMB, 16, 1024, DEFAULT_ENHANCE_SETTINGS.diskBufferMB) * 1024 * 1024,
		baiduBreak: merged.baiduBreak !== false,
		baiduThreads: Math.round(clampNumber(merged.baiduThreads, 4, 64, DEFAULT_ENHANCE_SETTINGS.baiduThreads)),
		baiduChunk: clampNumber(merged.baiduChunkMB, 0.25, 8, DEFAULT_ENHANCE_SETTINGS.baiduChunkMB) * 1024 * 1024
	};
}
