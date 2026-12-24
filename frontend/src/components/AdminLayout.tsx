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
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PictureOutlined,
  RightOutlined,
  RobotOutlined,
  SkinOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Avatar, Button, ConfigProvider, Drawer, Grid, Layout, Menu } from 'antd';
import type { MenuProps } from 'antd';
import { useAuth } from '@/contexts/AuthContext';
import amberMark from '@/assets/amber-mark.svg';
import '@/styles/admin-shell.css';

const { Header, Sider, Content } = Layout;

// 工作台别名只参与菜单高亮，跳转继续走原有的权限路由。
const workspaceAliases: Record<string, string> = {
  '/workspace/dashboard': '/admin',
  '/workspace/knowledge-docs': '/admin/knowledge/doc',
  '/workspace/knowledge-qa': '/admin/knowledge/qa',
  '/workspace/resources-video': '/admin/resources/video',
  '/workspace/resources-doc': '/admin/resources/doc',
  '/workspace/resources-3d': '/admin/resources/model3d',
};

export const AdminLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin, hasPermission, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const mobile = Grid.useBreakpoint().lg === false;
  const pathname = location.pathname.replace(/\/$/, '');
  const activePath = workspaceAliases[pathname] ?? pathname.replace(/^\/workspace/, '/admin');
  const selectedKey = activePath.startsWith('/admin/digital-humans/') ? '/admin/digital-humans' : activePath;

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
      resChildren.push({ key: '/admin/resources/model3d', label: '3D 模型资源' });
    }
    if (resChildren.length > 0) {
      items.push({
        key: 'res-group',
        icon: <AppstoreOutlined />,
        label: '资源管理',
        children: resChildren,
      });
    }

    if (hasPermission('agent')) {
      items.push({
        key: '/admin/agents',
        icon: <RobotOutlined />,
        label: '智能体管理',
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

  const selectedItem = menuItems
    ?.flatMap((item) => item && 'children' in item ? item.children ?? [] : [item])
    .find((item) => item?.key === selectedKey);
  const pageTitle = selectedItem && 'label' in selectedItem ? selectedItem.label : null;
  const expanded = mobile ? drawerOpen : !collapsed;
  const brand = (
    <div className="admin-brand">
      <img src={amberMark} width="34" height="34" alt="" />
      {(mobile || !collapsed) && <span>琥珀 AI 数字人</span>}
    </div>
  );
  const navigation = (
    <nav className="admin-navigation" aria-label="管理端导航">
      <Menu
        theme="light"
        mode="inline"
        inlineIndent={18}
        selectedKeys={[selectedKey]}
        defaultOpenKeys={['kb-group', 'res-group']}
        items={menuItems}
        onClick={({ key }) => {
          setDrawerOpen(false);
          navigate(key);
        }}
      />
    </nav>
  );

  return (
    <ConfigProvider theme={{
      token: {
        colorPrimary: '#445ee9',
        colorText: '#344568',
        colorTextHeading: '#18294d',
        colorTextSecondary: '#687996',
        colorBorder: '#dce4f0',
        colorBorderSecondary: '#e9eef7',
        borderRadius: 10,
        fontSize: 14,
      },
      components: {
        Menu: {
          itemColor: '#536581', itemSelectedColor: '#405ae0', itemSelectedBg: '#edf1ff',
          itemHoverBg: '#f4f7fd', itemHoverColor: '#304bcc', subMenuItemBg: 'transparent',
          itemHeight: 41, itemMarginBlock: 3, itemMarginInline: 12, iconSize: 17, iconMarginInlineEnd: 12,
        },
      },
    }}>
      <Layout className="amber-admin">
        {mobile ? (
          <Drawer
            title={brand}
            placement="left"
            size={268}
            getContainer={false}
            rootStyle={{ position: 'fixed' }}
            styles={{ body: { padding: 0 } }}
            open={drawerOpen}
            onClose={() => setDrawerOpen(false)}
          >
            {navigation}
          </Drawer>
        ) : (
          <Sider collapsed={collapsed} width={232} theme="light" trigger={null}>
            {brand}
            {navigation}
          </Sider>
        )}
        <Layout>
          <Header className="admin-topbar">
            <div className="admin-breadcrumb">
              <Button
                type="text"
                aria-label={expanded ? '收起导航' : '展开导航'}
                aria-expanded={expanded}
                icon={expanded ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
                onClick={() => mobile ? setDrawerOpen(!drawerOpen) : setCollapsed(!collapsed)}
              />
              {!mobile && <><span>{isAdmin ? '管理控制台' : '个人工作台'}</span><RightOutlined /></>}
              <strong className="hp-ellipsis">{pageTitle}</strong>
            </div>
            <div className="admin-actions">
              <Button
                className="admin-open-client"
                icon={<DesktopOutlined />}
                aria-label="打开 3D 客户端"
                onClick={() => navigate('/client/loading')}
              >
                <span>打开 3D 客户端</span>
              </Button>
              <div className="admin-account" title={user?.username}>
                <Avatar size={34}>{user?.username?.[0] || 'U'}</Avatar>
                <span className="hp-ellipsis">{user?.username}</span>
              </div>
              <Button type="text" icon={<LogoutOutlined />} onClick={handleLogout} aria-label="退出登录" title="退出登录" />
            </div>
          </Header>
          <Content className={activePath === '/admin' ? 'admin-overview' : 'admin-content'}>
            <Outlet />
          </Content>
        </Layout>
      </Layout>
    </ConfigProvider>
  );
};
