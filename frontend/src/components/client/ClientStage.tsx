import { useEffect, useRef, useState } from 'react';
import {
  CameraOutlined, EnvironmentOutlined, FullscreenExitOutlined, FullscreenOutlined,
  MenuUnfoldOutlined, ReloadOutlined, SoundOutlined, StopOutlined,
} from '@ant-design/icons';
import { DialogueComposer, type ComposerProps } from './DialogueComposer';
import { Spin } from 'antd';
import { DigitalHumanStage3D, type StageStatus } from '@/components/DigitalHumanStage3D';
import type { StageFraming } from '@/components/stagePortrait';
import type { useDigitalHumanDialogue } from '@/hooks/useDigitalHumanDialogue';
import type { DigitalHumanConfig } from '@/types/digitalHuman';
import '@/styles/client-stage.css';

const FRAMES = { full: '全身', half: '半身', close: '近景' } as const;
const AUDIO_LABEL = { idle: '', loading: '准备语音', edge: 'Edge 语音', browser: '浏览器朗读', text: '仅显示文字' };

interface ClientStageProps {
  voice: ComposerProps['voice'];
  onSubtitles: (show: boolean) => void;
  human: DigitalHumanConfig;
  scene?: string;
  dialogue: ReturnType<typeof useDigitalHumanDialogue>;
  collapsed: boolean;
  presenting: boolean;
  onPresent: (value: boolean) => void;
  onExpand: () => void;
  showSubtitles: boolean;
  inDialogue: boolean;
}

