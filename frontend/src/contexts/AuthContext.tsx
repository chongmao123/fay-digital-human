import React, { useCallback, useContext, useMemo, useState } from 'react';
import { authApi } from '@/api/auth';
import type { AuthSession, LoginPayload, ModulePermissionKey } from '@/types/auth';
import {
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
  saveClientCredential,
} from '@/utils/storage';
import { AuthContext, type AuthContextValue } from './authContextStore';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<AuthSession | null>(() => loadAuthSession());

  const login = useCallback(async (payload: LoginPayload) => {
    const nextSession = await authApi.login(payload);
    saveAuthSession(nextSession);
    if (payload.terminal === 'client') {
      saveClientCredential({ account: payload.account, password: payload.password });
    }
    setSession(nextSession);
    return nextSession;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearAuthSession();
      setSession(null);
    }
  }, []);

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

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth 必须在 AuthProvider 内使用');
  }
  return ctx;
}
