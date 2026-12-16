import { AdminUserRecord } from '../types';

export type AdminAccessLevel = 0 | 1 | 2 | 3;

const SESSION_AUTH_KEY = 'faseeh_admin_auth';
const SESSION_NAME_KEY = 'faseeh_admin_name';
const SESSION_LEVEL_KEY = 'faseeh_admin_level';

export function normalizeArabicDigits(val: string): string {
  return String(val || '').replace(/[٠-٩]/g, (d) =>
    String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  );
}

export function normalizeAdminAccessLevel(
  rawRole: unknown,
  blockedFlag?: boolean
): AdminAccessLevel {
  if (blockedFlag) return 0;
  if (rawRole === 0 || rawRole === '0') return 0;
  const text = normalizeArabicDigits(String(rawRole ?? '')).trim();
  if (
    text === 'لا' ||
    text.toLowerCase() === 'no' ||
    text === 'ممنوع' ||
    text === 'نعم منع' ||
    text === '0'
  ) {
    return 0;
  }
  if (text === '1' || rawRole === 1) {
    return 1;
  }
  if (text === '3' || rawRole === 3) {
    return 3;
  }
  return 2;
}

export function canAccessFullAdmin(level: AdminAccessLevel): boolean {
  return level === 2;
}

export function canAccessLiveControl(level: AdminAccessLevel): boolean {
  return level === 1 || level === 2;
}

export function canAccessPosCashier(level: AdminAccessLevel): boolean {
  return level === 1 || level === 2 || level === 3;
}

export function canAccessMarkingWorkspace(level: AdminAccessLevel): boolean {
  return level === 1 || level === 2;
}

export function findMatchingAdminUser(
  adminUsers: AdminUserRecord[] | undefined,
  name: string,
  pin?: string
): AdminUserRecord | undefined {
  if (!adminUsers || adminUsers.length === 0) return undefined;
  const cleanName = String(name || '').trim();
  const cleanPin = pin !== undefined ? String(pin).trim() : undefined;
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '');

  if (cleanPin !== undefined) {
    const exactMatch = adminUsers.find(
      (u) => norm(u.name) === norm(cleanName) && String(u.pin).trim() === cleanPin
    );
    if (exactMatch) return exactMatch;
    return adminUsers.find((u) => String(u.pin).trim() === cleanPin);
  }

  if (!cleanName) return undefined;
  const exactByName = adminUsers.find((u) => norm(u.name) === norm(cleanName));
  if (exactByName) return exactByName;

  return adminUsers.find(
    (u) =>
      u.name.trim().length > 0 &&
      cleanName.toLowerCase().includes(u.name.trim().toLowerCase())
  );
}

export function getStoredAdminSession(): {
  authed: boolean;
  name: string;
  level: 1 | 2 | 3;
} {
  try {
    const authed = sessionStorage.getItem(SESSION_AUTH_KEY) === 'true';
    const name = sessionStorage.getItem(SESSION_NAME_KEY) || '';
    const rawLevel = sessionStorage.getItem(SESSION_LEVEL_KEY);
    const level: 1 | 2 | 3 = rawLevel === '1' ? 1 : rawLevel === '3' ? 3 : 2;
    return { authed, name, level };
  } catch {
    return { authed: false, name: '', level: 2 };
  }
}

export function saveAdminSession(name: string, level: 1 | 2 | 3): void {
  try {
    sessionStorage.setItem(SESSION_AUTH_KEY, 'true');
    if (name) {
      sessionStorage.setItem(SESSION_NAME_KEY, name);
    }
    sessionStorage.setItem(SESSION_LEVEL_KEY, String(level));
  } catch {}
}

export function clearAdminSession(): void {
  try {
    sessionStorage.removeItem(SESSION_AUTH_KEY);
    sessionStorage.removeItem(SESSION_NAME_KEY);
    sessionStorage.removeItem(SESSION_LEVEL_KEY);
  } catch {}
}
