declare const __APP_VERSION__: string | undefined;

export const CURRENT_APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : 'dev';

const RELOAD_GUARD_KEY = 'cannon_rush_reload_ver_v1';
const POLL_INTERVAL_MS = 90_000;
const MIN_CHECK_GAP_MS = 25_000;

export async function fetchRemoteVersion(): Promise<string | null> {
  if (import.meta.env.DEV) return null;
  try {
    const base = import.meta.env.BASE_URL || './';
    const res = await fetch(`${base}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: unknown };
    if (typeof data?.version === 'string' && data.version.trim().length > 0) {
      return data.version.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export function isAutoReloadBlocked(remoteVer: string): boolean {
  try {
    return sessionStorage.getItem(RELOAD_GUARD_KEY) === remoteVer;
  } catch {
    return false;
  }
}

export function applyAppUpdate(remoteVer: string, manual = false): void {
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, remoteVer);
  } catch {
    // ignore storage errors in private/restricted webviews
  }
  const url = new URL(window.location.href);
  url.searchParams.set('v', manual ? `${remoteVer}_${Date.now().toString(36)}` : remoteVer);
  window.location.replace(url.toString());
}

export function createVersionWatcher(
  onNewVersion: (ver: string, source: 'poll' | 'visible' | 'manual') => void,
): {
  checkNow: () => Promise<void>;
  getPendingVersion: () => string | null;
} {
  let lastCheckAt = 0;
  let detectedVer: string | null = null;
  let checking = false;

  const check = async (source: 'poll' | 'visible' | 'manual', force = false): Promise<void> => {
    if (checking) return;
    const now = Date.now();
    if (!force && now - lastCheckAt < MIN_CHECK_GAP_MS) return;
    checking = true;
    lastCheckAt = now;
    try {
      const remoteVer = await fetchRemoteVersion();
      if (remoteVer && remoteVer !== CURRENT_APP_VERSION) {
        detectedVer = remoteVer;
        onNewVersion(remoteVer, source);
      }
    } finally {
      checking = false;
    }
  };

  window.setInterval(() => {
    void check('poll');
  }, POLL_INTERVAL_MS);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void check('visible');
    }
  });

  return {
    checkNow: () => check('manual', true),
    getPendingVersion: () => detectedVer,
  };
}
