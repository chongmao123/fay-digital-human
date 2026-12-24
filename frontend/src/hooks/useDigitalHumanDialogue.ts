import { useCallback, useEffect, useRef, useState } from 'react';
import { clientRuntimeApi } from '@/api/clientRuntime';
import type { ChatMessage, DialogueMode, DialogueState, DriveSignals, SpeechCue } from '@/types/client';
import type { DigitalHumanConfig, ResourceItem } from '@/types/digitalHuman';
import { mapApiErrorMessage, ApiRequestError } from '@/utils/errorMessages';
import { segmentTextForTts } from '@/utils/ttsSegmenter';
import { parseVoiceCommand, type ParsedVoiceCommand } from '@/utils/voiceCommands';

interface UseDigitalHumanDialogueOptions {
  digitalHuman: DigitalHumanConfig | null;
  volume: number;
  /** 语音包 id（Edge TTS）；默认 zh-CN-XiaoxiaoNeural */
  ttsVoice?: string;
  disabled?: boolean;
  onVoiceCommand?: (cmd: ParsedVoiceCommand, recentResources: ResourceItem[]) => void;
}

const LISTENING_TIMEOUT_SEC = 30;
const THINKING_TIMEOUT_SEC = 60;
const IDLE_END_SESSION_MS = 3 * 60 * 1000;
const MAX_MESSAGES = 100;

