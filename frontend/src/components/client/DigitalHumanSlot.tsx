import React from 'react';

interface DigitalHumanSlotProps {
  title?: string;
  description?: string;
  minHeight?: number;
  compact?: boolean;
}

/** 数字人显示区：保留固定容器与挂载标记，供数字人画面接入。 */
export const DigitalHumanSlot: React.FC<DigitalHumanSlotProps> = ({
  title = '数字人显示区',
  description = '数字人画面将在这里呈现，可进行实时对话与讲解。',
  minHeight = 360,
  compact = false,
}) => (
  <div className="hp-slot" style={{ minHeight }} data-dh-mount="ue5">
    <div className="hp-slot-grid" aria-hidden="true" />
    <div style={{ display: 'grid', justifyItems: 'center', gap: 10 }}>
      <span className="hp-slot-badge"><i />HUPO DIGITAL HUMAN</span>
      <div className="hp-slot-title" style={compact ? { fontSize: 20 } : undefined}>{title}</div>
      <p className="hp-slot-desc">{description}</p>
    </div>
  </div>
);

export default DigitalHumanSlot;
