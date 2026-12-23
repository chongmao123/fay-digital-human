import React from 'react';
import { motion } from 'motion/react';
import { SPRING } from './spring';

export interface SpringSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
}

/** 实体拨动开关：弹簧位移，视觉沿用白拟物浅灰凹槽 + 白色滑块
 *  自带 .hupo-ui 作用域，保证在 antd Modal（portal 到 body）内样式同样生效 */
export const SpringSwitch: React.FC<SpringSwitchProps> = ({ checked, onChange, ariaLabel }) => (
  <span className="hupo-ui" style={{ display: 'inline-flex', background: 'transparent' }}>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      className={`hp-spring-switch${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <motion.span className="hp-spring-switch-knob" layout transition={SPRING} />
    </button>
  </span>
);

export default SpringSwitch;
