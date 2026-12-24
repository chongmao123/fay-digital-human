/**
 * 基于文本的音节节拍口型调度。
 * 不做拼音/韵母分析，只按汉字节奏与标点停顿生成“开合 + 圆唇/扁唇”的基本口型；
 * 浏览器 speechSynthesis 拿不到音频流，因此时间轴是估算值，由 isSpeaking 负责兜底收口。
 */

export interface VisemeStep {
  /** 相对播报起点的毫秒偏移 */
  startMs: number;
  /** 本音节开口周期时长 */
  durationMs: number;
  /** 峰值张口度 0~1 */
  opening: number;
  /** 圆唇程度：0 偏扁，1 偏圆 */
  rounding: number;
}

export interface MouthTarget {
  opening: number;
  rounding: number;
}

const CJK = /[\u3400-\u9fff\uf900-\ufaff]/;
const SENTENCE_PAUSE = /[。！？!?；;…]/;
const CLAUSE_PAUSE = /[，,、：:]/;
const LATIN_WORD = /[A-Za-z0-9']/;

/** 依次循环：扁开元音、圆唇、半开、圆唇扁一点 */
const CJK_SHAPES: ReadonlyArray<readonly [number, number]> = [
  [0.88, 0.05],
  [0.62, 0.9],
  [0.76, 0.2],
  [0.58, 0.95],
];

const clampRate = (rate: number | undefined) =>
  Math.min(2, Math.max(0.5, Number.isFinite(rate) && rate ? (rate as number) : 1));

export function buildVisemeSteps(text: string, rate?: number): VisemeStep[] {
  const speed = clampRate(rate);
  const steps: VisemeStep[] = [];
  const chars = Array.from(text.trim());
  let cursor = 0;
  let syllable = 0;

  const pushStep = (durationMs: number, opening: number, rounding: number) => {
    steps.push({ startMs: cursor, durationMs, opening, rounding });
    cursor += durationMs;
    syllable += 1;
  };

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];

    if (/\s/.test(ch)) {
      cursor += 60 / speed;
      continue;
    }
    if (SENTENCE_PAUSE.test(ch)) {
      cursor += 300 / speed;
      continue;
    }
    if (CLAUSE_PAUSE.test(ch)) {
      cursor += 150 / speed;
      continue;
    }
    if (CJK.test(ch)) {
      const shape = CJK_SHAPES[syllable % CJK_SHAPES.length];
      const code = (ch.codePointAt(0) ?? 0) % 5;
      const jitter = 0.86 + code * 0.035;
      pushStep(185 / speed, Math.min(1, shape[0] * jitter), shape[1]);
      continue;
    }
    if (LATIN_WORD.test(ch)) {
      let word = ch;
      while (i + 1 < chars.length && LATIN_WORD.test(chars[i + 1])) {
        word += chars[++i];
      }
      const groups = word.toLowerCase().match(/[aeiouy]+/g);
      if (groups) {
        for (const group of groups) {
          const vowel = group[0];
          const dur = 150 / speed;
          if (vowel === 'o' || vowel === 'u') {
            pushStep(dur, 0.68, 0.9);
          } else if (vowel === 'i') {
            pushStep(dur, 0.56, 0.08);
          } else if (vowel === 'y') {
            pushStep(dur, 0.6, 0.35);
          } else {
            pushStep(dur, 0.82, 0.08);
          }
        }
      } else {
        // 无元音的字母串/数字（如 "2026"："二十"念法按字数近似）
        const count = Math.max(1, Math.min(4, Math.ceil(word.length / 2)));
        for (let k = 0; k < count; k++) pushStep(150 / speed, 0.62, 0.35);
      }
      continue;
    }
    // 其他符号：轻停顿
    cursor += 80 / speed;
  }

  return steps;
}

/** 返回文本估算口型总时长（最后一节结束的位置）。 */
export function getVisemeDuration(steps: VisemeStep[]): number {
  if (steps.length === 0) return 0;
  const last = steps[steps.length - 1];
  return last.startMs + last.durationMs;
}

/** 采样 elapsedMs 时刻的口型目标；停顿/首尾空隙返回 null（闭嘴）。 */
export function sampleViseme(steps: VisemeStep[], elapsedMs: number): MouthTarget | null {
  if (elapsedMs < 0) return null;
  for (const step of steps) {
    if (elapsedMs < step.startMs) return null;
    if (elapsedMs <= step.startMs + step.durationMs) {
      const progress = (elapsedMs - step.startMs) / step.durationMs;
      const envelope = Math.sin(Math.PI * Math.min(1, Math.max(0, progress)));
      return { opening: step.opening * envelope, rounding: step.rounding };
    }
  }
  return null;
}
