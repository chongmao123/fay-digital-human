export type ScopeOwner = 'system' | 'user';
export type EnableStatus = 'enabled' | 'disabled';

export interface TriggerWordItem {
  word: string;
  sensitivity: number;
}

export interface LectureModeConfig {
  enabled: boolean;
  content: string;
  triggerWords: TriggerWordItem[];
  closeWords: TriggerWordItem[];
}

export interface DigitalHumanConfig {
  id: string;
  ownerType: ScopeOwner;
  ownerUserId?: string;
  ownerUsername: string;
  previewUrl: string;
  name: string;
  description?: string;
  persona: string;
  avatarId: string;
  backgroundId: string;
  voiceId: string;
  speechRate: number;
  pitch: number;
  knowledgeBaseIds: string[];
  wakeWords: TriggerWordItem[];
  interruptWords: TriggerWordItem[];
  greetings: string[];
  waitingPhrases: string[];
  lectureMode: LectureModeConfig;
  status: EnableStatus;
  createdAt: string;
}

export interface AvatarAsset {
  id: string;
  ownerType: ScopeOwner;
  ownerUserId?: string;
  ownerUsername: string;
  previewUrl: string;
  name: string;
  description?: string;
  presetRole?: string;
  fileUrl: string;
  version: string;
  status: EnableStatus;
  createdAt: string;
}

export interface BackgroundAsset {
  id: string;
  ownerType: ScopeOwner;
  ownerUserId?: string;
  ownerUsername: string;
  previewUrl: string;
  name: string;
  description?: string;
  sceneType: 'model' | 'image';
  presetColor?: string;
  fileUrl: string;
  version: string;
  status: EnableStatus;
  createdAt: string;
}

export interface VoiceAsset {
  id: string;
  ownerType: ScopeOwner;
  ownerUserId?: string;
  ownerUsername: string;
  previewUrl: string;
  name: string;
  description?: string;
  gender?: 'male' | 'female';
  sourceType: 'upload' | 'record';
  audioText?: string;
  sampleText: string;
  previewAudioUrl?: string;
  status: EnableStatus;
  createdAt: string;
}

export interface KnowledgeBase {
  id: string;
  kbType: 'doc' | 'qa';
  ownerType: ScopeOwner;
  ownerUserId?: string;
  ownerUsername: string;
  previewUrl: string;
  name: string;
  description?: string;
  itemCount: number;
  status: EnableStatus;
  createdAt: string;
}

export interface KnowledgeDocFile {
  id: string;
  kbId: string;
  fileName: string;
  fileFormat: 'doc' | 'docx' | 'pdf' | 'txt' | 'markdown';
  fileSizeMb: number;
  createdAt: string;
}

export interface KnowledgeQaPair {
  id: string;
  kbId: string;
  question: string;
  answer: string;
  createdAt: string;
}

export type ResourceType = 'video' | 'doc' | 'model3d';

export interface ResourceItem {
  id: string;
  resourceType: ResourceType;
  ownerType: ScopeOwner;
  ownerUserId?: string;
  ownerUsername: string;
  previewUrl: string;
  name: string;
  keywords: string[];
  digitalHumanExplain: boolean;
  driveMode?: 'text' | 'audio';
  explainContent?: string;
  fileUrl: string;
  fileFormat: string;
  fileSizeMb: number;
  status: EnableStatus;
  createdAt: string;
}

export interface AgentItem {
  id: string;
  ownerType: ScopeOwner;
  ownerUserId?: string;
  ownerUsername: string;
  previewUrl: string;
  name: string;
  description?: string;
  persona: string;
  greeting: string;
  trainingFilesCount: number;
  status: EnableStatus;
  createdAt: string;
}

export interface ClientVersionItem {
  id: string;
  version: string;
  packageName: string;
  fileSizeMb: number;
  releaseNotes?: string;
  createdAt: string;
}
