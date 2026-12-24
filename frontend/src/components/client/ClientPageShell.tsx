import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  AppstoreOutlined, ArrowLeftOutlined, QuestionCircleOutlined, RobotOutlined, SettingOutlined,
} from '@ant-design/icons';
import amberMark from '@/assets/amber-mark.svg';
import '@/styles/client-pages.css';

interface ClientPageShellProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  state?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  showBack?: boolean;
}

const NAV_ITEMS = [
  { label: '资源库', href: '/client/resources', icon: AppstoreOutlined },
  { label: '智能体', href: '/client/agents', icon: RobotOutlined },
  { label: '使用说明', href: '/client/rules', icon: QuestionCircleOutlined },
  { label: '设置', href: '/client/settings', icon: SettingOutlined },
];

export const ClientPageShell: React.FC<ClientPageShellProps> = ({
  eyebrow, title, subtitle, state, actions, children, showBack = true,
}) => (
  <div className="ap-page">
    <header className="ap-header">
      <Link to="/client" className="ap-brand" aria-label="琥珀 AI 数字人主页">
        <img src={amberMark} alt="" width="36" height="36" />
        琥珀 AI 数字人
      </Link>
      <nav aria-label="客户端导航">
        {NAV_ITEMS.map(({ label, href, icon: Icon }) => (
          <NavLink key={href} to={href}><Icon aria-hidden="true" />{label}</NavLink>
        ))}
      </nav>
      {showBack && <Link className="ap-back" to="/client"><ArrowLeftOutlined />返回对话</Link>}
    </header>
    <main className="ap-main">
      <div className="ap-heading">
        <div>
          {eyebrow && <p className="ap-eyebrow">{eyebrow}</p>}
          <div className="ap-title"><h1>{title}</h1>{state}</div>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </main>
  </div>
);

export default ClientPageShell;
