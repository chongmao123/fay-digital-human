import { http, USE_MOCK } from './http';
import { mockDigitalHumans } from './mockData';
import type { DigitalHumanConfig, EnableStatus } from '@/types/digitalHuman';
import type { UserAccount } from '@/types/auth';
import { canEditItem, visibleItems } from '@/utils/ownership';

export function canManageHuman(user: UserAccount | null | undefined, human: DigitalHumanConfig) {
  return !!user && (user.role === 'admin' || user.permissions.includes('digital_human')) && canEditItem(user, human);
}

export const digitalHumanApi = {
  async list(): Promise<DigitalHumanConfig[]> {
    const items = USE_MOCK ? mockDigitalHumans : await http.get<unknown, DigitalHumanConfig[]>('/digital-humans');
    return visibleItems(items);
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
