import type { SaveData } from './stages';

export const MAX_POWER_GEMS = 3;
export const GEM_REFILL_MS = 5 * 60 * 1000;
export const GEM_PENDING_SEC = 3.0;
export const AD_REWARD_ENABLED = false;

export interface PowerGemSyncResult {
  gems: number;
  nextMs: number;
  fullMs: number;
  changed: boolean;
  gained: number;
}

const CLOCK_SKEW_TOLERANCE_MS = 60_000;

export function syncPowerGems(s: SaveData, now = Date.now()): PowerGemSyncResult {
  let changed = false;
  const rawGems = Number(s.powerGems);
  const clampedGems = Number.isFinite(rawGems)
    ? Math.max(0, Math.min(MAX_POWER_GEMS, Math.floor(rawGems)))
    : MAX_POWER_GEMS;
  if (s.powerGems !== clampedGems) {
    s.powerGems = clampedGems;
    changed = true;
  }

  if (s.powerGems >= MAX_POWER_GEMS) {
    if (s.gemUpdatedAt !== 0) {
      s.gemUpdatedAt = 0;
      changed = true;
    }
    return { gems: MAX_POWER_GEMS, nextMs: 0, fullMs: 0, changed, gained: 0 };
  }

  const rawTs = Number(s.gemUpdatedAt);
  if (!Number.isFinite(rawTs) || rawTs <= 0 || rawTs > now + CLOCK_SKEW_TOLERANCE_MS) {
    s.gemUpdatedAt = now;
    changed = true;
  }

  const elapsed = Math.max(0, now - s.gemUpdatedAt);
  const gained = Math.floor(elapsed / GEM_REFILL_MS);
  if (gained > 0) {
    s.powerGems = Math.min(MAX_POWER_GEMS, s.powerGems + gained);
    changed = true;
    if (s.powerGems >= MAX_POWER_GEMS) {
      s.gemUpdatedAt = 0;
    } else {
      s.gemUpdatedAt += gained * GEM_REFILL_MS;
    }
  }

  const nextMs = s.powerGems >= MAX_POWER_GEMS ? 0 : Math.max(0, GEM_REFILL_MS - (now - s.gemUpdatedAt));
  const fullMs =
    s.powerGems >= MAX_POWER_GEMS ? 0 : nextMs + Math.max(0, MAX_POWER_GEMS - 1 - s.powerGems) * GEM_REFILL_MS;

  return { gems: s.powerGems, nextMs, fullMs, changed, gained };
}

export function settlePendingGem(
  s: SaveData,
  now = Date.now(),
): { deducted: boolean; recoveredAfter: number } {
  if (!s.gemPending) return { deducted: false, recoveredAfter: 0 };
  s.gemPending = false;
  const rawAt = Number(s.gemPendingAt);
  const pendingAt =
    Number.isFinite(rawAt) && rawAt > 0 && rawAt <= now + CLOCK_SKEW_TOLERANCE_MS ? Math.min(rawAt, now) : now;
  s.gemPendingAt = 0;
  const deducted = consumePowerGem(s, pendingAt);
  const after = syncPowerGems(s, now);
  return { deducted, recoveredAfter: after.gained };
}

export function consumePowerGem(s: SaveData, now = Date.now()): boolean {
  syncPowerGems(s, now);
  if (s.powerGems <= 0) return false;
  const wasFull = s.powerGems >= MAX_POWER_GEMS;
  s.powerGems = Math.max(0, s.powerGems - 1);
  if (wasFull) s.gemUpdatedAt = now;
  return true;
}

export function refillPowerGemsFull(s: SaveData): void {
  s.powerGems = MAX_POWER_GEMS;
  s.gemUpdatedAt = 0;
}

export function formatGemTimer(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/**
 * Rewarded ad bridge for Power Gem full refill.
 * Replace the body of this function when integrating AdSense H5 / Poki / Toss Apps-in-Toss / AdMob SDK
 * and flip AD_REWARD_ENABLED = true.
 */
export async function requestRewardedAd(
  _placement: 'gem_refill',
  devSimulate = false,
): Promise<{ rewarded: boolean; reason?: 'unavailable' | 'dismissed' }> {
  if (devSimulate) {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 450));
    return { rewarded: true };
  }
  if (!AD_REWARD_ENABLED) {
    return { rewarded: false, reason: 'unavailable' };
  }
  return { rewarded: false, reason: 'unavailable' };
}
