import { http, USE_MOCK } from './http';
import { visibleItems } from '@/utils/ownership';
import { mockDocFiles, mockKnowledgeBases, mockQaPairs } from './mockData';
import type { EnableStatus, KnowledgeBase, KnowledgeDocFile, KnowledgeQaPair } from '@/types/digitalHuman';

export const knowledgeApi = {
  async list(kbType: 'doc' | 'qa'): Promise<KnowledgeBase[]> {
    const items = USE_MOCK
      ? mockKnowledgeBases.filter((k) => k.kbType === kbType)
      : await http.get<unknown, KnowledgeBase[]>('/knowledge-bases', { params: { kbType } });
    return visibleItems(items);
  },

  async create(payload: Omit<KnowledgeBase, 'id' | 'createdAt' | 'status' | 'itemCount'>): Promise<KnowledgeBase> {
    if (USE_MOCK) {
      const kb: KnowledgeBase = {
        ...payload,
        id: `kb-${Date.now()}`,
        itemCount: 0,
        status: 'enabled',
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockKnowledgeBases.push(kb);
      return kb;
    }
    return http.post('/knowledge-bases', payload);
  },

  async update(id: string, payload: Partial<KnowledgeBase>): Promise<KnowledgeBase> {
    if (USE_MOCK) {
      const idx = mockKnowledgeBases.findIndex((k) => k.id === id);
      if (idx < 0) throw new Error('知识库不存在');
      mockKnowledgeBases[idx] = { ...mockKnowledgeBases[idx], ...payload };
      return mockKnowledgeBases[idx];
    }
    return http.put(`/knowledge-bases/${id}`, payload);
  },

  async toggleStatus(id: string, status: EnableStatus): Promise<void> {
    if (USE_MOCK) {
      const item = mockKnowledgeBases.find((k) => k.id === id);
      if (item) item.status = status;
      return;
    }
    return http.patch(`/knowledge-bases/${id}/status`, { status });
  },

  async remove(id: string): Promise<void> {
    if (USE_MOCK) {
      const idx = mockKnowledgeBases.findIndex((k) => k.id === id);
      if (idx >= 0) mockKnowledgeBases.splice(idx, 1);
      return;
    }
    return http.delete(`/knowledge-bases/${id}`);
  },

  async listDocFiles(kbId: string): Promise<KnowledgeDocFile[]> {
    if (USE_MOCK) return mockDocFiles.filter((f) => f.kbId === kbId);
    return http.get(`/knowledge-bases/${kbId}/files`);
  },

  async addDocFile(kbId: string, file: Omit<KnowledgeDocFile, 'id' | 'kbId' | 'createdAt'>): Promise<KnowledgeDocFile> {
    if (USE_MOCK) {
      const created: KnowledgeDocFile = {
        ...file,
        id: `df-${Date.now()}`,
        kbId,
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockDocFiles.push(created);
      const kb = mockKnowledgeBases.find((k) => k.id === kbId);
      if (kb) kb.itemCount += 1;
      return created;
    }
    return http.post(`/knowledge-bases/${kbId}/files`, file);
  },

  async removeDocFile(kbId: string, fileId: string): Promise<void> {
    if (USE_MOCK) {
      const idx = mockDocFiles.findIndex((f) => f.id === fileId);
      if (idx >= 0) mockDocFiles.splice(idx, 1);
      const kb = mockKnowledgeBases.find((k) => k.id === kbId);
      if (kb && kb.itemCount > 0) kb.itemCount -= 1;
      return;
    }
    return http.delete(`/knowledge-bases/${kbId}/files/${fileId}`);
  },

  async listQaPairs(kbId: string): Promise<KnowledgeQaPair[]> {
    if (USE_MOCK) return mockQaPairs.filter((q) => q.kbId === kbId);
    return http.get(`/knowledge-bases/${kbId}/qa`);
  },

  async addQaPair(kbId: string, payload: { question: string; answer: string }): Promise<KnowledgeQaPair> {
    if (USE_MOCK) {
      const created: KnowledgeQaPair = {
        ...payload,
        id: `qa-${Date.now()}`,
        kbId,
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockQaPairs.push(created);
      const kb = mockKnowledgeBases.find((k) => k.id === kbId);
      if (kb) kb.itemCount += 1;
      return created;
    }
    return http.post(`/knowledge-bases/${kbId}/qa`, payload);
  },

  async batchDeleteQaPairs(kbId: string, ids: string[]): Promise<void> {
    if (USE_MOCK) {
      for (let i = mockQaPairs.length - 1; i >= 0; i -= 1) {
        if (mockQaPairs[i].kbId === kbId && ids.includes(mockQaPairs[i].id)) {
          mockQaPairs.splice(i, 1);
        }
      }
      const kb = mockKnowledgeBases.find((k) => k.id === kbId);
      if (kb) kb.itemCount = mockQaPairs.filter((q) => q.kbId === kbId).length;
      return;
    }
    return http.post(`/knowledge-bases/${kbId}/qa/batch-delete`, { ids });
  },
};
