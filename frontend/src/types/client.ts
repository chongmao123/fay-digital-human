import type { ResourceItem } from './digitalHuman';

export type ClientModule = 'dialogue' | 'resources' | 'agents';
export type DialogueMode = 'dialogue' | 'lecture';
export type DialogueState = 'idle' | 'greeting' | 'listening' | 'thinking' | 'replying';

/** 当前正在播报的语音分段，用于前端口型节拍调度。 */
export interface VisemeStepData {
  startMs: number;
  durationMs: number;
  opening: number;
  rounding: number;
}

export interface DriveAction {
  code: string;
  behavior: string;
  affect: string;
  intensity: number;
  priority: number;
  matchedKeywords: string[];
  sentimentHint: number;
}

/** 后端下发的 3D 数字人驱动信号；缺失时前端回退本地估算。 */
export interface DriveSignals {
  visemes: VisemeStepData[];
  durationMs: number;
  emotion: number;
  action: DriveAction | null;
  source: 'lipsync' | 'text';
}

export interface SpeechCue {
  text: string;
  /** performance.now() 计时基准 */
  startedAt: number;
  /** 语速倍率 */
  rate: number;
  /** 每段递增，避免重复文本复用旧调度 */
  seq: number;
  /** 后端 viseme 时间轴（相对整段播报起点） */
  visemes?: VisemeStepData[];
  /** 本段起点在整段播报中的偏移，用于对齐后端时间轴 */
  driveOffsetMs?: number;
  emotion?: number;
  action?: DriveAction | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'error';
  content: string;
  answerSource?: 'knowledge_base' | 'llm';
  retryQuestion?: string;
  teacherName?: string;
  matchedResources?: ResourceItem[];
  timestamp: string;
  isStreaming?: boolean;
}

export interface WeatherInfo {
  city: string;
  temperature: string;
  condition: string;
  icon: 'sunny' | 'cloudy' | 'rainy' | 'snowy' | 'windy';
  updatedAt: string;
}

export interface ClientSettings {
  selectedDigitalHumanId: string;
  /** 数字人播报语音包 id（Edge TTS，默认 zh-CN-XiaoxiaoNeural） */
  ttsVoice: string;
  showSubtitles: boolean;
  showDateWeather: boolean;
  digitalHumanVolume: number;
  mediaVolume: number;
}

export interface HotUpdateStatus {
  hasUpdate: boolean;
  targetVersion: string;
  progress: number;
  currentStep: string;
}
