import React, { useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AppstoreOutlined,
  AudioOutlined,
  BookOutlined,
  CloudUploadOutlined,
  DashboardOutlined,
  DesktopOutlined,
  LogoutOutlined,
  PictureOutlined,
  RobotOutlined,
  SkinOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Layout, Menu, Space, Tag, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { useAuth } from '@/contexts/AuthContext';

const { Header, Sider, Content } = Layout;

export const AdminLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin, hasPermission, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  const menuItems = useMemo<MenuProps['items']>(() => {
    const items: MenuProps['items'] = [
      {
        key: '/admin',
        icon: <DashboardOutlined />,
        label: isAdmin ? '数据概览' : '工作台首页',
      },
    ];

    if (isAdmin) {
      items.push({
        key: '/admin/users',
        icon: <TeamOutlined />,
        label: '用户管理',
      });
    }

    if (hasPermission('digital_human')) {
      items.push({
        key: '/admin/digital-humans',
        icon: <UserOutlined />,
        label: '数字人管理',
      });
    }

    if (hasPermission('avatar')) {
      items.push({
        key: '/admin/avatars',
        icon: <SkinOutlined />,
        label: '形象管理',
      });
    }

    if (hasPermission('background')) {
      items.push({
        key: '/admin/backgrounds',
        icon: <PictureOutlined />,
        label: '背景管理',
      });
    }

    if (hasPermission('voice')) {
      items.push({
        key: '/admin/voices',
        icon: <AudioOutlined />,
        label: '声音管理',
      });
    }

    const kbChildren: NonNullable<MenuProps['items']> = [];
    if (hasPermission('knowledge_doc')) {
      kbChildren.push({ key: '/admin/knowledge/doc', label: '文档知识库' });
    }
    if (hasPermission('knowledge_qa')) {
      kbChildren.push({ key: '/admin/knowledge/qa', label: '问答知识库' });
    }
    if (kbChildren.length > 0) {
      items.push({
        key: 'kb-group',
        icon: <BookOutlined />,
        label: '知识库管理',
        children: kbChildren,
      });
    }

    const resChildren: NonNullable<MenuProps['items']> = [];
    if (hasPermission('resource_video')) {
      resChildren.push({ key: '/admin/resources/video', label: '视频资源' });
    }
    if (hasPermission('resource_doc')) {
      resChildren.push({ key: '/admin/resources/doc', label: '文档资源' });
    }
    if (hasPermission('resource_3d')) {
      resChildren.push({ key: '/admin/resources/model3d', label: '3D模型资源（二期）' });
    }
    if (resChildren.length > 0) {
      items.push({
        key: 'res-group',
        icon: <AppstoreOutlined />,
        label: '资源管理（二期）',
        children: resChildren,
      });
    }

    if (hasPermission('agent')) {
      items.push({
        key: '/admin/agents',
        icon: <RobotOutlined />,
        label: '智能体管理（二期）',
      });
    }

    if (isAdmin) {
      items.push({
        key: '/admin/client-versions',
        icon: <CloudUploadOutlined />,
        label: '客户端热更新管理',
      });
    }

    return items;
  }, [hasPermission, isAdmin]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        width={232}
        theme="light"
      >
        <div style={{ height: 60, display: 'flex', alignItems: 'center', padding: '0 16px', borderBottom: '1px solid var(--hp-line)' }}>
          <span className="hp-brand" style={{ minWidth: 0 }}>
            <span className="hp-logo hp-logo--sm" aria-hidden="true" />
            {!collapsed && <span className="hp-ellipsis"><b>琥珀</b><small>AI 数字人 · 管理端</small></span>}
          </span>
        </div>
        <Menu
          theme="light"
          mode="inline"
          selectedKeys={[location.pathname]}
          defaultOpenKeys={['kb-group', 'res-group']}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>

      <Layout>
        <Header
          style={{
            background: '#fff',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          <Space>
            <Typography.Text strong style={{ fontSize: 16 }}>
              {isAdmin ? '管理员控制台' : '用户个人工作台'}
            </Typography.Text>
            <Tag color={isAdmin ? 'red' : 'blue'}>{isAdmin ? '最高管理权限' : '普通用户'}</Tag>
          </Space>

          <Space size="middle">
            <Button
              type="primary"
              ghost
              icon={<DesktopOutlined />}
              onClick={() => navigate('/client/loading')}
            >
              打开 3D 客户端
            </Button>
            <Space>
              <Avatar style={{ backgroundColor: '#1677ff' }}>{user?.username?.[0] || 'U'}</Avatar>
              <span>{user?.username}</span>
            </Space>
            <Button icon={<LogoutOutlined />} onClick={handleLogout}>
              退出
            </Button>
          </Space>
        </Header>

        <Content style={{ margin: 20, padding: 20, background: '#fff', borderRadius: 22, boxShadow: '0 2px 4px rgba(15,23,42,.05), 0 18px 40px -22px rgba(15,23,42,.34)' }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};
