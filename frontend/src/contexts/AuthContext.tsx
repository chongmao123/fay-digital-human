import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { message } from 'antd';
import { authApi } from '@/api/auth';
import { USE_MOCK } from '@/api/http';
import type { AuthSession, LoginPayload, ModulePermissionKey } from '@/types/auth';
import {
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
  AUTH_STORAGE_KEY,
  SESSION_EXPIRED_EVENT,
} from '@/utils/storage';
import { AuthContext, type AuthContextValue } from './authContextStore';

function restoreSession() {
  const saved = loadAuthSession();
  if (saved && saved.token.startsWith('mock-jwt-') !== USE_MOCK) {
    clearAuthSession();
    return null;
  }
  return saved;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<AuthSession | null>(restoreSession);
  const queryClient = useQueryClient();
  const [msgApi, contextHolder] = message.useMessage();

  useEffect(() => {
    let timer: number | undefined;
    const sync = (event?: Event) => {
      if (event instanceof StorageEvent && event.key && event.key !== AUTH_STORAGE_KEY) return;
      window.clearTimeout(timer);
      const current = restoreSession();
      if (current?.token !== session?.token || current?.expiresAt !== session?.expiresAt) {
        queryClient.clear();
        setSession(current);
        if (session && !current && !(event instanceof StorageEvent)) {
          msgApi.warning('登录已过期，请重新登录');
        }
      } else if (current) {
        // 30 天超过浏览器单次定时器上限，分段等待，同时兼顾休眠唤醒。
        timer = window.setTimeout(sync, Math.min(current.expiresAt - Date.now(), 2_147_483_647));
      }
    };
    sync();
    window.addEventListener('focus', sync);
    window.addEventListener('storage', sync);
    window.addEventListener(SESSION_EXPIRED_EVENT, sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener(SESSION_EXPIRED_EVENT, sync);
    };
  }, [session, queryClient, msgApi]);

  const login = useCallback(async (payload: LoginPayload) => {
    const result = await authApi.login(payload);
    const nextSession = { ...result, terminal: payload.terminal, remember30Days: Boolean(payload.remember30Days && result.remember30Days) };
    saveAuthSession(nextSession);
    queryClient.clear();
    setSession(nextSession);
    return nextSession;
  }, [queryClient]);

  const logout = useCallback(async () => {
    // 请求拦截器会同步附带旧令牌，本地退出不等待网络响应。
    void authApi.logout().catch(() => {
      msgApi.warning('已退出本机，服务端会话未能确认注销');
    });
    clearAuthSession();
    queryClient.clear();
    setSession(null);
  }, [queryClient, msgApi]);

  const isAdmin = session?.user.role === 'admin';

  const hasPermission = useCallback(
    (key: ModulePermissionKey) => {
      if (!session) return false;
      if (session.user.role === 'admin') return true;
      return session.user.permissions.includes(key);
    },
    [session],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.token),
      isAdmin,
      hasPermission,
      login,
      logout,
    }),
    [session, isAdmin, hasPermission, login, logout],
  );

  return (
    <AuthContext.Provider value={value}>
      {contextHolder}
      <React.Fragment key={session?.user.id}>{children}</React.Fragment>
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth 必须在 AuthProvider 内使用');
  }
  return ctx;
}
