import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button, Space, Typography } from 'antd';

interface ClientPageShellProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  state?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  showBack?: boolean;
}

const NAV_ITEMS = [
  { key: 'main', label: '主舱', href: '/client' },
  { key: 'resources', label: '资源', href: '/client/resources' },
  { key: 'agents', label: '智能体', href: '/client/agents' },
  { key: 'rules', label: '规则', href: '/client/rules' },
  { key: 'settings', label: '设置', href: '/client/settings' },
];

export const ClientPageShell: React.FC<ClientPageShellProps> = ({
  eyebrow,
  title,
  subtitle,
  state,
  actions,
  children,
  showBack = true,
}) => (
  <div>
    <header className="hp-client-top">
      <div className="hp-row" style={{ minWidth: 0 }}>
        {showBack && (
          <Link to="/client">
            <Button size="small" icon={<ArrowLeftOutlined />}>返回主舱</Button>
          </Link>
        )}
        <span className="hp-brand">
          <span className="hp-logo" aria-hidden="true" />
          <span><b>琥珀</b><small>AI 数字人</small></span>
        </span>
      </div>
      <div className="hp-client-top-center hp-row">
        <span className="hp-tag hp-tag--blue">{import.meta.env.VITE_USE_MOCK !== 'false' ? 'Mock 联调' : '真实后端'}</span>
        {state}
      </div>
      <div className="hp-client-top-right">
        {NAV_ITEMS.map((item) => (
          <Link key={item.key} className="hp-btn hp-btn--sm" to={item.href}>{item.label}</Link>
        ))}
        {actions}
      </div>
    </header>

    <main className="hp-client-body">
      <div className="hp-client-wrap">
        <div className="hp-page-head">
          <div>
            <div className="hp-eyebrow">{eyebrow}</div>
            <h1 className="hp-page-title" style={{ marginTop: 6 }}>{title}</h1>
            {subtitle && <Typography.Paragraph className="hp-page-sub">{subtitle}</Typography.Paragraph>}
          </div>
          <Space wrap>{actions}</Space>
        </div>
        {children}
      </div>
    </main>
  </div>
);

export default ClientPageShell;
