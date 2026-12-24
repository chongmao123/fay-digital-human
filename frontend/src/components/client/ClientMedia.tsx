import React from 'react';
import type { AgentItem, ResourceItem } from '@/types/digitalHuman';
import '@/styles/client-media.css';

export const ResourceCover: React.FC<React.PropsWithChildren<{ item: ResourceItem }>> = ({ item, children }) => (
  <span className="ap-cover" data-kind={item.resourceType}>
    {item.previewUrl && (
      <img key={item.previewUrl} loading="lazy" src={item.previewUrl} alt=""
        onError={(e) => { e.currentTarget.hidden = true; }} />
    )}
    {children}
  </span>
);

/** 无自定义头像时使用本地插画，颜色和配饰由卡片设置。 */
export const AgentAvatar: React.FC<{ agent: AgentItem }> = ({ agent }) => (
  <span className="ap-agent-avatar" aria-hidden="true">
    <svg viewBox="0 0 110 110" fill="none">
      <circle cx="55" cy="62" r="44" fill="currentColor" opacity=".13" />
      <path d="M16 60a39 39 0 0178 0" stroke="currentColor" strokeWidth="6" />
      <rect x="8" y="49" width="94" height="27" rx="12" fill="currentColor" />
      <rect x="17" y="29" width="76" height="62" rx="27" fill="#d7e4ff" />
      <rect x="17" y="27" width="76" height="58" rx="27" fill="white" />
      <rect x="24" y="39" width="62" height="39" rx="18" fill="#212d67" />
      <path d="M31 54q2-9 12-9h18" stroke="#45579c" strokeWidth="3" strokeLinecap="round" />
      <path d="M42 56v7m26-7v7" stroke="#8befff" strokeWidth="6" strokeLinecap="round" />
      <path d="M51 65q4 4 8 0" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
      {agent.ownerType === 'system' ? (
        <g>
          <path d="M55 28V17M92 70q-1 17-22 17" stroke="currentColor" strokeWidth="4" />
          <circle cx="55" cy="13" r="7" fill="#ffac45" />
          <rect x="59" y="82" width="16" height="9" rx="4.5" fill="currentColor" />
        </g>
      ) : (
        <g>
          <path d="M33 21v11q22 10 44 0V21" fill="#463399" />
          <path d="M20 19 55 6l35 13-35 12z" fill="currentColor" />
          <path d="m55 19 27 3v13" stroke="#ffb353" strokeWidth="3" />
          <circle cx="82" cy="36" r="3.5" fill="#ffb353" />
        </g>
      )}
    </svg>
    {agent.previewUrl && <img src={agent.previewUrl} alt="" onError={(e) => { e.currentTarget.hidden = true; }} />}
  </span>
);
