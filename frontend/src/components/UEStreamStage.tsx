import React from 'react';

/** UE 编辑器像素流画面： signalling server 由 UE 内嵌服务监听 127.0.0.1:80。 */
export const UEStreamStage: React.FC = () => (
  <iframe
    title="UE 数字人实时画面"
    src="/ps/player.html?ss=ws://127.0.0.1:80&AutoConnect=true"
    style={{ width: '100%', height: '100%', border: 0, display: 'block' }}
    allow="autoplay; fullscreen"
  />
);
