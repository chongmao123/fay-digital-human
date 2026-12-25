import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { CHAT_TIMEOUT_MS, clientRuntimeApi } from '@/api/clientRuntime';
import type { ChatMessage, DialogueMode, DialogueState } from '@/types/client';
import type { DigitalHumanConfig, ResourceItem } from '@/types/digitalHuman';
import { ApiRequestError } from '@/utils/errorMessages';
import { parseVoiceCommand, type ParsedVoiceCommand } from '@/utils/voiceCommands';
import { useSpeechPlayback } from './useSpeechPlayback';
import { spokenText } from '@/utils/spokenText';

type History = Array<{ role: 'user' | 'assistant'; content: string }>;

export interface DialogueSnapshot {
  humanId: string;
  messages: ChatMessage[];
  draft: string;
  history: History;
  resources: ResourceItem[];
  idleSince: number;
}

interface UseDigitalHumanDialogueOptions {
  digitalHuman: DigitalHumanConfig | null;
  volume: number;
  ttsVoice?: string;
  disabled?: boolean;
  memory?: RefObject<DialogueSnapshot | null>;
  onVoiceCommand?: (cmd: ParsedVoiceCommand, recentResources: ResourceItem[]) => void;
}

const LISTENING_TIMEOUT_SEC = 30;
const IDLE_END_SESSION_MS = 3 * 60 * 1000;
const MAX_MESSAGES = 100;

