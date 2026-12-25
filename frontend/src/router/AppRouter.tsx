import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Result, Button, Spin } from 'antd';
import { useAuth } from '@/contexts/AuthContext';
import type { ModulePermissionKey } from '@/types/auth';
import type { DialogueSnapshot } from '@/hooks/useDigitalHumanDialogue';
import { LoginPage } from '@/pages/LoginPage';
import { ClientLoadingPage } from '@/pages/client/ClientLoadingPage';
import { ClientResourcesPage } from '@/pages/client/ClientResourcesPage';
import { ResourceViewerPage } from '@/pages/client/ResourceViewerPage';
import { ClientAgentsPage } from '@/pages/client/ClientAgentsPage';
import { ClientSettingsPage } from '@/pages/client/ClientSettingsPage';
import { ClientRulesPage } from '@/pages/client/ClientRulesPage';
import { AdminLayout } from '@/components/AdminLayout';
import { DigitalHumanFormPage } from '@/pages/admin/DigitalHumanFormPage';
import { UserManagementPage } from '@/pages/admin/UserManagementPage';
import { DigitalHumanManagementPage } from '@/pages/admin/DigitalHumanManagementPage';
import { AssetLibraryPage } from '@/pages/admin/AssetLibraryPage';
import { VoiceManagementPage } from '@/pages/admin/VoiceManagementPage';
import { KnowledgeManagementPage } from '@/pages/admin/KnowledgeManagementPage';
import { AgentManagementPage } from '@/pages/admin/AgentManagementPage';
import { ClientVersionPage } from '@/pages/admin/ClientVersionPage';

// 登录时不预加载 Three.js 与图表库。页面分包加载失败时允许刷新重试。
function PageUnavailable() {
  return (
    <Result status="warning" title="页面资源加载失败" subTitle="请检查网络，恢复后重新加载页面。"
      extra={<Button type="primary" onClick={() => window.location.reload()}>重新加载</Button>} />
  );
}

function lazyPage<Props extends object>(load: () => Promise<React.FC<Props>>) {
  return React.lazy<React.FC<Props>>(async () => ({ default: await load().catch(() => PageUnavailable) }));
}

const ClientHomePage = lazyPage(async () => (await import('@/pages/client/ClientHomePage')).ClientHomePage);
const DashboardPage = lazyPage(async () => (await import('@/pages/admin/DashboardPage')).DashboardPage);
const ResourceManagementPage = lazyPage(async () => (await import('@/pages/admin/ResourceManagementPage')).ResourceManagementPage);

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const RequireAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAdmin } = useAuth();
  if (!isAdmin) {
    return (
      <Result
        status="403"
        title="403"
        subTitle="仅系统管理员可访问该页面"
        extra={
          <Button type="primary" href="/admin">
            返回首页
          </Button>
        }
      />
    );
  }
  return <>{children}</>;
};

const RequirePermission: React.FC<{ perm: ModulePermissionKey; children: React.ReactNode }> = ({
  perm,
  children,
}) => {
  const { hasPermission } = useAuth();
  if (!hasPermission(perm)) {
    return (
      <Result
        status="403"
        title="无访问权限"
        subTitle="当前账号未开通该模块权限，请联系管理员分配"
      />
    );
  }
  return <>{children}</>;
};

export const AppRouter: React.FC = () => {
  const loading = (
    <div role="status" style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh' }}>
      <Spin size="large" aria-label="正在加载页面" />
    </div>
  );
  return (
    <React.Suspense fallback={loading}>
      <AppRoutes />
    </React.Suspense>
  );
};

