import { createContext } from 'react';
import type { AuthSession, LoginPayload, ModulePermissionKey, UserAccount } from '@/types/auth';

export interface AuthContextValue {
  session: AuthSession | null;
  user: UserAccount | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  hasPermission: (key: ModulePermissionKey) => boolean;
  login: (payload: LoginPayload) => Promise<AuthSession>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
