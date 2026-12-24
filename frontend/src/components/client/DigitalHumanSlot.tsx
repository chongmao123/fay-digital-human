import React from 'react';

interface DigitalHumanSlotProps {
  title?: string;
  description?: string;
  minHeight?: number;
  compact?: boolean;
}

/** 保留数字人挂载契约。接入实时画面时仅替换容器内的静态封面。 */
export const DigitalHumanSlot: React.FC<DigitalHumanSlotProps> = ({
  title = '数字人讲解',
  description,
  minHeight = 360,
  compact = false,
}) => (
  <div className="ap-presenter" style={{ minHeight }} data-dh-mount="ue5" data-compact={compact}>
    <div>
      <strong>{title}</strong>
      {description && <p>{description}</p>}
    </div>
  </div>
);

export default DigitalHumanSlot;
