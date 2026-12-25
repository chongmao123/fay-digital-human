import type { AuthSession } from '@/types/auth';
import type { ClientSettings } from '@/types/client';

export const AUTH_STORAGE_KEY = 'amber_dh_auth_session';
export const SESSION_EXPIRED_EVENT = 'amber:session-expired';
const LEGACY_CREDENTIALS_KEY = 'amber_dh_client_credentials';
const CLIENT_SETTINGS_KEY = 'amber_dh_client_settings';

export function saveAuthSession(session: AuthSession): void {
  const storage = session.remember30Days ? localStorage : sessionStorage;
  const other = session.remember30Days ? sessionStorage : localStorage;
  const { token, user, expiresAt, remember30Days, terminal } = session;
  // 只保存公开的用户字段，避免表单或接口附带的密码、密钥进入浏览器存储。
  storage.setItem(AUTH_STORAGE_KEY, JSON.stringify({
    token, expiresAt, remember30Days, terminal,
    user: {
      id: user.id, username: user.username, account: user.account, role: user.role,
      permissions: user.permissions, status: user.status, createdAt: user.createdAt,
      weatherCityCode: user.weatherCityCode, weatherApiKeyConfigured: user.weatherApiKeyConfigured,
    },
  }));
  other.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem(LEGACY_CREDENTIALS_KEY);
}

export function loadAuthSession(): AuthSession | null {
  try {
    if (localStorage.getItem(LEGACY_CREDENTIALS_KEY) !== null) localStorage.removeItem(LEGACY_CREDENTIALS_KEY);
    const temporary = sessionStorage.getItem(AUTH_STORAGE_KEY);
    const raw = temporary ?? localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (
      typeof parsed?.token !== 'string' || !parsed.token || !parsed.user?.id || parsed.user.status !== 'enabled' ||
      !Array.isArray(parsed.user.permissions) ||
      !Number.isFinite(parsed.expiresAt) || Date.now() >= parsed.expiresAt ||
      (temporary === null && !parsed.remember30Days)
    ) {
      (temporary === null ? localStorage : sessionStorage).removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearAuthSession(): void {
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem(AUTH_STORAGE_KEY);
  localStorage.removeItem(LEGACY_CREDENTIALS_KEY);
}

function clientSettingsKey(): string {
  const session = loadAuthSession();
  return session ? `${CLIENT_SETTINGS_KEY}:${session.user.id}` : CLIENT_SETTINGS_KEY;
}

export function saveClientSettings(settings: ClientSettings): void {
  localStorage.setItem(clientSettingsKey(), JSON.stringify(settings));
}

export function loadClientSettings(): ClientSettings | null {
  try {
    const raw = localStorage.getItem(clientSettingsKey());
    return raw ? (JSON.parse(raw) as ClientSettings) : null;
  } catch {
    return null;
  }
}
