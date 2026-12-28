import React, { useId, useState } from 'react';
import { motion } from 'motion/react';
import { SPRING } from './spring';

export interface SpringSegmentedOption<T extends string> {
  label: React.ReactNode;
  value: T;
  icon?: React.ReactNode;
}

export interface SpringSegmentedProps<T extends string> {
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  options: SpringSegmentedOption<T>[];
  size?: 'small' | 'middle';
  block?: boolean;
  style?: React.CSSProperties;
  ariaLabel?: string;
}

/**
 * 统一分段切换：胶囊外框 + 胶囊指示条，layoutId 弹簧滑动。
 * 取代 antd Segmented，避免出现"外框胶囊、指示条直角"的圆角不统一。
 * 每个实例用 useId 生成独立 layoutId，同页多个实例互不串飞。
 */
export function SpringSegmented<T extends string>({
  value,
  defaultValue,
  onChange,
  options,
  size = 'middle',
  block = false,
  style,
  ariaLabel,
}: SpringSegmentedProps<T>) {
  const [inner, setInner] = useState<T | undefined>(defaultValue);
  const current = value !== undefined ? value : inner;
  const layoutId = `hp-seg-${useId()}`;

  const pick = (v: T) => {
    if (value === undefined) setInner(v);
    onChange?.(v);
  };

  return (
    <div
      className="hupo-ui"
      style={{ display: block ? 'block' : 'inline-block', background: 'transparent', ...style }}
    >
      <div
        className={`hp-spring-tabs${size === 'small' ? ' is-small' : ''}${block ? ' is-block' : ''}`}
        role="tablist"
        aria-label={ariaLabel}
      >
        {options.map((opt) => {
          const active = opt.value === current;
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={active}
              className={`hp-spring-tab${active ? ' is-active' : ''}`}
              onClick={() => pick(opt.value)}
            >
              {active && (
                <motion.span layoutId={layoutId} className="hp-spring-indicator" transition={SPRING} />
              )}
              <span className="hp-spring-tab-content">
                {opt.icon}
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default SpringSegmented;
