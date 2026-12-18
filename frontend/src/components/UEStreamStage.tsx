import React from 'react';

/** Fay5.6 运行包窗口里的数字人镜像（MJPEG），由 backend/fay/tools/ue_mirror.py 提供。 */
export const UEStreamStage: React.FC = () => (
  <img
    src="/ue-stream/stream.mjpg"
    alt="UE 数字人实时画面"
    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
  />
);
