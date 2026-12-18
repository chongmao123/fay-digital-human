import React from 'react';
import { AudioOutlined, SendOutlined } from '@ant-design/icons';

export interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  placeholder?: string;
  /** 是否显示语音输入按钮，默认 false */
  showVoice?: boolean;
  /** 录音中状态，仅 showVoice 时生效 */
  recording?: boolean;
  /** 点击语音按钮回调，仅 showVoice 时生效 */
  onVoice?: () => void;
  /** 语音按钮提示文案 */
  voiceTitle?: string;
}

/**
 * 统一对话输入组件：一个大浅灰外框，内含语音按钮（可选）、文字输入、黑色圆形发送。
 * 样式在 hupo-antd.css 的 .hp-chat-composer / .hp-composer-* 中集中定义。
 */
export const ChatComposer: React.FC<ChatComposerProps> = ({
  value,
  onChange,
  onSend,
  placeholder = '输入提问，回车发送',
  showVoice = false,
  recording = false,
  onVoice,
  voiceTitle = '语音输入',
}) => (
  <div className="hupo-ui composer-scope" style={{ width: '100%' }}>
    <div className={`hp-chat-composer${recording ? ' is-recording' : ''}`}>
      {showVoice && (
        <button
          type="button"
          className="hp-composer-voice"
          onClick={onVoice}
          title={voiceTitle}
          aria-label="语音输入"
        >
          <AudioOutlined />
        </button>
      )}
      <input
        className="hp-composer-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') onSend(); }}
        placeholder={placeholder}
      />
      <button
        type="button"
        className="hp-composer-send"
        onClick={onSend}
        title="发送"
        aria-label="发送"
      >
        <SendOutlined />
      </button>
    </div>
  </div>
);

export default ChatComposer;
