import { http, USE_MOCK } from './http';
import {
  mockAdminOverview,
  mockModelRuntime,
  mockStorageUsage,
  mockUsageTrend,
  mockUserWorkbench,
} from './mockData';
import type {
  AdminOverviewStats,
  ModelRuntimeItem,
  StorageUsageStats,
  UsageTrendPoint,
  UserWorkbenchStats,
} from '@/types/dashboard';

export const dashboardApi = {
  async getAdminOverview(): Promise<AdminOverviewStats> {
    if (USE_MOCK) return { ...mockAdminOverview };
    return http.get('/dashboard/admin/overview');
  },

  async getUsageTrend(params: { range: 'day' | 'month' | 'year' | 'custom'; digitalHumanId?: string }): Promise<UsageTrendPoint[]> {
    if (USE_MOCK) {
      const factor = params.range === 'day' ? 1 : params.range === 'month' ? 6 : 24;
      return mockUsageTrend.map((p) => ({
        date: p.date,
        interactions: Math.round(p.interactions * factor),
      }));
    }
    return http.get('/dashboard/usage-trend', { params });
  },

  async getModelRuntime(range: 'today' | '7d' | '30d' | 'custom'): Promise<ModelRuntimeItem[]> {
    if (USE_MOCK) {
      const mult = range === 'today' ? 1 : range === '7d' ? 6 : 22;
      return mockModelRuntime.map((m) => ({
        ...m,
        callCount: Math.round(m.callCount * (mult / 6)),
        tokenCount: Math.round(m.tokenCount * (mult / 6)),
      }));
    }
    return http.get('/dashboard/admin/models', { params: { range } });
  },

  async getStorageUsage(): Promise<StorageUsageStats> {
    if (USE_MOCK) return { ...mockStorageUsage };
    return http.get('/dashboard/admin/storage');
  },

  async getUserWorkbench(): Promise<UserWorkbenchStats> {
    if (USE_MOCK) return { ...mockUserWorkbench };
    return http.get('/dashboard/user/workbench');
  },
};
