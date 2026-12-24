import React, { useEffect, useRef, useState } from 'react';
import { AudioOutlined, SendOutlined, SoundOutlined, StopOutlined } from '@ant-design/icons';
import { Alert, Button, Input, Space } from 'antd';
import type { ChatMessage, DialogueMode, DialogueState } from '@/types/client';
import type { DigitalHumanConfig, ResourceItem } from '@/types/digitalHuman';

interface DialoguePanelProps {
  digitalHuman: DigitalHumanConfig;
  mode: DialogueMode;
  state: DialogueState;
  messages: ChatMessage[];
  listeningLeftSec: number;
  onSend: (text: string) => void;
  onWake: () => void;
  onInterrupt: () => void;
  onStartLecture: () => void;
  onOpenResource: (resource: ResourceItem) => void;
}

const STATE_LABEL: Record<DialogueState, string> = {
  idle: '待机中',
  greeting: '打招呼',
  listening: '聆听中',
  thinking: '思考中',
  replying: '回复中',
};

export const DialoguePanel: React.FC<DialoguePanelProps> = ({
  digitalHuman,
  mode,
  state,
  messages,
  listeningLeftSec,
  onSend,
  onWake,
  onInterrupt,
  onStartLecture,
  onOpenResource,
}) => {
  const [inputText, setInputText] = useState('');
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const wakeHint = digitalHuman.wakeWords[0]?.word || '你好小珀';
  const interruptHint = digitalHuman.interruptWords[0]?.word || '停止回复';
  const waitHint = digitalHuman.waitingPhrases[0] || '请稍等，我想一下…';
  const lectureTrigger = digitalHuman.lectureMode.triggerWords[0]?.word || '开始讲解';
  const lectureClose = digitalHuman.lectureMode.closeWords[0]?.word || '结束讲解';

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = () => {
    if (!inputText.trim()) return;
    onSend(inputText);
    setInputText('');
  };

  // Web Speech API 浏览器语音识别接入（若浏览器不支持则提示使用文字/模拟语音输入）
  const toggleVoiceRecognize = () => {
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRec) {
      setInputText(wakeHint);
      return;
    }

    if (isRecordingVoice) {
      setIsRecordingVoice(false);
      return;
    }

    const recognition = new (SpeechRec as new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
    })();

    recognition.lang = 'zh-CN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    setIsRecordingVoice(true);

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) onSend(transcript);
    };
    recognition.onerror = () => setIsRecordingVoice(false);
    recognition.onend = () => setIsRecordingVoice(false);
    recognition.start();
  };

  const showWelcome = !messages.length && state === 'idle' && mode === 'dialogue';
  const wakeButton = (
    <button className="amber-wake" type="button" onClick={onWake}>
      <SoundOutlined aria-hidden="true" />唤醒对话
    </button>
  );

  return (
    <div className="amber-dialogue" data-state={state}>
      {!showWelcome && (
        <div className="amber-controls">
          <span className="amber-status">
            <span className="amber-signal" aria-hidden="true"><i /><i /><i /></span>
            <span role="status">{mode === 'lecture' ? '讲解中' : STATE_LABEL[state]}</span>
            {state === 'listening' && mode === 'dialogue' && <small>{listeningLeftSec} s</small>}
          </span>
          <div>
            {state === 'idle' && wakeButton}
            {digitalHuman.lectureMode.enabled && mode === 'dialogue' && state === 'listening' && (
              <button type="button" onClick={onStartLecture}>
                <SoundOutlined aria-hidden="true" />开始讲解
              </button>
            )}
            {(state !== 'idle' || mode === 'lecture') && (
              <button type="button" onClick={onInterrupt}>
                <StopOutlined aria-hidden="true" />{mode === 'lecture' ? '结束讲解' : '打断'}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="amber-feed" role="log" aria-label="对话记录">
        {showWelcome && (
          <div className="amber-welcome">
            <div className="amber-orb" aria-hidden="true">
              <span><i /><i /><i /><i /><i /><i /><i /></span>
            </div>
            <h2>开启数字人对话</h2>
            <p>点击麦克风说出<strong>“{wakeHint}”</strong><br />或直接输入唤醒词</p>
            {wakeButton}
          </div>
        )}
        {messages.map((msg) => {
          if (msg.role === 'system') {
            return (
              <div key={msg.id} className="amber-system-note">
                {msg.content}
              </div>
            );
          }
          if (msg.role === 'error') {
            return (
              <Alert
                key={msg.id}
                type="error"
                showIcon
                title={msg.content}
                style={{ fontSize: 12 }}
              />
            );
          }
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={isUser ? 'amber-bubble amber-user' : 'amber-bubble'}
            >
              <div>{msg.content}</div>
              {msg.matchedResources && msg.matchedResources.length > 0 && (
                <div className="amber-matches">
                  <div>
                    {msg.matchedResources.length === 1
                      ? '说“打开文件”或点击下方资源查看'
                      : '说“打开第一个文件”或点击下方资源查看'}
                  </div>
                  <Space wrap size={[6, 6]}>
                    {msg.matchedResources.map((res, idx) => (
                      <Button
                        key={res.id}
                        size="small"
                        type="primary"
                        ghost
                        onClick={() => onOpenResource(res)}
                      >
                        {idx + 1}. {res.name}
                      </Button>
                    ))}
                  </Space>
                </div>
              )}
            </div>
          );
        })}
        <div ref={listEndRef} />
      </div>

      {!showWelcome && (
        <p className="amber-prompt">
          {mode === 'lecture'
            ? `说“${lectureClose}”返回对话`
            : state === 'idle'
              ? `输入或说出“${wakeHint}”唤醒数字人`
              : state === 'listening'
                ? `说“${interruptHint}”返回待机${digitalHuman.lectureMode.enabled ? `，说“${lectureTrigger}”进入讲解` : ''}`
                : `${state === 'thinking' ? waitHint : '正在播报'} · 说“${interruptHint}”打断`}
        </p>
      )}

      <div className="amber-composer">
        <button
          className="amber-mic"
          type="button"
          aria-label={isRecordingVoice ? '结束语音输入' : '语音输入'}
          aria-pressed={isRecordingVoice}
          onClick={toggleVoiceRecognize}
          title="浏览器语音识别（不支持时填充唤醒词）"
        >
          <AudioOutlined />
        </button>
        <Input
          value={inputText}
          aria-label="输入消息"
          onChange={(e) => setInputText(e.target.value)}
          onPressEnter={handleSubmit}
          placeholder={isRecordingVoice ? '正在识别语音…' : state === 'idle' ? '输入唤醒词或语音指令' : '输入问题或语音指令'}
        />
        <button type="button" className="amber-send" aria-label="发送" title="发送" onClick={handleSubmit}>
          <SendOutlined />
        </button>
      </div>
    </div>
  );
};
