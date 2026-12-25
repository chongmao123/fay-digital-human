// @vitest-environment jsdom
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import type {} from 'vitest/jsdom';
import { canManageHuman } from '@/api/digitalHuman';
import { http } from '@/api/http';
import { mockDigitalHumans, mockUsers } from '@/api/mockData';
import { visibleItems } from '@/utils/ownership';
import type { AuthSession } from '@/types/auth';
import {
  AUTH_STORAGE_KEY, SESSION_EXPIRED_EVENT, loadAuthSession, loadClientSettings,
  saveAuthSession, saveClientSettings,
} from '@/utils/storage';

const [admin, teacher] = mockUsers;
function session(remember30Days = false, user = teacher): AuthSession {
  return { token: 'token-' + user.id, user, remember30Days, expiresAt: Date.now() + 60_000 };
}

// Node 26 的全局 localStorage 依赖磁盘参数。测试只使用当前 jsdom 的内存存储。
beforeAll(() => {
  vi.stubGlobal('localStorage', jsdom.window.localStorage);
  vi.stubGlobal('sessionStorage', jsdom.window.sessionStorage);
});
afterAll(() => { vi.unstubAllGlobals(); });

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

test('只存公开字段，移除旧版明文密码，未勾选时只在当前标签页保持登录', () => {
  const oldKey = 'amber_dh_client_credentials';
  localStorage.setItem(oldKey, JSON.stringify({ password: 'old' }));
  expect(loadAuthSession()).toBeNull();
  expect(localStorage.getItem(oldKey)).toBeNull();
  const user = { ...teacher, password: 'private', weatherApiKey: 'private' };
  saveAuthSession(session(false, user));
  expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).not.toContain('private');
  expect(loadAuthSession()?.user).toEqual(teacher);
});

test('切换记住登录选项时不保留上一条会话，到期后清除', () => {
  saveAuthSession(session());
  const saved = session(true);
  saveAuthSession(saved);
  expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  expect(loadAuthSession()).toEqual(saved);
  saveAuthSession({ ...saved, expiresAt: Date.now() });
  expect(loadAuthSession()).toBeNull();
  expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
});

test('客户端音量和形象选择按账号隔离', () => {
  const settings = {
    digitalHumanVolume: 70, mediaVolume: 30, showSubtitles: true, showDateWeather: false,
    selectedDigitalHumanId: 'dh-1', ttsVoice: 'test',
  };
  saveAuthSession(session());
  saveClientSettings(settings);
  saveAuthSession(session(true, admin));
  expect(loadClientSettings()).toBeNull();
  saveAuthSession(session());
  expect(loadClientSettings()).toEqual(settings);
});

test('旧令牌的 401 不会清除新会话，当前令牌失效时触发重新登录', async () => {
  const expired = vi.fn();
  window.addEventListener(SESSION_EXPIRED_EVENT, expired);
  const unauthorized: AxiosAdapter = async (config) => {
    throw new AxiosError('unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
      status: 401, statusText: 'Unauthorized', config, data: {}, headers: new AxiosHeaders(),
    });
  };
  try {
    saveAuthSession(session());
    const old = http.get('/auth/me', { adapter: unauthorized });
    saveAuthSession(session(true, admin));
    await expect(old).rejects.toMatchObject({ code: 401 });
    expect(expired).not.toHaveBeenCalled();
    expect(loadAuthSession()?.user.id).toBe(admin.id);
    await expect(http.get('/auth/me', { adapter: unauthorized })).rejects.toMatchObject({ code: 401 });
    expect(expired).toHaveBeenCalledOnce();
    expect(loadAuthSession()).toBeNull();
  } finally {
    window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  }
});

test('普通账号仅能管理自己的数字人，管理员可管理公共数字人', () => {
  const [shared, , own] = mockDigitalHumans;
  expect(canManageHuman(teacher, shared)).toBe(false);
  expect(canManageHuman(teacher, own)).toBe(true);
  expect(canManageHuman(teacher, { ...own, ownerUserId: 'other' })).toBe(false);
  expect(canManageHuman({ ...teacher, permissions: [] }, own)).toBe(false);
  expect(canManageHuman(admin, shared)).toBe(true);
});

test('列表与关联选择器隔离其他用户的私有资源', () => {
  const [shared, , own] = mockDigitalHumans;
  const items = [shared, own, { ...own, ownerUserId: 'other' }];
  saveAuthSession(session());
  expect(visibleItems(items)).toEqual([shared, own]);
  saveAuthSession(session(false, admin));
  expect(visibleItems(items)).toEqual(items);
});
