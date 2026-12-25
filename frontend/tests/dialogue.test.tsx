// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { CHAT_TIMEOUT_MS, clientRuntimeApi, type DialogueReplyResult } from '@/api/clientRuntime';
import { mockDigitalHumans } from '@/api/mockData';
import { useDigitalHumanDialogue } from '@/hooks/useDigitalHumanDialogue';
import { useVoiceInput } from '@/hooks/useVoiceInput';

let root: Root;
let chat: ReturnType<typeof useDigitalHumanDialogue>;
let mic: ReturnType<typeof useVoiceInput>;
const sendVoice = vi.fn();
const human = mockDigitalHumans[0];

function Probe({ disabled = false }) {
  chat = useDigitalHumanDialogue({ digitalHuman: human, volume: 70, disabled });
  mic = useVoiceInput(sendVoice);
  return null;
}

function deferred<T>() {
  let resolve!: (data: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const reply = (text: string): DialogueReplyResult => ({
  replyText: text, matchedResources: [], source: 'knowledge_base',
});

const synth = vi.fn<typeof clientRuntimeApi.synthesizeSpeech>();
const speak = vi.fn((utterance) => {
  utterance.onstart();
  utterance.onend();
});

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn() });
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  synth.mockRejectedValue(new Error('offline'));
  vi.spyOn(clientRuntimeApi, 'synthesizeSpeech').mockImplementation(synth);
  root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Probe />));
  await act(async () => chat.wakeUp());
  vi.clearAllMocks();
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllTimers();
  vi.useRealTimers();
});

test('首次进入讲解即发起合成，打断后不再循环', async () => {
  await act(async () => chat.startLectureMode());
  expect(chat.mode).toBe('lecture');
  expect(synth).toHaveBeenCalled();
  expect(speak).toHaveBeenCalled();
  const calls = synth.mock.calls.length;
  await act(async () => chat.interrupt());
  await act(async () => vi.advanceTimersByTimeAsync(3000).then(() => undefined));
  expect(chat.mode).toBe('dialogue');
  expect(chat.state).toBe('listening');
  expect(synth).toHaveBeenCalledTimes(calls);
});

test.each(['success', 'failure'])('打断 A 再问 B，A 的迟到结果不会干扰 B (%s)', async (result) => {
  const a = deferred<DialogueReplyResult>();
  const b = deferred<DialogueReplyResult>();
  const api = vi.spyOn(clientRuntimeApi, 'sendDialogueMessage')
    .mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
  await act(async () => { void chat.handleUserInput('A'); });
  await act(async () => chat.interrupt());
  expect(api.mock.calls[0][0].signal?.aborted).toBe(true);
  await act(async () => { void chat.handleUserInput('B'); });
  await act(async () => {
    if (result === 'success') a.resolve(reply('旧回答'));
    else a.reject(new Error('旧错误'));
  });
  expect(chat.state).toBe('thinking');
  expect(chat.messages.some((m) => m.role === 'error' || m.content === '旧回答')).toBe(false);
  await act(async () => b.resolve(reply('新回答')));
  expect(chat.messages.at(-1)?.content).toBe('新回答');
  expect(chat.state).toBe('listening');
});

test('聊天超时取消请求，之后聆听倒计时正常', async () => {
  const api = vi.spyOn(clientRuntimeApi, 'sendDialogueMessage').mockReturnValue(new Promise(() => {}));
  await act(async () => { void chat.handleUserInput('问答'); });
  await act(async () => { await vi.advanceTimersByTimeAsync(CHAT_TIMEOUT_MS - 1); });
  expect(chat.state).toBe('thinking');
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(api.mock.calls[0][0].signal?.aborted).toBe(true);
  expect(chat.state).toBe('listening');
  expect(chat.messages.at(-1)?.role).toBe('error');
  await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
  expect(chat.state).toBe('idle');
});

test('切到其他模块时撤销正在进行的对话', async () => {
  const api = vi.spyOn(clientRuntimeApi, 'sendDialogueMessage').mockReturnValue(new Promise(() => {}));
  await act(async () => { void chat.handleUserInput('问答'); });
  await act(async () => root.render(<Probe disabled />));
  expect(api.mock.calls[0][0].signal?.aborted).toBe(true);
  expect(chat.state).toBe('idle');
});

test('切换模块后即使返回对话，未唤醒满三分钟也会清除上一轮上下文', async () => {
  const api = vi.spyOn(clientRuntimeApi, 'sendDialogueMessage').mockResolvedValue(reply('第一条回答'));
  await act(async () => chat.handleUserInput('第一问'));
  await act(async () => root.render(<Probe disabled />));
  await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
  await act(async () => root.render(<Probe />));
  await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
  expect(chat.messages.at(-1)?.content).toBe('当前对话已结束');
  await act(async () => chat.wakeUp());
  await act(async () => chat.handleUserInput('下一问'));
  expect(api.mock.calls.at(-1)?.[0].history).toEqual([]);
});

