import { useEffect, useState } from 'react';
import { Button } from 'antd';
import { CustomerServiceOutlined, StopOutlined } from '@ant-design/icons';
import { USE_MOCK } from '@/api/http';
import { useSpeechPlayback } from '@/hooks/useSpeechPlayback';
import type { DigitalHumanConfig } from '@/types/digitalHuman';
import type { ClientSettings } from '@/types/client';
import { DEFAULT_TTS_VOICE, TTS_VOICE_OPTIONS } from '@/utils/voiceOptions';

interface Props {
  settings: ClientSettings;
  human?: DigitalHumanConfig;
  onPreview?: () => void;
}

export function VoicePreview({ settings, human, onPreview }: Props) {
  const voice = settings.ttsVoice || DEFAULT_TTS_VOICE;
  const label = TTS_VOICE_OPTIONS.find((item) => item.id === voice)?.name;
  const { speakText, stopSpeech, speechStatus } = useSpeechPlayback({
    voice, volume: settings.digitalHumanVolume / 100, rate: human?.speechRate ?? 1, pitch: human?.pitch ?? 1,
  });
  const [feedback, setFeedback] = useState('');
  useEffect(() => {
    stopSpeech();
    setFeedback('');
  }, [voice, human?.id, settings.digitalHumanVolume, stopSpeech]);
  useEffect(() => {
    if (speechStatus === 'browser') setFeedback('使用本机浏览器朗读');
    if (speechStatus === 'edge') setFeedback(`Edge 语音 · ${label ?? voice}`);
    if (speechStatus === 'text') {
      setFeedback('当前无法播放语音，请检查语音服务。');
      stopSpeech();
    }
  }, [speechStatus, voice, label, stopSpeech]);
  const playing = speechStatus !== 'idle';
  const preview = () => {
    if (playing) {
      stopSpeech();
      return;
    }
    onPreview?.();
    void speakText('你好，很高兴与你相遇，欢迎来到琥珀数字人课堂。');
  };
  const hint = USE_MOCK ? '演示模式使用浏览器音色，连接 Fay 后可试听所选语音。' : '优先使用 Edge 语音，服务不可用时尝试浏览器朗读。';
  return (
    <div className="amber-preview">
      <Button icon={playing ? <StopOutlined /> : <CustomerServiceOutlined />} onClick={preview}
        disabled={!settings.digitalHumanVolume}>{playing ? '停止试听' : '试听'}</Button>
      <span role="status">{!settings.digitalHumanVolume ? '请先调高数字人音量' :
        speechStatus === 'loading' ? '正在准备语音…' : feedback || hint}</span>
    </div>
  );
}
