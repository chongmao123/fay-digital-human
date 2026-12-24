/** 客户端可选语音包（微软 Edge 在线神经语音，免费、无需 API Key）。 */
export interface TtsVoiceOption {
  id: string;
  name: string;
  gender: 'female' | 'male';
  style: string;
  description: string;
}

export const DEFAULT_TTS_VOICE = 'zh-CN-XiaoxiaoNeural';

export const TTS_VOICE_OPTIONS: TtsVoiceOption[] = [
  { id: 'zh-CN-XiaoxiaoNeural', name: '晓晓', gender: 'female', style: '温暖自然', description: '默认女声，适合讲师与日常对话' },
  { id: 'zh-CN-XiaoyiNeural', name: '晓伊', gender: 'female', style: '活泼亲和', description: '年轻女声，语气更轻快' },
  { id: 'zh-CN-YunxiNeural', name: '云希', gender: 'male', style: '阳光年轻', description: '年轻男声，适合互动讲解' },
  { id: 'zh-CN-YunyangNeural', name: '云扬', gender: 'male', style: '专业新闻', description: '沉稳男声，适合正式播报' },
  { id: 'zh-CN-YunjianNeural', name: '云健', gender: 'male', style: '沉稳有力', description: '低沉男声，适合旁白' },
  { id: 'zh-CN-YunxiaNeural', name: '云夏', gender: 'male', style: '清亮卡通', description: '偏少年感的男声' },
  { id: 'zh-CN-liaoning-XiaobeiNeural', name: '晓北', gender: 'female', style: '东北方言', description: '带东北口音的幽默女声' },
  { id: 'zh-CN-shaanxi-XiaoniNeural', name: '晓妮', gender: 'female', style: '陕西方言', description: '带陕西口音的明亮女声' },
];
