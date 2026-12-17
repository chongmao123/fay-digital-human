import type { ResourceItem } from './digitalHuman';

export type ClientModule = 'dialogue' | 'resources' | 'agents';
export type DialogueMode = 'dialogue' | 'lecture';
export type DialogueState = 'idle' | 'greeting' | 'listening' | 'thinking' | 'replying';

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
