import { useEffect, useRef } from 'react';
import Markdown from 'react-markdown';
import {
  ClearOutlined, CopyOutlined, MessageOutlined, RedoOutlined, SoundOutlined, StopOutlined, UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Popconfirm, Space, message } from 'antd';
import { USE_MOCK } from '@/api/http';
import { mockQaPairs } from '@/api/mockData';
import type { DigitalHumanConfig, ResourceItem } from '@/types/digitalHuman';
import { DialogueComposer, type ComposerProps } from './DialogueComposer';
import { TeacherCard } from './TeacherCard';
import amberMark from '@/assets/amber-mark.svg';

interface DialoguePanelProps extends Omit<ComposerProps, 'humanName'> {
  digitalHuman: DigitalHumanConfig;
  onOpenResource: (resource: ResourceItem) => void;
}

function suggestedQuestions(human: DigitalHumanConfig) {
  const role = human.name + human.description;
  if (/文旅|导游|清照/.test(role)) return ['初读宋词，可以从哪些作品入手？', '如何参观智慧展厅？'];
  if (/软件|课程答疑/.test(role)) return ['什么是前后端分离？', '介绍一下数字人的技术架构'];
  const linked = USE_MOCK ? mockQaPairs.filter((q) => human.knowledgeBaseIds.includes(q.kbId)) : [];
  if (/教育|讲师|教学/.test(role)) {
    return [USE_MOCK ? '介绍一下林知远老师' : '学院有哪些教授？', linked[0]?.question ?? '如何唤醒数字人进行对话？'];
  }
  return linked.length ? linked.slice(0, 2).map((q) => q.question) : ['请介绍一下你自己', '你能帮我做什么？'];
}

const STATE_LABEL = { idle: '待机中', greeting: '打招呼', listening: '聆听中', thinking: '思考中', replying: '回复中' };

