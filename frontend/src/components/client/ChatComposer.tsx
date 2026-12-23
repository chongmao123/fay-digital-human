import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AudioOutlined, CheckOutlined, SendOutlined } from '@ant-design/icons';
import { SPRING } from '@/components/motion/spring';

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
 * 动效：弹簧按压（hover 放大 / tap 回弹）+ 发送图标旋转切换。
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
}) => {
  const [sent, setSent] = useState(false);

  const handleSend = () => {
    if (!value.trim()) return;
    setSent(true);
    onSend();
    setTimeout(() => setSent(false), 900);
  };

  return (
    <div className="hupo-ui composer-scope" style={{ width: '100%' }}>
      <div className={`hp-chat-composer${recording ? ' is-recording' : ''}`}>
        {showVoice && (
          <motion.button
            type="button"
            className="hp-composer-voice"
            onClick={onVoice}
            title={voiceTitle}
            aria-label="语音输入"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.9 }}
            transition={SPRING}
          >
            <AudioOutlined />
          </motion.button>
        )}
        <input
          className="hp-composer-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSend(); }}
          placeholder={placeholder}
        />
        <motion.button
          type="button"
          className="hp-composer-send"
          onClick={handleSend}
          title="发送"
          aria-label="发送"
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.88 }}
          transition={SPRING}
        >
          <AnimatePresence mode="wait" initial={false}>
            {sent ? (
              <motion.span key="done" initial={{ opacity: 0, rotate: -90 }} animate={{ opacity: 1, rotate: 0 }} exit={{ opacity: 0, rotate: 90 }} transition={{ duration: 0.16 }}>
                <CheckOutlined />
              </motion.span>
            ) : (
              <motion.span key="send" initial={{ opacity: 0, rotate: -90 }} animate={{ opacity: 1, rotate: 0 }} exit={{ opacity: 0, rotate: 90 }} transition={{ duration: 0.16 }}>
                <SendOutlined />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>
    </div>
  );
};

export default ChatComposer;
