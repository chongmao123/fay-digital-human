import { http, USE_MOCK } from './http';
import { visibleItems } from '@/utils/ownership';
import { mockAvatars, mockBackgrounds, mockVoices } from './mockData';
import type { AvatarAsset, BackgroundAsset, EnableStatus, VoiceAsset } from '@/types/digitalHuman';

export const assetsApi = {
  // 形象管理
  async listAvatars(): Promise<AvatarAsset[]> {
    return visibleItems(USE_MOCK ? mockAvatars : await http.get<unknown, AvatarAsset[]>('/avatars'));
  },
  async createAvatar(payload: Omit<AvatarAsset, 'id' | 'createdAt' | 'status'>): Promise<AvatarAsset> {
    if (USE_MOCK) {
      const item: AvatarAsset = {
        ...payload,
        id: `av-${Date.now()}`,
        status: 'enabled',
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockAvatars.push(item);
      return item;
    }
    return http.post('/avatars', payload);
  },
  async updateAvatar(id: string, payload: Partial<AvatarAsset>): Promise<AvatarAsset> {
    if (USE_MOCK) {
      const idx = mockAvatars.findIndex((a) => a.id === id);
      if (idx < 0) throw new Error('形象不存在');
      mockAvatars[idx] = { ...mockAvatars[idx], ...payload };
      return mockAvatars[idx];
    }
    return http.put(`/avatars/${id}`, payload);
  },
  async toggleAvatarStatus(id: string, status: EnableStatus): Promise<void> {
    if (USE_MOCK) {
      const item = mockAvatars.find((a) => a.id === id);
      if (item) item.status = status;
      return;
    }
    return http.patch(`/avatars/${id}/status`, { status });
  },
  async deleteAvatar(id: string): Promise<void> {
    if (USE_MOCK) {
      const idx = mockAvatars.findIndex((a) => a.id === id);
      if (idx >= 0) mockAvatars.splice(idx, 1);
      return;
    }
    return http.delete(`/avatars/${id}`);
  },

  // 背景管理
  async listBackgrounds(): Promise<BackgroundAsset[]> {
    return visibleItems(USE_MOCK ? mockBackgrounds : await http.get<unknown, BackgroundAsset[]>('/backgrounds'));
  },
  async createBackground(payload: Omit<BackgroundAsset, 'id' | 'createdAt' | 'status'>): Promise<BackgroundAsset> {
    if (USE_MOCK) {
      const item: BackgroundAsset = {
        ...payload,
        id: `bg-${Date.now()}`,
        status: 'enabled',
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockBackgrounds.push(item);
      return item;
    }
    return http.post('/backgrounds', payload);
  },
  async updateBackground(id: string, payload: Partial<BackgroundAsset>): Promise<BackgroundAsset> {
    if (USE_MOCK) {
      const idx = mockBackgrounds.findIndex((b) => b.id === id);
      if (idx < 0) throw new Error('背景不存在');
      mockBackgrounds[idx] = { ...mockBackgrounds[idx], ...payload };
      return mockBackgrounds[idx];
    }
    return http.put(`/backgrounds/${id}`, payload);
  },
  async toggleBackgroundStatus(id: string, status: EnableStatus): Promise<void> {
    if (USE_MOCK) {
      const item = mockBackgrounds.find((b) => b.id === id);
      if (item) item.status = status;
      return;
    }
    return http.patch(`/backgrounds/${id}/status`, { status });
  },
  async deleteBackground(id: string): Promise<void> {
    if (USE_MOCK) {
      const idx = mockBackgrounds.findIndex((b) => b.id === id);
      if (idx >= 0) mockBackgrounds.splice(idx, 1);
      return;
    }
    return http.delete(`/backgrounds/${id}`);
  },

  // 声音管理
  async listVoices(): Promise<VoiceAsset[]> {
    return visibleItems(USE_MOCK ? mockVoices : await http.get<unknown, VoiceAsset[]>('/voices'));
  },
  async createVoice(payload: Omit<VoiceAsset, 'id' | 'createdAt' | 'status'>): Promise<VoiceAsset> {
    if (USE_MOCK) {
      const item: VoiceAsset = {
        ...payload,
        id: `vc-${Date.now()}`,
        status: 'enabled',
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      mockVoices.push(item);
      return item;
    }
    return http.post('/voices', payload);
  },
  async updateVoice(id: string, payload: Partial<VoiceAsset>): Promise<VoiceAsset> {
    if (USE_MOCK) {
      const idx = mockVoices.findIndex((v) => v.id === id);
      if (idx < 0) throw new Error('声音不存在');
      mockVoices[idx] = { ...mockVoices[idx], ...payload };
      return mockVoices[idx];
    }
    return http.put(`/voices/${id}`, payload);
  },
  async toggleVoiceStatus(id: string, status: EnableStatus): Promise<void> {
    if (USE_MOCK) {
      const item = mockVoices.find((v) => v.id === id);
      if (item) item.status = status;
      return;
    }
    return http.patch(`/voices/${id}/status`, { status });
  },
  async deleteVoice(id: string): Promise<void> {
    if (USE_MOCK) {
      const idx = mockVoices.findIndex((v) => v.id === id);
      if (idx >= 0) mockVoices.splice(idx, 1);
      return;
    }
    return http.delete(`/voices/${id}`);
  },
};
