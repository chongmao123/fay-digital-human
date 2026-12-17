export interface AdminOverviewStats {
  activeUserCount: number;
  activeDigitalHumanCount: number;
  docKnowledgeBaseCount: number;
  qaKnowledgeBaseCount: number;
  videoResourceCount: number;
  docResourceCount: number;
  model3dResourceCount: number;
  totalInteractions: number;
  todayNewInteractions: number;
}

export interface UsageTrendPoint {
  date: string;
  interactions: number;
}

export interface ModelRuntimeItem {
  id: string;
  name: string;
  category: 'ASR' | 'LLM' | 'TTS';
  callCount: number;
  successRate: number;
  tokenCount: number;
  status: 'normal' | 'abnormal';
}

export interface StorageBreakdownItem {
  category: '形象文件' | '背景文件' | '知识库文件' | '资源文件' | '其他';
  usedGb: number;
}

export interface StorageUsageStats {
  totalGb: number;
  usedGb: number;
  freeGb: number;
  breakdown: StorageBreakdownItem[];
}

export interface UserWorkbenchStats {
  myDigitalHumanCount: number;
  myAvatarCount: number;
  myBackgroundCount: number;
  myVoiceCount: number;
  myKnowledgeBaseCount: number;
  myResourceCount: number;
  totalInteractions: number;
  todayNewInteractions: number;
}
