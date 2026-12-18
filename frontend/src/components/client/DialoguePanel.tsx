import React, { useEffect, useRef, useState } from 'react';
import { AudioOutlined, SendOutlined, SoundOutlined, StopOutlined } from '@ant-design/icons';
import { Alert, Button, Input, Space, Tag, Typography } from 'antd';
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

const STATE_LABEL: Record<DialogueState, { text: string; color: string }> = {
  idle: { text: '待机中', color: 'default' },
  greeting: { text: '打招呼', color: 'cyan' },
  listening: { text: '聆听中', color: 'green' },
  thinking: { text: '思考中', color: 'processing' },
  replying: { text: '回复讲解中', color: 'blue' },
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 10 }}>
      {/* 状态条与操作提示（4.6.1 & 4.6.2） */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <Space>
          <Tag color={mode === 'lecture' ? 'purple' : STATE_LABEL[state].color}>
            {mode === 'lecture' ? '讲解模式循环中' : STATE_LABEL[state].text}
          </Tag>
          {state === 'listening' && mode === 'dialogue' && (
            <Typography.Text style={{ color: '#86efac', fontSize: 12 }}>
              剩余聆听 {listeningLeftSec}s
            </Typography.Text>
          )}
        </Space>

        <Space size="small">
          {state === 'idle' && (
            <Button size="small" type="primary" onClick={onWake}>
              唤醒对话
            </Button>
          )}
          {digitalHuman.lectureMode.enabled && mode === 'dialogue' && state === 'listening' && (
            <Button size="small" icon={<SoundOutlined />} onClick={onStartLecture}>
              进入讲解模式
            </Button>
          )}
          {(state !== 'idle' || mode === 'lecture') && (
            <Button size="small" danger icon={<StopOutlined />} onClick={onInterrupt}>
              {mode === 'lecture' ? `结束讲解 (${lectureClose})` : `打断 (${interruptHint})`}
            </Button>
          )}
        </Space>
      </div>

      {/* 动态操作提示 */}
      <Alert
        type="info"
        showIcon={false}
        style={{
          background: 'rgba(30, 41, 59, 0.75)',
          border: '1px solid rgba(56, 189, 248, 0.25)',
          color: '#e2e8f0',
          padding: '6px 12px',
          fontSize: 12,
        }}
        message={
          mode === 'lecture'
            ? `讲解模式进行中：说『${lectureClose}』结束讲解，返回聆听状态`
            : state === 'idle'
              ? `待机提示：说『${wakeHint}』唤醒数字人`
              : state === 'listening'
                ? `请说出您的问题，我会尽力为您解答 ｜ 说『${interruptHint}』返回待机${
                    digitalHuman.lectureMode.enabled ? ` ｜ 说『${lectureTrigger}』进入讲解模式` : ''
                  }`
                : state === 'thinking'
                  ? `${waitHint}（说『${interruptHint}』打断思考）`
                  : `数字人正在播报回复（说『${interruptHint}』可随时打断）`
        }
      />

      {/* 聊天消息记录（4.4 第7条(4)(5)：最多保留100条，“当前对话已结束”） */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px 4px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          minHeight: 220,
          maxHeight: 360,
        }}
      >
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', color: '#94a3b8', padding: '48px 12px', fontSize: 13 }}>
            点击“唤醒对话”或输入唤醒词『{wakeHint}』开启与 {digitalHuman.name} 的交互
          </div>
        )}
        {messages.map((msg) => {
          if (msg.role === 'system') {
            return (
              <div key={msg.id} style={{ textAlign: 'center', fontSize: 12, color: '#94a3b8' }}>
                —— {msg.content} ——
              </div>
            );
          }
          if (msg.role === 'error') {
            return (
              <Alert
                key={msg.id}
                type="error"
                showIcon
                message={msg.content}
                style={{ fontSize: 12 }}
              />
            );
          }
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              style={{
                alignSelf: isUser ? 'flex-end' : 'flex-start',
                maxWidth: '88%',
                padding: '9px 13px',
                borderRadius: 12,
                background: isUser ? '#2563eb' : 'rgba(30, 41, 59, 0.9)',
                color: '#f8fafc',
                fontSize: 13,
                lineHeight: 1.55,
              }}
            >
              <div>{msg.content}</div>
              {msg.matchedResources && msg.matchedResources.length > 0 && (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: '1px solid rgba(148, 163, 184, 0.25)',
                  }}
                >
                  <div style={{ fontSize: 11, color: '#7dd3fc', marginBottom: 6 }}>
                    {msg.matchedResources.length === 1
                      ? '为您找到以下资源，请说【打开文件】前往查看'
                      : '为您找到以下资源，请说【打开第几个文件】或【打开“文件名称”】前往查看'}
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

      {/* 输入与语音模拟区 */}
      <Space.Compact style={{ width: '100%' }}>
        <Button
          icon={<AudioOutlined />}
          type={isRecordingVoice ? 'primary' : 'default'}
          danger={isRecordingVoice}
          onClick={toggleVoiceRecognize}
          title="浏览器语音识别（不支持时填充唤醒词）"
        />
        <Input
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onPressEnter={handleSubmit}
          placeholder={`输入提问、唤醒词(${wakeHint})或语音指令(如: 打开资源展示)`}
        />
        <Button type="primary" icon={<SendOutlined />} onClick={handleSubmit}>
          发送
        </Button>
      </Space.Compact>
    </div>
  );
};
