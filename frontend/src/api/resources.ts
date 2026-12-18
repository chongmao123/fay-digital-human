import { http, USE_MOCK } from './http';
import { mockResources } from './mockData';
import type { EnableStatus, ResourceItem, ResourceType } from '@/types/digitalHuman';

export const resourcesApi = {
  async list(resourceType?: ResourceType): Promise<ResourceItem[]> {
    if (USE_MOCK) {
      return resourceType
        ? mockResources.filter((r) => r.resourceType === resourceType)
        : [...mockResources];
    }
    return http.get('/resources', { params: { resourceType } });
  },

  async create(payload: Omit<ResourceItem, 'id' | 'createdAt' | 'status'>): Promise<ResourceItem> {
    if (USE_MOCK) {
      const created: ResourceItem = {
        ...payload,
        id: `res-${Date.now()}`,
        status: 'enabled',
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockResources.push(created);
      return created;
    }
    return http.post('/resources', payload);
  },

  async update(id: string, payload: Partial<ResourceItem>): Promise<ResourceItem> {
    if (USE_MOCK) {
      const idx = mockResources.findIndex((r) => r.id === id);
      if (idx < 0) throw new Error('资源不存在');
      mockResources[idx] = { ...mockResources[idx], ...payload };
      return mockResources[idx];
    }
    return http.put(`/resources/${id}`, payload);
  },

  async toggleStatus(id: string, status: EnableStatus): Promise<void> {
    if (USE_MOCK) {
      const item = mockResources.find((r) => r.id === id);
      if (item) item.status = status;
      return;
    }
    return http.patch(`/resources/${id}/status`, { status });
  },

  async remove(id: string): Promise<void> {
    if (USE_MOCK) {
      const idx = mockResources.findIndex((r) => r.id === id);
      if (idx >= 0) mockResources.splice(idx, 1);
      return;
    }
    return http.delete(`/resources/${id}`);
  },
};
