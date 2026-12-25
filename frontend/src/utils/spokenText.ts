// 语音与字幕读出链接标题，跳过代码块与排版标记。原文仍用于显示、复制和上下文。
export function spokenText(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, '代码请查看对话记录。')
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/^\s*(?:#{1,6}|>|[-*+])\s+/gm, '')
    .replace(/(\*\*|__|`|\*)(.+?)\1/g, '$2')
    .trim() || '请查看对话记录。';
}