export function useDigitalHumanDialogue({
  digitalHuman,
  volume,
  ttsVoice = 'zh-CN-XiaoxiaoNeural',
  disabled = false,
  onVoiceCommand,
}: UseDigitalHumanDialogueOptions) {
  const [mode, setMode] = useState<DialogueMode>('dialogue');
  const [state, setState] = useState<DialogueState>('idle');
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [subtitleText, setSubtitleText] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechCue, setSpeechCue] = useState<SpeechCue | null>(null);
  const [listeningLeftSec, setListeningLeftSec] = useState(LISTENING_TIMEOUT_SEC);
  const [lastMatchedResources, setLastMatchedResources] = useState<ResourceItem[]>([]);

  const stateRef = useRef<DialogueState>('idle');
  const modeRef = useRef<DialogueMode>('dialogue');
  const llmContextRef = useRef<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const listenTimerRef = useRef<number | null>(null);
  const thinkTimerRef = useRef<number | null>(null);
  const idleExpireTimerRef = useRef<number | null>(null);
  const ttsAbortRef = useRef(false);
  const ttsAbortControllerRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioCleanupRef = useRef<(() => void) | null>(null);
  const speechSeqRef = useRef(0);

  stateRef.current = state;
  modeRef.current = mode;

  const appendMessage = useCallback((msg: Omit<ChatMessage, 'id' | 'timestamp'>) => {
    const entry: ChatMessage = {
      ...msg,
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    };
    setMessages((prev) => [...prev, entry].slice(-MAX_MESSAGES));
  }, []);

  const stopSpeech = useCallback(() => {
    ttsAbortRef.current = true;
    ttsAbortControllerRef.current?.abort();
    ttsAbortControllerRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    audioCleanupRef.current?.();
    audioCleanupRef.current = null;
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechCue(null);
    setIsSpeaking(false);
  }, []);

  const clearTimers = useCallback(() => {
    if (listenTimerRef.current) {
      window.clearInterval(listenTimerRef.current);
      listenTimerRef.current = null;
    }
    if (thinkTimerRef.current) {
      window.clearTimeout(thinkTimerRef.current);
      thinkTimerRef.current = null;
    }
  }, []);

  const enterIdle = useCallback(
    (keepChatOpen = true) => {
      clearTimers();
      stopSpeech();
      setMode('dialogue');
      setState('idle');
      if (!keepChatOpen) setChatOpen(false);

      if (idleExpireTimerRef.current) window.clearTimeout(idleExpireTimerRef.current);
      idleExpireTimerRef.current = window.setTimeout(() => {
        if (stateRef.current === 'idle' && llmContextRef.current.length > 0) {
          llmContextRef.current = [];
          appendMessage({ role: 'system', content: '当前对话已结束' });
        }
      }, IDLE_END_SESSION_MS);
    },
    [appendMessage, clearTimers, stopSpeech],
  );

  const speakSegments = useCallback(
    async (text: string, onAllDone?: () => void, drive?: DriveSignals) => {
      if (!digitalHuman) {
        onAllDone?.();
        return;
      }
      ttsAbortRef.current = false;
      ttsAbortControllerRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      audioCleanupRef.current?.();
      audioCleanupRef.current = null;
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      const controller = new AbortController();
      ttsAbortControllerRef.current = controller;
      const speakStart = performance.now();
      const segments = segmentTextForTts(text);
      setSubtitleText(text);

      if (segments.length === 0) {
        setIsSpeaking(true);
        speechSeqRef.current += 1;
        setSpeechCue({
          text,
          startedAt: performance.now(),
          rate: digitalHuman.speechRate ?? 1,
          seq: speechSeqRef.current,
          visemes: drive?.visemes,
          driveOffsetMs: performance.now() - speakStart,
          emotion: drive?.emotion,
          action: drive?.action,
        });
        const waitMs = Math.min(4000, Math.max(1200, text.length * 90));
        window.setTimeout(() => {
          if (!ttsAbortRef.current) {
            setSpeechCue(null);
            setIsSpeaking(false);
            onAllDone?.();
          }
        }, waitMs);
        return;
      }

      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      setIsSpeaking(true);

      for (const seg of segments) {
        if (ttsAbortRef.current || controller.signal.aborted) break;
        let playedByEdge = false;
        try {
          const blob = await clientRuntimeApi.synthesizeSpeech({
            text: seg,
            voice: ttsVoice,
            rate: digitalHuman.speechRate ?? 1,
            signal: controller.signal,
          });
          if (ttsAbortRef.current || controller.signal.aborted) break;
          const url = URL.createObjectURL(blob);
          audioUrlRef.current = url;
          const audio = new Audio(url);
          audio.volume = Math.max(0, Math.min(1, volume / 100));
          audioRef.current = audio;
          await new Promise<void>((resolve) => {
            const cleanup = () => {
              if (audioCleanupRef.current === cleanup) audioCleanupRef.current = null;
              if (audioUrlRef.current === url) {
                URL.revokeObjectURL(url);
                audioUrlRef.current = null;
              }
              if (audioRef.current === audio) audioRef.current = null;
              resolve();
            };
            audioCleanupRef.current = cleanup;
            audio.onended = cleanup;
            audio.onerror = cleanup;
            void audio.play().then(() => {
              if (ttsAbortRef.current || controller.signal.aborted) {
                audio.pause();
                cleanup();
                return;
              }
              speechSeqRef.current += 1;
              setSpeechCue({
                text: seg,
                startedAt: performance.now(),
                rate: digitalHuman.speechRate ?? 1,
                seq: speechSeqRef.current,
                visemes: drive?.visemes,
                driveOffsetMs: performance.now() - speakStart,
                emotion: drive?.emotion,
                action: drive?.action,
              });
            }).catch(cleanup);
          });
          playedByEdge = true;
        } catch {
          // Edge TTS 暂时不可用时回退到浏览器本地语音，保证对话不中断。
          if (ttsAbortRef.current || controller.signal.aborted) break;
        }
        if (playedByEdge) continue;
        if ('speechSynthesis' in window) {
          await new Promise<void>((resolve) => {
            speechSeqRef.current += 1;
            setSpeechCue({
              text: seg,
              startedAt: performance.now(),
              rate: digitalHuman.speechRate ?? 1,
              seq: speechSeqRef.current,
              visemes: drive?.visemes,
              driveOffsetMs: performance.now() - speakStart,
              emotion: drive?.emotion,
              action: drive?.action,
            });
            const utter = new SpeechSynthesisUtterance(seg);
            utter.lang = 'zh-CN';
            utter.rate = digitalHuman.speechRate ?? 1.0;
            utter.pitch = digitalHuman.pitch ?? 1.0;
            utter.volume = Math.max(0, Math.min(1, volume / 100));
            utter.onend = () => resolve();
            utter.onerror = () => resolve();
            window.speechSynthesis.speak(utter);
          });
        } else {
          // 无浏览器语音且 Edge TTS 失败：按文本长度估算口型时长，避免对话流程卡住。
          speechSeqRef.current += 1;
          setSpeechCue({
            text: seg,
            startedAt: performance.now(),
            rate: digitalHuman.speechRate ?? 1,
            seq: speechSeqRef.current,
            visemes: drive?.visemes,
            driveOffsetMs: performance.now() - speakStart,
            emotion: drive?.emotion,
            action: drive?.action,
          });
          await new Promise<void>((resolve) => window.setTimeout(resolve, Math.min(4000, Math.max(800, seg.length * 90))));
        }
      }

      if (!ttsAbortRef.current) {
        ttsAbortControllerRef.current = null;
        setSpeechCue(null);
        setIsSpeaking(false);
        onAllDone?.();
      }
    },
    [digitalHuman, volume, ttsVoice],
  );

  const enterListening = useCallback(() => {
    if (idleExpireTimerRef.current) {
      window.clearTimeout(idleExpireTimerRef.current);
      idleExpireTimerRef.current = null;
    }
    clearTimers();
    setMode('dialogue');
    setState('listening');
    setListeningLeftSec(LISTENING_TIMEOUT_SEC);

    listenTimerRef.current = window.setInterval(() => {
      setListeningLeftSec((prev) => {
        if (prev <= 1) {
          enterIdle(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, [clearTimers, enterIdle]);

  const wakeUp = useCallback(() => {
    if (disabled || !digitalHuman) return;
    setChatOpen(true);
    setState('greeting');
    const greetings = digitalHuman.greetings.length ? digitalHuman.greetings : ['您好，请问有什么可以帮到您。'];
    const picked = greetings[Math.floor(Math.random() * greetings.length)];
    appendMessage({ role: 'assistant', content: picked });
    enterListening();
    void speakSegments(picked);
  }, [appendMessage, digitalHuman, disabled, enterListening, speakSegments]);

  const startLectureMode = useCallback(() => {
    if (!digitalHuman || !digitalHuman.lectureMode.enabled) return;
    clearTimers();
    stopSpeech();
    // 4.4 第7条(3)：进入讲解模式，直接结束对话（清除上下文），保留聊天记录
    if (llmContextRef.current.length > 0) {
      llmContextRef.current = [];
      appendMessage({ role: 'system', content: '当前对话已结束' });
    }
    setMode('lecture');
    setState('replying');
    setChatOpen(true);

    const lectureContent = digitalHuman.lectureMode.content || '欢迎来到自动讲解模式。';
    appendMessage({ role: 'assistant', content: `【讲解模式】${lectureContent}` });

    const runLoop = () => {
      if (modeRef.current !== 'lecture') return;
      void speakSegments(lectureContent, () => {
        if (modeRef.current === 'lecture') {
          window.setTimeout(runLoop, 1500);
        }
      });
    };
    runLoop();
  }, [appendMessage, clearTimers, digitalHuman, speakSegments, stopSpeech]);

  const interrupt = useCallback(() => {
    stopSpeech();
    if (modeRef.current === 'lecture') {
      setMode('dialogue');
      enterListening();
      return;
    }
    if (stateRef.current === 'listening') {
      enterIdle(true);
    } else if (stateRef.current === 'thinking' || stateRef.current === 'replying') {
      enterListening();
    }
  }, [enterIdle, enterListening, stopSpeech]);

  const handleUserInput = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || disabled || !digitalHuman) return;

      const wakeWords = digitalHuman.wakeWords.map((w) => w.word).filter(Boolean);
      const interruptWords = digitalHuman.interruptWords.map((w) => w.word).filter(Boolean);
      const lectureTriggers = digitalHuman.lectureMode.triggerWords.map((w) => w.word).filter(Boolean);
      const lectureCloses = digitalHuman.lectureMode.closeWords.map((w) => w.word).filter(Boolean);

      // 1. 优先检查语音指令（打开模块/打开文件/关闭/音量调节）
      const parsedCmd = parseVoiceCommand(text);
      if (parsedCmd) {
        appendMessage({ role: 'user', content: text });
        onVoiceCommand?.(parsedCmd, lastMatchedResources);
        return;
      }

      // 2. 讲解模式下仅识别关闭词
      if (modeRef.current === 'lecture') {
        if (lectureCloses.some((w) => text === w || text.includes(w))) {
          appendMessage({ role: 'user', content: text });
          interrupt();
        }
        return;
      }

      // 3. 待机状态优先匹配唤醒词（4.3.1.2(3)：若与触发词重复/相近，优先执行唤醒）
      if (stateRef.current === 'idle') {
        if (wakeWords.some((w) => text.includes(w))) {
          wakeUp();
        }
        return;
      }

      // 4. 聆听/思考/回复状态匹配打断词
      if (interruptWords.some((w) => text === w || text.includes(w))) {
        appendMessage({ role: 'user', content: text });
        interrupt();
        return;
      }

      // 5. 仅在聆听状态下，且本轮内容完全匹配触发词时进入讲解模式（4.3.1.2(1)(2)）
      if (
        stateRef.current === 'listening' &&
        digitalHuman.lectureMode.enabled &&
        lectureTriggers.some((w) => text === w)
      ) {
        appendMessage({ role: 'user', content: text });
        startLectureMode();
        return;
      }

      // 6. 正常提问（处于聆听状态，或通过聊天框直接提问时自动切入思考）
      clearTimers();
      setChatOpen(true);
      setState('thinking');
      appendMessage({ role: 'user', content: text });

      let timedOut = false;
      thinkTimerRef.current = window.setTimeout(() => {
        timedOut = true;
        appendMessage({ role: 'error', content: mapApiErrorMessage(-1) });
        enterListening();
      }, THINKING_TIMEOUT_SEC * 1000);

      try {
        const res = await clientRuntimeApi.sendDialogueMessage({
          question: text,
          digitalHuman,
          history: llmContextRef.current,
        });
        if (timedOut || stateRef.current !== 'thinking') return;
        if (thinkTimerRef.current) {
          window.clearTimeout(thinkTimerRef.current);
          thinkTimerRef.current = null;
        }

        llmContextRef.current = [
          ...llmContextRef.current,
          { role: 'user' as const, content: text },
          { role: 'assistant' as const, content: res.replyText },
        ].slice(-6); // 最长保持3轮对话（6条消息）

        setLastMatchedResources(res.matchedResources);
        setState('replying');
        appendMessage({
          role: 'assistant',
          content: res.replyText,
          matchedResources: res.matchedResources,
        });

        await speakSegments(res.replyText, () => {
          if (stateRef.current === 'replying' && modeRef.current === 'dialogue') {
            enterListening();
          }
        }, res.drive);
      } catch (err) {
        if (timedOut) return;
        if (thinkTimerRef.current) {
          window.clearTimeout(thinkTimerRef.current);
          thinkTimerRef.current = null;
        }
        const code = err instanceof ApiRequestError ? err.code : -1;
        appendMessage({ role: 'error', content: mapApiErrorMessage(code) });
        enterListening();
      }
    },
    [
      appendMessage,
      clearTimers,
      digitalHuman,
      disabled,
      enterListening,
      interrupt,
      lastMatchedResources,
      onVoiceCommand,
      speakSegments,
      startLectureMode,
      wakeUp,
    ],
  );

  // 切换到资源展示模块时强制结束数字人对话（4.3.2）
  useEffect(() => {
    if (disabled) {
      enterIdle(false);
    }
  }, [disabled, enterIdle]);

  useEffect(() => {
    return () => {
      clearTimers();
      stopSpeech();
      if (idleExpireTimerRef.current) window.clearTimeout(idleExpireTimerRef.current);
    };
  }, [clearTimers, stopSpeech]);

  return {
    mode,
    state,
    chatOpen,
    setChatOpen,
    messages,
    subtitleText,
    isSpeaking,
    speechCue,
    listeningLeftSec,
    lastMatchedResources,
    wakeUp,
    interrupt,
    startLectureMode,
    handleUserInput,
    enterListening,
    stopSpeech,
    speakText: (text: string) => speakSegments(text),
  };
}
