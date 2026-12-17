import axios from 'axios';
import { loadAuthSession } from '@/utils/storage';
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
  const session = loadAuthSession();
  if (session?.token) {
    config.headers.Authorization = `Bearer ${session.token}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response.data,
  (error) => Promise.reject(normalizeAxiosError(error)),
);
