/**
 * 对应技术方案 4.4 第10条：
 * 转语音时，根据标点符号进行分段，首先按句号分段，若超过50字再按逗号、顿号等进行分段，分段后按顺序逐句转换和播放。
 */
export function segmentTextForTts(text: string, maxChars = 50): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const sentenceParts = cleaned
    .split(/(?<=[。！？!?；;])/)
    .map((s) => s.trim())
    .filter(Boolean);

  const result: string[] = [];
  for (const part of sentenceParts) {
    if (part.length <= maxChars) {
      result.push(part);
      continue;
    }
    const subParts = part
      .split(/(?<=[，,、：:])/)
      .map((s) => s.trim())
      .filter(Boolean);

    let buffer = '';
    for (const sub of subParts) {
      if ((buffer + sub).length <= maxChars) {
        buffer += sub;
      } else {
        if (buffer) result.push(buffer);
        if (sub.length <= maxChars) {
          buffer = sub;
        } else {
          for (let i = 0; i < sub.length; i += maxChars) {
            result.push(sub.slice(i, i + maxChars));
          }
          buffer = '';
        }
      }
    }
    if (buffer) result.push(buffer);
  }
  return result;
}
