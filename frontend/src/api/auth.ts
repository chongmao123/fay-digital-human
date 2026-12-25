import { http, USE_MOCK } from './http';
import { mockUsers } from './mockData';
import { loadAuthSession } from '@/utils/storage';
import type { AuthSession, LoginPayload, UserAccount } from '@/types/auth';

export const authApi = {
  async login(payload: LoginPayload): Promise<AuthSession> {
    if (USE_MOCK) {
      await new Promise((r) => setTimeout(r, 250));
      const matched = mockUsers.find((u) => u.account === payload.account.trim());
      if (!matched || !payload.password) throw new Error('请输入有效的演示账号和密码');
      if (matched.status === 'disabled') {
        throw new Error('当前账号已被禁用，请联系管理员');
      }
      const ttlMs = payload.remember30Days ? 30 * 24 * 3600 * 1000 : 12 * 3600 * 1000;
      return {
        token: `mock-jwt-${matched.id}-${Date.now()}`,
        user: matched,
        expiresAt: Date.now() + ttlMs,
        remember30Days: Boolean(payload.remember30Days),
      };
    }
    return http.post('/auth/login', payload);
  },

  async getCurrentUser(): Promise<UserAccount> {
    if (USE_MOCK) {
      const id = loadAuthSession()?.user.id;
      const user = mockUsers.find((item) => item.id === id);
      if (!user) throw new Error('登录已过期，请重新登录');
      return user;
    }
    return http.get('/auth/me');
  },

  async logout(): Promise<void> {
    if (USE_MOCK) return;
    return http.post('/auth/logout');
  },

  async listUsers(): Promise<UserAccount[]> {
    if (USE_MOCK) return [...mockUsers];
    return http.get('/users');
  },

  async createUser(data: Partial<UserAccount> & { password: string; weatherApiKey?: string }): Promise<UserAccount> {
    if (USE_MOCK) {
      const created: UserAccount = {
        id: `u-${Date.now()}`,
        username: data.username || '新用户',
        account: data.account || `user_${Date.now()}`,
        role: 'user',
        permissions: data.permissions || [],
        status: 'enabled',
        weatherCityCode: data.weatherCityCode,
        weatherApiKeyConfigured: Boolean(data.weatherApiKey),
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockUsers.push(created);
      return created;
    }
    return http.post('/users', data);
  },

  async updateUser(id: string, data: Partial<UserAccount> & { password?: string; weatherApiKey?: string }): Promise<UserAccount> {
    if (USE_MOCK) {
      const idx = mockUsers.findIndex((u) => u.id === id);
      if (idx >= 0) {
        mockUsers[idx] = {
          ...mockUsers[idx],
          ...data,
          weatherApiKeyConfigured: data.weatherApiKey ? true : mockUsers[idx].weatherApiKeyConfigured,
        };
        return mockUsers[idx];
      }
      throw new Error('用户不存在');
    }
    return http.put(`/users/${id}`, data);
  },

  async toggleUserStatus(id: string, status: 'enabled' | 'disabled'): Promise<void> {
    if (USE_MOCK) {
      const target = mockUsers.find((u) => u.id === id);
      if (target) target.status = status;
      return;
    }
    return http.patch(`/users/${id}/status`, { status });
  },

  async deleteUser(id: string): Promise<void> {
    if (USE_MOCK) {
      const idx = mockUsers.findIndex((u) => u.id === id);
      if (idx >= 0) mockUsers.splice(idx, 1);
      return;
    }
    return http.delete(`/users/${id}`);
  },
};
