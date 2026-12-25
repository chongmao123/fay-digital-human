import { http, USE_MOCK } from './http';
import { visibleItems } from '@/utils/ownership';
import { mockAgents, mockClientVersions } from './mockData';
import type { AgentItem, ClientVersionItem, EnableStatus } from '@/types/digitalHuman';

export const agentsApi = {
  async list(): Promise<AgentItem[]> {
    return visibleItems(USE_MOCK ? mockAgents : await http.get<unknown, AgentItem[]>('/agents'));
  },

  async create(payload: Omit<AgentItem, 'id' | 'createdAt' | 'status' | 'trainingFilesCount'>): Promise<AgentItem> {
    if (USE_MOCK) {
      const item: AgentItem = {
        ...payload,
        id: `ag-${Date.now()}`,
        trainingFilesCount: 0,
        status: 'enabled',
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockAgents.push(item);
      return item;
    }
    return http.post('/agents', payload);
  },

  async update(id: string, payload: Partial<AgentItem>): Promise<AgentItem> {
    if (USE_MOCK) {
      const idx = mockAgents.findIndex((a) => a.id === id);
      if (idx < 0) throw new Error('智能体不存在');
      mockAgents[idx] = { ...mockAgents[idx], ...payload };
      return mockAgents[idx];
    }
    return http.put(`/agents/${id}`, payload);
  },

  async toggleStatus(id: string, status: EnableStatus): Promise<void> {
    if (USE_MOCK) {
      const item = mockAgents.find((a) => a.id === id);
      if (item) item.status = status;
      return;
    }
    return http.patch(`/agents/${id}/status`, { status });
  },

  async remove(id: string): Promise<void> {
    if (USE_MOCK) {
      const idx = mockAgents.findIndex((a) => a.id === id);
      if (idx >= 0) mockAgents.splice(idx, 1);
      return;
    }
    return http.delete(`/agents/${id}`);
  },
};

export const clientVersionsApi = {
  async list(): Promise<ClientVersionItem[]> {
    if (USE_MOCK) return [...mockClientVersions];
    return http.get('/client-versions');
  },

  async create(payload: Omit<ClientVersionItem, 'id' | 'createdAt'>): Promise<ClientVersionItem> {
    if (USE_MOCK) {
      const created: ClientVersionItem = {
        ...payload,
        id: `ver-${Date.now()}`,
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockClientVersions.push(created);
      return created;
    }
    return http.post('/client-versions', payload);
  },

  async update(id: string, payload: Partial<ClientVersionItem>): Promise<ClientVersionItem> {
    if (USE_MOCK) {
      const idx = mockClientVersions.findIndex((v) => v.id === id);
      if (idx < 0) throw new Error('客户端版本不存在');
      mockClientVersions[idx] = { ...mockClientVersions[idx], ...payload };
      return mockClientVersions[idx];
    }
    return http.put(`/client-versions/${id}`, payload);
  },

  async remove(id: string): Promise<void> {
    if (USE_MOCK) {
      const idx = mockClientVersions.findIndex((v) => v.id === id);
      if (idx >= 0) mockClientVersions.splice(idx, 1);
      return;
    }
    return http.delete(`/client-versions/${id}`);
  },
};
