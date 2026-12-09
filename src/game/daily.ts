import { type SaveData, getLocalDateKey, syncDailyReset, estimateStageRunGold } from './stages';

export interface CheckinReward {
  rubies: number;
  goldMult: number;
}

export const CHECKIN_REWARDS: CheckinReward[] = [
  { rubies: 15, goldMult: 0.8 },
  { rubies: 20, goldMult: 1.0 },
  { rubies: 25, goldMult: 1.0 },
  { rubies: 25, goldMult: 1.2 },
  { rubies: 30, goldMult: 1.2 },
  { rubies: 30, goldMult: 1.5 },
  { rubies: 100, goldMult: 2.5 },
];

export interface CheckinState {
  canClaim: boolean;
  claimedCount: number;
  activeDayIdx: number;
}

export function getCheckinState(s: SaveData, now = Date.now()): CheckinState {
  const today = getLocalDateKey(now);
  const canClaim = !s.lastCheckinDate || today > s.lastCheckinDate;
  const claimedCount = s.checkinDay >= 7 && canClaim ? 0 : Math.min(7, Math.max(0, s.checkinDay));
  const activeDayIdx = canClaim ? claimedCount : Math.max(0, claimedCount - 1);
  return { canClaim, claimedCount, activeDayIdx };
}

export function getCheckinGold(s: SaveData, dayIdx: number): number {
  const rw = CHECKIN_REWARDS[Math.max(0, Math.min(6, dayIdx))];
  return Math.round((estimateStageRunGold(s.unlocked) * rw.goldMult) / 50) * 50;
}

export interface CheckinClaimResult {
  ok: boolean;
  rubies: number;
  gold: number;
  day: number;
}

export function claimCheckin(s: SaveData, mult: 1 | 2, now = Date.now()): CheckinClaimResult {
  const st = getCheckinState(s, now);
  if (!st.canClaim || st.claimedCount >= 7) return { ok: false, rubies: 0, gold: 0, day: 0 };
  const idx = st.claimedCount;
  const rubies = CHECKIN_REWARDS[idx].rubies * mult;
  const gold = getCheckinGold(s, idx) * mult;
  s.rubies += rubies;
  s.gold += gold;
  s.checkinDay = idx + 1;
  s.lastCheckinDate = getLocalDateKey(now);
  return { ok: true, rubies, gold, day: idx + 1 };
}

export interface DailyQuestDef {
  icon: string;
  name: string;
  key: 'wins' | 'kills' | 'bosses';
  target: number;
  rubies: number;
  goldMult: number;
}

export const DAILY_QUESTS: DailyQuestDef[] = [
  { icon: '⚔️', name: '오늘의 출격', key: 'wins', target: 1, rubies: 10, goldMult: 0.5 },
  { icon: '💀', name: '전선 소탕', key: 'kills', target: 300, rubies: 10, goldMult: 0.5 },
  { icon: '👹', name: '보스 사냥', key: 'bosses', target: 2, rubies: 10, goldMult: 0.7 },
];

export const DAILY_BONUS_BOX = { rubies: 20, goldMult: 1.0 };

export function getDailyRewardGold(s: SaveData, goldMult: number): number {
  return Math.round((estimateStageRunGold(s.unlocked) * goldMult) / 50) * 50;
}

export function isQuestDone(s: SaveData, idx: number): boolean {
  const q = DAILY_QUESTS[idx];
  return !!q && s.dailyQuests[q.key] >= q.target;
}

export function recordBattleDailyProgress(
  s: SaveData,
  win: boolean,
  kills: number,
  bossKills: number,
  now = Date.now(),
): void {
  syncDailyReset(s, now);
  const dq = s.dailyQuests;
  const k = Number.isFinite(kills) ? Math.max(0, Math.floor(kills)) : 0;
  const b = Number.isFinite(bossKills) ? Math.max(0, Math.floor(bossKills)) : 0;
  if (win) dq.wins += 1;
  dq.kills += k;
  dq.bosses += b;
}

export interface DailyClaimResult {
  ok: boolean;
  rubies: number;
  gold: number;
}

export function claimDailyQuest(s: SaveData, idx: number, now = Date.now()): DailyClaimResult {
  syncDailyReset(s, now);
  const q = DAILY_QUESTS[idx];
  if (!q || s.dailyQuests.claimed[idx] || !isQuestDone(s, idx)) return { ok: false, rubies: 0, gold: 0 };
  const gold = getDailyRewardGold(s, q.goldMult);
  s.dailyQuests.claimed[idx] = true;
  s.rubies += q.rubies;
  s.gold += gold;
  return { ok: true, rubies: q.rubies, gold };
}

export function canClaimDailyBonus(s: SaveData): boolean {
  const dq = s.dailyQuests;
  if (dq.bonusClaimed) return false;
  return DAILY_QUESTS.every((_, i) => dq.claimed[i] || isQuestDone(s, i));
}

export function claimDailyBonus(s: SaveData, now = Date.now()): DailyClaimResult {
  syncDailyReset(s, now);
  if (!canClaimDailyBonus(s)) return { ok: false, rubies: 0, gold: 0 };
  const gold = getDailyRewardGold(s, DAILY_BONUS_BOX.goldMult);
  s.dailyQuests.bonusClaimed = true;
  s.rubies += DAILY_BONUS_BOX.rubies;
  s.gold += gold;
  return { ok: true, rubies: DAILY_BONUS_BOX.rubies, gold };
}

export function countDailyUnclaimed(s: SaveData, now = Date.now()): number {
  syncDailyReset(s, now);
  let n = getCheckinState(s, now).canClaim ? 1 : 0;
  DAILY_QUESTS.forEach((_, i) => {
    if (!s.dailyQuests.claimed[i] && isQuestDone(s, i)) n++;
  });
  if (canClaimDailyBonus(s)) n++;
  return n;
}