export function DialoguePanel({ digitalHuman, dialogue, voice, onOpenResource }: DialoguePanelProps) {
  const { mode, state, messages, listeningLeftSec, handleUserInput, wakeUp, interrupt, startLectureMode, replay } = dialogue;
  const [notify, notifications] = message.useMessage();
  const feed = useRef<HTMLDivElement>(null);
  const wakeHint = digitalHuman.wakeWords[0]?.word || '你好小珀';
  const waitHint = digitalHuman.waitingPhrases[0] || '请稍等，我想一下…';
  const lectureClose = digitalHuman.lectureMode.closeWords[0]?.word || '结束讲解';
  const showWelcome = !messages.length && state === 'idle';
  const suggestions = state === 'listening' && !messages.some((m) => m.role === 'user') ? suggestedQuestions(digitalHuman) : [];

  useEffect(() => {
    const node = feed.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, state]);

  const runAction = (action: () => void) => {
    voice.cancel();
    action();
  };

  const copyAnswer = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      notify.success('回答已复制');
    } catch {
      notify.info('无法访问剪贴板，请选中回答后手动复制。');
    }
  };

  const wakeButton = (
    <button className="amber-wake" type="button" onClick={() => runAction(wakeUp)}>
      <SoundOutlined aria-hidden="true" />唤醒对话
    </button>
  );

  return (
    <div className="amber-dialogue" data-state={state}>
      {notifications}
      {!showWelcome && (
        <div className="amber-controls">
          <span className="amber-status">
            <span className="amber-signal" aria-hidden="true"><i /><i /><i /></span>
            <span role="status">{mode === 'lecture' ? '讲解中' : STATE_LABEL[state]}</span>
            {state === 'listening' && <small>{listeningLeftSec} s</small>}
          </span>
          <div>
            {state === 'idle' && wakeButton}
            {digitalHuman.lectureMode.enabled && state === 'listening' && (
              <button type="button" onClick={() => runAction(startLectureMode)}>
                <SoundOutlined aria-hidden="true" />开始讲解
              </button>
            )}
            {state !== 'idle' && (
              <button type="button" onClick={() => runAction(interrupt)}>
                <StopOutlined aria-hidden="true" />{mode === 'lecture' ? '结束讲解' : '打断'}
              </button>
            )}
            <Popconfirm title="清空本次对话？" description="会同时清除聊天记录和上下文。" okText="确认清空"
              cancelText="取消" onConfirm={() => runAction(dialogue.clearChat)}>
              <button type="button" aria-label="清空对话" title="清空对话"><ClearOutlined /></button>
            </Popconfirm>
          </div>
        </div>
      )}
      <div ref={feed} className="amber-feed" role="log" aria-label="对话记录">
        {showWelcome && (
          <div className="amber-welcome">
            <div className="amber-orb" aria-hidden="true">
              <span><i /><i /><i /><i /><i /><i /><i /></span>
            </div>
            <h2>你好，我是{digitalHuman.name.split('·').at(-1)}</h2>
            <p>点击麦克风说出<strong>“{wakeHint}”</strong><br />或直接输入唤醒词</p>
            {wakeButton}
          </div>
        )}
        {messages.map((msg) => {
          if (msg.role === 'system') return <div key={msg.id} className="amber-system-note">{msg.content}</div>;
          if (msg.role === 'error') {
            return (
              <Alert key={msg.id} type="error" showIcon title={msg.content} action={msg === messages.at(-1) && msg.retryQuestion && (
                <Button size="small" icon={<RedoOutlined />} disabled={state === 'thinking' || mode === 'lecture'}
                  onClick={() => runAction(() => handleUserInput(msg.retryQuestion!, 'retry'))}>重试</Button>
              )} />
            );
          }
          const isUser = msg.role === 'user';
          return (
            <div key={msg.id} className="amber-entry" data-role={msg.role}>
              <div className="amber-byline">
                {isUser ? <UserOutlined /> : <img src={amberMark} alt="" />}
                <b>{isUser ? '我' : digitalHuman.name.split('·').at(-1)}</b>
                <time>{msg.timestamp.slice(0, 5)}</time>
              </div>
              <div className={isUser ? 'amber-bubble amber-user' : 'amber-bubble'}>
                {isUser ? msg.content : (
                  <div className="amber-prose">
                    <Markdown skipHtml disallowedElements={['img']} components={{
                      a: ({ href, children }) => href && /^https?:\/\//i.test(href)
                        ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
                    }}>{msg.content}</Markdown>
                  </div>
                )}
                {msg.teacherName && <TeacherCard name={msg.teacherName} onFollowUp={(text) => {
                  voice.cancel();
                  dialogue.setDraft(text);
                  document.querySelector<HTMLInputElement>('.amber-dialogue .amber-composer input')?.focus();
                }} />}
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
                          onClick={() => runAction(() => onOpenResource(res))}
                        >
                          {idx + 1}. {res.name}
                        </Button>
                      ))}
                    </Space>
                  </div>
                )}
                {msg.answerSource && (
                  <div className="amber-answer-tools">
                    <span>{USE_MOCK && '演示 · '}{msg.answerSource === 'knowledge_base' ? '知识库回答' : '平台回答'}</span>
                    <button type="button" aria-label="复制回答" title="复制回答" onClick={() => copyAnswer(msg.content)}>
                      <CopyOutlined aria-hidden="true" />
                    </button>
                    <button type="button" aria-label="重新朗读" title="重新朗读"
                      disabled={mode === 'lecture' || state === 'thinking'}
                      onClick={() => runAction(() => replay(msg))}>
                      <SoundOutlined aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {state === 'thinking' && <div className="amber-thinking"><span aria-hidden="true"><i /><i /><i /></span>{waitHint}</div>}
        {suggestions.length > 0 && (
          <div className="amber-suggestions" role="group" aria-label="试试这些问题">
            {suggestions.map((question) => (
              <button key={question} type="button" onClick={() => runAction(() => handleUserInput(question))}>
                <MessageOutlined aria-hidden="true" />{question}
              </button>
            ))}
          </div>
        )}
      </div>
      {!showWelcome && !voice.feedback && (
        <p className="amber-prompt">
          {mode === 'lecture' ? `说“${lectureClose}”返回对话` : state === 'idle' ? `说“${wakeHint}”继续对话`
            : state === 'listening' ? '点击麦克风说话，或按回车发送' : '发送新问题即可打断当前回复'}
        </p>
      )}
      <DialogueComposer dialogue={dialogue} voice={voice} humanName={digitalHuman.name} />
    </div>
  );
}