test('带句号的讲解指令也能触发，只有文字时只讲一遍然后回到聆听', async () => {
  vi.stubGlobal('speechSynthesis', undefined);
  await act(async () => chat.handleUserInput('开始讲解。'));
  expect(chat.mode).toBe('lecture');
  expect(chat.speechStatus).toBe('text');
  expect(chat.speechCue).toBeNull();
  expect(chat.subtitleText).toContain('欢迎各位老师');
  await act(async () => { await vi.advanceTimersByTimeAsync(18_000); });
  expect(chat.mode).toBe('dialogue');
  expect(chat.state).toBe('listening');
  expect(synth).toHaveBeenCalledOnce();
});

test('重新朗读不请求新回答或重复写入记录', async () => {
  const api = vi.spyOn(clientRuntimeApi, 'sendDialogueMessage').mockResolvedValue(reply('回答内容'));
  await act(async () => chat.handleUserInput('问题'));
  const messages = chat.messages;
  await act(async () => chat.replay(messages.at(-1)!));
  expect(api).toHaveBeenCalledOnce();
  expect(chat.messages).toBe(messages);
  expect(speak).toHaveBeenCalledTimes(2);
  expect(chat.state).toBe('listening');
});

test('服务端音频播放被拒绝后尝试浏览器，并释放对象 URL', async () => {
  synth.mockResolvedValue(new Blob(['audio']));
  const revokeObjectURL = vi.fn();
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:test', revokeObjectURL });
  vi.stubGlobal('Audio', class {
    play() { return Promise.reject(new Error('blocked')); }
    pause() {}
  });
  await act(async () => { await chat.speakText('声音'); });
  expect(speak).toHaveBeenCalledOnce();
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:test');
  expect(chat.isSpeaking).toBe(false);
});

test('等待合成时不张嘴，打断不会触发回退或留下字幕', async () => {
  const audio = deferred<Blob>();
  synth.mockReturnValue(audio.promise);
  await act(async () => { void chat.speakText('语音'); });
  expect(chat.speechStatus).toBe('loading');
  expect(chat.speechCue).toBeNull();
  await act(async () => chat.stopSpeech());
  await act(async () => audio.resolve(new Blob(['audio'])));
  expect(speak).not.toHaveBeenCalled();
  expect(chat.subtitleText).toBe('');
  expect(chat.speechStatus).toBe('idle');
});

test('多段口型只计实际播放时长，排除两段之间的合成等待', async () => {
  const next = deferred<Blob>();
  synth.mockResolvedValueOnce(new Blob()).mockReturnValueOnce(next.promise);
  let endAudio!: () => void;
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:test', revokeObjectURL: vi.fn() });
  vi.stubGlobal('Audio', class {
    onended!: () => void;
    play() { endAudio = () => this.onended(); return Promise.resolve(); }
    pause() {}
  });
  const drive = {
    durationMs: 2000, emotion: 0, action: null, source: 'text' as const,
    visemes: [{ startMs: 0, durationMs: 100, opening: 0.4, rounding: 0.2 }],
  };
  await act(async () => { void chat.speakText('第一句。第二句。', drive); });
  expect(chat.subtitleText).toBe('第一句。');
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    endAudio();
  });
  expect(chat.isSpeaking).toBe(false);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3000);
    next.resolve(new Blob());
  });
  expect(chat.subtitleText).toBe('第二句。');
  expect(chat.speechCue?.driveOffsetMs).toBe(1000);
  await act(async () => endAudio());
  expect(chat.speechStatus).toBe('idle');
});

test('语音识别过程只预览临时结果，最终结果仅发送一次', async () => {
  let recognizer!: { onstart: () => void; onresult: (event: unknown) => void };
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('SpeechRecognition', class {
    start() { recognizer = this as unknown as typeof recognizer; }
    abort = vi.fn();
  });
  await act(async () => mic.toggle());
  await act(async () => recognizer.onstart());
  const receive = recognizer.onresult;
  await act(async () => receive({ results: [{ isFinal: false, 0: { transcript: '打开' } }] }));
  expect(mic.listening).toBe(true);
  expect(mic.transcript).toBe('打开');
  expect(sendVoice).not.toHaveBeenCalled();
  const final = { results: [{ isFinal: true, 0: { transcript: '打开资源库' } }] };
  await act(async () => { receive(final); receive(final); });
  expect(sendVoice).toHaveBeenCalledExactlyOnceWith('打开资源库');
  expect(mic.recording).toBe(false);
  expect(mic.transcript).toBe('');
});

test('取消麦克风会主动结束识别，迟到的结果不发送，权限拒绝有提示', async () => {
  let instance!: { onresult: (event: unknown) => void; onerror: (error: { error: string }) => void };
  const abort = vi.fn();
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('SpeechRecognition', class {
    start() { instance = this as unknown as typeof instance; }
    abort = abort;
  });
  await act(async () => mic.toggle());
  const lateResult = instance.onresult;
  await act(async () => mic.toggle());
  expect(abort).toHaveBeenCalledOnce();
  lateResult({ results: [[{ transcript: '无效输入' }]] });
  expect(sendVoice).not.toHaveBeenCalled();
  await act(async () => mic.toggle());
  await act(async () => instance.onerror({ error: 'not-allowed' }));
  expect(mic.feedback).toContain('麦克风权限');
  expect(mic.recording).toBe(false);
});
