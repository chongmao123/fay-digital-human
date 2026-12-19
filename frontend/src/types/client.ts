import type { ResourceItem } from './digitalHuman';

export type ClientModule = 'dialogue' | 'resources' | 'agents';
export type DialogueMode = 'dialogue' | 'lecture';
export type DialogueState = 'idle' | 'greeting' | 'listening' | 'thinking' | 'replying';

/** 当前正在播报的语音分段，用于前端口型节拍调度。 */
export interface SpeechCue {
  text: string;
  /** performance.now() 计时基准 */
  startedAt: number;
  /** 语速倍率 */
  rate: number;
  /** 每段递增，避免重复文本复用旧调度 */
  seq: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'error';
  content: string;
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