export function useDigitalHumanDialogue({
  digitalHuman,
  volume,
  ttsVoice = 'zh-CN-XiaoxiaoNeural',
  disabled = false,
  memory,
  onVoiceCommand,
}: UseDigitalHumanDialogueOptions) {
  const [state, setState] = useState<DialogueState>('idle');
  const [mode, setMode] = useState<DialogueMode>('dialogue');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [listeningLeftSec, setListeningLeftSec] = useState(LISTENING_TIMEOUT_SEC);
  const [draft, setDraft] = useState('');
  const context = useRef<History>([]);
  const idleSince = useRef(0);
  const resources = useRef<ResourceItem[]>([]);
  const turn = useRef<AbortController | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const playback = useSpeechPlayback({
    voice: ttsVoice,
    volume: Math.max(0, Math.min(1, volume / 100)),
    rate: digitalHuman?.speechRate ?? 1,
    pitch: digitalHuman?.pitch ?? 1,
  });
  const { speakText, stopSpeech } = playback;

  const appendMessage = useCallback((msg: Omit<ChatMessage, 'id' | 'timestamp'>) => {
    const entry: ChatMessage = {
      ...msg,
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    };
    setMessages((prev) => [...prev, entry].slice(-MAX_MESSAGES));
  }, []);

  // 每次状态切换都撤销上一轮的请求、计时和播报。旧回调只认自己捕获的 signal。
  const cancelTurn = useCallback(() => {
    turn.current?.abort();
    turn.current = null;
    window.clearTimeout(timer.current);
    stopSpeech();
  }, [stopSpeech]);

  const beginTurn = useCallback((next: DialogueState, nextMode: DialogueMode = 'dialogue') => {
    cancelTurn();
    const controller = new AbortController();
    turn.current = controller;
    idleSince.current = next === 'idle' ? Date.now() : 0;
    setMode(nextMode);
    setState(next);
    return controller.signal;
  }, [cancelTurn]);

  const endContext = useCallback(() => {
    resources.current = [];
    if (context.current.length) {
      context.current = [];
      appendMessage({ role: 'system', content: '当前对话已结束' });
    }
  }, [appendMessage]);

  const enterIdle = useCallback((since = Date.now()) => {
    const signal = beginTurn('idle');
    idleSince.current = since;
    timer.current = window.setTimeout(() => {
      if (!signal.aborted) endContext();
    }, Math.max(0, since + IDLE_END_SESSION_MS - Date.now()));
  }, [beginTurn, endContext]);

  const enterListening = useCallback(() => {
    const signal = beginTurn('listening');
    const deadline = Date.now() + LISTENING_TIMEOUT_SEC * 1000;
    function tick() {
      if (signal.aborted) return;
      const remaining = Math.ceil((deadline - Date.now()) / 1000);
      if (remaining <= 0) {
        enterIdle();
        return;
      }
      setListeningLeftSec(remaining);
      timer.current = window.setTimeout(tick, 1000);
    }
    tick();
  }, [beginTurn, enterIdle]);

  const wakeUp = useCallback(() => {
    if (disabled || !digitalHuman) return;
    enterListening();
    const { greetings } = digitalHuman;
    const picked = greetings[Math.floor(Math.random() * greetings.length)] || '您好，请问有什么可以帮到您。';
    appendMessage({ role: 'assistant', content: picked });
    void speakText(picked);
  }, [appendMessage, digitalHuman, disabled, enterListening, speakText]);

  const startLectureMode = useCallback(() => {
    if (disabled || !digitalHuman?.lectureMode.enabled || state !== 'listening') return;
    const signal = beginTurn('replying', 'lecture');
    endContext();
    const content = digitalHuman.lectureMode.content.trim() || '欢迎来到自动讲解模式。';
    appendMessage({ role: 'assistant', content: `【讲解模式】${content}` });

    async function playLecture() {
      if (signal.aborted) return;
      const result = await speakText(content);
      if (signal.aborted) return;
      if (result === 'played') {
        timer.current = window.setTimeout(playLecture, 1500);
      } else {
        // 只有字幕时显示一遍，避免无声地循环重试。
        enterListening();
      }
    }
    void playLecture();
  }, [appendMessage, beginTurn, digitalHuman, disabled, endContext, enterListening, speakText, state]);

  const interrupt = useCallback(() => {
    if (state === 'listening' || state === 'idle') enterIdle();
    else enterListening();
  }, [enterIdle, enterListening, state]);

  const replay = useCallback(async (message: ChatMessage) => {
    if (disabled || !message.answerSource || mode !== 'dialogue' || state === 'thinking') return;
    const signal = beginTurn('replying');
    await speakText(spokenText(message.content));
    if (!signal.aborted) enterListening();
  }, [beginTurn, disabled, enterListening, mode, speakText, state]);

  const handleUserInput = useCallback(async (rawText: string, source?: 'draft' | 'retry') => {
    const text = rawText.trim();
    if (!text || disabled || !digitalHuman) return;
    const acceptDraft = () => { if (source === 'draft') setDraft(''); };

    // 识别器可能在完整指令末尾补上中文标点，发给问答服务的原文保持不变。
    const instruction = text.replace(/[。！？!?，,、.]+$/u, '').trim();
    const command = parseVoiceCommand(instruction);
    if (command) {
      acceptDraft();
      appendMessage({ role: 'user', content: text });
      onVoiceCommand?.(command, resources.current);
      return;
    }
    const matches = (words: { word: string }[]) => words.some(({ word }) => word && text.includes(word));
    if (mode === 'lecture') {
      if (matches(digitalHuman.lectureMode.closeWords) || matches(digitalHuman.interruptWords)) {
        acceptDraft();
        appendMessage({ role: 'user', content: text });
        interrupt();
      }
      return;
    }
    if (state === 'idle' && source !== 'retry') {
      if (matches(digitalHuman.wakeWords) || (!digitalHuman.wakeWords.length && text === '你好小珀')) {
        acceptDraft();
        wakeUp();
      }
      else appendMessage({ role: 'system', content: '请先点击“唤醒对话”，再输入问题。' });
      return;
    }
    acceptDraft();
    if (matches(digitalHuman.interruptWords)) {
      appendMessage({ role: 'user', content: text });
      interrupt();
      return;
    }
    if (state === 'listening' && digitalHuman.lectureMode.enabled &&
        digitalHuman.lectureMode.triggerWords.some(({ word }) => word && (text === word || instruction === word))) {
      if (matches(digitalHuman.wakeWords)) {
        wakeUp();
        return;
      }
      appendMessage({ role: 'user', content: text });
      startLectureMode();
      return;
    }

    const signal = beginTurn('thinking');
    if (source === 'retry') {
      // 重试延续上一条提问，避免重复气泡和已经失效的重试按钮。
      setMessages((prev) => prev.at(-1)?.retryQuestion === text ? prev.slice(0, -1) : prev);
    } else {
      appendMessage({ role: 'user', content: text });
    }
    const timeout = () => {
      if (signal.aborted) return;
      appendMessage({ role: 'error', content: '等待回答超时', retryQuestion: text });
      enterListening();
    };
    timer.current = window.setTimeout(timeout, CHAT_TIMEOUT_MS);
    try {
      const reply = await clientRuntimeApi.sendDialogueMessage({
        question: text, digitalHuman, history: context.current, signal,
      });
      if (signal.aborted) return;
      window.clearTimeout(timer.current);
      if (!reply.replyText?.trim()) throw new Error('empty reply');
      context.current = [
        ...context.current,
        { role: 'user' as const, content: text },
        { role: 'assistant' as const, content: reply.replyText },
      ].slice(-6);
      resources.current = reply.matchedResources ?? [];
      setState('replying');
      appendMessage({
        role: 'assistant', content: reply.replyText, answerSource: reply.source,
        matchedResources: resources.current, teacherName: reply.teacherName,
      });
      const speech = spokenText(reply.replyText);
      await speakText(speech, speech === reply.replyText ? reply.drive : undefined);
    } catch (error) {
      if (signal.aborted) return;
      const reason = error instanceof ApiRequestError ? error.message : '未能获取有效回答';
      appendMessage({ role: 'error', content: reason, retryQuestion: text });
    }
    if (!signal.aborted) enterListening();
  }, [
    appendMessage, beginTurn, digitalHuman, disabled, enterListening, interrupt,
    mode, onVoiceCommand, speakText, startLectureMode, state, wakeUp,
  ]);

  const clearChat = useCallback(() => {
    beginTurn('idle');
    context.current = [];
    resources.current = [];
    setMessages([]);
    setDraft('');
    if (memory) memory.current = null;
  }, [beginTurn, memory]);

  // 只在同一次登录的路由内留存一份会话，离开舞台即停止录音、请求和播报。
  const humanId = digitalHuman?.id;
  const [restoredId, setRestoredId] = useState<string>();
  useLayoutEffect(() => {
    if (!humanId) return;
    setRestoredId(humanId);
    const saved = memory?.current;
    if (saved && saved.humanId === humanId) {
      context.current = saved.history;
      resources.current = saved.resources;
      setMessages(saved.messages);
      setDraft(saved.draft);
      enterIdle(saved.idleSince);
    } else {
      clearChat();
    }
    return cancelTurn;
  }, [humanId, memory, enterIdle, clearChat, cancelTurn]);

  useLayoutEffect(() => {
    if (!memory || !humanId || restoredId !== humanId) return;
    return () => {
      memory.current = {
        humanId, messages, draft, history: context.current, resources: resources.current,
        idleSince: idleSince.current || Date.now(),
      };
    };
  }, [memory, humanId, restoredId, messages, draft]);

  useEffect(() => {
    // 返回对话时保留离开时启动的 3 分钟待机计时，下一次唤醒才清除它。
    if (disabled) enterIdle();
    else stopSpeech();
  }, [disabled, enterIdle, stopSpeech]);

  return {
    mode, state, messages, draft, setDraft, clearChat, listeningLeftSec, wakeUp, interrupt,
    startLectureMode, handleUserInput, replay, ...playback,
  };
}
