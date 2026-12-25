import axios from 'axios';
import { clearAuthSession, loadAuthSession, SESSION_EXPIRED_EVENT } from '@/utils/storage';
import { normalizeAxiosError } from '@/utils/errorMessages';

export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';

/**
 * 统一请求实例：所有后端接口统一走 /api/**（开发期由 Vite 代理到后端端口）
 */
export const http = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

http.interceptors.request.use((config) => {
  if (config.url === '/auth/login') return config;
  const session = loadAuthSession();
  if (session?.token) {
    config.headers.Authorization = `Bearer ${session.token}`;
  }
  return config;
}, undefined, { synchronous: true });

http.interceptors.response.use(
  (response) => response.data,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      // 避免旧请求的 401 把刚登录的另一个账号挤下线。
      const token = loadAuthSession()?.token;
      if (token && error.config?.headers.Authorization === `Bearer ${token}`) {
        clearAuthSession();
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      }
    }
    return Promise.reject(normalizeAxiosError(error));
  },
);
