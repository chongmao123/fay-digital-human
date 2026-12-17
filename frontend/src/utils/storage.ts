import type { AuthSession } from '@/types/auth';
import type { ClientSettings } from '@/types/client';

const AUTH_STORAGE_KEY = 'amber_dh_auth_session';
const CLIENT_CREDENTIALS_KEY = 'amber_dh_client_credentials';
const CLIENT_SETTINGS_KEY = 'amber_dh_client_settings';

export function saveAuthSession(session: AuthSession): void {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function loadAuthSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed.expiresAt && Date.now() > parsed.expiresAt) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearAuthSession(): void {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

export interface RememberedClientCredential {
  account: string;
  password: string;
}

export function saveClientCredential(cred: RememberedClientCredential): void {
  localStorage.setItem(CLIENT_CREDENTIALS_KEY, JSON.stringify(cred));
}

export function loadClientCredential(): RememberedClientCredential | null {
  try {
    const raw = localStorage.getItem(CLIENT_CREDENTIALS_KEY);
    return raw ? (JSON.parse(raw) as RememberedClientCredential) : null;
  } catch {
    return null;
  }
}

export function clearClientCredential(): void {
  localStorage.removeItem(CLIENT_CREDENTIALS_KEY);
}

export function saveClientSettings(settings: ClientSettings): void {
  localStorage.setItem(CLIENT_SETTINGS_KEY, JSON.stringify(settings));
}

export function loadClientSettings(): ClientSettings | null {
  try {
    const raw = localStorage.getItem(CLIENT_SETTINGS_KEY);
    return raw ? (JSON.parse(raw) as ClientSettings) : null;
  } catch {
    return null;
  }
}
