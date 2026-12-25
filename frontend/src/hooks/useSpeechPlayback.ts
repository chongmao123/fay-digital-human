import { useCallback, useEffect, useRef, useState } from 'react';
import { clientRuntimeApi } from '@/api/clientRuntime';
import type { DriveSignals, SpeechCue } from '@/types/client';
import { segmentTextForTts } from '@/utils/ttsSegmenter';

export type SpeechStatus = 'idle' | 'loading' | 'edge' | 'browser' | 'text';

interface VoiceSettings {
  voice: string;
  volume: number;
  rate: number;
  pitch: number;
}

// 播放被拒绝、解码错误和主动打断都可能没有 ended 事件。所有出口只清理一次。
function playAudio(blob: Blob, volume: number, signal: AbortSignal, started: () => void) {
  const url = URL.createObjectURL(blob);
  return new Promise<boolean>((resolve) => {
    const audio = new Audio(url);
    let finished = false;
    const timeout = window.setTimeout(() => finish(false), 45_000);
    const abort = () => finish(false);
    function finish(played: boolean) {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      audio.onended = audio.onerror = null;
      if (!played) audio.pause();
      resolve(played);
    }
    signal.addEventListener('abort', abort, { once: true });
    audio.volume = volume;
    audio.onended = () => finish(true);
    audio.onerror = abort;
    try {
      void audio.play().then(() => {
        if (!finished) started();
      }, abort);
    } catch {
      abort();
    }
  }).finally(() => URL.revokeObjectURL(url));
}

function readAloud(text: string, options: VoiceSettings, signal: AbortSignal, started: () => void) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = options.rate;
    utterance.pitch = options.pitch;
    utterance.volume = options.volume;
    // 某些浏览器在没有可用语音或被系统取消时不会回调。
    let timeout = window.setTimeout(abort, 8_000);
    function finish(played: boolean) {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      utterance.onstart = utterance.onend = utterance.onerror = null;
      resolve(played);
    }
    function abort() {
      finish(false);
      window.speechSynthesis.cancel();
    }
    signal.addEventListener('abort', abort, { once: true });
    let speaking = false;
    utterance.onstart = () => {
      speaking = true;
      clearTimeout(timeout);
      timeout = window.setTimeout(abort, 45_000);
      started();
    };
    utterance.onend = () => finish(speaking);
    utterance.onerror = () => finish(false);
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish(false);
    }
  });
}

function holdSubtitle(text: string, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = window.setTimeout(done, Math.min(10000, Math.max(1500, text.length * 180)));
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    }
    signal.addEventListener('abort', done, { once: true });
  });
}

export function useSpeechPlayback(options: VoiceSettings) {
  const current = useRef<AbortController | null>(null);
  const seq = useRef(0);
  const settings = useRef(options);
  useEffect(() => { settings.current = options; }, [options]);
  const [subtitleText, setSubtitleText] = useState('');
  const [speechCue, setSpeechCue] = useState<SpeechCue | null>(null);
  const [speechStatus, setSpeechStatus] = useState<SpeechStatus>('idle');

  const stopSpeech = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setSpeechCue(null);
    setSubtitleText('');
    setSpeechStatus('idle');
  }, []);

  useEffect(() => () => current.current?.abort(), []);

  const speakText = useCallback(async (text: string, drive?: DriveSignals) => {
    stopSpeech();
    const controller = new AbortController();
    current.current = controller;
    const { signal } = controller;
    let offset = 0;
    let preferEdge = true;
    let textOnly = false;
    for (const segment of segmentTextForTts(text)) {
      setSubtitleText('');
      const opts = settings.current;
      let startedAt = 0;
      const begin = (source: 'edge' | 'browser') => {
        if (signal.aborted) return;
        startedAt = performance.now();
        setSpeechStatus(source);
        setSubtitleText(segment);
        setSpeechCue({
          text: segment, startedAt, seq: ++seq.current, rate: opts.rate,
          visemes: drive?.visemes, driveOffsetMs: drive?.visemes?.length ? offset : 0,
          emotion: drive?.emotion, action: drive?.action,
        });
      };

      let played = false;
      if (preferEdge) {
        setSpeechStatus('loading');
        try {
          const blob = await clientRuntimeApi.synthesizeSpeech({
            text: segment, voice: opts.voice, rate: opts.rate, signal,
          });
          if (signal.aborted) return 'cancelled';
          played = await playAudio(blob, opts.volume, signal, () => begin('edge'));
        } catch {
          // 本次分段合成失败，余下内容沿用浏览器朗读，避免逐句重复超时。
        }
        if (signal.aborted) return 'cancelled';
        preferEdge = played;
      }
      if (!played && !textOnly) {
        setSpeechCue(null);
        setSubtitleText('');
        setSpeechStatus('loading');
        played = await readAloud(segment, opts, signal, () => begin('browser')).catch(() => false);
        if (signal.aborted) return 'cancelled';
      }
      setSpeechCue(null);
      if (played) {
        // 仅累计有声音的时间，不能把每次合成前的网络等待计入口型。
        offset += performance.now() - startedAt;
      } else {
        textOnly = true;
        setSpeechStatus('text');
        setSubtitleText(segment);
        await holdSubtitle(segment, signal);
        if (signal.aborted) return 'cancelled';
      }
    }
    current.current = null;
    setSpeechStatus('idle');
    setSubtitleText('');
    return textOnly ? 'silent' : 'played';
  }, [stopSpeech]);

  return { speakText, stopSpeech, isSpeaking: !!speechCue, speechCue, speechStatus, subtitleText };
}
