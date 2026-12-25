import { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: { results: SpeechRecognitionResultList }) => void) | null;
  onspeechend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

const NO_SPEECH = '没有听清，请再说一次或输入文字。';

function recognitionError(code: string) {
  switch (code) {
    case 'not-allowed':
    case 'NotAllowedError':
      return '麦克风权限未开启。请在浏览器中允许使用麦克风，或输入文字。';
    case 'audio-capture':
    case 'NotFoundError':
    case 'NotReadableError':
      return '无法使用麦克风，请检查设备连接和占用情况。';
    case 'no-speech':
      return NO_SPEECH;
    case 'network':
      return '无法连接语音识别服务，请检查网络或输入文字。';
    case 'service-not-allowed':
    case 'language-not-supported':
      return '当前浏览器无法使用中文语音识别，请输入文字。';
    default:
      return '语音识别失败，请重试或输入文字。';
  }
}

/** 每次点击只识别一句。取消、切页或卸载后，旧识别结果不能再发送。 */
export function useVoiceInput(onSend: (text: string) => void) {
  const [recording, setRecording] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const active = useRef<Recognition | null>(null);
  const send = useRef(onSend);
  useLayoutEffect(() => { send.current = onSend; }, [onSend]);

  function release() {
    const recognition = active.current;
    if (!recognition) return;
    active.current = null;
    recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = recognition.onspeechend = null;
    try {
      recognition.abort();
    } catch {
      // 识别器可能已经被浏览器关闭。
    }
  }

  useEffect(() => release, []);

  function cancel() {
    release();
    setListening(false);
    setTranscript('');
    setRecording(false);
    setFeedback('');
  }

  function toggle() {
    if (active.current) {
      cancel();
      return;
    }

    const browser = window as SpeechWindow;
    const SpeechRecognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!window.isSecureContext) {
      setFeedback('麦克风需要安全连接，请使用 HTTPS 或在本机打开，也可以输入文字。');
      return;
    }
    if (!SpeechRecognition) {
      setFeedback('当前浏览器不支持语音识别，请输入文字。');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      active.current = recognition;
      recognition.lang = 'zh-CN';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.onstart = () => {
        if (active.current !== recognition) return;
        setListening(true);
        setFeedback('正在听，请说话…');
      };
      recognition.onspeechend = () => {
        if (active.current !== recognition) return;
        setListening(false);
        setFeedback('正在识别…');
      };
      recognition.onresult = ({ results }) => {
        if (active.current !== recognition) return;
        const text = results[0]?.[0]?.transcript.trim();
        if (results[0]?.isFinal === false) {
          setTranscript(text ?? '');
          return;
        }
        cancel();
        if (text) send.current(text);
        else setFeedback(NO_SPEECH);
      };
      recognition.onerror = ({ error }) => {
        if (active.current !== recognition) return;
        cancel();
        setFeedback(recognitionError(error));
      };
      recognition.onend = () => {
        if (active.current !== recognition) return;
        cancel();
        setFeedback(NO_SPEECH);
      };
      setRecording(true);
      setFeedback('正在请求使用麦克风…');
      recognition.start();
    } catch (error) {
      cancel();
      setFeedback(recognitionError(error instanceof Error ? error.name : ''));
    }
  }

  return { recording, listening, transcript, feedback, toggle, cancel };
}
