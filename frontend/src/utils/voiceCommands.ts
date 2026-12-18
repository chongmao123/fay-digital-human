import type { ClientModule } from '@/types/client';

export type ParsedVoiceCommand =
  | { type: 'open_module'; module: ClientModule }
  | { type: 'open_resource_index'; index: number }
  | { type: 'open_resource_name'; name: string }
  | { type: 'open_single_resource' }
  | { type: 'close' }
  | { type: 'set_volume'; volume: number };

const MODULE_ALIAS_MAP: Record<string, ClientModule> = {
  数字人对话: 'dialogue',
  对话: 'dialogue',
  资源展示: 'resources',
  资源: 'resources',
  智能体: 'agents',
};

/**
 * 对应技术方案 4.5 语音指令 + 4.3.1.1 资源打开/关闭语音指令
 */
export function parseVoiceCommand(rawText: string): ParsedVoiceCommand | null {
  const text = rawText.trim().replace(/[“”"「」『』【】[\]]/g, '');
  if (!text) return null;

  if (/^关闭(文件|资源|弹窗)?$/.test(text)) {
    return { type: 'close' };
  }

  const volumeMatch = text.match(/音量调到\s*(\d{1,3})/);
  if (volumeMatch) {
    const val = Math.min(100, Math.max(0, Number(volumeMatch[1])));
    return { type: 'set_volume', volume: val };
  }

  if (text === '打开文件') {
    return { type: 'open_single_resource' };
  }

  const indexMatch = text.match(/^打开第\s*([1-9]\d*|[一二三四五六七八九十]+)\s*个文件$/);
  if (indexMatch) {
    const raw = indexMatch[1];
    const cnMap: Record<string, number> = {
      一: 1,
      二: 2,
      三: 3,
      四: 4,
      五: 5,
      六: 6,
      七: 7,
      八: 8,
      九: 9,
      十: 10,
    };
    const index = cnMap[raw] ?? Number(raw);
    if (!Number.isNaN(index) && index > 0) {
      return { type: 'open_resource_index', index: index - 1 };
    }
  }

  const openMatch = text.match(/^打开\s*(.+)$/);
  if (openMatch) {
    const target = openMatch[1].trim();
    if (MODULE_ALIAS_MAP[target]) {
      return { type: 'open_module', module: MODULE_ALIAS_MAP[target] };
    }
    return { type: 'open_resource_name', name: target };
  }

  return null;
}
