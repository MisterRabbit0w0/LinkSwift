/**
 * 随机挂载类名生成工具（Fisher-Yates 洗牌）
 */

	// 这是啥？我不到啊
	export function idontknow(input) {
		const charArray = input.split("");
		// 这是 Fisher-Yates 洗牌算法的实现
		for (let i = charArray.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[charArray[i], charArray[j]] = [charArray[j], charArray[i]];
		}
		return charArray.join("");
	}