export function ClientStage({
  human, scene, dialogue, voice, onSubtitles, collapsed, presenting, onPresent, onExpand, showSubtitles, inDialogue,
}: ClientStageProps) {
  const stage = useRef<HTMLElement>(null);
  const [framing, setFraming] = useState<StageFraming>('half');
  const [status, setStatus] = useState<StageStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const focused = collapsed || presenting;
  const { state, mode, speechStatus, isSpeaking, subtitleText, speechCue } = dialogue;
  const subtitle = focused && (showSubtitles || speechStatus === 'text') && subtitleText;
  const last = dialogue.messages.at(-1);
  const failed = last?.role === 'error' && state !== 'thinking';
  const unavailable = status === 'unavailable';
  const notice = focused && inDialogue && state === 'idle' && last?.role === 'system' ? last.content : '';
  const showStageNote = focused && inDialogue && !subtitle &&
    (failed || state === 'thinking' || speechStatus === 'loading' || !!notice);

  useEffect(() => {
    if (!presenting) return;
    const fullscreenChange = () => {
      if (document.fullscreenElement !== stage.current) onPresent(false);
    };
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement) onPresent(false);
    };
    document.addEventListener('fullscreenchange', fullscreenChange);
    document.addEventListener('keydown', keyDown);
    return () => {
      document.removeEventListener('fullscreenchange', fullscreenChange);
      document.removeEventListener('keydown', keyDown);
    };
  }, [presenting, onPresent]);

  function togglePresentation() {
    if (presenting) {
      if (document.fullscreenElement === stage.current) void document.exitFullscreen().catch(() => onPresent(false));
      onPresent(false);
    } else {
      onPresent(true);
      // 受限浏览器仍可用铺满当前窗口的展示模式。
      if (document.fullscreenEnabled) void stage.current?.requestFullscreen().catch(() => undefined);
    }
  }

  return (
    <section className="amber-scene" aria-label="数字人舞台" ref={stage} data-status={status}
      data-interactive={focused && inDialogue} data-presenting={presenting} data-framing={framing}>
      <div className="amber-stage">
        <DigitalHumanStage3D key={attempt}
          animationState={mode === 'lecture' || (!inDialogue && isSpeaking) ? 'explaining' : state}
          isSpeaking={isSpeaking} speechCue={speechCue}
          avatarRole={human.name} sceneName={scene} framing={framing}
          interactiveOrbit={false} onStageStatus={setStatus}
        />
      </div>

      {status === 'loading' && (
        <div className="amber-model-load" role="status"><Spin />正在加载形象与动作…</div>
      )}
      <div className="amber-persona">
        <strong>{human.name}</strong>
        <span><EnvironmentOutlined />{scene || '默认展厅'}</span>
        {speechStatus !== 'idle' && <small role="status">{AUDIO_LABEL[speechStatus]}</small>}
      </div>

      {collapsed && !presenting && (
        <button type="button" className="amber-expand" onClick={onExpand}>
          <MenuUnfoldOutlined aria-hidden="true" />展开菜单
        </button>
      )}
      {presenting && (
        <button type="button" className="amber-expand" onClick={togglePresentation}>
          <FullscreenExitOutlined aria-hidden="true" />退出全屏
        </button>
      )}

      {!subtitle && !showStageNote && (status === 'fallback' || unavailable) && (
        <div className="amber-model-warning" role="status">
          {unavailable ? '3D 显示不可用，已切换为静态形象' : '写实形象未能加载，已启用备用角色'}
          <button type="button" onClick={() => { setStatus('loading'); setAttempt((n) => n + 1); }}>
            <ReloadOutlined aria-hidden="true" />重试
          </button>
        </div>
      )}

      {subtitle && <div className="amber-subtitle" role="status">{subtitle}</div>}
      {showStageNote && (
        <div className="amber-stage-note" role="status">
          {state === 'thinking' && (last?.role === 'user' ? `正在思考「${last.content}」…` : '正在思考…')}
          {speechStatus === 'loading' && '正在准备语音…'}
          {failed && <>{last.content} {last.retryQuestion && (
            <button type="button" onClick={() => { voice.cancel(); void dialogue.handleUserInput(last.retryQuestion!, 'retry'); }}>重试</button>
          )}</>}
          {notice}
        </div>
      )}
      <div className="amber-stage-tools">
        {status !== 'loading' && !unavailable && (
          <div className="amber-lenses" role="group" aria-label="镜头景别">
            <CameraOutlined aria-hidden="true" />
            {(Object.keys(FRAMES) as StageFraming[]).map((frame) => (
              <button key={frame} type="button" aria-pressed={framing === frame}
                onClick={() => setFraming(frame)}>{FRAMES[frame]}</button>
            ))}
          </div>
        )}
        {!presenting && (
          <button className="amber-present" type="button" aria-label="全屏展示" title="全屏展示"
            onClick={togglePresentation}><FullscreenOutlined aria-hidden="true" /></button>
        )}
        {focused && inDialogue && (
          <>
          <DialogueComposer dialogue={dialogue} voice={voice} humanName={human.name} />
          <div className="amber-stage-play">
            <button type="button" aria-pressed={showSubtitles || speechStatus === 'text'} disabled={speechStatus === 'text'}
              title={speechStatus === 'text' ? '语音不可用，保留文字回答' : showSubtitles ? '关闭字幕' : '开启字幕'}
              onClick={() => onSubtitles(!showSubtitles)}>字幕</button>
            {state === 'idle' && <button type="button" onClick={() => { voice.cancel(); dialogue.wakeUp(); }}><SoundOutlined aria-hidden="true" />唤醒对话</button>}
            {state === 'listening' && human.lectureMode.enabled && (
              <button type="button" onClick={() => { voice.cancel(); dialogue.startLectureMode(); }}><SoundOutlined aria-hidden="true" />开始讲解</button>
            )}
            {state !== 'idle' && (state !== 'listening' || speechStatus !== 'idle') && (
              <button type="button" onClick={() => { voice.cancel(); dialogue.interrupt(); }}><StopOutlined aria-hidden="true" />{mode === 'lecture' ? '结束讲解' : '打断'}</button>
            )}
          </div>
          </>
        )}
      </div>
    </section>
  );
}
