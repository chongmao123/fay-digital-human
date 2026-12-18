import { http, USE_MOCK } from './http';
import { mockDigitalHumans } from './mockData';
import type { DigitalHumanConfig, EnableStatus } from '@/types/digitalHuman';

export const digitalHumanApi = {
  async list(): Promise<DigitalHumanConfig[]> {
    if (USE_MOCK) return [...mockDigitalHumans];
    return http.get('/digital-humans');
  },

  async create(payload: Omit<DigitalHumanConfig, 'id' | 'createdAt' | 'status'>): Promise<DigitalHumanConfig> {
    if (USE_MOCK) {
      const created: DigitalHumanConfig = {
        ...payload,
        id: `dh-${Date.now()}`,
        status: 'enabled',
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockDigitalHumans.push(created);
      return created;
    }
    return http.post('/digital-humans', payload);
  },

  async update(id: string, payload: Partial<DigitalHumanConfig>): Promise<DigitalHumanConfig> {
    if (USE_MOCK) {
      const idx = mockDigitalHumans.findIndex((d) => d.id === id);
      if (idx < 0) throw new Error('数字人不存在');
      mockDigitalHumans[idx] = { ...mockDigitalHumans[idx], ...payload };
      return mockDigitalHumans[idx];
    }
    return http.put(`/digital-humans/${id}`, payload);
  },

  async toggleStatus(id: string, status: EnableStatus): Promise<void> {
    if (USE_MOCK) {
      const target = mockDigitalHumans.find((d) => d.id === id);
      if (target) target.status = status;
      return;
    }
    return http.patch(`/digital-humans/${id}/status`, { status });
  },

  async remove(id: string): Promise<void> {
    if (USE_MOCK) {
      const idx = mockDigitalHumans.findIndex((d) => d.id === id);
      if (idx >= 0) mockDigitalHumans.splice(idx, 1);
      return;
    }
    return http.delete(`/digital-humans/${id}`);
  },
};
