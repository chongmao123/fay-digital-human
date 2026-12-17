import React from 'react';

interface DigitalHumanSlotProps {
  title?: string;
  description?: string;
  minHeight?: number;
  compact?: boolean;
}

/** 数字人占位契约：外层尺寸与状态位保留，后端接入时只替换内部画面。 */
export const DigitalHumanSlot: React.FC<DigitalHumanSlotProps> = ({
  title = '数字人显示区',
  description = '这里预留给 UE5 / WebRTC / 视频流画面。后端接入时只替换本容器内部，网页 UI 不改动。',
  minHeight = 360,
  compact = false,
}) => (
  <div className="hp-slot" style={{ minHeight }} data-dh-mount="ue5">
    <div className="hp-slot-grid" aria-hidden="true" />
    <div style={{ display: 'grid', justifyItems: 'center', gap: 10 }}>
      <span className="hp-slot-badge"><i />DIGITAL HUMAN MOUNT</span>
      <div className="hp-slot-title" style={compact ? { fontSize: 20 } : undefined}>{title}</div>
      <p className="hp-slot-desc">{description}</p>
      <div className="hp-slot-specs">
        <span>data-dh-mount="ue5"</span>
        <span>position: relative</span>
        <span>仅替换内部画面</span>
      </div>
    </div>
    <div className="hp-slot-note">#dhSlot · 后端接入占位</div>
  </div>
);

export default DigitalHumanSlot;
