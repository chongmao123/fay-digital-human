import { useEffect, useRef } from 'react';
import { AudioOutlined, SendOutlined, StopOutlined } from '@ant-design/icons';
import { Input } from 'antd';
import type { useVoiceInput } from '@/hooks/useVoiceInput';
import type { useDigitalHumanDialogue } from '@/hooks/useDigitalHumanDialogue';

// 识别器启动后才读取音量，采样仅用于绘制波形，不保存音频。
function VoiceMeter() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    let audio: AudioContext | undefined;
    let frame = 0;
    const release = () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      if (audio && audio.state !== 'closed') void audio.close();
    };
    void navigator.mediaDevices.getUserMedia({ audio: true }).then((input) => {
      stream = input;
      const pen = canvas.current?.getContext('2d');
      if (stopped || !pen) return release();
      audio = new AudioContext();
      const analyser = audio.createAnalyser();
      analyser.fftSize = 512;
      audio.createMediaStreamSource(input).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      const levels = new Array<number>(20).fill(0);
      let last = 0;
      function draw(now: number) {
        if (stopped || !pen) return;
        frame = requestAnimationFrame(draw);
        if (now - last < 45) return;
        last = now;
        analyser.getByteTimeDomainData(samples);
        const peak = samples.reduce((max, n) => Math.max(max, Math.abs(n - 128)), 0);
        levels.shift();
        levels.push(Math.min(19, 2 + peak * .45));
        pen.clearRect(0, 0, 160, 40);
        pen.fillStyle = '#445ee9';
        levels.forEach((h, i) => pen.fillRect(i * 8, 20 - h, 5, h * 2));
      }
      draw(0);
    }).catch(release);
    return release;
  }, []);
  return <canvas ref={canvas} width={160} height={40} aria-hidden="true" />;
}

export interface ComposerProps {
  dialogue: ReturnType<typeof useDigitalHumanDialogue>;
  voice: ReturnType<typeof useVoiceInput>;
  humanName: string;
}

export function DialogueComposer({ dialogue, voice, humanName }: ComposerProps) {
  const { draft, setDraft, state, mode, handleUserInput } = dialogue;
  function submit() {
    if (!draft.trim()) return;
    voice.cancel();
    void handleUserInput(draft, 'draft');
  }
  const placeholder = state === 'idle' ? '输入唤醒词或语音指令' :
    mode === 'lecture' ? '输入结束讲解指令' : '向' + humanName.split('·').at(-1) + '提问…';
  return (
    <div className="amber-compose-wrap">
      {voice.feedback && (
        <div className="amber-recognition" role="status">
          {voice.listening && <VoiceMeter />}
          <span>{voice.transcript || voice.feedback}</span>
        </div>
      )}
      <div className="amber-composer">
        <button type="button" className="amber-mic" aria-label={voice.recording ? '取消语音输入' : '语音输入'}
          aria-pressed={voice.recording} onClick={voice.toggle} title={voice.recording ? '取消录音' : '点击说话，识别后自动发送'}>
          {voice.recording ? <StopOutlined /> : <AudioOutlined />}
        </button>
        <Input aria-label="输入消息" autoComplete="off" value={draft}
          onChange={(e) => {
            if (voice.feedback) voice.cancel();
            setDraft(e.target.value);
          }}
          onPressEnter={(e) => {
            if (!e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) submit();
          }}
          placeholder={voice.recording ? '再次点击麦克风取消' : placeholder} />
        <button type="button" className="amber-send" aria-label="发送" title="发送" onClick={submit} disabled={!draft.trim()}>
          <SendOutlined />
        </button>
      </div>
    </div>
  );
}
