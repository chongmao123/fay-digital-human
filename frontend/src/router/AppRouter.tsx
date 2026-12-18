import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Result, Button } from 'antd';
import { useAuth } from '@/contexts/AuthContext';
import type { ModulePermissionKey } from '@/types/auth';
import { LoginPage } from '@/pages/LoginPage';
import { ClientLoadingPage } from '@/pages/client/ClientLoadingPage';
import { ClientHomePage } from '@/pages/client/ClientHomePage';
import { AdminLayout } from '@/components/AdminLayout';
import { DashboardPage } from '@/pages/admin/DashboardPage';
import { UserManagementPage } from '@/pages/admin/UserManagementPage';
import { DigitalHumanManagementPage } from '@/pages/admin/DigitalHumanManagementPage';
import { AssetLibraryPage } from '@/pages/admin/AssetLibraryPage';
import { VoiceManagementPage } from '@/pages/admin/VoiceManagementPage';
import { KnowledgeManagementPage } from '@/pages/admin/KnowledgeManagementPage';
import { ResourceManagementPage } from '@/pages/admin/ResourceManagementPage';
import { AgentManagementPage } from '@/pages/admin/AgentManagementPage';
import { ClientVersionPage } from '@/pages/admin/ClientVersionPage';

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
            <ClientHomePage />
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

      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
};