const AppRoutes: React.FC = () => {
  const dialogueMemory = React.useRef<DialogueSnapshot | null>(null);
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/client/loading"
        element={
          <RequireAuth>
            <ClientLoadingPage />
          </RequireAuth>
        }
      />
      <Route
        path="/client"
        element={
          <RequireAuth>
            <ClientHomePage memory={dialogueMemory} />
          </RequireAuth>
        }
      />
      <Route
        path="/client/resources"
        element={
          <RequireAuth>
            <ClientResourcesPage />
          </RequireAuth>
        }
      />
      <Route
        path="/client/resources/:type/:id"
        element={
          <RequireAuth>
            <ResourceViewerPage />
          </RequireAuth>
        }
      />
      <Route
        path="/client/agents"
        element={
          <RequireAuth>
            <ClientAgentsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/client/settings"
        element={
          <RequireAuth>
            <ClientSettingsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/client/rules"
        element={
          <RequireAuth>
            <ClientRulesPage />
          </RequireAuth>
        }
      />

      <Route
        path="/admin"
        element={
          <RequireAuth>
            <AdminLayout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route
          path="users"
          element={
            <RequireAdmin>
              <UserManagementPage />
            </RequireAdmin>
          }
        />
        <Route
          path="digital-humans"
          element={
            <RequirePermission perm="digital_human">
              <DigitalHumanManagementPage />
            </RequirePermission>
          }
        />
        <Route
          path="digital-humans/new"
          element={
            <RequirePermission perm="digital_human">
              <DigitalHumanFormPage />
            </RequirePermission>
          }
        />
        <Route
          path="digital-humans/:id/form"
          element={
            <RequirePermission perm="digital_human">
              <DigitalHumanFormPage />
            </RequirePermission>
          }
        />
        <Route
          path="avatars"
          element={
            <RequirePermission perm="avatar">
              <AssetLibraryPage kind="avatar" />
            </RequirePermission>
          }
        />
        <Route
          path="backgrounds"
          element={
            <RequirePermission perm="background">
              <AssetLibraryPage kind="background" />
            </RequirePermission>
          }
        />
        <Route
          path="voices"
          element={
            <RequirePermission perm="voice">
              <VoiceManagementPage />
            </RequirePermission>
          }
        />
        <Route
          path="knowledge/doc"
          element={
            <RequirePermission perm="knowledge_doc">
              <KnowledgeManagementPage kbType="doc" />
            </RequirePermission>
          }
        />
        <Route
          path="knowledge/qa"
          element={
            <RequirePermission perm="knowledge_qa">
              <KnowledgeManagementPage kbType="qa" />
            </RequirePermission>
          }
        />
        <Route
          path="resources/video"
          element={
            <RequirePermission perm="resource_video">
              <ResourceManagementPage resourceType="video" />
            </RequirePermission>
          }
        />
        <Route
          path="resources/doc"
          element={
            <RequirePermission perm="resource_doc">
              <ResourceManagementPage resourceType="doc" />
            </RequirePermission>
          }
        />
        <Route
          path="resources/model3d"
          element={
            <RequirePermission perm="resource_3d">
              <ResourceManagementPage resourceType="model3d" />
            </RequirePermission>
          }
        />
        <Route
          path="agents"
          element={
            <RequirePermission perm="agent">
              <AgentManagementPage />
            </RequirePermission>
          }
        />
        <Route
          path="client-versions"
          element={
            <RequireAdmin>
              <ClientVersionPage />
            </RequireAdmin>
          }
        />
      </Route>

      {/* 用户工作台别名：静态稿 workspace/* 对应同一套按角色切换的页面组件 */}
      <Route
        path="/workspace"
        element={
          <RequireAuth>
            <AdminLayout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="digital-humans" element={<Navigate to="/admin/digital-humans" replace />} />
        <Route path="digital-humans/new" element={<Navigate to="/admin/digital-humans/new" replace />} />
        <Route path="avatars" element={<Navigate to="/admin/avatars" replace />} />
        <Route path="backgrounds" element={<Navigate to="/admin/backgrounds" replace />} />
        <Route path="voices" element={<Navigate to="/admin/voices" replace />} />
        <Route path="knowledge-docs" element={<Navigate to="/admin/knowledge/doc" replace />} />
        <Route path="knowledge-qa" element={<Navigate to="/admin/knowledge/qa" replace />} />
        <Route path="resources-video" element={<Navigate to="/admin/resources/video" replace />} />
        <Route path="resources-doc" element={<Navigate to="/admin/resources/doc" replace />} />
        <Route path="resources-3d" element={<Navigate to="/admin/resources/model3d" replace />} />
        <Route path="agents" element={<Navigate to="/admin/agents" replace />} />
      </Route>

      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
};
