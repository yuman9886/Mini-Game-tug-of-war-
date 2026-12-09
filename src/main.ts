import './style.css';
import * as Phaser from 'phaser';
import {
  W,
  H,
  UPG_MAX_LV,
  SKILL_MAX_LV,
  MASTERY_KEYS,
  MASTERY_MAX_LV,
  masteryBulkCost,
  getMasteryBonus,
  getMasteryNextStep,
  getMasteryMult,
  isMasteryUnlocked,
  isAllBasicStatsMaxed,
  getUpgStepAt,
  getMarchMult,
  getMultiChance,
  getMultiStepAt,
  getRopeDmg,
  getGoldMult,
  SKILLS,
  SKILL_MAP,
  SKILL_EVO_COST,
  SKILL_EVO_META,
  CANNONS,
  CANNON_MAP,
  CANNON_MAX_LV,
  HEROES,
  HERO_MAP,
  HERO_MAX_LV,
  SOLDIER_HP_MAX_LV,
  getCannonStats,
  cannonUpgCost,
  getCannonDesc,
  heroUpgCost,
  getHeroDesc,
  getSoldierHp,
  soldierHpUpgCost,
  MAX_AWAKEN_UPG_LV,
  chargeCritCost,
  eliteGuardCost,
  getChargeCritChance,
  getHeroAwakenBoost,
  getEliteGuardChance,
  defaultSave,
  loadSave,
  writeSave,
  upgCost,
  skillUpgCost,
  calcUpgradeRefund,
  resetUpgradesWithRefund,
  formatGold,
  formatCompactNum,
  getSkillDesc,
  getSpec,
  isRaidStage,
  isHeroStage,
  isGolemStage,
  getStageGimmicks,
  getStageMutators,
  MUTATORS,
  MUTATOR_MAP,
  FINAL_BOSS_NAME,
  getThemeCopy,
  starKey,
  totalStars,
  ACHIEVE_TRACKS,
  ACHIEVE_MAX_TIER,
  getAchieveTrackState,
  countClaimableAchieves,
  totalClaimedAchieves,
  syncDailyReset,
} from './game/stages';
import type { SaveData, UpgradeKey, SkillKey, MasteryKey, CannonKey, HeroKey, MutatorKey, AchieveTrackId } from './game/stages';
import { TACTICAL_CARDS, CARD_SYNERGIES, CARD_MAP } from './game/cards';
import { CODEX_BOSSES, CODEX_MODES, CODEX_GIMMICKS } from './game/codex';
import {
  MAX_POWER_GEMS,
  GEM_REFILL_MS,
  GEM_PENDING_SEC,
  AD_REWARD_ENABLED,
  syncPowerGems,
  settlePendingGem,
  consumePowerGem,
  refillPowerGemsFull,
  formatGemTimer,
  requestRewardedAd,
} from './game/powerGem';
import type { PowerGemSyncResult } from './game/powerGem';
import {
  CHECKIN_REWARDS,
  DAILY_QUESTS,
  DAILY_BONUS_BOX,
  getCheckinState,
  getCheckinGold,
  claimCheckin,
  getDailyRewardGold,
  isQuestDone,
  canClaimDailyBonus,
  recordBattleDailyProgress,
  claimDailyQuest,
  claimDailyBonus,
  countDailyUnclaimed,
} from './game/daily';
import {
  CANNON_SKINS,
  SOLDIER_THEMES,
  PROFILE_FRAMES,
  LANCER_RUBY_COST,
  BANNERMAN_RUBY_COST,
  SHOP_FREE_RUBY_AMT,
  SHOP_FREE_RUBY_DAILY_MAX,
  SHOP_GEM_REFILL_RUBY,
  getProfileFrame,
} from './game/shop';
import type { CannonSkinId, SoldierThemeId, ProfileFrameId } from './game/shop';
import { BattleScene } from './game/BattleScene';
import type { ReviveOfferInfo } from './game/types';
import type {
  HudSnapshot,
  HudSkillState,
  BattleResult,
  CardKey,
  TacticalCardDef,
  SynergyDef,
  BriefingInfo,
} from './game/BattleScene';
import { sfx } from './game/audio';
import {
  getPlayerProfile,
  setPlayerNickname,
  submitScore,
  fetchLeaderboard,
  fetchRemoteResetEpoch,
  fetchRemoteInfiniteGems,
  setRemoteInfiniteGems,
} from './game/leaderboard';
import {
  isDevUrlFlag,
  isDevSandbox,
  enterDevSandbox,
  restoreDevBackup,
  hasDevBackup,
  getLocalResetEpoch,
  setLocalResetEpoch,
  clearAllLocalData,
} from './game/devMode';
import { createVersionWatcher, applyAppUpdate, isAutoReloadBlocked } from './game/versionCheck';

let pendingUpdateVer: string | null = null;
let updateReloading = false;

function canAutoReloadSafely(): boolean {
  const shell = $id('mainShell');
  if (!shell || shell.classList.contains('hidden')) return false;
  if (S.gemPending) return false;
  const blockers = ['resultModal', 'pauseModal', 'draftModal', 'cardModal'];
  for (let i = 0; i < blockers.length; i++) {
    const el = $id(blockers[i]);
    if (el && !el.classList.contains('hidden')) return false;
  }
  return true;
}

function triggerSafeAutoReload(ver: string): boolean {
  if (updateReloading || isAutoReloadBlocked(ver)) return false;
  updateReloading = true;
  save();
  showToast('🔄 최신 패치를 적용합니다...');
  window.setTimeout(() => applyAppUpdate(ver, false), 350);
  return true;
}

const versionWatcher = createVersionWatcher((ver, source) => {
  pendingUpdateVer = ver;
  $id('updateBanner')?.classList.remove('hidden');
  if (source === 'visible' && canAutoReloadSafely()) {
    triggerSafeAutoReload(ver);
  }
});

window.onerror = (msg, _src, ln) => {
  const el = document.getElementById('errToast');
  if (el) {
    el.style.display = 'block';
    el.textContent = `[오류 L${ln ?? 0}] ${String(msg)}`;
  }
};
window.addEventListener('unhandledrejection', (e) => {
  const el = document.getElementById('errToast');
  if (el) {
    el.style.display = 'block';
    el.textContent = `[비동기 오류] ${String(e.reason ?? 'unknown')}`;
  }
});

const $id = (id: string): HTMLElement | null => document.getElementById(id);
const setText = (id: string, text: string): void => {
  const el = $id(id);
  if (el) el.textContent = text;
};

const isDevAdSim = (): boolean => isDevUrlFlag() || isDevSandbox();

let S: SaveData = loadSave();
sfx.setMuted(S.muted);
const RESET_BTN_LABEL = '🔄 강화 초기화';
let resetArm = false;
function disarmUpgradeReset(): void {
  resetArm = false;
  setText('btnReset', RESET_BTN_LABEL);
}
let lastWin = false;
let upgSubTab: 'stat' | 'cannon' | 'hero' | 'skill' = 'stat';
let bannerTimer: number | null = null;
let tutTimer: number | null = null;
let tutActive = false;

function save(): void {
  writeSave(S);
}

let masteryBuyMult: 1 | 5 | 10 = 1;
let globalInfiniteGems = false;
let globalInfGemBusy = false;
let lastGlobalInfGemFetchAt = 0;
const DEV_ADMIN_PIN_KEY = 'cannon_rush_dev_admin_pin_v1';
let f5GemDeducted = false;
let bootOfflineRecovered = 0;
let bootDone = false;
if (S.gemPending) {
  const settled = settlePendingGem(S);
  f5GemDeducted = settled.deducted && settled.recoveredAfter === 0;
  bootOfflineRecovered = settled.recoveredAfter;
  save();
} else {
  const initGemSync = syncPowerGems(S);
  bootOfflineRecovered = initGemSync.gained;
  if (initGemSync.changed) save();
}

function clearTimers(): void {
  if (bannerTimer !== null) {
    window.clearTimeout(bannerTimer);
    bannerTimer = null;
  }
  if (tutTimer !== null) {
    window.clearTimeout(tutTimer);
    tutTimer = null;
  }
}

function showBanner(text: string): void {
  const el = $id('warnBanner');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('hidden');
  if (bannerTimer !== null) window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => {
    el.classList.add('hidden');
    bannerTimer = null;
  }, 2400);
}

function hideBanner(): void {
  if (bannerTimer !== null) {
    window.clearTimeout(bannerTimer);
    bannerTimer = null;
  }
  $id('warnBanner')?.classList.add('hidden');
}

function dismissTutorial(): void {
  if (!tutActive) return;
  tutActive = false;
  if (tutTimer !== null) {
    window.clearTimeout(tutTimer);
    tutTimer = null;
  }
  $id('tutOverlay')?.classList.add('hidden');
  if (!S.tutDone) {
    S.tutDone = true;
    save();
  }
}

function renderStarsText(n: number): string {
  const c = Math.max(0, Math.min(3, Math.floor(n)));
  return '★'.repeat(c) + '☆'.repeat(3 - c);
}

function copyStr(text: string): void {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(text).catch(() => {
      copyStrFallback(text);
    });
    return;
  }
  copyStrFallback(text);
}

function copyStrFallback(text: string): void {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  } catch {
    // clipboard unavailable
  }
}

function syncSkillDock(skills: HudSkillState[]): void {
  const dock = $id('skillDock');
  if (!dock) return;
  if (skills.length === 0) {
    dock.classList.add('hidden');
    return;
  }
  dock.classList.remove('hidden');
  for (let i = 0; i < 2; i++) {
    const btn = $id(`skillBtn${i}`);
    const cdEl = $id(`skillCd${i}`);
    if (!btn) continue;
    const st = skills[i];
    if (!st) {
      btn.classList.add('hidden');
      continue;
    }
    const def = SKILL_MAP[st.id];
    const evo = Boolean(st.evolved);
    const evoMeta = SKILL_EVO_META[st.id];
    btn.dataset.skill = st.id;
    btn.classList.remove('hidden', 'sk-ice', 'sk-toxic', 'sk-fire', 'sk-snipe', 'ready', 'active', 'cooling');
    btn.classList.add(`sk-${def.theme}`);
    btn.classList.toggle('is-evo', evo);
    setText(`skillIco${i}`, evo ? evoMeta.icon : def.icon);
    setText(`skillLbl${i}`, evo ? evoMeta.short : def.short);
    const deg = st.active > 0 && st.cd <= 0 ? 0 : st.cd > 0 ? Math.min(360, Math.round((st.cd / Math.max(0.1, st.maxCd)) * 360)) : 0;
    btn.style.setProperty('--cd-deg', `${deg}deg`);
    if (st.active > 0 && st.cd <= 0) {
      btn.classList.add('active');
    } else if (st.active > 0) {
      btn.classList.add('active');
    } else if (st.cd > 0) {
      btn.classList.add('cooling');
    } else {
      btn.classList.add('ready');
    }
    if (cdEl) {
      if (st.active > 0 && st.cd <= 0) {
        cdEl.textContent = `${st.active.toFixed(1)}s`;
        cdEl.classList.remove('hidden');
      } else if (st.cd > 0) {
        cdEl.textContent = `${Math.ceil(st.cd)}`;
        cdEl.classList.remove('hidden');
      } else {
        cdEl.classList.add('hidden');
      }
    }
  }
}

type IconTone = 'gold' | 'danger' | 'blue' | 'purple' | 'emerald';

interface IconBadgeOpts {
  file?: string;
  fallback: string;
  tone: IconTone;
  title: string;
  body: string;
  sub?: string;
}

function uiAssetUrl(file: string): string {
  return `${import.meta.env.BASE_URL}assets/ui/${file}`;
}

function renderIconMedia(file: string | undefined, fallback: string): string {
  if (!file) return `<span class="ic-fallback">${fallback}</span>`;
  return `<img class="ui-ic-img" src="${uiAssetUrl(file)}" alt="" onerror="this.style.display='none';this.nextElementSibling?.classList.remove('hidden')" /><span class="ic-fallback hidden">${fallback}</span>`;
}

function renderIconBadge(opts: IconBadgeOpts): string {
  const subHtml = opts.sub ? `<span class="ic-sub">${escapeHtml(opts.sub)}</span>` : '';
  return `<button type="button" class="ic-badge tone-${opts.tone}" data-tip-title="${escapeHtml(opts.title)}" data-tip-body="${escapeHtml(opts.body)}">${renderIconMedia(opts.file, opts.fallback)}${subHtml}</button>`;
}

function getModeIconOpts(sp: ReturnType<typeof getSpec>): IconBadgeOpts {
  if (sp.isGolemStage) {
    return {
      file: 'icon-mode-golem.webp',
      fallback: '🗿',
      tone: 'gold',
      title: '🗿 거대 골렘 대관문',
      body: '50초 5공격로 총력전 · 거암 봉쇄 철거 · 균열 ×1.35',
    };
  }
  if (sp.isSiege) {
    return {
      file: 'icon-mode-siege.webp',
      fallback: '🏰',
      tone: 'gold',
      title: '🏰 공성전',
      body: '상단 적 성채 파괴 시 승리 · 투석기/공성추 활용',
    };
  }
  if (sp.isRaid) {
    return {
      file: 'icon-mode-raid.webp',
      fallback: '👑',
      tone: 'purple',
      title: '👑 거신 레이드',
      body: '제한시간 내 거신 격파 · A 3연폭탄·D 영웅성소 · 약점 ×1.5',
    };
  }
  if (sp.isHeroStage) {
    return {
      file: 'icon-mode-hero.webp',
      fallback: '🔱',
      tone: 'emerald',
      title: '🔱 영웅단 결전',
      body: '3성소 영웅(최대 8기) 소환 · 적 5보스 러시 격파',
    };
  }
  return {
    file: 'icon-swords.webp',
    fallback: '⚔️',
    tone: 'blue',
    title: '⚔️ 일반 전선전',
    body: '제한시간 동안 적군과 보스를 막아내고 전멸',
  };
}

function buildStageIconBadges(stage: number, sp: ReturnType<typeof getSpec>, includeMode: boolean): string {
  const badges: string[] = [];
  if (includeMode) {
    badges.push(renderIconBadge(getModeIconOpts(sp)));
  }
  const gm = getStageGimmicks(stage);
  if (gm.cursedBanner) {
    badges.push(
      renderIconBadge({
        file: 'icon-gm-cursed.webp',
        fallback: '💀',
        tone: 'danger',
        title: '💀 저주 배너',
        body: '공격로 봉쇄 · 정화 시 4.5초 x2 반전 (방치 시 이동)',
      }),
    );
  } else if (gm.movingBanner) {
    badges.push(
      renderIconBadge({
        file: 'icon-gm-moving.webp',
        fallback: '⚠️',
        tone: 'danger',
        title: `⚠️ 이동 -${sp.minusBannerDmg} 배너`,
        body: `입구 왕복 장애물 · 통과 아군 병력 -${sp.minusBannerDmg} (피해서 사격)`,
      }),
    );
  }
  if (gm.goldGoblin) {
    badges.push(
      renderIconBadge({
        file: 'icon-gm-goblin.webp',
        fallback: '💰',
        tone: 'gold',
        title: '💰 황금 고블린',
        body: '처치 시 영웅 즉시 출격 + 7초 황금 피버',
      }),
    );
  }
  if (gm.windZone) {
    badges.push(
      renderIconBadge({
        file: 'icon-gm-wind.webp',
        fallback: '🌪️',
        tone: 'blue',
        title: '🌪️ 바람 지대',
        body: '파랑(+2·HP+35%(최소+2)·가속) / 빨강(÷2·HP÷2·감속)',
      }),
    );
  }
  const muts = getStageMutators(stage);
  for (const mk of muts) {
    const md = MUTATOR_MAP[mk];
    if (!md) continue;
    badges.push(
      renderIconBadge({
        file: 'icon-gm-mutator.webp',
        fallback: '🌀',
        tone: 'purple',
        title: `🌀 ${md.name}`,
        body: md.desc,
      }),
    );
  }
  if (sp.twinBossPair) {
    const [b1, b2] = sp.twinBossPair;
    badges.push(
      renderIconBadge({
        file: 'icon-mode-raid.webp',
        fallback: '⚔️',
        tone: 'danger',
        sub: '쌍보스',
        title: '⚔️ 쌍보스 강림',
        body: `${FINAL_BOSS_NAME[b1]} + ${FINAL_BOSS_NAME[b2]} 동시 협공`,
      }),
    );
  }
  if (stage >= 30) {
    badges.push(
      renderIconBadge({
        fallback: '✨',
        tone: 'gold',
        sub: '4장',
        title: '✨ 카드 시너지',
        body: '전술 카드 4장 선택 · 짝 맞추면 초월 진화',
      }),
    );
  } else if (stage >= 10) {
    badges.push(
      renderIconBadge({
        fallback: '🃏',
        tone: 'gold',
        sub: '3장',
        title: '🃏 전술 카드',
        body: '전투 중 전술 카드 3장 선택',
      }),
    );
  }
  return badges.join('');
}

let popHideTimer: number | null = null;
let popTouchStartMs = 0;
let popActiveTarget: HTMLElement | null = null;

function hideIconPopover(): void {
  if (popHideTimer !== null) {
    window.clearTimeout(popHideTimer);
    popHideTimer = null;
  }
  popActiveTarget = null;
  $id('iconPopover')?.classList.add('hidden');
}

function showIconPopover(el: HTMLElement): void {
  const pop = $id('iconPopover');
  const titleEl = $id('iconPopTitle');
  const bodyEl = $id('iconPopBody');
  const arrowEl = $id('iconPopArrow');
  const appEl = $id('app');
  if (!pop || !titleEl || !bodyEl || !arrowEl || !appEl) return;

  const title = el.dataset.tipTitle;
  const body = el.dataset.tipBody;
  if (!title) return;

  if (popHideTimer !== null) {
    window.clearTimeout(popHideTimer);
    popHideTimer = null;
  }
  popActiveTarget = el;
  titleEl.textContent = title;
  bodyEl.textContent = body ?? '';

  pop.classList.remove('hidden', 'is-below');
  pop.style.left = '0px';
  pop.style.top = '0px';

  const appRect = appEl.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const popW = pop.offsetWidth;
  const popH = pop.offsetHeight;
  const targetCx = elRect.left - appRect.left + elRect.width * 0.5;
  const targetTop = elRect.top - appRect.top;
  const targetBottom = elRect.bottom - appRect.top;

  let top = targetTop - popH - 8;
  let isBelow = false;
  if (top < 12) {
    top = targetBottom + 8;
    isBelow = true;
  }
  const minLeft = 10;
  const maxLeft = Math.max(minLeft, appRect.width - popW - 10);
  const left = Math.max(minLeft, Math.min(maxLeft, targetCx - popW * 0.5));
  const arrowLeft = Math.max(14, Math.min(popW - 14, targetCx - left));

  pop.classList.toggle('is-below', isBelow);
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
  arrowEl.style.left = `${Math.round(arrowLeft)}px`;
}

function renderGemIcon(full: boolean, cls = 'gem-ic-img'): string {
  const file = full ? 'icon-gem-full.webp' : 'icon-gem-empty.webp';
  const fb = full ? '<span class="gem-fb hidden">💎</span>' : '<span class="gem-fb gem-fb-empty hidden">◇</span>';
  return `<img class="${cls}" src="${uiAssetUrl(file)}" alt="" onerror="this.style.display='none';this.nextElementSibling?.classList.remove('hidden')" />${fb}`;
}

async function refreshGlobalInfiniteGems(force = false, notifyChange = false): Promise<void> {
  if (!force && Date.now() - lastGlobalInfGemFetchAt < 20_000) return;
  lastGlobalInfGemFetchAt = Date.now();
  const remote = await fetchRemoteInfiniteGems();
  if (remote === null) return;
  const changed = remote !== globalInfiniteGems;
  globalInfiniteGems = remote;
  if (changed) {
    syncGemUI();
    syncDevUI();
    if (notifyChange) {
      showToast(remote ? '♾️ 전체 이용자 파워젬 무한 이벤트가 시작되었습니다!' : '💎 파워젬 무한 이벤트가 종료되었습니다.');
    }
  } else {
    syncDevUI();
  }
}

function renderGemModal(st: PowerGemSyncResult): void {
  if (globalInfiniteGems) {
    const slotsInf = $id('gemModalSlots');
    if (slotsInf) {
      const h: string[] = [];
      for (let i = 0; i < MAX_POWER_GEMS; i++) {
        h.push(`<div class="gem-slot is-full">${renderGemIcon(true, 'gem-ic-lg')}</div>`);
      }
      slotsInf.innerHTML = h.join('');
    }
    setText('gemModalTimer', '🎉 이벤트 진행 중! 전체 이용자 파워젬 무한 (무소모)');
    const adInf = $id('btnAdRefillGem') as HTMLButtonElement | null;
    if (adInf) {
      const lbl = adInf.firstElementChild as HTMLElement | null;
      if (lbl) lbl.textContent = '♾️ 현재 파워젬 무한 이벤트 중';
      adInf.className = 'b-off gem-ad-btn';
      adInf.disabled = true;
    }
    $id('gemAdSoonTag')?.classList.add('hidden');
    return;
  }
  const slotsEl = $id('gemModalSlots');
  if (slotsEl) {
    const pct =
      st.gems >= MAX_POWER_GEMS
        ? 100
        : Math.max(0, Math.min(100, Math.round(((GEM_REFILL_MS - st.nextMs) / GEM_REFILL_MS) * 100)));
    const html: string[] = [];
    for (let i = 0; i < MAX_POWER_GEMS; i++) {
      const full = i < st.gems;
      const progHtml =
        !full && i === st.gems
          ? `<div class="gem-slot-prog"><div class="gem-slot-prog-fill" style="width:${pct}%"></div></div>`
          : '';
      html.push(
        `<div class="gem-slot ${full ? 'is-full' : 'is-empty'}">${renderGemIcon(full, 'gem-ic-lg')}${progHtml}</div>`,
      );
    }
    slotsEl.innerHTML = html.join('');
  }
  setText(
    'gemModalTimer',
    st.gems >= MAX_POWER_GEMS
      ? `✅ 파워젬 가득 참 (${MAX_POWER_GEMS}/${MAX_POWER_GEMS})`
      : `⏱️ 다음 충전 ${formatGemTimer(st.nextMs)} · 전체 충전 ${formatGemTimer(st.fullMs)}`,
  );
  const adBtn = $id('btnAdRefillGem') as HTMLButtonElement | null;
  const soonTag = $id('gemAdSoonTag');
  if (adBtn) {
    const isFull = st.gems >= MAX_POWER_GEMS;
    const labelSpan = adBtn.firstElementChild as HTMLElement | null;
    if (labelSpan) {
      labelSpan.textContent = isFull
        ? '✅ 이미 가득 찼습니다'
        : `📺 광고 보고 풀충전 (${MAX_POWER_GEMS}/${MAX_POWER_GEMS})`;
    }
    adBtn.className = isFull ? 'b-off gem-ad-btn' : 'b-emerald gem-ad-btn';
    adBtn.disabled = isFull;
  }
  if (soonTag) {
    const showSoon = !AD_REWARD_ENABLED && !isDevAdSim() && st.gems < MAX_POWER_GEMS;
    soonTag.classList.toggle('hidden', !showSoon);
  }
}

function syncGemUI(notifyGain = false): void {
  const st = syncPowerGems(S);
  if (st.changed) save();
  if (notifyGain && st.gained > 0) {
    showToast(`💎 파워젬 +${st.gained} 충전되었습니다! (${st.gems}/${MAX_POWER_GEMS})`);
  }

  const barEl = $id('gemBar');
  const iconsEl = $id('gemBarIcons');
  if (iconsEl) {
    let html = '';
    for (let i = 0; i < MAX_POWER_GEMS; i++) {
      html += renderGemIcon(globalInfiniteGems || i < st.gems, 'gem-ic-img');
    }
    const gkey = globalInfiniteGems ? 'inf' : String(st.gems);
    if (iconsEl.dataset.gems !== gkey) {
      iconsEl.dataset.gems = gkey;
      iconsEl.innerHTML = html;
    }
  }
  if (globalInfiniteGems) {
    setText('gemBarTimer', '♾️ 무한');
    setText('gemBarPlus', 'EVENT');
    barEl?.classList.remove('is-empty');
    barEl?.classList.add('is-infinite');
  } else {
    barEl?.classList.remove('is-infinite');
    setText('gemBarTimer', st.gems >= MAX_POWER_GEMS ? 'MAX' : formatGemTimer(st.nextMs));
    setText('gemBarPlus', st.gems <= 0 ? '충전' : '+');
    barEl?.classList.toggle('is-empty', st.gems <= 0);
  }

  const startBtn = $id('btnStartGame');
  if (startBtn) {
    if (!globalInfiniteGems && st.gems <= 0) {
      startBtn.textContent = `💎 파워젬 부족 (${formatGemTimer(st.nextMs)}) · 충전`;
      startBtn.className = 'b-red';
    } else {
      startBtn.textContent = '⚔️ 전투 시작';
      startBtn.className = 'b-gold';
    }
  }

  const resModal = $id('resultModal');
  if (resModal && !resModal.classList.contains('hidden') && !lastWin) {
    const resMain = $id('btnResMain');
    if (resMain) {
      if (!globalInfiniteGems && st.gems <= 0) {
        resMain.textContent = `💎 파워젬 충전 (${formatGemTimer(st.nextMs)})`;
        resMain.className = 'b-red';
      } else {
        resMain.textContent = '⚔️ 다시 도전';
        resMain.className = 'b-gold';
      }
    }
    const badge = $id('resGemBadge');
    if (badge && badge.classList.contains('is-loss') && st.gems >= 1 && (st.gained > 0 || badge.textContent?.includes('남은 0/'))) {
      badge.textContent = `💎 파워젬 회복됨 (현재 ${st.gems}/${MAX_POWER_GEMS})`;
      badge.className = 'res-gem-badge is-safe';
    }
  }

  const gemModal = $id('gemModal');
  if (gemModal && !gemModal.classList.contains('hidden')) {
    renderGemModal(st);
  }
}

function syncUI(): void {
  syncGemUI();
  syncDailyUI();
  const sp = getSpec(S.stage, S.hard, S.upg.gold);
  const th = getThemeCopy(sp);
  setText('lobbyGold', formatGold(S.gold));
  setText('hudGold', formatGold(S.gold));
  setText('stStageNum', `STAGE ${S.stage}`);
  const stStarEl = $id('stStars');
  if (stStarEl) {
    const earned = S.stars[starKey(S.stage, S.hard)] ?? 0;
    stStarEl.textContent = renderStarsText(earned);
  }
  setText('stThemeName', th.name);
  const stripEl = $id('stIconStrip');
  if (stripEl) {
    stripEl.innerHTML = buildStageIconBadges(S.stage, sp, true);
  }
  const totalSt = String(totalStars(S));
  setText('statTotalStars', totalSt);
  setText('portalStars', totalSt);
  setText('homeLatestBadge', `STAGE ${S.unlocked}`);
  const achBadgeEl = $id('achieveBadge');
  if (achBadgeEl) {
    const claimableCnt = countClaimableAchieves(S);
    achBadgeEl.textContent = claimableCnt > 99 ? '99+' : String(claimableCnt);
    achBadgeEl.classList.toggle('hidden', claimableCnt <= 0);
  }

  const btnStd = $id('btnDiffStd');
  const btnHard = $id('btnDiffHard');
  if (btnStd) btnStd.className = S.mode === 'std' ? 'b-blue' : 'b-off';
  if (btnHard) btnHard.className = S.mode === 'hard' ? 'b-red' : 'b-off';

  const muteIcon = S.muted ? '🔇' : '🔊';
  setText('btnLobbyMute', muteIcon);
  setText('btnHudMute', muteIcon);

  const btnPrev = $id('btnPrevStage');
  const btnNext = $id('btnNextStage');
  if (btnPrev) btnPrev.className = S.stage > 1 ? 'b-wood' : 'b-off';
  if (btnNext) btnNext.className = S.stage < S.unlocked ? 'b-wood' : 'b-off';

  const eqCan = CANNON_MAP[S.equippedCannon] ?? CANNON_MAP.royal;
  const canSt = getCannonStats(eqCan.id, S.cannonLv?.[eqCan.id] ?? 1);
  const marchPct = Math.round((getMarchMult(S.upg.march) - 1) * 100);
  const totalExtraPct = Math.round((getMultiChance(S.upg.multi) + canSt.bonusMulti) * 100);
  setText('statMarch', `+${marchPct}%`);
  const hpLvNow = getSoldierHp(S.soldierHpLv);
  setText(
    'statMulti',
    hpLvNow > 1 ? `추가 +${totalExtraPct}%·HP${hpLvNow}` : `추가 +${totalExtraPct}%`,
  );
  setText('statRope', (getRopeDmg(S.upg.rope) * canSt.propMult).toFixed(2));
  setText('statGold', `${Math.round(getGoldMult(S.upg.gold) * getMasteryMult(S, 'gold') * 100)}%`);

  (['march', 'multi', 'rope', 'gold'] as UpgradeKey[]).forEach((k) => {
    const lv = S.upg[k];
    const maxLv = UPG_MAX_LV[k];
    const isMax = lv >= maxLv;
    const lvEl = $id(`lv_${k}`);
    const btn = $id(`buy_${k}`);
    if (k === 'multi') {
      setText('title_multi', '👥 추가 발사');
    }
    const cost = upgCost(S, k);
    if (lvEl) {
      lvEl.textContent = isMax ? `Lv.${lv} MAX` : maxLv < 99 ? `Lv.${lv}/${maxLv}` : `Lv.${lv}`;
      lvEl.style.color = isMax ? '#fde047' : '#93c5fd';
    }
    const step = getUpgStepAt(k, lv);
    let descMsg: string;
    if (isMax) {
      descMsg = '최대 레벨 도달';
    } else if (k === 'march') {
      descMsg = `아군 보병 이속 +${(step * 100).toFixed(1)}% (점감 · 최대 Lv.${maxLv})`;
    } else if (k === 'multi') {
      const curPct = Math.round(getMultiChance(lv) * 100);
      const stepPct = Math.round(getMultiStepAt(lv) * 100);
      descMsg = `추가 발사 확률 +${stepPct}% (현재 ${curPct}% · 100%↑ 2명 확정 · 최대 Lv.${maxLv})`;
    } else if (k === 'rope') {
      descMsg = `밧줄·화포·성소·폭탄 타격력 +${(step * 100).toFixed(1)}%`;
    } else {
      descMsg = `적 처치 코인 획득량 +${(step * 100).toFixed(1)}%`;
    }
    setText(`desc_${k}`, descMsg);
    if (btn) {
      btn.textContent = isMax ? 'MAX' : `🪙 ${formatGold(cost)}`;
      btn.className = !isMax && S.gold >= cost ? 'b-gold' : 'b-off';
    }
  });

  // Independent always-unlocked Soldier HP upgrade slot
  const hpMax = hpLvNow >= SOLDIER_HP_MAX_LV;
  const hpCost = soldierHpUpgCost(S);
  const hpLvEl = $id('lv_soldierHp');
  if (hpLvEl) {
    hpLvEl.textContent = hpMax ? `Lv.${hpLvNow} MAX` : `Lv.${hpLvNow}/${SOLDIER_HP_MAX_LV}`;
    hpLvEl.style.color = hpMax ? '#fde047' : '#93c5fd';
  }
  setText(
    'desc_soldierHp',
    hpMax
      ? `기본 병사 체력 최대 (HP ${hpLvNow} · 중장갑병 HP ${hpLvNow * 2})`
      : `기본 병사 체력 +1 (현재 HP ${hpLvNow} · 중장갑병 HP ${hpLvNow * 2})`,
  );
  const hpBtn = $id('buy_soldierHp');
  if (hpBtn) {
    hpBtn.textContent = hpMax ? 'MAX' : `🪙 ${formatGold(hpCost)}`;
    hpBtn.className = !hpMax && S.gold >= hpCost ? 'b-gold' : 'b-off';
  }

  // 2nd Awakened Upgrades (unlocked at march MAX / multi MAX)
  const marchMax = S.upg.march >= UPG_MAX_LV.march;
  $id('row_chargeCrit')?.classList.toggle('hidden', !marchMax);
  if (marchMax) {
    const ccLv = Math.max(0, Math.min(MAX_AWAKEN_UPG_LV, Math.floor(S.chargeCritLv || 0)));
    const ccMax = ccLv >= MAX_AWAKEN_UPG_LV;
    const ccCost = chargeCritCost(S);
    const ccLvEl = $id('lv_chargeCrit');
    if (ccLvEl) {
      ccLvEl.textContent = ccMax ? `Lv.${ccLv} MAX` : `Lv.${ccLv}/${MAX_AWAKEN_UPG_LV}`;
      ccLvEl.style.color = '#fde047';
    }
    setText(
      'desc_chargeCrit',
      `첫 적중 치명타 ${Math.round(getChargeCritChance(ccLv) * 100)}%(×1.8) · 영웅 이속·공속 +${(getHeroAwakenBoost(ccLv) * 100).toFixed(1)}%`,
    );
    const ccBtn = $id('buy_chargeCrit');
    if (ccBtn) {
      ccBtn.textContent = ccMax ? 'MAX' : `🪙 ${formatGold(ccCost)}`;
      ccBtn.className = !ccMax && S.gold >= ccCost ? 'b-gold' : 'b-off';
    }
  }

  const multiMax = S.upg.multi >= UPG_MAX_LV.multi;
  $id('row_eliteGuard')?.classList.toggle('hidden', !multiMax);
  if (multiMax) {
    const egLv = Math.max(0, Math.min(MAX_AWAKEN_UPG_LV, Math.floor(S.eliteGuardLv || 0)));
    const egMax = egLv >= MAX_AWAKEN_UPG_LV;
    const egCost = eliteGuardCost(S);
    const egLvEl = $id('lv_eliteGuard');
    if (egLvEl) {
      egLvEl.textContent = egMax ? `Lv.${egLv} MAX` : `Lv.${egLv}/${MAX_AWAKEN_UPG_LV}`;
      egLvEl.style.color = '#fde047';
    }
    setText(
      'desc_eliteGuard',
      `포격 시 ${Math.round(getEliteGuardChance(egLv) * 100)}% 확률로 체력 2배·이속+15% 정예 출격`,
    );
    const egBtn = $id('buy_eliteGuard');
    if (egBtn) {
      egBtn.textContent = egMax ? 'MAX' : `🪙 ${formatGold(egCost)}`;
      egBtn.className = !egMax && S.gold >= egCost ? 'b-gold' : 'b-off';
    }
  }

  // 👑 Royal Mastery
  {
    const mUnlocked = isMasteryUnlocked(S);
    const promoted = mUnlocked && isAllBasicStatsMaxed(S);
    $id('masteryLockedCard')?.classList.toggle('hidden', mUnlocked);
    $id('masteryPanel')?.classList.toggle('hidden', !mUnlocked);
    $id('masterySection')?.classList.toggle('is-promoted-top', promoted);
    $id('masteryPromotedBadge')?.classList.toggle('hidden', !promoted);
    ([1, 5, 10] as const).forEach((m) => {
      const b = $id(`btnMasteryMult${m}`);
      if (b) b.className = masteryBuyMult === m ? 'b-gold mastery-mbtn' : 'b-off mastery-mbtn';
    });
    for (const k of MASTERY_KEYS) {
      const lv = Math.max(0, Math.min(MASTERY_MAX_LV, Math.floor(S.mastery?.[k] ?? 0)));
      const isMax = lv >= MASTERY_MAX_LV;
      setText(`lv_m_${k}`, isMax ? 'Lv.999 MAX' : `Lv.${lv}`);
      const bonusPct = (getMasteryBonus(k, lv) * 100).toFixed(1);
      const nextPct = (getMasteryNextStep(k, lv) * 100).toFixed(1);
      const label = k === 'atk' ? '전체 화력' : k === 'hp' ? '병사·영웅 생존력' : '전체 골드 획득';
      setText(`desc_m_${k}`, `${label} +${bonusPct}% (다음 +${nextPct}%)`);
      const bulk = masteryBulkCost(lv, masteryBuyMult);
      const btn = $id(`buy_m_${k}`);
      if (btn) {
        if (isMax) {
          btn.textContent = 'MAX';
          btn.className = 'b-off';
        } else {
          btn.textContent =
            bulk.steps > 1 ? `+${bulk.steps} 🪙 ${formatGold(bulk.cost)}` : `🪙 ${formatGold(bulk.cost)}`;
          btn.className = S.gold >= bulk.cost ? 'b-gold' : 'b-off';
        }
        btn.style.minWidth = '86px';
      }
    }
  }

  // Upgrade sub-tabs (Stat / Cannon / Hero / Skill)
  const bStat = $id('btnUpgTabStat');
  const bCan = $id('btnUpgTabCannon');
  const bHero = $id('btnUpgTabHero');
  const bSkill = $id('btnUpgTabSkill');
  if (bStat) bStat.className = upgSubTab === 'stat' ? 'b-gold' : 'b-off';
  if (bCan) bCan.className = upgSubTab === 'cannon' ? 'b-gold' : 'b-off';
  if (bHero) bHero.className = upgSubTab === 'hero' ? 'b-gold' : 'b-off';
  if (bSkill) bSkill.className = upgSubTab === 'skill' ? 'b-gold' : 'b-off';
  $id('upgPaneStat')?.classList.toggle('hidden', upgSubTab !== 'stat');
  $id('upgPaneCannon')?.classList.toggle('hidden', upgSubTab !== 'cannon');
  $id('upgPaneHero')?.classList.toggle('hidden', upgSubTab !== 'hero');
  $id('upgPaneSkill')?.classList.toggle('hidden', upgSubTab !== 'skill');

  // Cannon class shop, equip & upgrade
  setText('equippedCannonLbl', `${eqCan.icon} ${eqCan.name} Lv.${S.cannonLv?.[eqCan.id] ?? 1}`);
  for (const cn of CANNONS) {
    const owned = S.cannons.includes(cn.id);
    const equipped = S.equippedCannon === cn.id;
    const lv = Math.max(1, Math.min(CANNON_MAX_LV, S.cannonLv?.[cn.id] ?? 1));
    const isMax = lv >= CANNON_MAX_LV;
    const lvEl = $id(`lvCannon_${cn.id}`);
    const descEl = $id(`descCannon_${cn.id}`);
    const stEl = $id(`stCannon_${cn.id}`);
    const btn = $id(`btnCannon_${cn.id}`);
    const upgBtn = $id(`upgCannon_${cn.id}`);
    if (lvEl) {
      lvEl.textContent = isMax ? `Lv.${lv} MAX` : `Lv.${lv}/${CANNON_MAX_LV}`;
      lvEl.style.color = isMax ? '#fde047' : '#93c5fd';
      lvEl.classList.toggle('hidden', !owned);
    }
    if (descEl) {
      descEl.textContent = getCannonDesc(cn.id, owned ? lv : 1);
    }
    if (stEl) {
      if (equipped) {
        stEl.textContent = '장착중';
        stEl.style.color = '#fde047';
      } else if (owned) {
        stEl.textContent = '보유중';
        stEl.style.color = '#86efac';
      } else {
        stEl.textContent = '미보유';
        stEl.style.color = '#93c5fd';
      }
    }
    if (btn) {
      if (!owned) {
        btn.textContent = `🪙 ${formatGold(cn.cost)}`;
        btn.className = S.gold >= cn.cost ? 'b-gold' : 'b-off';
      } else if (equipped) {
        btn.textContent = '장착중';
        btn.className = 'b-blue';
      } else {
        btn.textContent = '장착하기';
        btn.className = 'b-wood';
      }
    }
    if (upgBtn) {
      if (owned) {
        const cCost = cannonUpgCost(S, cn.id);
        upgBtn.classList.remove('hidden');
        upgBtn.textContent = isMax ? 'MAX' : `강화 🪙 ${formatGold(cCost)}`;
        upgBtn.className = !isMax && S.gold >= cCost ? 'b-gold' : 'b-off';
      } else {
        upgBtn.classList.add('hidden');
      }
    }
  }

  // Hero class shop, equip & upgrade
  const eqHeroDef = HERO_MAP[S.equippedHero ?? 'paladin'] ?? HERO_MAP.paladin;
  setText('equippedHeroLbl', `${eqHeroDef.icon} ${eqHeroDef.name} Lv.${S.heroLv?.[eqHeroDef.id] ?? 1}`);
  for (const hr of HEROES) {
    const owned = (S.heroes ?? ['paladin']).includes(hr.id);
    const equipped = (S.equippedHero ?? 'paladin') === hr.id;
    const lv = Math.max(1, Math.min(HERO_MAX_LV, S.heroLv?.[hr.id] ?? 1));
    const isMax = lv >= HERO_MAX_LV;
    const lvEl = $id(`lvHero_${hr.id}`);
    const descEl = $id(`descHero_${hr.id}`);
    const stEl = $id(`stHero_${hr.id}`);
    const btn = $id(`btnHero_${hr.id}`);
    const upgBtn = $id(`upgHero_${hr.id}`);
    if (lvEl) {
      lvEl.textContent = isMax ? `Lv.${lv} MAX` : `Lv.${lv}/${HERO_MAX_LV}`;
      lvEl.style.color = isMax ? '#fde047' : '#93c5fd';
      lvEl.classList.toggle('hidden', !owned);
    }
    if (descEl) {
      descEl.textContent = getHeroDesc(hr.id, owned ? lv : 1);
    }
    if (stEl) {
      if (equipped) {
        stEl.textContent = '장착중';
        stEl.style.color = '#fde047';
      } else if (owned) {
        stEl.textContent = '보유중';
        stEl.style.color = '#86efac';
      } else {
        stEl.textContent = '미보유';
        stEl.style.color = '#93c5fd';
      }
    }
    if (btn) {
      if (!owned && hr.rubyCost) {
        btn.textContent = `♦️ ${formatCompactNum(hr.rubyCost)}`;
        btn.className = S.rubies >= hr.rubyCost ? 'b-red' : 'b-off';
      } else if (!owned) {
        btn.textContent = `🪙 ${formatGold(hr.cost)}`;
        btn.className = S.gold >= hr.cost ? 'b-gold' : 'b-off';
      } else if (equipped) {
        btn.textContent = '장착중';
        btn.className = 'b-blue';
      } else {
        btn.textContent = '장착하기';
        btn.className = 'b-wood';
      }
    }
    if (upgBtn) {
      if (owned) {
        const hCost = heroUpgCost(S, hr.id);
        upgBtn.classList.remove('hidden');
        upgBtn.textContent = isMax ? 'MAX' : `강화 🪙 ${formatGold(hCost)}`;
        upgBtn.className = !isMax && S.gold >= hCost ? 'b-gold' : 'b-off';
      } else {
        upgBtn.classList.add('hidden');
      }
    }
  }

  // Equipped skill slots & shop items
  setText('skillSlotCount', String(S.equippedSkills.length));
  for (let i = 0; i < 2; i++) {
    const eqId = S.equippedSkills[i];
    if (eqId) {
      const evo = Boolean(S.skillEvo?.[eqId]);
      const ico = evo ? SKILL_EVO_META[eqId].icon : SKILL_MAP[eqId].icon;
      const sh = evo ? SKILL_EVO_META[eqId].short : SKILL_MAP[eqId].short;
      setText(`skillSlot${i}`, `${i + 1}: ${ico} ${sh}`);
    } else {
      setText(`skillSlot${i}`, `${i + 1}: 비어있음`);
    }
  }
  for (const sk of SKILLS) {
    const owned = S.skills.includes(sk.id);
    const lv = Math.max(1, Math.min(SKILL_MAX_LV, S.skillLv[sk.id] || 1));
    const isMax = lv >= SKILL_MAX_LV;
    const evo = Boolean(S.skillEvo?.[sk.id]);
    const evoMeta = SKILL_EVO_META[sk.id];
    const eqIdx = S.equippedSkills.indexOf(sk.id);
    const lvEl = $id(`lvSkill_${sk.id}`);
    const descEl = $id(`descSkill_${sk.id}`);
    const evoDescEl = $id(`evoDescSkill_${sk.id}`);
    const stEl = $id(`stSkill_${sk.id}`);
    const btn = $id(`btnSkill_${sk.id}`);
    const upgBtn = $id(`upgSkill_${sk.id}`);
    if (lvEl) {
      lvEl.textContent = evo ? '✨ 진화' : isMax ? `Lv.${lv} MAX` : `Lv.${lv}/${SKILL_MAX_LV}`;
      lvEl.style.color = evo || isMax ? '#fde047' : '#93c5fd';
      lvEl.classList.toggle('hidden', !owned);
    }
    if (descEl) {
      descEl.textContent = getSkillDesc(sk.id, owned ? lv : 1);
    }
    if (evoDescEl) {
      if (owned && (isMax || evo)) {
        evoDescEl.textContent = evo
          ? `✨ ${evoMeta.name} · ${evoMeta.desc}`
          : `✨ Lv.10 진화: ${evoMeta.name} — ${evoMeta.desc}`;
        evoDescEl.classList.remove('hidden');
      } else {
        evoDescEl.classList.add('hidden');
      }
    }
    if (stEl) {
      if (eqIdx !== -1) {
        stEl.textContent = `슬롯 ${eqIdx + 1} 장착중`;
        stEl.style.color = '#fde047';
      } else if (owned) {
        stEl.textContent = '보유중';
        stEl.style.color = '#86efac';
      } else {
        stEl.textContent = '미보유';
        stEl.style.color = '#93c5fd';
      }
    }
    if (btn) {
      if (!owned) {
        btn.textContent = `🪙 ${formatGold(sk.cost)}`;
        btn.className = S.gold >= sk.cost ? 'b-gold' : 'b-off';
      } else if (eqIdx !== -1) {
        btn.textContent = '장착 해제';
        btn.className = 'b-blue';
      } else {
        btn.textContent = S.equippedSkills.length >= 2 ? '슬롯 교체' : '장착하기';
        btn.className = 'b-wood';
      }
    }
    if (upgBtn) {
      if (!owned) {
        upgBtn.className = 'b-off hidden';
      } else if (evo) {
        upgBtn.textContent = '진화 완료';
        upgBtn.className = 'b-off';
      } else if (isMax) {
        const eCost = SKILL_EVO_COST[sk.id];
        upgBtn.textContent = `✨ 진화 🪙 ${formatGold(eCost)}`;
        upgBtn.className = S.gold >= eCost ? 'b-evo' : 'b-off';
      } else {
        const uCost = skillUpgCost(S, sk.id);
        upgBtn.textContent = `강화 🪙 ${formatGold(uCost)}`;
        upgBtn.className = S.gold >= uCost ? 'b-gold' : 'b-off';
      }
    }
  }
}

function showHud(hud: HudSnapshot): void {
  const stChip = $id('hudStage');
  if (hud.isTimedBoss) {
    const remSec = Math.max(0, Math.ceil(hud.duration - hud.timeSec));
    if (stChip) {
      stChip.textContent = `ST ${hud.stage} · ⏰ ${remSec}s`;
      stChip.className = remSec <= 10 ? 'chip b-red' : 'chip b-gold';
    }
  } else if (stChip) {
    stChip.textContent = `ST ${hud.stage}`;
    stChip.className = 'chip b-gold';
  }
  setText('hudGold', formatGold(S.gold));
  const fuseTrack = $id('fuseTrack');
  const fuseRope = $id('fuseRope');
  if (fuseTrack && fuseRope) {
    let remPct = 100;
    let isUrgent = false;
    if (hud.castleMaxHp && hud.castleMaxHp > 0) {
      remPct = Math.max(0, Math.min(100, ((hud.castleHp ?? 0) / hud.castleMaxHp) * 100));
      isUrgent = remPct <= 20;
    } else {
      const remSec = Math.max(0, hud.duration - hud.timeSec);
      remPct = Math.max(0, Math.min(100, (remSec / Math.max(1, hud.duration)) * 100));
      isUrgent = remSec <= 10;
    }
    fuseTrack.classList.toggle('urgent', isUrgent);
    fuseRope.style.width = `${remPct.toFixed(1)}%`;
  }
  syncSkillDock(hud.skills);
}

function resetHudCards(): void {
  const el = $id('hudCards');
  if (el) {
    el.innerHTML = '';
    el.classList.add('hidden');
  }
}

function renderHudMutatorChips(muts: MutatorKey[]): void {
  const el = $id('hudCards');
  if (!el) return;
  el.querySelectorAll('.hcard-chip.is-mutator').forEach((n) => n.remove());
  for (let i = muts.length - 1; i >= 0; i--) {
    const md = MUTATOR_MAP[muts[i]];
    if (!md) continue;
    const chip = document.createElement('span');
    chip.className = 'hcard-chip is-mutator';
    chip.textContent = md.short;
    el.prepend(chip);
  }
  el.classList.toggle('hidden', el.children.length === 0);
}

let pendingSynergyChips: SynergyDef[] = [];

function appendHudCardChip(card: TacticalCardDef): void {
  const el = $id('hudCards');
  if (!el) return;
  const chip = document.createElement('span');
  chip.className = 'hcard-chip';
  chip.dataset.cardId = card.id;
  chip.textContent = `${card.icon} ${card.name}`;
  el.appendChild(chip);
  el.classList.remove('hidden');
}

function promoteHudSynergyChip(syn: SynergyDef): void {
  const el = $id('hudCards');
  if (!el) return;
  for (const cid of syn.pair) {
    const mat = el.querySelector<HTMLElement>(`.hcard-chip[data-card-id="${cid}"]`);
    if (mat) mat.remove();
  }
  const chip = document.createElement('span');
  chip.className = 'hcard-chip is-synergy';
  chip.textContent = `✨ ${syn.icon} ${syn.name}`;
  el.appendChild(chip);
  el.classList.remove('hidden');
}

function showCardModal(cards: TacticalCardDef[], synergyHints?: Partial<Record<CardKey, SynergyDef>>): void {
  for (let i = 0; i < 3; i++) {
    const btn = $id(`tCard${i}`);
    const c = cards[i];
    if (!btn) continue;
    if (!c) {
      btn.classList.add('hidden');
      continue;
    }
    const syn = synergyHints?.[c.id];
    btn.className = syn ? `tcard tc-${c.tone} tcard-syn` : `tcard tc-${c.tone}`;
    const synBadge = syn ? `<div class="tcard-syn-badge">✨ 시너지 진화 → ${syn.icon} ${syn.name}</div>` : '';
    btn.innerHTML = `<span class="tcard-ico">${c.icon}</span><div class="tcard-body"><div class="tcard-head"><span>${c.name}</span><span class="tcard-tag">${c.tag}</span></div><div class="tcard-desc">${c.desc}</div>${synBadge}</div>`;
  }
  $id('game-root')?.classList.add('locked');
  $id('cardModal')?.classList.remove('hidden');
}

function pickCardSlot(slotIdx: number): void {
  pendingSynergyChips = [];
  const picked = battleScene.applyCard(slotIdx);
  $id('cardModal')?.classList.add('hidden');
  $id('game-root')?.classList.remove('locked');
  if (picked) appendHudCardChip(picked);
  for (const syn of pendingSynergyChips) promoteHudSynergyChip(syn);
  pendingSynergyChips = [];
}

function showBriefModal(info: BriefingInfo): void {
  hideIconPopover();
  const sp = getSpec(info.stage, info.hard, S.upg.gold);
  const th = getThemeCopy(sp);
  const modeTag = info.hard ? '🔥 하드코어' : '표준';
  setText('briefTitle', `STAGE ${info.stage} (${modeTag}) · ${th.name}`);
  const modeOpts = getModeIconOpts(sp);
  const modeIcEl = $id('briefModeIcon');
  if (modeIcEl) {
    modeIcEl.innerHTML = renderIconMedia(modeOpts.file, modeOpts.fallback);
  }
  setText(
    'briefGoal',
    info.isGolemStage
      ? `${info.duration}초 내 태고의 거대 골렘(HP ${formatCompactNum(info.golemBossHp ?? sp.golemBossHp)}) 격파!`
      : info.isHeroStage
        ? `3성소 영웅단으로 ${info.duration}초간 방벽 사수 · 5보스 격파!`
        : info.isRaid
          ? `${info.duration}초 내 수호 거신(HP ${formatCompactNum(info.raidBossHp ?? sp.raidBossHp)}) 격파!`
          : info.isSiege
            ? `상단 적 성채(HP ${formatCompactNum(info.castleMaxHp)}) 파괴 시 승리!`
            : `${info.duration}초 웨이브 격퇴 및 잔여 적군 전멸!`,
  );
  setText(
    'briefStar',
    info.hard
      ? info.isGolemStage
        ? '★★ 클리어 · ★★★ 8초↑ 여유/무실점 (보상 2배)'
        : info.isHeroStage
          ? '★★ 클리어 · ★★★ 방벽 전방 무실점 (보상 2배)'
          : info.isRaid
            ? '★★ 클리어 · ★★★ 8초↑ 여유/무실점 (보상 2배)'
            : '★★ 클리어 · ★★★ 병목 무실점 (보상 2배)'
      : '★ 표준 클리어 · 하드코어 ★★~★★★',
  );
  const iconHtml = buildStageIconBadges(info.stage, sp, false);
  const iconRowEl = $id('briefIconRow');
  const iconWrapEl = $id('briefIconWrap');
  const cardBadgeEl = $id('briefCardBadge');
  const showSt10 = info.hasCards && info.stage === 10;
  const showSt30 = Boolean(info.hasSynergy) && info.stage === 30;
  if (cardBadgeEl) {
    cardBadgeEl.textContent = showSt30 ? '🔥 NEW! 30스테이지 해금 · 시너지 진화' : '🎉 NEW! 10스테이지 해금';
    cardBadgeEl.classList.toggle('hidden', !(showSt10 || showSt30));
  }
  if (iconRowEl) {
    iconRowEl.innerHTML = iconHtml || renderIconBadge(modeOpts);
  }
  if (iconWrapEl) {
    iconWrapEl.classList.remove('hidden');
  }
  setText('btnBriefGo', info.hasCards ? '🃏 카드 선택 후 출격' : '⚔️ 전투 출격');
  $id('game-root')?.classList.add('locked');
  $id('briefModal')?.classList.remove('hidden');
}

const DAILY_DOUBLE_GOLD_MAX = 5;
let lastWinGoldTotal = 0;
let lastWinDoubled = false;
let adDoubleGoldBusy = false;

function syncDoubleGoldBtn(): void {
  const btn = $id('btnResDoubleGold') as HTMLButtonElement | null;
  if (!btn) return;
  if (lastWinDoubled) {
    btn.classList.remove('hidden');
    btn.className = 'b-off';
    btn.disabled = true;
    btn.textContent = '✅ 2배 보상 수령 완료!';
    return;
  }
  const canShow = lastWin && lastWinGoldTotal > 0 && S.dailyDoubleGoldCnt < DAILY_DOUBLE_GOLD_MAX;
  btn.className = canShow ? 'b-gold' : 'b-gold hidden';
  btn.disabled = !canShow;
  if (canShow) {
    btn.textContent = `📺 광고 보고 +${formatGold(lastWinGoldTotal)}🪙 더 받기 (오늘 ${DAILY_DOUBLE_GOLD_MAX - S.dailyDoubleGoldCnt}/${DAILY_DOUBLE_GOLD_MAX})`;
  }
}

const REVIVE_WINDOW_MS = 5000;
let reviveTimer: number | null = null;
let reviveRemainMs = 0;
let reviveAdBusy = false;

function stopReviveTimer(): void {
  if (reviveTimer !== null) {
    window.clearInterval(reviveTimer);
    reviveTimer = null;
  }
}

function renderReviveCountdown(): void {
  setText('reviveCount', `${Math.max(0, Math.ceil(reviveRemainMs / 1000))}초`);
  const bar = $id('reviveBar');
  if (bar) bar.style.width = `${Math.max(0, Math.min(100, (reviveRemainMs / REVIVE_WINDOW_MS) * 100)).toFixed(1)}%`;
}

function startReviveTimer(): void {
  stopReviveTimer();
  reviveTimer = window.setInterval(() => {
    reviveRemainMs -= 100;
    renderReviveCountdown();
    if (reviveRemainMs <= 0) {
      stopReviveTimer();
      actions.declineRevive();
    }
  }, 100);
}

function showReviveOffer(info: ReviveOfferInfo): void {
  hideIconPopover();
  $id('pauseModal')?.classList.add('hidden');
  setText(
    'reviveMsg',
    info.reason === 'timeout'
      ? '⏰ 제한시간 초과! 부활 시 제한시간 +15초 연장 · 영웅 지원 · 스킬 쿨 초기화'
      : '🏰 방어선 돌파! 부활 시 전방 적군 일소 · 3.5초 빙결 · 영웅 지원 · 스킬 쿨 초기화',
  );
  setText('reviveTitle', info.reason === 'timeout' ? '⏰ 시간 초과 — 부활하시겠습니까?' : '💥 방어선 붕괴 — 부활하시겠습니까?');
  reviveRemainMs = REVIVE_WINDOW_MS;
  reviveAdBusy = false;
  renderReviveCountdown();
  $id('reviveModal')?.classList.remove('hidden');
  startReviveTimer();
}

function handleFinish(res: BattleResult): void {
  stopReviveTimer();
  $id('reviveModal')?.classList.add('hidden');
  hideBanner();
  dismissTutorial();
  $id('pauseModal')?.classList.add('hidden');
  $id('gimmickModal')?.classList.add('hidden');
  $id('briefModal')?.classList.add('hidden');
  $id('cardModal')?.classList.add('hidden');
  $id('achieveModal')?.classList.add('hidden');
  $id('codexModal')?.classList.add('hidden');
  $id('gemModal')?.classList.add('hidden');
  $id('skillDock')?.classList.add('hidden');
  resetHudCards();
  lastWin = res.win;
  $id('game-root')?.classList.add('locked');
  sfx.setBgmDucked(false);
  sfx.setBgmTrack('lobby');

  S.gemPending = false;
  S.gemPendingAt = 0;
  syncPowerGems(S);
  if (!res.win && !globalInfiniteGems) {
    consumePowerGem(S);
  }

  let cBonus = 0;
  let gainedRuby = 0;
  const prevUnlocked = S.unlocked;
  if (res.win) {
    cBonus = Math.round((45 + S.stage * 25) * (S.hard ? 2.0 : 1) * getMasteryMult(S, 'gold'));
    if (S.stage >= S.unlocked) S.unlocked = S.stage + 1;
    const sk = starKey(S.stage, S.hard);
    const prevStars = Math.min(3, S.stars[sk] ?? 0);
    S.stars[sk] = Math.max(S.stars[sk] ?? 0, res.stars);
    const deltaStars = Math.max(0, Math.min(3, S.stars[sk]) - prevStars);
    gainedRuby = deltaStars * 10;
    S.rubies += gainedRuby;
  }
  recordBattleDailyProgress(S, res.win, res.kills, res.bossKills ?? 0);

  if (!isDevSandbox()) {
    if (!S.stats) {
      S.stats = { totalKills: 0, bossKills: 0, siegeClears: 0, raidClears: 0, heroClears: 0 };
    }
    S.stats.totalKills += Math.max(0, Math.floor(res.kills || 0));
    S.stats.bossKills += Math.max(0, Math.floor(res.bossKills || 0));
    if (res.win) {
      if (res.isSiege) S.stats.siegeClears++;
      if (res.isRaid || res.isGolemStage) S.stats.raidClears++;
      if (res.isHeroStage) S.stats.heroClears++;
    }
  }

  S.gold += res.unpaidGold + cBonus;
  save();
  if (res.win && prevUnlocked < 26 && S.unlocked >= 26) {
    showToast('👑 STAGE 25 대관문 돌파! 강화소 [👑 왕실 패권] 무한 성장 해금!');
  }
  void submitScore(S.unlocked, totalStars(S), 0);
  syncUI();

  $id('hudBar')?.classList.add('hidden');
  const resStarsEl = $id('resStars');
  setText(
    'resSign',
    res.win
      ? res.isGolemStage
        ? '🗿 태고의 대관문 돌파!'
        : res.isHeroStage
          ? '🔱 영웅단 결전 승리!'
          : res.isRaid
            ? '👁️ 심연의 거신 토벌!'
            : res.isSiege
              ? '🏰 적 성채 함락!'
              : '🏆 전투 승리!'
      : res.raidTimeout
        ? '⏰ 제한시간 초과'
        : '💀 방어선 돌파됨',
  );
  if (resStarsEl) {
    resStarsEl.textContent = res.win ? renderStarsText(res.stars) : '☆☆☆';
    resStarsEl.style.fontSize = '24px';
  }
  const starMsg =
    res.stars === 3
      ? res.isGolemStage
        ? '하드코어 8초↑ 여유/무실점 돌파! (★★★)'
        : res.isHeroStage
          ? '하드코어 방벽 전방 무실점! (★★★)'
          : res.isRaid
            ? '하드코어 속전속결/무실점 토벌! (★★★)'
            : '하드코어 병목 무실점 완벽 방어! (★★★)'
      : res.stars === 2
        ? '하드코어 전선 돌파! (★★☆)'
        : '표준 클리어 · 하드코어로 ★★~★★★ 도전! (★☆☆)';
  setText(
    'resSub',
    res.win
      ? res.isGolemStage
        ? `태고의 거대 골렘을 격파하고 대관문을 돌파했습니다! · ${starMsg}`
        : res.isHeroStage
          ? `왕실 영웅단이 방벽을 완벽히 지켜냈습니다! · ${starMsg}`
          : res.isRaid
            ? `심연의 수호 거신을 완벽히 토벌했습니다! · ${starMsg}`
            : res.isSiege
              ? `적의 성채를 완벽히 무너뜨렸습니다! · ${starMsg}`
              : `STAGE ${S.stage} 클리어 · ${starMsg}`
      : res.raidTimeout
        ? res.isGolemStage
          ? '돌무더기를 빠르게 철거하고 균열(×1.35) 타이밍에 화력을 집중하세요!'
          : '거신의 약점 노출(×1.5) 타이밍에 화력을 집중해 재도전하세요!'
        : res.isHeroStage
          ? '하단 3성소로 영웅단을 빠르게 소환해 방벽을 사수하세요!'
          : '열린 공격로 방어와 배수/기물 공략을 조합해 재도전하세요!',
  );
  const resGemBadge = $id('resGemBadge');
  if (resGemBadge) {
    if (globalInfiniteGems) {
      resGemBadge.textContent = '♾️ 이벤트 · 파워젬 무한 적용중';
      resGemBadge.className = 'res-gem-badge is-safe';
    } else if (res.win) {
      resGemBadge.textContent = `💎 승리 보너스 · 파워젬 보존 (${S.powerGems}/${MAX_POWER_GEMS})`;
      resGemBadge.className = 'res-gem-badge is-safe';
    } else {
      resGemBadge.textContent = `💎 파워젬 -1 (남은 ${S.powerGems}/${MAX_POWER_GEMS})`;
      resGemBadge.className = 'res-gem-badge is-loss';
    }
  }
  const resMainBtn = $id('btnResMain');
  if (resMainBtn) {
    resMainBtn.className = 'b-gold';
    resMainBtn.textContent = res.win ? '다음 스테이지 ▶' : '⚔️ 다시 도전';
  }

  setText('rcTime', `${res.timeSec.toFixed(1)}초`);
  setText('rcKills', `${res.kills.toLocaleString()}명`);
  setText('rcKillGold', `+${formatGold(res.killGold)}`);
  setText('rcClearGold', `+${formatGold(cBonus)}`);
  setText('rcTotal', `+${formatGold(res.killGold + cBonus)} 🪙`);
  setText('rcRuby', `+${formatCompactNum(gainedRuby)}♦️`);
  $id('rcRubyRow')?.classList.toggle('hidden', gainedRuby <= 0);
  if (syncDailyReset(S)) save();
  lastWinGoldTotal = res.win ? Math.max(0, Math.round(res.killGold + cBonus)) : 0;
  lastWinDoubled = false;
  adDoubleGoldBusy = false;
  syncDoubleGoldBtn();
  $id('resultModal')?.classList.remove('hidden');
  syncGemUI();
}

const battleScene = new BattleScene({
  getSave: () => S,
  onGoldEarned: (delta: number) => {
    S.gold += delta;
  },
  onHud: showHud,
  onFinish: handleFinish,
  onBanner: showBanner,
  onCardOffer: showCardModal,
  onSynergy: (syn: SynergyDef) => {
    pendingSynergyChips.push(syn);
  },
  onMutatorsChange: renderHudMutatorChips,
  onBriefing: showBriefModal,
  onReviveOffer: showReviveOffer,
  onGemPendingArm: () => {
    if (!globalInfiniteGems && !S.gemPending) {
      S.gemPending = true;
      S.gemPendingAt = Date.now();
      save();
    }
  },
  onPlayerMove: () => {
    if (tutActive) {
      if (tutTimer !== null) window.clearTimeout(tutTimer);
      tutTimer = window.setTimeout(dismissTutorial, 1200);
    }
  },
});

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-root',
  width: W,
  height: H,
  backgroundColor: '#141c2b',
  render: {
    antialias: true,
    roundPixels: true,
    powerPreference: 'high-performance',
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [battleScene],
});

function buyKey(k: UpgradeKey): void {
  if (S.upg[k] >= UPG_MAX_LV[k]) return;
  const cost = upgCost(S, k);
  if (S.gold >= cost) {
    S.gold -= cost;
    S.upg[k]++;
    disarmUpgradeReset();
    save();
    syncUI();
    if (k === 'march' && S.upg.march >= UPG_MAX_LV.march) {
      showToast('🔓 신규 2차 업그레이드 [⚔️ 돌격 치명타] 해금!');
    } else if (k === 'multi' && S.upg.multi >= UPG_MAX_LV.multi) {
      showToast('🔓 신규 2차 업그레이드 [👑 정예 근위병 소집] 해금!');
    }
  }
}

function buyChargeCrit(): void {
  if (S.upg.march < UPG_MAX_LV.march) return;
  const lv = Math.max(0, Math.min(MAX_AWAKEN_UPG_LV, Math.floor(S.chargeCritLv || 0)));
  if (lv >= MAX_AWAKEN_UPG_LV) return;
  const cost = chargeCritCost(S);
  if (S.gold >= cost) {
    S.gold -= cost;
    S.chargeCritLv = lv + 1;
    disarmUpgradeReset();
    save();
    syncUI();
  }
}

function buyEliteGuard(): void {
  if (S.upg.multi < UPG_MAX_LV.multi) return;
  const lv = Math.max(0, Math.min(MAX_AWAKEN_UPG_LV, Math.floor(S.eliteGuardLv || 0)));
  if (lv >= MAX_AWAKEN_UPG_LV) return;
  const cost = eliteGuardCost(S);
  if (S.gold >= cost) {
    S.gold -= cost;
    S.eliteGuardLv = lv + 1;
    disarmUpgradeReset();
    save();
    syncUI();
  }
}

function buySoldierHp(): void {
  const hpLv = getSoldierHp(S.soldierHpLv);
  if (hpLv >= SOLDIER_HP_MAX_LV) return;
  const hpCost = soldierHpUpgCost(S);
  if (S.gold >= hpCost) {
    S.gold -= hpCost;
    S.soldierHpLv = hpLv + 1;
    disarmUpgradeReset();
    save();
    syncUI();
  }
}

function handleCannonAction(id: CannonKey): void {
  const def = CANNON_MAP[id];
  if (!S.cannons.includes(id)) {
    if (S.gold < def.cost) return;
    S.gold -= def.cost;
    S.cannons.push(id);
    S.equippedCannon = id;
    disarmUpgradeReset();
  } else {
    S.equippedCannon = id;
  }
  save();
  battleScene.startDemo(S.stage);
  syncUI();
}

function upgradeCannon(id: CannonKey): void {
  if (!S.cannons.includes(id)) return;
  const lv = Math.max(1, Math.min(CANNON_MAX_LV, S.cannonLv?.[id] ?? 1));
  if (lv >= CANNON_MAX_LV) return;
  const cost = cannonUpgCost(S, id);
  if (S.gold < cost) return;
  S.gold -= cost;
  if (!S.cannonLv) S.cannonLv = { royal: 1, frost: 1, siege: 1 };
  S.cannonLv[id] = lv + 1;
  disarmUpgradeReset();
  save();
  syncUI();
}

function handleHeroAction(id: HeroKey): void {
  const def = HERO_MAP[id];
  if (!S.heroes) S.heroes = ['paladin'];
  if (!S.heroes.includes(id) && def.rubyCost) {
    if (!unlockRubyHero(id as 'bannerman' | 'lancer')) {
      showToast(`♦️ 루비가 부족합니다 (${formatCompactNum(S.rubies)}/${formatCompactNum(def.rubyCost)}) · 왕실 상점으로 이동`);
      openShopModal('special');
    }
    return;
  }
  if (!S.heroes.includes(id)) {
    if (S.gold < def.cost) return;
    S.gold -= def.cost;
    S.heroes.push(id);
    S.equippedHero = id;
    disarmUpgradeReset();
  } else {
    S.equippedHero = id;
  }
  save();
  syncUI();
}

function unlockRubyHero(id: 'bannerman' | 'lancer'): boolean {
  if (!S.heroes) S.heroes = ['paladin'];
  if (S.heroes.includes(id)) return true;
  const cost = id === 'bannerman' ? BANNERMAN_RUBY_COST : LANCER_RUBY_COST;
  if (S.rubies < cost) return false;
  S.rubies -= cost;
  S.heroes.push(id);
  S.equippedHero = id;
  disarmUpgradeReset();
  save();
  syncUI();
  sfx.goblinKill();
  const def = HERO_MAP[id];
  showToast(`${def.icon} ${def.name} 영구 해금! 일반전에 장착되었습니다.`);
  return true;
}

function upgradeHero(id: HeroKey): void {
  if (!S.heroes || !S.heroes.includes(id)) return;
  const lv = Math.max(1, Math.min(HERO_MAX_LV, S.heroLv?.[id] ?? 1));
  if (lv >= HERO_MAX_LV) return;
  const cost = heroUpgCost(S, id);
  if (S.gold < cost) return;
  S.gold -= cost;
  if (!S.heroLv) S.heroLv = { paladin: 1, archmage: 1, bannerman: 1, lancer: 1 };
  S.heroLv[id] = lv + 1;
  disarmUpgradeReset();
  save();
  syncUI();
}

function handleSkillAction(id: SkillKey): void {
  const def = SKILL_MAP[id];
  if (!S.skills.includes(id)) {
    if (S.gold < def.cost) return;
    S.gold -= def.cost;
    S.skills.push(id);
    if (S.equippedSkills.length < 2) {
      S.equippedSkills.push(id);
    }
    disarmUpgradeReset();
    save();
    syncUI();
    return;
  }
  const idx = S.equippedSkills.indexOf(id);
  if (idx !== -1) {
    S.equippedSkills.splice(idx, 1);
  } else {
    if (S.equippedSkills.length >= 2) {
      S.equippedSkills.shift();
    }
    S.equippedSkills.push(id);
  }
  save();
  syncUI();
}

function buyMastery(k: MasteryKey): void {
  if (!isMasteryUnlocked(S)) return;
  const cur = Math.max(0, Math.min(MASTERY_MAX_LV, Math.floor(S.mastery?.[k] ?? 0)));
  const bulk = masteryBulkCost(cur, masteryBuyMult);
  if (bulk.steps <= 0 || S.gold < bulk.cost) return;
  S.gold -= bulk.cost;
  if (!S.mastery) S.mastery = { atk: 0, hp: 0, gold: 0 };
  S.mastery[k] = cur + bulk.steps;
  disarmUpgradeReset();
  save();
  syncUI();
}

function upgradeSkill(id: SkillKey): void {
  if (!S.skills.includes(id)) return;
  const curLv = Math.max(1, Math.floor(S.skillLv[id] || 1));
  if (curLv >= SKILL_MAX_LV) {
    if (!S.skillEvo) S.skillEvo = { poison: false, freeze: false, snipe: false, meteor: false };
    if (S.skillEvo[id]) return;
    const eCost = SKILL_EVO_COST[id];
    if (S.gold < eCost) return;
    S.gold -= eCost;
    S.skillEvo[id] = true;
    disarmUpgradeReset();
    save();
    syncUI();
    sfx.goblinKill();
    showToast(`✨ [${SKILL_EVO_META[id].name}] 초월 진화 완료!`);
    return;
  }
  const cost = skillUpgCost(S, id);
  if (S.gold < cost) return;
  S.gold -= cost;
  S.skillLv[id] = Math.min(SKILL_MAX_LV, curLv + 1);
  disarmUpgradeReset();
  save();
  syncUI();
}

function shareToast(msg: string): void {
  const el = $id('shareMsg');
  if (el) {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

const base = import.meta.env.BASE_URL;
const homeAssets: [string, string][] = [
  ['homeBgImg', `${base}assets/maps/home-bg.webp`],
  ['homeLogoImg', `${base}assets/ui/home-logo.webp`],
  ['icSwords', `${base}assets/ui/icon-swords.webp`],
  ['icForge', `${base}assets/ui/icon-forge.webp`],
  ['icAchieve', `${base}assets/ui/icon-achieve.webp`],
  ['icCodex', `${base}assets/ui/icon-codex.webp`],
  ['icShop', `${base}assets/ui/icon-shop.webp`],
];
for (const [id, src] of homeAssets) {
  const img = $id(id) as HTMLImageElement | null;
  if (!img) continue;
  img.onerror = () => {
    img.style.display = 'none';
    if (id === 'icCodex') $id('icCodexFallback')?.classList.remove('hidden');
    if (id === 'icShop') $id('icShopFallback')?.classList.remove('hidden');
  };
  img.src = src;
}

let dailyTab: 'checkin' | 'quest' = 'checkin';
let dailyCheckinBusy = false;
let dailyHomeNotified = false;

function syncDailyUI(): void {
  if (syncDailyReset(S)) save();
  setText('lobbyRubies', formatCompactNum(S.rubies));
  const cnt = countDailyUnclaimed(S);
  const badge = $id('dailyBadge');
  if (badge) {
    badge.textContent = String(cnt);
    badge.classList.toggle('hidden', cnt <= 0);
    badge.classList.toggle('is-pulse', cnt > 0);
  }
  if (cnt <= 0) $id('dailyBtn')?.classList.remove('is-pulse');
  if (!$id('dailyModal')?.classList.contains('hidden')) renderDailyModal();
  if (!$id('shopModal')?.classList.contains('hidden')) renderShopModal();
}

function maybeNotifyDailyOnHome(): void {
  if (dailyHomeNotified) return;
  if (syncDailyReset(S)) save();
  if (!getCheckinState(S).canClaim) return;
  dailyHomeNotified = true;
  $id('dailyBtn')?.classList.add('is-pulse');
  showToast('📅 오늘의 출석 보상이 도착했습니다! 상단 [출석/미션]을 확인하세요.');
}

function renderDailyModal(): void {
  const isCk = dailyTab === 'checkin';
  const tabCk = $id('btnDailyTabCheckin');
  const tabQ = $id('btnDailyTabQuest');
  if (tabCk) tabCk.className = isCk ? 'b-gold' : 'b-off';
  if (tabQ) tabQ.className = isCk ? 'b-off' : 'b-gold';
  $id('dailyCheckinPane')?.classList.toggle('hidden', !isCk);
  $id('dailyQuestPane')?.classList.toggle('hidden', isCk);

  const st = getCheckinState(S);
  const grid = $id('dailyCheckinGrid');
  if (grid) {
    grid.innerHTML = CHECKIN_REWARDS.map((rw, i) => {
      const claimed = i < st.claimedCount;
      const active = st.canClaim && i === st.activeDayIdx;
      const cls = ['daily-ck-cell', i === 6 ? 'is-day7' : '', claimed ? 'is-claimed' : '', active ? 'is-active' : '']
        .filter(Boolean)
        .join(' ');
      const title = i === 6 ? '👑 DAY 7 · 왕실 대보상' : `DAY ${i + 1}`;
      return `<div class="${cls}"><div class="daily-ck-day">${title}</div><div class="daily-ck-ruby">♦️ ${rw.rubies}</div><div>🪙 ${formatCompactNum(getCheckinGold(S, i))}</div></div>`;
    }).join('');
  }
  const info = $id('dailyCheckinInfo');
  if (info) {
    if (st.canClaim) {
      const rw = CHECKIN_REWARDS[st.activeDayIdx];
      info.textContent = `오늘의 보상 (DAY ${st.activeDayIdx + 1}): ♦️ ${rw.rubies} + 🪙 ${formatCompactNum(getCheckinGold(S, st.activeDayIdx))}`;
    } else {
      info.textContent = `✅ 오늘 출석 완료 (누적 ${st.claimedCount}/7) · 내일 다시 오세요!`;
    }
  }
  const b1 = $id('btnCheckin1x') as HTMLButtonElement | null;
  const b2 = $id('btnCheckin2x') as HTMLButtonElement | null;
  const lock = !st.canClaim || dailyCheckinBusy;
  if (b1) b1.disabled = lock;
  if (b2) {
    b2.disabled = lock || !AD_REWARD_ENABLED;
    b2.classList.toggle('hidden', !AD_REWARD_ENABLED);
  }

  const list = $id('dailyQuestList');
  if (list) {
    const dq = S.dailyQuests;
    list.innerHTML = DAILY_QUESTS.map((q, i) => {
      const cur = Math.min(q.target, dq[q.key]);
      const done = isQuestDone(S, i);
      const claimed = dq.claimed[i];
      const pct = Math.round((cur / q.target) * 100);
      const cls = ['daily-q-row', claimed ? 'is-claimed' : done ? 'is-claimable' : ''].filter(Boolean).join(' ');
      const btn = claimed
        ? '<button type="button" class="b-off" disabled>✔ 완료</button>'
        : `<button type="button" class="${done ? 'b-gold' : 'b-off'}" data-daily-quest="${i}"${done ? '' : ' disabled'}>받기</button>`;
      return `<div class="${cls}"><span style="font-size:18px">${q.icon}</span><div class="daily-q-main"><div>${q.name} · ${cur.toLocaleString()}/${q.target.toLocaleString()}</div><div class="daily-q-track"><div class="daily-q-fill" style="width:${pct}%"></div></div><div class="daily-q-reward">♦️ ${q.rubies} + 🪙 ${formatCompactNum(getDailyRewardGold(S, q.goldMult))}</div></div>${btn}</div>`;
    }).join('');
  }
  const box = $id('dailyBonusCard');
  if (box) {
    const doneCnt = DAILY_QUESTS.filter((_, i) => S.dailyQuests.claimed[i] || isQuestDone(S, i)).length;
    const claimed = S.dailyQuests.bonusClaimed;
    const can = canClaimDailyBonus(S);
    box.className = ['daily-bonus', claimed ? 'is-claimed' : can ? 'is-claimable' : ''].filter(Boolean).join(' ');
    const btn = claimed
      ? '<button type="button" class="b-off" disabled>✔ 완료</button>'
      : `<button type="button" class="${can ? 'b-gold' : 'b-off'}" data-daily-bonus="1"${can ? '' : ' disabled'}>열기</button>`;
    box.innerHTML = `<span style="font-size:20px">🎁</span><div class="daily-q-main"><div>일일 완주 상자 · ${doneCnt}/3</div><div class="daily-q-reward">♦️ ${DAILY_BONUS_BOX.rubies} + 🪙 ${formatCompactNum(getDailyRewardGold(S, DAILY_BONUS_BOX.goldMult))}</div></div>${btn}`;
  }
}

function openDailyModal(): void {
  if (syncDailyReset(S)) save();
  dailyTab = getCheckinState(S).canClaim || countDailyUnclaimed(S) <= 0 ? 'checkin' : 'quest';
  $id('dailyBtn')?.classList.remove('is-pulse');
  renderDailyModal();
  $id('dailyModal')?.classList.remove('hidden');
}

function doClaimCheckin(mult: 1 | 2): void {
  const r = claimCheckin(S, mult);
  if (!r.ok) {
    renderDailyModal();
    return;
  }
  save();
  syncUI();
  sfx.goblinKill();
  showToast(`📅 DAY ${r.day} 출석${mult === 2 ? ' (2배)' : ''}! ♦️ +${formatCompactNum(r.rubies)} · 🪙 +${formatCompactNum(r.gold)}`);
}

type ShopTab = 'cos' | 'special' | 'supply';
let shopTab: ShopTab = 'cos';
let shopRubyAdBusy = false;

function hexCol(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

function openShopModal(tab: ShopTab = 'cos'): void {
  if (syncDailyReset(S)) save();
  shopTab = tab;
  disarmUpgradeReset();
  hideIconPopover();
  $id('dailyModal')?.classList.add('hidden');
  renderShopModal();
  $id('shopModal')?.classList.remove('hidden');
}

function shopItemRow(
  kind: 'cannon' | 'soldier' | 'frame',
  id: string,
  name: string,
  cost: number,
  sub: string,
  swatch: string,
  owned: boolean,
  equipped: boolean,
): string {
  const btn = equipped
    ? '<button type="button" class="b-blue" disabled>장착중</button>'
    : owned
      ? `<button type="button" class="b-wood" data-shop-equip="${kind}:${id}">장착</button>`
      : `<button type="button" class="${S.rubies >= cost ? 'b-red' : 'b-off'}" data-shop-buy="${kind}:${id}">♦️ ${cost}</button>`;
  return `<div class="shop-item${equipped ? ' is-equipped' : ''}"><span class="shop-swatch" style="background:${swatch}"></span><div class="shop-item-main"><div>${name}</div><div class="shop-item-sub">${sub}</div></div>${btn}</div>`;
}

function renderShopModal(): void {
  setText('shopRubies', formatCompactNum(S.rubies));
  const tabs: [string, ShopTab][] = [
    ['btnShopTabCos', 'cos'],
    ['btnShopTabSpecial', 'special'],
    ['btnShopTabSupply', 'supply'],
  ];
  for (const [elId, t] of tabs) {
    const el = $id(elId);
    if (el) el.className = shopTab === t ? 'b-gold' : 'b-off';
  }
  const body = $id('shopBody');
  if (!body) return;
  if (shopTab === 'cos') {
    const resetBtn = (kind: string, isDefault: boolean): string =>
      isDefault ? '' : `<button type="button" class="b-wood" data-shop-equip="${kind}:default">기본 복원</button>`;
    body.innerHTML = `
      <div class="shop-sec-title"><span>🎯 대포 스킨</span>${resetBtn('cannon', S.equippedCannonSkin === 'default')}</div>
      ${CANNON_SKINS.map((d) =>
        shopItemRow('cannon', d.id, d.name, d.cost, '대포 틴트 + 발사 링 색상', d.ring, S.ownedCannonSkins.includes(d.id), S.equippedCannonSkin === d.id),
      ).join('')}
      <div class="shop-sec-title"><span>🛡️ 부대 테마</span>${resetBtn('soldier', S.equippedSoldierTheme === 'default')}</div>
      ${SOLDIER_THEMES.map((d) =>
        shopItemRow('soldier', d.id, d.name, d.cost, '아군 병사 색상 (전투 버프 색 우선)', hexCol(d.tint), S.ownedSoldierThemes.includes(d.id), S.equippedSoldierTheme === d.id),
      ).join('')}
      <div class="shop-sec-title"><span>🏅 랭킹 프레임 · 칭호</span>${resetBtn('frame', S.equippedFrame === 'default')}</div>
      ${PROFILE_FRAMES.map((d) =>
        shopItemRow('frame', d.id, d.name, d.cost, `칭호 「${d.title}」 · 랭킹 본인 행/도감 프로필`, 'transparent', S.ownedFrames.includes(d.id), S.equippedFrame === d.id),
      ).join('')}
    `;
  } else if (shopTab === 'special') {
    const heroCard = (id: 'lancer' | 'bannerman', cost: number, label: string): string => {
      const def = HERO_MAP[id];
      const owned = (S.heroes ?? []).includes(id);
      const btn = owned
        ? '<button type="button" class="b-off" disabled>✅ 보유중 · 강화소에서 장착/강화</button>'
        : `<button type="button" class="${S.rubies >= cost ? 'b-red' : 'b-off'}" data-shop-hero="${id}">♦️ ${cost} 영구 해금</button>`;
      return `
      <div class="shop-item shop-special">
        <div class="shop-special-icon">${def.icon}</div>
        <div style="font-size:14px;font-weight:900">${def.name} · ${label}</div>
        <div class="shop-item-sub">${def.desc}</div>
        <div class="shop-item-sub">일반전 장착 가능 · 골드 강화 Lv.1~10 · 업그레이드 초기화 시에도 해금 유지</div>
        ${btn}
      </div>`;
    };
    body.innerHTML = heroCard('lancer', LANCER_RUBY_COST, '보스·정예 돌파') + heroCard('bannerman', BANNERMAN_RUBY_COST, '물량 복제·기물 시너지');
  } else {
    const used = Math.min(SHOP_FREE_RUBY_DAILY_MAX, S.dailyRubyAdCnt);
    const adLeft = used < SHOP_FREE_RUBY_DAILY_MAX && AD_REWARD_ENABLED;
    const gemFull = S.powerGems >= MAX_POWER_GEMS;
    const canGem = !gemFull && S.rubies >= SHOP_GEM_REFILL_RUBY;
    body.innerHTML = `
      <div class="shop-item"><span style="font-size:20px">📺</span><div class="shop-item-main"><div>무료 루비 보급 (+${SHOP_FREE_RUBY_AMT}♦️ · 오늘 ${used}/${SHOP_FREE_RUBY_DAILY_MAX})</div><div class="shop-item-sub">광고 시청 후 즉시 지급 · 매일 자정 초기화</div></div><button type="button" class="${adLeft && !shopRubyAdBusy ? 'b-gold' : 'b-off'}" data-shop-ruby-ad="1"${adLeft && !shopRubyAdBusy ? '' : ' disabled'}>${adLeft ? '📺 받기' : '소진'}</button></div>
      <div class="shop-item"><span style="font-size:20px">💎</span><div class="shop-item-main"><div>파워젬 즉시 풀충전 (${S.powerGems}/${MAX_POWER_GEMS})</div><div class="shop-item-sub">루비 ${SHOP_GEM_REFILL_RUBY}개로 즉시 ${MAX_POWER_GEMS}/${MAX_POWER_GEMS}</div></div><button type="button" class="${canGem ? 'b-red' : 'b-off'}" data-shop-gem="1"${canGem ? '' : ' disabled'}>${gemFull ? '가득참' : `♦️ ${SHOP_GEM_REFILL_RUBY}`}</button></div>
    `;
  }
}

function handleShopClick(btn: HTMLButtonElement): void {
  if (btn.disabled) return;
  const buy = btn.dataset.shopBuy;
  const equip = btn.dataset.shopEquip;
  if (buy || equip) {
    const [kind, id] = (buy ?? equip ?? '').split(':');
    if (kind === 'cannon') {
      const def = CANNON_SKINS.find((d) => d.id === id);
      const cid = (def ? def.id : 'default') as CannonSkinId;
      if (buy) {
        if (!def || S.ownedCannonSkins.includes(cid)) return;
        if (S.rubies < def.cost) return void showToast('♦️ 루비가 부족합니다!');
        S.rubies -= def.cost;
        S.ownedCannonSkins.push(cid);
      }
      if (!S.ownedCannonSkins.includes(cid)) return;
      S.equippedCannonSkin = cid;
    } else if (kind === 'soldier') {
      const def = SOLDIER_THEMES.find((d) => d.id === id);
      const sid = (def ? def.id : 'default') as SoldierThemeId;
      if (buy) {
        if (!def || S.ownedSoldierThemes.includes(sid)) return;
        if (S.rubies < def.cost) return void showToast('♦️ 루비가 부족합니다!');
        S.rubies -= def.cost;
        S.ownedSoldierThemes.push(sid);
      }
      if (!S.ownedSoldierThemes.includes(sid)) return;
      S.equippedSoldierTheme = sid;
    } else if (kind === 'frame') {
      const def = PROFILE_FRAMES.find((d) => d.id === id);
      const fid = (def ? def.id : 'default') as ProfileFrameId;
      if (buy) {
        if (!def || S.ownedFrames.includes(fid)) return;
        if (S.rubies < def.cost) return void showToast('♦️ 루비가 부족합니다!');
        S.rubies -= def.cost;
        S.ownedFrames.push(fid);
      }
      if (!S.ownedFrames.includes(fid)) return;
      S.equippedFrame = fid;
    } else {
      return;
    }
    save();
    syncUI();
    if (buy) {
      sfx.goblinKill();
      showToast('🎨 치장 구매 & 장착 완료!');
    }
    renderShopModal();
    return;
  }
  const heroId = btn.dataset.shopHero;
  if (heroId === 'lancer' || heroId === 'bannerman') {
    if (!unlockRubyHero(heroId)) showToast('♦️ 루비가 부족합니다!');
    renderShopModal();
    return;
  }
  if (btn.dataset.shopRubyAd) {
    if (shopRubyAdBusy) return;
    if (syncDailyReset(S)) save();
    if (S.dailyRubyAdCnt >= SHOP_FREE_RUBY_DAILY_MAX) return renderShopModal();
    shopRubyAdBusy = true;
    renderShopModal();
    void requestRewardedAd('shop_ruby', isDevAdSim()).then((res) => {
      shopRubyAdBusy = false;
      if (res.rewarded) {
        syncDailyReset(S);
        if (S.dailyRubyAdCnt < SHOP_FREE_RUBY_DAILY_MAX) {
          S.dailyRubyAdCnt++;
          S.rubies += SHOP_FREE_RUBY_AMT;
          save();
          syncUI();
          sfx.goblinKill();
          showToast(`📺 무료 루비 보급 +${SHOP_FREE_RUBY_AMT}♦️ (${S.dailyRubyAdCnt}/${SHOP_FREE_RUBY_DAILY_MAX})`);
        }
      }
      renderShopModal();
    });
    return;
  }
  if (btn.dataset.shopGem) {
    const st = syncPowerGems(S);
    if (st.changed) save();
    if (S.powerGems >= MAX_POWER_GEMS || S.rubies < SHOP_GEM_REFILL_RUBY) return renderShopModal();
    S.rubies -= SHOP_GEM_REFILL_RUBY;
    refillPowerGemsFull(S);
    save();
    syncUI();
    sfx.goblinKill();
    showToast(`💎 파워젬 풀충전! (${MAX_POWER_GEMS}/${MAX_POWER_GEMS}) · ♦️ -${SHOP_GEM_REFILL_RUBY}`);
    renderShopModal();
  }
}

let toastTimer: number | null = null;
function showToast(msg: string): void {
  const el = $id('uiToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.classList.add('hidden');
    toastTimer = null;
  }, 2200);
}

function showPortal(): void {
  hideIconPopover();
  sfx.setBgmDucked(false);
  sfx.setBgmTrack('lobby');
  resetArm = false;
  setText('btnReset', RESET_BTN_LABEL);
  $id('screenMainHome')?.classList.remove('hidden');
  $id('screenHome')?.classList.add('hidden');
  $id('screenUpgrade')?.classList.add('hidden');
  $id('bottomDock')?.classList.add('hidden');
  $id('mainShell')?.classList.add('in-portal');
  setText('homeLatestBadge', `STAGE ${S.unlocked}`);
  syncUI();
  if (bootDone) maybeNotifyDailyOnHome();
}

function showStageSelect(jumpLatest = false): void {
  hideIconPopover();
  sfx.setBgmDucked(false);
  sfx.setBgmTrack('lobby');
  resetArm = false;
  setText('btnReset', RESET_BTN_LABEL);
  if (jumpLatest) {
    S.stage = S.unlocked;
    save();
    battleScene.startDemo(S.stage);
  }
  $id('screenMainHome')?.classList.add('hidden');
  $id('screenUpgrade')?.classList.add('hidden');
  $id('screenHome')?.classList.remove('hidden');
  $id('bottomDock')?.classList.remove('hidden');
  $id('mainShell')?.classList.remove('in-portal');
  const bP = $id('btnTabPortal');
  const bH = $id('btnTabHome');
  const bU = $id('btnTabUpg');
  if (bP) bP.className = 'b-wood';
  if (bH) bH.className = 'b-gold';
  if (bU) bU.className = 'b-off';
  syncUI();
}

function showUpgrade(): void {
  hideIconPopover();
  sfx.setBgmDucked(false);
  sfx.setBgmTrack('lobby');
  resetArm = false;
  setText('btnReset', RESET_BTN_LABEL);
  $id('screenMainHome')?.classList.add('hidden');
  $id('screenHome')?.classList.add('hidden');
  $id('screenUpgrade')?.classList.remove('hidden');
  $id('bottomDock')?.classList.remove('hidden');
  $id('mainShell')?.classList.remove('in-portal');
  const bP = $id('btnTabPortal');
  const bH = $id('btnTabHome');
  const bU = $id('btnTabUpg');
  if (bP) bP.className = 'b-wood';
  if (bH) bH.className = 'b-off';
  if (bU) bU.className = 'b-gold';
  syncUI();
}

type GimmickTipKey =
  | 'moving'
  | 'cursed'
  | 'goblin'
  | 'wind'
  | 'mutator'
  | 'raid'
  | 'heroStage'
  | 'golemStage'
  | 'bomber'
  | 'werewolf';
const HIDE_GIMMICK_KEY = 'cannon_rush_hidden_gimmicks_v1';
let memHiddenGimmicks: GimmickTipKey[] = [];
let pendingGimmickKeys: GimmickTipKey[] = [];

function loadHiddenGimmicks(): Set<GimmickTipKey> {
  try {
    const raw = localStorage.getItem(HIDE_GIMMICK_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        const valid = arr.filter(
          (k): k is GimmickTipKey =>
            k === 'moving' ||
            k === 'cursed' ||
            k === 'goblin' ||
            k === 'wind' ||
            k === 'mutator' ||
            k === 'raid' ||
            k === 'heroStage' ||
            k === 'golemStage' ||
            k === 'bomber' ||
            k === 'werewolf',
        );
        memHiddenGimmicks = valid;
        return new Set(valid);
      }
    }
  } catch {
    // fallback to memory
  }
  return new Set(memHiddenGimmicks);
}

function saveHiddenGimmicks(set: Set<GimmickTipKey>): void {
  memHiddenGimmicks = Array.from(set);
  try {
    localStorage.setItem(HIDE_GIMMICK_KEY, JSON.stringify(memHiddenGimmicks));
  } catch {
    // ignore storage errors
  }
}

interface GimmickTipMeta {
  file: string;
  fallback: string;
  head: string;
  tipTitle: string;
  tipBody: string;
  chips: Array<{ text: string; tone: 'is-buff' | 'is-warn' | 'is-gold' | 'is-mut' }>;
}

function movingTipMeta(n: number): GimmickTipMeta {
  return {
    ...GIMMICK_TIP_META.moving,
    head: `⚠️ -${n} 배너`,
    tipTitle: `⚠️ 이동 -${n} 배너`,
    tipBody: `입구 왕복 장애물 · 통과 아군 병력 -${n} (피해서 사격)`,
    chips: [
      { text: `통과 병력 -${n}`, tone: 'is-warn' },
      { text: '피해서 사격', tone: 'is-gold' },
    ],
  };
}

const GIMMICK_TIP_META: Record<GimmickTipKey, GimmickTipMeta> = {
  moving: {
    file: 'icon-gm-moving.webp',
    fallback: '⚠️',
    head: '⚠️ -1 배너',
    tipTitle: '⚠️ 이동 -1 배너',
    tipBody: '입구 왕복 장애물 · 통과 아군 병력 -1 (피해서 사격)',
    chips: [
      { text: '통과 병력 -1', tone: 'is-warn' },
      { text: '피해서 사격', tone: 'is-gold' },
    ],
  },
  cursed: {
    file: 'icon-gm-cursed.webp',
    fallback: '💀',
    head: '💀 저주 배너',
    tipTitle: '💀 저주 배너',
    tipBody: '공격로 봉쇄 · 정화 시 4.5초 x2 반전 (방치 시 이동)',
    chips: [
      { text: '공격로 봉쇄', tone: 'is-warn' },
      { text: '정화 시 4.5초 x2', tone: 'is-gold' },
      { text: '방치 시 이동', tone: 'is-mut' },
    ],
  },
  goblin: {
    file: 'icon-gm-goblin.webp',
    fallback: '💰',
    head: '💰 황금 고블린',
    tipTitle: '💰 황금 고블린',
    tipBody: '처치 시 영웅 즉시 출격 + 7초 황금 피버',
    chips: [
      { text: '영웅 즉시 출격', tone: 'is-gold' },
      { text: '7초 황금 피버', tone: 'is-buff' },
    ],
  },
  wind: {
    file: 'icon-gm-wind.webp',
    fallback: '🌪️',
    head: '🌪️ 바람 지대',
    tipTitle: '🌪️ 바람 지대',
    tipBody: '파랑(+2·HP+35%(최소+2)·가속) / 빨강(÷2·HP÷2·감속)',
    chips: [
      { text: '파랑 +2·HP+35%(최소+2)·가속', tone: 'is-buff' },
      { text: '빨강 ÷2·약화·감속', tone: 'is-warn' },
    ],
  },
  mutator: {
    file: 'icon-gm-mutator.webp',
    fallback: '🌀',
    head: '🌀 전장 돌연변이',
    tipTitle: '🌀 전장 돌연변이',
    tipBody: 'ST 31+ 전장 특수 룰 적용 · ST 35+ 5배수 쌍보스',
    chips: [
      { text: 'ST 31+ 특수 룰', tone: 'is-mut' },
      { text: 'ST 35+ 쌍보스', tone: 'is-warn' },
    ],
  },
  raid: {
    file: 'icon-mode-raid.webp',
    fallback: '👑',
    head: '👑 거신 토벌전',
    tipTitle: '👑 거신 레이드',
    tipBody: '제한시간 내 거신 격파 · A 3연폭탄·D 영웅성소 · 약점 ×1.5',
    chips: [
      { text: '시간 내 거신 격파', tone: 'is-gold' },
      { text: '강타 후 약점 ×1.5', tone: 'is-buff' },
    ],
  },
  heroStage: {
    file: 'icon-mode-hero.webp',
    fallback: '🔱',
    head: '🔱 영웅단 결전',
    tipTitle: '🔱 영웅단 결전',
    tipBody: '3성소 영웅(최대 8기) 소환 · 적 5보스 러시 격파',
    chips: [
      { text: '3성소 최대 8기', tone: 'is-buff' },
      { text: '적 5보스 러시', tone: 'is-warn' },
    ],
  },
  golemStage: {
    file: 'icon-mode-golem.webp',
    fallback: '🗿',
    head: '🗿 거대 골렘 대관문',
    tipTitle: '🗿 태고의 암석 요새 (25배수 대관문)',
    tipBody: '50초 5공격로 총력전 · 돌무더기 철거 · 땅 구르기 후 3초 균열 ×1.35!',
    chips: [
      { text: '5공격로 거암 봉쇄', tone: 'is-warn' },
      { text: '균열 3초 피해 ×1.35', tone: 'is-gold' },
    ],
  },
  bomber: {
    file: 'icon-gm-moving.webp',
    fallback: '💣',
    head: '💣 영웅 저격 자폭병',
    tipTitle: '💣 영웅 저격 자폭병 (ST 18+)',
    tipBody: '영웅에게 고속 돌진 · 0.35초 점화 중 처치하면 자폭 불발!',
    chips: [
      { text: '영웅 최우선 돌진', tone: 'is-warn' },
      { text: '점화 중 처치 시 불발', tone: 'is-buff' },
    ],
  },
  werewolf: {
    file: 'icon-gm-mutator.webp',
    fallback: '🐺',
    head: '🐺 늑대인간 변신',
    tipTitle: '🐺 늑대인간 (ST 40+ · HP 100+)',
    tipBody: 'HP 100 이상 적군이 야수로 변신 · 이속 +12% · 골드 1.5배',
    chips: [
      { text: 'HP 100+ 야수 변신', tone: 'is-mut' },
      { text: '이속 +12% · 골드 1.5배', tone: 'is-gold' },
    ],
  },
};

let lbTab: 'stage' | 'stars' = 'stage';
let lbReqSeq = 0;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function renderLeaderboard(): Promise<void> {
  const reqId = ++lbReqSeq;
  const prof = getPlayerProfile();
  const stageBtn = $id('btnLbTabStage');
  const starsBtn = $id('btnLbTabStars');
  if (stageBtn) stageBtn.className = lbTab === 'stage' ? 'b-gold' : 'b-off';
  if (starsBtn) starsBtn.className = lbTab === 'stars' ? 'b-gold' : 'b-off';

  const nickInput = $id('lbNickInput') as HTMLInputElement | null;
  if (nickInput && document.activeElement !== nickInput) {
    nickInput.value = prof.name;
  }

  setText('lbStatus', '⏳ 랭킹 불러오는 중...');
  const { entries, myRank, remote } = await fetchLeaderboard(lbTab, 50);
  if (reqId !== lbReqSeq) return;

  setText('lbMyRank', myRank !== null ? `내 순위 #${myRank}` : '내 순위 -');
  setText(
    'lbStatus',
    remote
      ? `🌐 글로벌 실시간 랭킹 · 상위 ${entries.length}명`
      : '📱 로컬 미리보기 (서버 연결 시 글로벌 랭킹 자동 동기화)',
  );

  const listEl = $id('lbList');
  if (!listEl) return;
  if (entries.length === 0) {
    listEl.innerHTML = '<div class="lb-empty">등록된 랭킹 기록이 없습니다.</div>';
    return;
  }

  listEl.innerHTML = entries
    .map((e, idx) => {
      const rank = idx + 1;
      const isMe = e.player_id === prof.id;
      const rankBadge = rank <= 10 ? `👑 ${rank}` : `${rank}`;
      const rankCls =
        rank === 1
          ? 'lb-rank top-1'
          : rank === 2
            ? 'lb-rank top-2'
            : rank === 3
              ? 'lb-rank top-3'
              : rank <= 10
                ? 'lb-rank top-10'
                : 'lb-rank';
      const rowTierCls = rank <= 3 ? ` is-top-${rank}` : rank <= 10 ? ' is-top10' : '';
      const scoreHtml =
        lbTab === 'stage'
          ? `<span class="lb-score-main">ST ${e.max_stage}</span><span class="lb-score-sub"> · ⭐${e.stars}</span>`
          : `<span class="lb-score-main">⭐${e.stars}</span><span class="lb-score-sub"> · ST ${e.max_stage}</span>`;
      const meFrame = isMe ? getProfileFrame(S.equippedFrame) : null;
      const meTag = isMe
        ? ` <span style="color:#fde047;font-size:10px">(나)</span>${meFrame ? `<span class="title-chip">${escapeHtml(meFrame.title)}</span>` : ''}`
        : '';
      return `<div class="lb-row${rowTierCls}${isMe ? ' is-me' : ''}${meFrame ? ` frame-${meFrame.id}` : ''}"><span class="${rankCls}">${rankBadge}</span><span class="lb-name">${escapeHtml(e.nickname || '익명 지휘관')}${meTag}</span><span class="lb-score">${scoreHtml}</span></div>`;
    })
    .join('');
}

function ensureAchieveTiers(): Record<AchieveTrackId, number> {
  if (!S.achieveTiers || typeof S.achieveTiers !== 'object') {
    S.achieveTiers = { stage: 0, star: 0, kills: 0, boss: 0, siege: 0, raid: 0, hero: 0 };
  }
  return S.achieveTiers;
}

function renderAchievements(): void {
  const listEl = $id('achList');
  if (!listEl) return;
  let totalPending = 0;
  const rows = ACHIEVE_TRACKS.map((def, idx) => {
    const st = getAchieveTrackState(S, def);
    totalPending += st.pendingSteps;
    const pct = st.maxed ? 100 : Math.min(100, Math.round((st.cur / Math.max(1, st.target)) * 100));
    const order = st.claimable ? 0 : st.maxed ? 2 : 1;
    return { def, st, pct, order, idx };
  });
  rows.sort((a, b) => a.order - b.order || (a.order === 1 ? b.pct - a.pct : 0) || a.idx - b.idx);

  setText('achSummary', `누적 달성 ${totalClaimedAchieves(S).toLocaleString()}단계`);
  const allBtn = $id('btnClaimAllAch');
  if (allBtn) {
    allBtn.className = totalPending > 0 ? 'b-gold' : 'b-off';
    const badgeStr = totalPending > 99 ? '99+' : String(totalPending);
    allBtn.textContent = totalPending > 0 ? `🪙 모두 수령 (${badgeStr})` : '🪙 모두 수령';
  }

  listEl.innerHTML = rows
    .map(({ def, st, pct }) => {
      const rowCls = st.maxed ? 'ach-row is-claimed' : st.claimable ? 'ach-row is-claimable' : 'ach-row';
      const stackHtml = st.pendingSteps >= 2 ? `<span class="ach-stack">+${st.pendingSteps}단계 대기</span>` : '';
      const btnHtml = st.maxed
        ? '<button type="button" class="b-off ach-btn" disabled>✅ MAX</button>'
        : st.claimable
          ? `<button type="button" class="b-gold ach-btn" data-claim-ach="${escapeHtml(def.id)}">🪙 수령</button>`
          : '<button type="button" class="b-off ach-btn" disabled>진행중</button>';
      return `<div class="${rowCls}"><div class="ach-ico">${def.icon}</div><div class="ach-body"><div class="ach-name">${escapeHtml(def.name)}<span class="ach-tier">Lv.${st.lv}</span></div><div class="ach-desc">${escapeHtml(st.desc)}</div><div class="ach-prog-row"><div class="ach-prog-track"><div class="ach-prog-fill" style="width:${pct}%"></div></div><span class="ach-prog-txt">${formatCompactNum(st.cur)} / ${formatCompactNum(st.target)}</span></div></div><div class="ach-act"><span class="ach-rew">+${formatGold(st.reward)}🪙</span>${stackHtml}${btnHtml}</div></div>`;
    })
    .join('');
}

function claimAchievement(id: string): void {
  if (isDevSandbox()) {
    showToast('🧪 테스트 모드에서는 업적 수령이 비활성화됩니다.');
    return;
  }
  const def = ACHIEVE_TRACKS.find((a) => a.id === id);
  if (!def) return;
  const st = getAchieveTrackState(S, def);
  if (!st.claimable || st.maxed) return;
  const tiers = ensureAchieveTiers();
  tiers[def.id] = Math.min(ACHIEVE_MAX_TIER, st.tier + 1);
  S.gold += st.reward;
  save();
  syncUI();
  renderAchievements();
  sfx.goblinKill();
  showToast(`🏆 [${def.name} Lv.${st.lv}] 수령! +${formatGold(st.reward)}🪙`);
}

function claimAllAchieve(): void {
  if (isDevSandbox()) {
    showToast('🧪 테스트 모드에서는 업적 수령이 비활성화됩니다.');
    return;
  }
  const tiers = ensureAchieveTiers();
  let totalRew = 0;
  let claimedSteps = 0;
  for (const def of ACHIEVE_TRACKS) {
    let tier = Math.max(0, Math.min(ACHIEVE_MAX_TIER, Math.floor(tiers[def.id] || 0)));
    const cur = Math.max(0, Math.floor(def.getCur(S) || 0));
    while (tier < ACHIEVE_MAX_TIER && cur >= def.getTarget(tier)) {
      totalRew += def.getReward(tier);
      tier++;
      claimedSteps++;
    }
    tiers[def.id] = tier;
  }
  if (claimedSteps <= 0) {
    showToast('수령할 업적 보상이 없습니다.');
    return;
  }
  S.gold += totalRew;
  save();
  syncUI();
  renderAchievements();
  sfx.goblinKill();
  showToast(`🏆 업적 ${claimedSteps}단계 일괄 수령! +${formatGold(totalRew)}🪙`);
}

let codexTab: 'boss' | 'synergy' | 'field' | 'stats' = 'boss';

function renderCodex(resetScroll = false): void {
  const tabMap: Array<[typeof codexTab, string]> = [
    ['boss', 'btnCodexBoss'],
    ['synergy', 'btnCodexSynergy'],
    ['field', 'btnCodexField'],
    ['stats', 'btnCodexStats'],
  ];
  for (const [key, btnId] of tabMap) {
    const btn = $id(btnId);
    if (btn) btn.className = codexTab === key ? 'b-gold' : 'b-off';
  }
  const body = $id('codexBody');
  if (!body) return;

  if (codexTab === 'boss') {
    body.innerHTML = CODEX_BOSSES.map((b) => {
      const unlocked = S.unlocked >= b.unlockStage;
      const imgCls = `codex-portrait-img${b.colossusTint ? ' is-colossus' : ''}${unlocked ? '' : ' codex-locked-img'}`;
      const badgeCls = unlocked ? 'codex-badge' : 'codex-badge is-locked';
      const badgeTxt = unlocked ? `✅ ${b.stageLabel}` : `🔒 ${b.stageLabel}`;
      const chipsHtml = b.chips
        .map((c) => `<span class="eff-chip ${c.tone}">${escapeHtml(c.text)}</span>`)
        .join('');
      return `<div class="codex-boss-card${unlocked ? '' : ' is-locked'}">
        <div class="codex-portrait-frame"><img class="${imgCls}" src="${base}assets/units/${b.file}" alt="" /></div>
        <div class="codex-info">
          <div class="codex-head-row">
            <span class="codex-name">${escapeHtml(b.name)}</span>
            <span class="${badgeCls}">${escapeHtml(badgeTxt)}</span>
          </div>
          <div class="gm-chip-row">${chipsHtml}</div>
        </div>
      </div>`;
    }).join('');
  } else if (codexTab === 'synergy') {
    const synOpen = S.unlocked >= 30;
    const synRows = CARD_SYNERGIES.map((syn) => {
      const cA = CARD_MAP[syn.pair[0]];
      const cB = CARD_MAP[syn.pair[1]];
      return `<div class="codex-syn-card">
        <div class="codex-formula">
          <span class="codex-f-pill">${cA.icon} ${escapeHtml(cA.name)}</span>
          <span class="codex-f-op">+</span>
          <span class="codex-f-pill">${cB.icon} ${escapeHtml(cB.name)}</span>
          <span class="codex-f-op">➔</span>
          <span class="codex-f-pill is-res">${syn.icon} ${escapeHtml(syn.name)}</span>
        </div>
        <div class="codex-desc">${escapeHtml(syn.desc)}</div>
      </div>`;
    }).join('');
    const cardRows = TACTICAL_CARDS.map(
      (c) => `<div class="codex-tcard tone-${c.tone}">
        <div class="codex-tcard-head">
          <span class="codex-tcard-name">${c.icon} ${escapeHtml(c.name)}</span>
          <span class="codex-tcard-tag">${escapeHtml(c.tag)}</span>
        </div>
        <div class="codex-desc">${escapeHtml(c.desc)}</div>
      </div>`,
    ).join('');
    body.innerHTML = `
      <div class="codex-sec-head">
        <span class="codex-sec-title">✨ 초월 시너지 레시피</span>
        <span class="codex-sec-pill${synOpen ? ' is-open' : ''}">${synOpen ? '✅ 해금됨 (ST 30+ 4회 드래프트)' : '🔒 STAGE 30 해금 (미리보기)'}</span>
      </div>
      ${synRows}
      <div class="codex-sec-head">
        <span class="codex-sec-title">🃏 전술 카드 목록</span>
        <span class="codex-sec-pill${S.unlocked >= 10 ? ' is-open' : ''}">ST 10+ · ${TACTICAL_CARDS.length}종</span>
      </div>
      <div class="codex-card-grid">${cardRows}</div>
    `;
  } else if (codexTab === 'field') {
    const modeRows = CODEX_MODES.map(
      (m) => `<div class="codex-field-card tone-${m.tone}">
        <div class="codex-ic-frame">${renderIconMedia(m.file, m.fallback)}</div>
        <div class="codex-info">
          <div class="codex-head-row">
            <span class="codex-name">${escapeHtml(m.name)}</span>
            <span class="codex-badge${m.tone === 'emerald' ? '' : ` is-${m.tone}`}">${escapeHtml(m.badge)}</span>
          </div>
          <div class="codex-desc">${escapeHtml(m.desc)}</div>
        </div>
      </div>`,
    ).join('');
    const gmRows = CODEX_GIMMICKS.map((g) => {
      const unlocked = S.unlocked >= g.unlockStage;
      const badgeCls = unlocked ? `codex-badge is-${g.tone}` : 'codex-badge is-locked';
      const badgeTxt = unlocked ? `✅ ${g.badge}` : `🔒 ${g.badge}`;
      return `<div class="codex-field-card tone-${g.tone}">
        <div class="codex-ic-frame">${renderIconMedia(g.file, g.fallback)}</div>
        <div class="codex-info">
          <div class="codex-head-row">
            <span class="codex-name">${escapeHtml(g.name)}</span>
            <span class="${badgeCls}">${escapeHtml(badgeTxt)}</span>
          </div>
          <div class="codex-desc">${escapeHtml(g.desc)}</div>
        </div>
      </div>`;
    }).join('');
    const mutOpen = S.unlocked >= 31;
    const mutRows = MUTATORS.map(
      (m) => `<div class="codex-field-card tone-purple">
        <div class="codex-ic-frame">${renderIconMedia('icon-gm-mutator.webp', m.icon)}</div>
        <div class="codex-info">
          <div class="codex-head-row">
            <span class="codex-name">${m.icon} ${escapeHtml(m.name)}</span>
            <span class="codex-badge ${mutOpen ? 'is-purple' : 'is-locked'}">${mutOpen ? 'ST 31+' : '🔒 ST 31+'}</span>
          </div>
          <div class="codex-desc">${escapeHtml(m.desc)}</div>
        </div>
      </div>`,
    ).join('');
    const twinOpen = S.unlocked >= 35;
    const twinRow = `<div class="codex-field-card tone-danger">
      <div class="codex-ic-frame">${renderIconMedia('icon-swords.webp', '⚔️')}</div>
      <div class="codex-info">
        <div class="codex-head-row">
          <span class="codex-name">⚔️ 쌍보스 강림</span>
          <span class="codex-badge ${twinOpen ? 'is-danger' : 'is-locked'}">${twinOpen ? 'ST 35+ 5배수' : '🔒 ST 35+ 5배수'}</span>
        </div>
        <div class="codex-desc">최종 보스 2종 4.5초 시차 동시 협공 · 완전 토벌 시 대량 골드 보너스</div>
      </div>
    </div>`;
    body.innerHTML = `
      <div class="codex-sec-head">
        <span class="codex-sec-title">⚔️ 특수 전장 모드</span>
        <span class="codex-sec-pill is-open">${CODEX_MODES.length}종</span>
      </div>
      ${modeRows}
      <div class="codex-sec-head">
        <span class="codex-sec-title">⚡ 전장 기믹</span>
        <span class="codex-sec-pill">4종</span>
      </div>
      ${gmRows}
      <div class="codex-sec-head">
        <span class="codex-sec-title">🌀 전장 돌연변이</span>
        <span class="codex-sec-pill${mutOpen ? ' is-open' : ''}">ST 31+ · ${MUTATORS.length}종</span>
      </div>
      ${mutRows}
      ${twinRow}
    `;
  } else {
    const prof = getPlayerProfile();
    const threeStarCount = Object.values(S.stars ?? {}).filter((v) => v >= 3).length;
    const cannonOwned = S.cannons?.length ?? 1;
    const heroOwned = S.heroes?.length ?? 1;
    const skillOwned = S.skills?.length ?? 0;
    const eqFrame = getProfileFrame(S.equippedFrame);
    body.innerHTML = `
      <div class="codex-profile-card${eqFrame ? ` frame-${eqFrame.id}` : ''}">
        <div class="codex-prof-name">👑 ${escapeHtml(prof.name)}${eqFrame ? `<span class="title-chip">${eqFrame.name.split(' ')[0]} ${escapeHtml(eqFrame.title)}</span>` : ''}</div>
        <div class="codex-prof-meta">
          <span>⚔️ STAGE ${S.unlocked}</span>
          <span>⭐ ${totalStars(S).toLocaleString()}</span>
          <span>🏆 ${totalClaimedAchieves(S).toLocaleString()}단계</span>
        </div>
      </div>
      <div class="codex-sec-head">
        <span class="codex-sec-title">📊 누적 전투 통계</span>
      </div>
      <div class="codex-stat-grid">
        <div class="codex-stat-cell"><span class="codex-stat-lbl">💀 누적 처치</span><span class="codex-stat-val">${formatCompactNum(S.stats?.totalKills ?? 0)}명</span></div>
        <div class="codex-stat-cell"><span class="codex-stat-lbl">👹 보스 토벌</span><span class="codex-stat-val">${formatCompactNum(S.stats?.bossKills ?? 0)}기</span></div>
        <div class="codex-stat-cell"><span class="codex-stat-lbl">🏰 공성전 승리</span><span class="codex-stat-val">${(S.stats?.siegeClears ?? 0).toLocaleString()}회</span></div>
        <div class="codex-stat-cell"><span class="codex-stat-lbl">👑 거신·골렘 토벌</span><span class="codex-stat-val">${(S.stats?.raidClears ?? 0).toLocaleString()}회</span></div>
        <div class="codex-stat-cell"><span class="codex-stat-lbl">🔱 영웅단 결전</span><span class="codex-stat-val">${(S.stats?.heroClears ?? 0).toLocaleString()}회</span></div>
        <div class="codex-stat-cell"><span class="codex-stat-lbl">⭐ 3성 완벽 방어</span><span class="codex-stat-val">${threeStarCount.toLocaleString()}개</span></div>
      </div>
      <div class="codex-sec-head">
        <span class="codex-sec-title">🛡️ 왕실 병기 수집률</span>
      </div>
      <div class="codex-coll-grid">
        <div class="codex-coll-cell">
          <span class="codex-coll-lbl">🎯 대포</span>
          <span class="codex-coll-cnt">${cannonOwned} / 3</span>
          <div class="codex-coll-bar"><div class="codex-coll-fill" style="width:${Math.min(100, Math.round((cannonOwned / 3) * 100))}%"></div></div>
        </div>
        <div class="codex-coll-cell">
          <span class="codex-coll-lbl">🦸 영웅</span>
          <span class="codex-coll-cnt">${heroOwned} / 4</span>
          <div class="codex-coll-bar"><div class="codex-coll-fill" style="width:${Math.min(100, Math.round((heroOwned / 4) * 100))}%"></div></div>
        </div>
        <div class="codex-coll-cell">
          <span class="codex-coll-lbl">✨ 스킬</span>
          <span class="codex-coll-cnt">${skillOwned} / 4</span>
          <div class="codex-coll-bar"><div class="codex-coll-fill" style="width:${Math.min(100, Math.round((skillOwned / 4) * 100))}%"></div></div>
        </div>
      </div>
      <div class="grid2" style="margin-top:2px">
        <button type="button" data-act="copyRecord" class="b-blue" style="padding:8px 6px;font-size:11.5px">🏅 전적 복사</button>
        <button type="button" data-act="resetGimmickTips" class="b-wood" style="padding:8px 6px;font-size:11.5px">💡 기믹 안내 다시 보기</button>
      </div>
    `;
  }

  if (resetScroll) body.scrollTop = 0;
}

function launchBattleNow(): void {
  const gateSt = syncPowerGems(S);
  if (gateSt.changed) save();
  if (!globalInfiniteGems && gateSt.gems <= 0) {
    $id('gimmickModal')?.classList.add('hidden');
    $id('resultModal')?.classList.add('hidden');
    $id('pauseModal')?.classList.add('hidden');
    $id('mainShell')?.classList.remove('hidden');
    $id('game-root')?.classList.add('locked');
    syncUI();
    actions.openGemModal();
    showToast('💎 파워젬이 부족합니다! (5분마다 +1 자동 충전)');
    return;
  }
  clearTimers();
  hideBanner();
  hideIconPopover();
  resetArm = false;
  lastWin = false;
  setText('btnReset', RESET_BTN_LABEL);
  setText('btnPause', '⏸️');
  const spdBtn = $id('btnSpeed');
  if (spdBtn) {
    const spd = battleScene.getSpeed();
    spdBtn.textContent = spd > 1.2 ? '1.5x' : '1x';
    spdBtn.className = spd > 1.2 ? 'b-gold' : 'b-wood';
  }
  $id('game-root')?.classList.remove('locked');
  $id('mainShell')?.classList.add('hidden');
  $id('gimmickModal')?.classList.add('hidden');
  $id('leaderboardModal')?.classList.add('hidden');
  $id('achieveModal')?.classList.add('hidden');
  $id('codexModal')?.classList.add('hidden');
  $id('gemModal')?.classList.add('hidden');
  $id('resultModal')?.classList.add('hidden');
  $id('pauseModal')?.classList.add('hidden');
  $id('briefModal')?.classList.add('hidden');
  $id('cardModal')?.classList.add('hidden');
  $id('shareModal')?.classList.add('hidden');
  resetHudCards();
  $id('hudBar')?.classList.remove('hidden');
  syncSkillDock(
    S.equippedSkills.map((id) => ({
      id,
      cd: 0,
      maxCd: SKILL_MAP[id].cd,
      active: 0,
      evolved: Boolean(S.skillEvo?.[id]),
    })),
  );
  void submitScore(S.unlocked, totalStars(S), 0);
  battleScene.startBattle(S.stage);
  syncUI();

  if (!S.tutDone) {
    tutActive = true;
    $id('tutOverlay')?.classList.remove('hidden');
    tutTimer = window.setTimeout(dismissTutorial, 6000);
  } else {
    tutActive = false;
    $id('tutOverlay')?.classList.add('hidden');
  }
}

let adRefillBusy = false;

const actions: Record<string, () => void> = {
  adRevive: () => {
    if (reviveAdBusy || reviveTimer === null) return;
    reviveAdBusy = true;
    stopReviveTimer();
    void requestRewardedAd('battle_revive', isDevAdSim()).then((res) => {
      reviveAdBusy = false;
      if ($id('reviveModal')?.classList.contains('hidden')) return;
      if (res.rewarded) {
        $id('reviveModal')?.classList.add('hidden');
        battleScene.applyRevive();
      } else {
        startReviveTimer();
      }
    });
  },
  declineRevive: () => {
    if (reviveAdBusy) return;
    stopReviveTimer();
    $id('reviveModal')?.classList.add('hidden');
    battleScene.declineRevive();
  },
  adDoubleGold: () => {
    if (adDoubleGoldBusy || lastWinDoubled || !lastWin || lastWinGoldTotal <= 0) return;
    if (syncDailyReset(S)) save();
    if (S.dailyDoubleGoldCnt >= DAILY_DOUBLE_GOLD_MAX) {
      syncDoubleGoldBtn();
      return;
    }
    adDoubleGoldBusy = true;
    const amount = lastWinGoldTotal;
    void requestRewardedAd('double_gold', isDevAdSim()).then((res) => {
      adDoubleGoldBusy = false;
      if (!res.rewarded || lastWinDoubled) return;
      S.gold += amount;
      S.dailyDoubleGoldCnt++;
      lastWinDoubled = true;
      save();
      syncUI();
      setText('rcTotal', `+${formatGold(amount * 2)} 🪙`);
      syncDoubleGoldBtn();
      sfx.goblinKill();
    });
  },
  tabPortal: () => showPortal(),
  openStageSelect: () => showStageSelect(true),
  openUpgradeFromHome: () => showUpgrade(),
  tabHome: () => {
    const fromOther = Boolean($id('screenHome')?.classList.contains('hidden'));
    showStageSelect(fromOther);
  },
  tabUpg: () => showUpgrade(),
  openAchieve: () => {
    disarmUpgradeReset();
    renderAchievements();
    $id('achieveModal')?.classList.remove('hidden');
  },
  closeAchieve: () => {
    $id('achieveModal')?.classList.add('hidden');
  },
  openDaily: () => {
    disarmUpgradeReset();
    hideIconPopover();
    openDailyModal();
  },
  closeDaily: () => {
    $id('dailyModal')?.classList.add('hidden');
  },
  dailyTabCheckin: () => {
    dailyTab = 'checkin';
    renderDailyModal();
  },
  dailyTabQuest: () => {
    dailyTab = 'quest';
    renderDailyModal();
  },
  claimCheckin1x: () => {
    if (dailyCheckinBusy) return;
    doClaimCheckin(1);
  },
  claimCheckin2x: () => {
    if (dailyCheckinBusy || !getCheckinState(S).canClaim) return;
    dailyCheckinBusy = true;
    renderDailyModal();
    void requestRewardedAd('daily_checkin_2x', isDevAdSim()).then((res) => {
      dailyCheckinBusy = false;
      if (res.rewarded) doClaimCheckin(2);
      else renderDailyModal();
    });
  },
  openShop: () => openShopModal('cos'),
  closeShop: () => {
    $id('shopModal')?.classList.add('hidden');
  },
  shopTabCos: () => {
    shopTab = 'cos';
    renderShopModal();
  },
  shopTabSpecial: () => {
    shopTab = 'special';
    renderShopModal();
  },
  shopTabSupply: () => {
    shopTab = 'supply';
    renderShopModal();
  },
  claimAllAchieve: () => claimAllAchieve(),
  openCodex: () => {
    disarmUpgradeReset();
    hideIconPopover();
    renderCodex(true);
    $id('codexModal')?.classList.remove('hidden');
  },
  closeCodex: () => {
    $id('codexModal')?.classList.add('hidden');
  },
  openGemModal: () => {
    disarmUpgradeReset();
    hideIconPopover();
    const st = syncPowerGems(S);
    if (st.changed) save();
    renderGemModal(st);
    $id('gemModal')?.classList.remove('hidden');
  },
  closeGemModal: () => {
    $id('gemModal')?.classList.add('hidden');
  },
  adRefillGems: () => {
    if (adRefillBusy) return;
    const st = syncPowerGems(S);
    if (st.changed) save();
    if (st.gems >= MAX_POWER_GEMS) {
      renderGemModal(st);
      return;
    }
    adRefillBusy = true;
    void requestRewardedAd('gem_refill', isDevAdSim())
      .then((res) => {
        if (res.rewarded) {
          refillPowerGemsFull(S);
          save();
          syncUI();
          sfx.goblinKill();
          showToast('💎 파워젬이 가득 충전되었습니다! (3/3)');
        } else if (res.reason === 'disabled') {
          showToast('📺 광고 충전 기능은 곧 오픈됩니다! (5분마다 1개 자동 충전)');
        }
      })
      .finally(() => {
        adRefillBusy = false;
      });
  },
  devToggleGlobalInfGems: () => {
    if (globalInfGemBusy) return;
    let pin = sessionStorage.getItem(DEV_ADMIN_PIN_KEY) ?? '';
    if (!pin) {
      pin = window.prompt('전체 이용자 파워젬 무한 모드를 변경하려면 관리자 비밀번호를 입력하세요:') ?? '';
      if (!pin) return;
    }
    const targetEnabled = !globalInfiniteGems;
    globalInfGemBusy = true;
    syncDevUI();
    void setRemoteInfiniteGems(targetEnabled, pin)
      .then((res) => {
        if (res.ok) {
          sessionStorage.setItem(DEV_ADMIN_PIN_KEY, pin);
          globalInfiniteGems = targetEnabled;
          lastGlobalInfGemFetchAt = Date.now();
          syncGemUI();
          syncDevUI();
          showToast(targetEnabled ? '🌐 전체 이용자 파워젬 무한 모드 ON!' : '🌐 전체 이용자 파워젬 무한 모드 OFF!');
        } else if (res.reason === 'auth') {
          sessionStorage.removeItem(DEV_ADMIN_PIN_KEY);
          showToast('❌ 관리자 비밀번호가 올바르지 않습니다.');
        } else if (res.reason === 'missing_rpc') {
          showToast('⚠️ Supabase에 set_global_infinite_gems RPC를 먼저 등록해 주세요.');
        } else {
          showToast('⚠️ 서버 연결 실패 (잠시 후 다시 시도해 주세요)');
        }
      })
      .finally(() => {
        globalInfGemBusy = false;
        syncDevUI();
      });
  },
  devGemFull: () => {
    enterDevSandbox(S);
    refillPowerGemsFull(S);
    S.gemPending = false;
    S.gemPendingAt = 0;
    save();
    syncUI();
    syncDevUI();
    showToast('💎 파워젬 풀충전 (3/3)');
  },
  devGemZero: () => {
    enterDevSandbox(S);
    S.powerGems = 0;
    S.gemUpdatedAt = Date.now();
    S.gemPending = false;
    S.gemPendingAt = 0;
    save();
    syncUI();
    syncDevUI();
    showToast('💎 파워젬 0으로 설정 (5분 타이머 시작)');
  },
  codexTabBoss: () => {
    codexTab = 'boss';
    renderCodex(true);
  },
  codexTabSynergy: () => {
    codexTab = 'synergy';
    renderCodex(true);
  },
  codexTabField: () => {
    codexTab = 'field';
    renderCodex(true);
  },
  codexTabStats: () => {
    codexTab = 'stats';
    renderCodex(true);
  },
  resetGimmickTips: () => {
    memHiddenGimmicks = [];
    try {
      localStorage.removeItem(HIDE_GIMMICK_KEY);
    } catch {
      // ignore storage errors
    }
    showToast('💡 기믹 안내 팝업이 초기화되어 다시 표시됩니다!');
  },
  openLeaderboard: () => {
    resetArm = false;
    setText('btnReset', RESET_BTN_LABEL);
    $id('leaderboardModal')?.classList.remove('hidden');
    void submitScore(S.unlocked, totalStars(S), 0).then(() => renderLeaderboard());
  },
  closeLeaderboard: () => {
    $id('leaderboardModal')?.classList.add('hidden');
  },
  lbTabStage: () => {
    lbTab = 'stage';
    void renderLeaderboard();
  },
  lbTabStars: () => {
    lbTab = 'stars';
    void renderLeaderboard();
  },
  lbRefresh: () => {
    void renderLeaderboard();
  },
  lbSaveNick: () => {
    const nickInput = $id('lbNickInput') as HTMLInputElement | null;
    const raw = nickInput?.value ?? '';
    if (!raw.trim()) {
      showToast('⚠️ 1~12자의 지휘관 이름을 입력해주세요.');
      return;
    }
    const updated = setPlayerNickname(raw);
    if (nickInput) nickInput.value = updated.name;
    showToast('✅ 지휘관 이름이 변경되었습니다!');
    void submitScore(S.unlocked, totalStars(S), 0).then(() => renderLeaderboard());
  },
  gimmickStart: () => {
    const st = syncPowerGems(S);
    if (st.changed) save();
    if (!globalInfiniteGems && st.gems <= 0) {
      pendingGimmickKeys = [];
      hideIconPopover();
      $id('gimmickModal')?.classList.add('hidden');
      $id('mainShell')?.classList.remove('hidden');
      $id('game-root')?.classList.add('locked');
      syncUI();
      actions.openGemModal();
      return;
    }
    if (pendingGimmickKeys.length > 0) {
      const hidden = loadHiddenGimmicks();
      for (const k of pendingGimmickKeys) hidden.add(k);
      saveHiddenGimmicks(hidden);
    }
    pendingGimmickKeys = [];
    hideIconPopover();
    $id('gimmickModal')?.classList.add('hidden');
    launchBattleNow();
  },
  upgTabStat: () => {
    upgSubTab = 'stat';
    disarmUpgradeReset();
    syncUI();
  },
  upgTabCannon: () => {
    upgSubTab = 'cannon';
    disarmUpgradeReset();
    syncUI();
  },
  upgTabHero: () => {
    upgSubTab = 'hero';
    disarmUpgradeReset();
    syncUI();
  },
  upgTabSkill: () => {
    upgSubTab = 'skill';
    disarmUpgradeReset();
    syncUI();
  },
  cannon_royal: () => handleCannonAction('royal'),
  cannon_frost: () => handleCannonAction('frost'),
  cannon_siege: () => handleCannonAction('siege'),
  upgCannon_royal: () => upgradeCannon('royal'),
  upgCannon_frost: () => upgradeCannon('frost'),
  upgCannon_siege: () => upgradeCannon('siege'),
  hero_paladin: () => handleHeroAction('paladin'),
  hero_archmage: () => handleHeroAction('archmage'),
  hero_bannerman: () => handleHeroAction('bannerman'),
  hero_lancer: () => handleHeroAction('lancer'),
  upgHero_paladin: () => upgradeHero('paladin'),
  upgHero_archmage: () => upgradeHero('archmage'),
  upgHero_bannerman: () => upgradeHero('bannerman'),
  upgHero_lancer: () => upgradeHero('lancer'),
  skill_freeze: () => handleSkillAction('freeze'),
  skill_poison: () => handleSkillAction('poison'),
  masteryMult1: () => {
    masteryBuyMult = 1;
    syncUI();
  },
  masteryMult5: () => {
    masteryBuyMult = 5;
    syncUI();
  },
  masteryMult10: () => {
    masteryBuyMult = 10;
    syncUI();
  },
  upgMastery_atk: () => buyMastery('atk'),
  upgMastery_hp: () => buyMastery('hp'),
  upgMastery_gold: () => buyMastery('gold'),
  skill_snipe: () => handleSkillAction('snipe'),
  skill_meteor: () => handleSkillAction('meteor'),
  upgSkill_freeze: () => upgradeSkill('freeze'),
  upgSkill_poison: () => upgradeSkill('poison'),
  upgSkill_snipe: () => upgradeSkill('snipe'),
  upgSkill_meteor: () => upgradeSkill('meteor'),
  castSkill0: () => {
    battleScene.castSkill(0);
  },
  castSkill1: () => {
    battleScene.castSkill(1);
  },
  pickCard0: () => pickCardSlot(0),
  pickCard1: () => pickCardSlot(1),
  pickCard2: () => pickCardSlot(2),
  confirmBriefing: () => {
    hideIconPopover();
    $id('briefModal')?.classList.add('hidden');
    battleScene.confirmBriefing();
    if ($id('cardModal')?.classList.contains('hidden')) {
      $id('game-root')?.classList.remove('locked');
    }
  },
  diffStd: () => {
    S.mode = 'std';
    S.hard = false;
    save();
    battleScene.startDemo(S.stage);
    syncUI();
  },
  diffHard: () => {
    S.mode = 'hard';
    S.hard = true;
    save();
    battleScene.startDemo(S.stage);
    syncUI();
  },
  toggleMute: () => {
    S.muted = !S.muted;
    sfx.setMuted(S.muted);
    if (!S.muted) {
      sfx.unlock();
      sfx.uiClick();
    }
    save();
    syncUI();
  },
  togglePause: () => {
    const next = !battleScene.isPaused();
    battleScene.setPaused(next);
    setText('btnPause', next ? '▶️' : '⏸️');
    if (next) {
      const note = $id('pauseGemNote');
      if (note) {
        if (globalInfiniteGems) {
          note.textContent = '♾️ 이벤트 · 파워젬 무한 적용중 (무소모)';
          note.className = 'pause-gem-note is-safe';
        } else if (battleScene.getBattleTimeSec() > GEM_PENDING_SEC) {
          note.textContent = '⚠️ 3초 이후 후퇴/재시작 시 파워젬 1개 소모';
          note.className = 'pause-gem-note is-warn';
        } else {
          note.textContent = '✅ 3초 이내 후퇴/재시작은 파워젬 무소모';
          note.className = 'pause-gem-note is-safe';
        }
      }
    }
    $id('pauseModal')?.classList.toggle('hidden', !next);
  },
  pauseResume: () => {
    battleScene.setPaused(false);
    setText('btnPause', '⏸️');
    $id('pauseModal')?.classList.add('hidden');
  },
  pauseRestart: () => {
    const elapsedBattle = battleScene.getBattleTimeSec();
    S.gemPending = false;
    S.gemPendingAt = 0;
    if (!globalInfiniteGems && elapsedBattle > GEM_PENDING_SEC) {
      consumePowerGem(S);
      save();
    }
    const afterSt = syncPowerGems(S);
    if (afterSt.changed) save();
    $id('pauseModal')?.classList.add('hidden');
    if (!globalInfiniteGems && afterSt.gems <= 0) {
      clearTimers();
      hideBanner();
      sfx.setBgmDucked(false);
      sfx.setBgmTrack('lobby');
      tutActive = false;
      $id('tutOverlay')?.classList.add('hidden');
      $id('skillDock')?.classList.add('hidden');
      resetHudCards();
      resetArm = false;
      setText('btnReset', RESET_BTN_LABEL);
      setText('btnPause', '⏸️');
      $id('game-root')?.classList.add('locked');
      $id('hudBar')?.classList.add('hidden');
      $id('gimmickModal')?.classList.add('hidden');
      $id('leaderboardModal')?.classList.add('hidden');
      $id('achieveModal')?.classList.add('hidden');
      $id('codexModal')?.classList.add('hidden');
      $id('briefModal')?.classList.add('hidden');
      $id('cardModal')?.classList.add('hidden');
      $id('resultModal')?.classList.add('hidden');
      $id('shareModal')?.classList.add('hidden');
      $id('mainShell')?.classList.remove('hidden');
      battleScene.startDemo(S.stage);
      syncUI();
      showStageSelect(false);
      actions.openGemModal();
      showToast('💎 파워젬을 모두 소모했습니다!');
      return;
    }
    launchBattleNow();
  },
  toggleSpeed: () => {
    const next = battleScene.getSpeed() > 1.2 ? 1 : 1.5;
    battleScene.setSpeed(next);
    const btn = $id('btnSpeed');
    if (btn) {
      btn.textContent = next > 1.2 ? '1.5x' : '1x';
      btn.className = next > 1.2 ? 'b-gold' : 'b-wood';
    }
  },
  prevStage: () => {
    if (S.stage > 1) {
      S.stage--;
      save();
      battleScene.startDemo(S.stage);
      syncUI();
    }
  },
  nextStage: () => {
    if (S.stage < S.unlocked) {
      S.stage++;
      save();
      battleScene.startDemo(S.stage);
      syncUI();
    }
  },
  upgMarch: () => buyKey('march'),
  upgMulti: () => buyKey('multi'),
  upgRope: () => buyKey('rope'),
  upgGold: () => buyKey('gold'),
  upgSoldierHp: () => buySoldierHp(),
  upgChargeCrit: () => buyChargeCrit(),
  upgEliteGuard: () => buyEliteGuard(),
  resetSave: () => {
    const refund = calcUpgradeRefund(S);
    if (refund <= 0) {
      disarmUpgradeReset();
      showToast('초기화할 강화 내역이 없습니다.');
      return;
    }
    if (!resetArm) {
      resetArm = true;
      setText('btnReset', `한번 더 (+${formatGold(refund)}🪙 환급)`);
      return;
    }
    const refunded = resetUpgradesWithRefund(S);
    disarmUpgradeReset();
    save();
    battleScene.startDemo(S.stage);
    syncUI();
    showToast(`🔄 강화 초기화 완료! +${formatGold(refunded)}🪙 전액 환급!`);
  },
  applyUpdateNow: () => {
    if (!pendingUpdateVer || updateReloading) return;
    updateReloading = true;
    save();
    applyAppUpdate(pendingUpdateVer, true);
  },
  startGame: () => {
    if (pendingUpdateVer && !S.gemPending && !isAutoReloadBlocked(pendingUpdateVer)) {
      triggerSafeAutoReload(pendingUpdateVer);
      return;
    }
    const gemSt = syncPowerGems(S);
    if (gemSt.changed) save();
    if (!globalInfiniteGems && gemSt.gems <= 0) {
      actions.openGemModal();
      return;
    }
    const gm = getStageGimmicks(S.stage);
    const activeKeys: GimmickTipKey[] = [];
    if (isGolemStage(S.stage)) activeKeys.push('golemStage');
    if (isHeroStage(S.stage)) activeKeys.push('heroStage');
    if (isRaidStage(S.stage)) activeKeys.push('raid');
    if (gm.cursedBanner) activeKeys.push('cursed');
    else if (gm.movingBanner) activeKeys.push('moving');
    if (gm.goldGoblin) activeKeys.push('goblin');
    if (gm.windZone) activeKeys.push('wind');
    if (getStageMutators(S.stage).length > 0) activeKeys.push('mutator');
    if (S.stage >= 18 && !isRaidStage(S.stage) && !isGolemStage(S.stage)) activeKeys.push('bomber');
    if (S.stage >= 40) activeKeys.push('werewolf');

    const hiddenSet = loadHiddenGimmicks();
    const pending = activeKeys.filter((k) => !hiddenSet.has(k));
    if (pending.length === 0) {
      pendingGimmickKeys = [];
      launchBattleNow();
      return;
    }

    const newMilestone =
      S.stage === 6 ||
      S.stage === 7 ||
      S.stage === 8 ||
      S.stage === 11 ||
      S.stage === 16 ||
      S.stage === 18 ||
      S.stage === 21 ||
      S.stage === 25 ||
      S.stage === 31 ||
      S.stage === 35 ||
      S.stage === 40;
    const newKey: GimmickTipKey | null = newMilestone
      ? S.stage === 6
        ? 'moving'
        : S.stage === 7
          ? 'raid'
          : S.stage === 8
            ? 'heroStage'
            : S.stage === 11
              ? 'cursed'
              : S.stage === 16
                ? 'goblin'
                : S.stage === 18
                  ? 'bomber'
                  : S.stage === 21
                    ? 'wind'
                    : S.stage === 25
                      ? 'golemStage'
                      : S.stage === 40
                        ? 'werewolf'
                        : 'mutator'
      : null;
    if (newKey) {
      pending.sort((a, b) => (a === newKey ? -1 : b === newKey ? 1 : 0));
    }
    pendingGimmickKeys = pending;
    hideIconPopover();

    setText('gmModalTitle', `STAGE ${S.stage} · 전장 기믹 안내`);
    $id('gmModalNew')?.classList.toggle('hidden', !newMilestone);
    const listEl = $id('gmModalList');
    if (listEl) {
      listEl.innerHTML = pending
        .map((k) => {
          const meta = k === 'moving' ? movingTipMeta(getSpec(S.stage, S.hard, S.upg.gold).minusBannerDmg) : GIMMICK_TIP_META[k];
          const cls = k === newKey ? 'gm-tip-card is-new' : 'gm-tip-card';
          const chipsHtml = meta.chips
            .map((c) => `<span class="eff-chip ${c.tone}">${escapeHtml(c.text)}</span>`)
            .join('');
          return `<div class="${cls}"><div class="gm-ic-frame" data-tip-title="${escapeHtml(meta.tipTitle)}" data-tip-body="${escapeHtml(meta.tipBody)}">${renderIconMedia(meta.file, meta.fallback)}</div><div class="gm-tip-body"><div class="gm-tip-head">${meta.head}</div><div class="gm-chip-row">${chipsHtml}</div></div></div>`;
        })
        .join('');
    }
    $id('mainShell')?.classList.add('hidden');
    $id('resultModal')?.classList.add('hidden');
    $id('briefModal')?.classList.add('hidden');
    $id('pauseModal')?.classList.add('hidden');
    $id('cardModal')?.classList.add('hidden');
    $id('shareModal')?.classList.add('hidden');
    $id('leaderboardModal')?.classList.add('hidden');
    $id('game-root')?.classList.add('locked');
    $id('gimmickModal')?.classList.remove('hidden');
  },
  retreat: () => {
    const elapsedBattle = battleScene.getBattleTimeSec();
    S.gemPending = false;
    S.gemPendingAt = 0;
    if (!globalInfiniteGems && elapsedBattle > GEM_PENDING_SEC) {
      consumePowerGem(S);
      showToast('💎 중도 후퇴로 파워젬 1개가 소모되었습니다.');
    }
    clearTimers();
    hideBanner();
    sfx.setBgmDucked(false);
    sfx.setBgmTrack('lobby');
    tutActive = false;
    $id('tutOverlay')?.classList.add('hidden');
    $id('skillDock')?.classList.add('hidden');
    resetHudCards();
    resetArm = false;
    setText('btnReset', RESET_BTN_LABEL);
    setText('btnPause', '⏸️');
    $id('game-root')?.classList.add('locked');
    save();
    $id('hudBar')?.classList.add('hidden');
    $id('gimmickModal')?.classList.add('hidden');
    $id('leaderboardModal')?.classList.add('hidden');
    $id('achieveModal')?.classList.add('hidden');
    $id('codexModal')?.classList.add('hidden');
    $id('gemModal')?.classList.add('hidden');
    $id('pauseModal')?.classList.add('hidden');
    $id('briefModal')?.classList.add('hidden');
    $id('cardModal')?.classList.add('hidden');
    $id('resultModal')?.classList.add('hidden');
    $id('shareModal')?.classList.add('hidden');
    $id('mainShell')?.classList.remove('hidden');
    battleScene.startDemo(S.stage);
    syncUI();
    showStageSelect(false);
    if (pendingUpdateVer && canAutoReloadSafely()) {
      if (triggerSafeAutoReload(pendingUpdateVer)) return;
    } else {
      void versionWatcher.checkNow();
    }
  },
  modalPrimary: () => {
    const st = syncPowerGems(S);
    if (st.changed) save();
    if (!globalInfiniteGems && st.gems <= 0) {
      actions.openGemModal();
      return;
    }
    const won = lastWin;
    lastWin = false;
    if (won) S.stage = Math.min(S.unlocked, S.stage + 1);
    save();
    actions.startGame();
  },
  modalUpgrade: () => {
    lastWin = false;
    $id('resultModal')?.classList.add('hidden');
    $id('shareModal')?.classList.add('hidden');
    $id('mainShell')?.classList.remove('hidden');
    $id('game-root')?.classList.add('locked');
    battleScene.startDemo(S.stage);
    showUpgrade();
    if (pendingUpdateVer && canAutoReloadSafely()) {
      if (triggerSafeAutoReload(pendingUpdateVer)) return;
    } else {
      void versionWatcher.checkNow();
    }
  },
  modalHome: () => {
    lastWin = false;
    $id('resultModal')?.classList.add('hidden');
    $id('shareModal')?.classList.add('hidden');
    $id('mainShell')?.classList.remove('hidden');
    $id('game-root')?.classList.add('locked');
    battleScene.startDemo(S.stage);
    showPortal();
    if (pendingUpdateVer && canAutoReloadSafely()) {
      if (triggerSafeAutoReload(pendingUpdateVer)) return;
    } else {
      void versionWatcher.checkNow();
    }
  },
  openShare: () => {
    resetArm = false;
    setText('btnReset', RESET_BTN_LABEL);
    $id('shareMsg')?.classList.add('hidden');
    setText(
      'envBadge',
      typeof navigator.share === 'function'
        ? '✅ 모바일 링크 바로 공유를 지원하는 브라우저입니다'
        : 'ℹ️ 링크 복사 버튼으로 카카오톡·메신저에 공유하세요',
    );
    $id('shareModal')?.classList.remove('hidden');
  },
  closeShare: () => {
    $id('shareModal')?.classList.add('hidden');
  },
  shareUrl: () => {
    const url = window.location.href;
    if (typeof navigator.share === 'function') {
      navigator
        .share({
          title: '캐논 러시',
          text: '왕실 군단 배틀 같이 플레이해봐!',
          url,
        })
        .catch(() => {});
      return;
    }
    copyStr(url);
    shareToast('🔗 게임 주소(URL)가 클립보드에 복사되었습니다!');
  },
  copyUrl: () => {
    copyStr(window.location.href);
    shareToast('🔗 게임 주소(URL)가 클립보드에 복사되었습니다!');
  },
  copyRecord: () => {
    copyStr(
      `🏰 [캐논 러시]\n해금: STAGE ${S.unlocked} · 누적 별점 ⭐${totalStars(S)}\n업그레이드: 행군 Lv.${S.upg.march} / 추가발사 Lv.${S.upg.multi}\n접속 주소: ${window.location.href}`,
    );
    shareToast('🏅 내 부대 전적과 게임 주소가 복사되었습니다!');
    showToast('🏅 내 부대 전적과 게임 주소가 복사되었습니다!');
  },
  openDev: () => {
    void refreshGlobalInfiniteGems(true, false);
    devHardResetArm = false;
    devButtonsVisible = true;
    syncDevUI();
    $id('devModal')?.classList.remove('hidden');
  },
  closeDev: () => {
    devHardResetArm = false;
    $id('devModal')?.classList.add('hidden');
  },
  devGold100k: () => {
    enterDevSandbox(S);
    S.gold += 100_000;
    save();
    syncUI();
    syncDevUI();
    showToast('💰 +100K 골드 지급');
  },
  devGold10m: () => {
    enterDevSandbox(S);
    S.gold += 10_000_000;
    save();
    syncUI();
    syncDevUI();
    showToast('💰 +10M 골드 지급');
  },
  devGoldInf: () => {
    enterDevSandbox(S);
    S.gold = 999_999_999;
    save();
    syncUI();
    syncDevUI();
    showToast('♾️ 무한 골드 적용');
  },
  devStageGo: () => {
    const inp = $id('devStageInput') as HTMLInputElement | null;
    const target = Number(inp?.value ?? 1);
    applyDevStage(target);
  },
  devSt10: () => applyDevStage(10),
  devSt21: () => applyDevStage(21),
  devSt30: () => applyDevStage(30),
  devSt35: () => applyDevStage(35),
  devSt45: () => applyDevStage(45),
  devAddRubies: () => {
    enterDevSandbox(S);
    S.rubies += 1000;
    save();
    syncUI();
    showToast('♦️ 루비 +1,000');
  },
  devAllMax: () => {
    enterDevSandbox(S);
    S.rubies = Math.max(S.rubies, 9999);
    S.upg = { march: UPG_MAX_LV.march, multi: UPG_MAX_LV.multi, rope: UPG_MAX_LV.rope, gold: UPG_MAX_LV.gold };
    S.unlocked = Math.max(S.unlocked, 26);
    S.chargeCritLv = MAX_AWAKEN_UPG_LV;
    S.eliteGuardLv = MAX_AWAKEN_UPG_LV;
    S.soldierHpLv = SOLDIER_HP_MAX_LV;
    S.cannons = ['royal', 'frost', 'siege'];
    S.cannonLv = { royal: CANNON_MAX_LV, frost: CANNON_MAX_LV, siege: CANNON_MAX_LV };
    S.heroes = ['paladin', 'archmage', 'bannerman', 'lancer'];
    S.heroLv = { paladin: HERO_MAX_LV, archmage: HERO_MAX_LV, bannerman: HERO_MAX_LV, lancer: HERO_MAX_LV };
    S.skills = ['poison', 'freeze', 'snipe', 'meteor'];
    S.skillLv = { poison: SKILL_MAX_LV, freeze: SKILL_MAX_LV, snipe: SKILL_MAX_LV, meteor: SKILL_MAX_LV };
    S.skillEvo = { poison: true, freeze: true, snipe: true, meteor: true };
    S.gold = Math.max(S.gold, 999_999_999);
    save();
    battleScene.startDemo(S.stage);
    syncUI();
    syncDevUI();
    showToast('🔥 올 MAX 풀강 적용!');
  },
  devMaxStars: () => {
    enterDevSandbox(S);
    for (let i = 1; i <= S.unlocked; i++) {
      S.stars[starKey(i)] = 3;
    }
    save();
    syncUI();
    syncDevUI();
    showToast(`⭐ ST 1~${S.unlocked} 전 스테이지 3별 달성!`);
  },
  devWin: () => {
    enterDevSandbox(S);
    $id('devModal')?.classList.add('hidden');
    battleScene.devForceWin();
    syncDevUI();
  },
  devDraft: () => {
    enterDevSandbox(S);
    $id('devModal')?.classList.add('hidden');
    battleScene.devTriggerCardDraft();
    syncDevUI();
  },
  devBoss: () => {
    enterDevSandbox(S);
    battleScene.devSpawnWaveBoss();
    syncDevUI();
    showToast('👹 최종 보스 소환!');
  },
  devToggleGod: () => {
    enterDevSandbox(S);
    const next = !battleScene.getDevGodMode();
    battleScene.setDevGodMode(next);
    syncDevUI();
    showToast(next ? '🛡️ 무적 모드 ON' : '🛡️ 무적 모드 OFF');
  },
  devRestore: () => {
    const restored = restoreDevBackup();
    if (restored) {
      S = restored;
    }
    battleScene.setDevGodMode(false);
    devHardResetArm = false;
    save();
    battleScene.startDemo(S.stage);
    syncUI();
    syncDevUI();
    showToast('↩️ 정상 세이브로 복원되었습니다!');
  },
  devHardReset: () => {
    if (!devHardResetArm) {
      devHardResetArm = true;
      syncDevUI();
      showToast('⚠️ 한번 더 누르면 내 기기 기록이 완전 초기화됩니다.');
      return;
    }
    clearAllLocalData('top_lords_timber_v7');
    memHiddenGimmicks = [];
    S = defaultSave();
    battleScene.setDevGodMode(false);
    devHardResetArm = false;
    save();
    battleScene.startDemo(1);
    syncUI();
    syncDevUI();
    showToast('💣 내 기기 기록이 완전 초기화되었습니다!');
  },
};

let devHardResetArm = false;
let devButtonsVisible = isDevUrlFlag() || isDevSandbox();

function syncDevUI(): void {
  const gInfBtn = $id('btnDevGlobalInfGems');
  if (gInfBtn) {
    if (globalInfGemBusy) {
      gInfBtn.textContent = '🌐 서버 반영 중...';
      gInfBtn.className = 'b-off';
    } else if (globalInfiniteGems) {
      gInfBtn.textContent = '🌐 전체 유저 파워젬 무한: ON (활성)';
      gInfBtn.className = 'b-gold';
    } else {
      gInfBtn.textContent = '🌐 전체 유저 파워젬 무한: OFF';
      gInfBtn.className = 'b-off';
    }
  }
  const showBtn = devButtonsVisible || isDevSandbox();
  $id('btnDevLobby')?.classList.toggle('hidden', !showBtn);
  $id('btnDevHud')?.classList.toggle('hidden', !showBtn);

  const badge = $id('devSandboxBadge');
  if (badge) {
    const active = isDevSandbox();
    badge.textContent = active ? '🧪 테스트 모드 활성 (리더보드 전송 차단됨)' : '🔒 샌드박스 대기';
    badge.classList.toggle('is-active', active);
  }

  const godBtn = $id('btnDevGod');
  if (godBtn) {
    const god = battleScene.getDevGodMode();
    godBtn.textContent = god ? '🛡️ 무적 ON' : '🛡️ 무적 OFF';
    godBtn.className = god ? 'b-gold' : 'b-off';
  }

  const restoreBtn = $id('btnDevRestore');
  if (restoreBtn) {
    restoreBtn.className = hasDevBackup() || isDevSandbox() ? 'b-blue' : 'b-off';
  }

  const hrBtn = $id('btnDevHardReset');
  if (hrBtn) {
    hrBtn.textContent = devHardResetArm ? '⚠️ 한번 더 누르면 초기화' : '💣 내 기기 완전 하드리셋';
  }
}

function applyDevStage(rawStage: number): void {
  const targetSt = Math.max(1, Math.min(999, Math.floor(rawStage) || 1));
  enterDevSandbox(S);
  S.unlocked = Math.max(S.unlocked, targetSt);
  S.stage = targetSt;
  S.mode = 'std';
  S.hard = false;
  save();
  battleScene.startDemo(S.stage);
  syncUI();
  syncDevUI();
  showToast(`🎯 STAGE ${targetSt}로 이동했습니다!`);
}

let devTapTimes: number[] = [];
$id('lobbyTitleTap')?.addEventListener('click', () => {
  const now = Date.now();
  devTapTimes = devTapTimes.filter((t) => now - t <= 2500);
  devTapTimes.push(now);
  if (devTapTimes.length >= 7) {
    devTapTimes = [];
    sfx.unlock();
    sfx.uiClick();
    actions.openDev();
  }
});

let lastTap = 0;
let snipeSuppressClickUntil = 0;
{
  let ses: {
    pointerId: number;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    slotIdx: number;
    isTouch: boolean;
    btn: HTMLElement;
  } | null = null;
  let snipeDragging = false;
  let holdTimer: number | null = null;
  const clearHoldTimer = (): void => {
    if (holdTimer !== null) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
  };
  const beginDrag = (): void => {
    if (!ses || snipeDragging) return;
    clearHoldTimer();
    snipeDragging = true;
    ses.btn.classList.add('is-dragging');
  };
  const finishSnipe = (fire: boolean): void => {
    if (!ses) return;
    const cur = ses;
    clearHoldTimer();
    try {
      cur.btn.releasePointerCapture(cur.pointerId);
    } catch {}
    battleScene.setSnipeHold(false);
    if (snipeDragging) {
      snipeSuppressClickUntil = Date.now() + 300;
      cur.btn.classList.remove('is-dragging');
      if (fire && battleScene.isSnipeAimValid()) {
        const pt = battleScene.getSnipeAimCoords();
        battleScene.fireSnipeAt(cur.slotIdx, pt.x, pt.y, true);
      } else {
        battleScene.cancelSnipeAim();
        showToast('🎯 저격 조준 취소');
      }
    }
    ses = null;
    snipeDragging = false;
  };
  const onMove = (e: PointerEvent): void => {
    if (!ses || e.pointerId !== ses.pointerId) return;
    e.preventDefault();
    ses.curX = e.clientX;
    ses.curY = e.clientY;
    if (!snipeDragging && Math.hypot(e.clientX - ses.startX, e.clientY - ses.startY) >= 6) beginDrag();
    if (snipeDragging) battleScene.updateSnipeAim(e.clientX, e.clientY, ses.isTouch);
  };
  const onEnd = (e: PointerEvent, fire: boolean): void => {
    if (!ses || e.pointerId !== ses.pointerId) return;
    finishSnipe(fire);
  };
  for (let i = 0; i < 2; i++) {
    const btn = $id(`skillBtn${i}`);
    if (!btn) continue;
    btn.addEventListener('pointerdown', (e) => {
      if (S.equippedSkills[i] !== 'snipe' || !battleScene.canStartSnipeDrag(i)) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {}
      battleScene.setSnipeHold(true);
      clearHoldTimer();
      snipeDragging = false;
      const cur = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        curX: e.clientX,
        curY: e.clientY,
        slotIdx: i,
        isTouch: e.pointerType === 'touch',
        btn,
      };
      ses = cur;
      holdTimer = window.setTimeout(() => {
        holdTimer = null;
        if (ses !== cur || snipeDragging) return;
        beginDrag();
        battleScene.updateSnipeAim(cur.curX, cur.curY, cur.isTouch);
      }, 160);
    });
    btn.addEventListener('pointermove', (e) => {
      e.stopPropagation();
      onMove(e);
    });
    btn.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      onEnd(e, true);
    });
    btn.addEventListener('pointercancel', (e) => {
      e.stopPropagation();
      onEnd(e, false);
    });
    btn.addEventListener(
      'touchmove',
      (e) => {
        if (ses) e.preventDefault();
      },
      { passive: false },
    );
  }
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', (e) => onEnd(e, true));
  window.addEventListener('pointercancel', (e) => onEnd(e, false));
  window.addEventListener('blur', () => finishSnipe(false));
}
document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement | null;
  if (target && target.id === 'shareModal') {
    actions.closeShare();
    return;
  }
  if (target && target.id === 'leaderboardModal') {
    actions.closeLeaderboard();
    return;
  }
  if (target && target.id === 'devModal') {
    actions.closeDev();
    return;
  }
  if (target && target.id === 'achieveModal') {
    actions.closeAchieve();
    return;
  }
  if (target && target.id === 'codexModal') {
    actions.closeCodex();
    return;
  }
  if (target && target.id === 'gemModal') {
    actions.closeGemModal();
    return;
  }
  if (target && target.id === 'dailyModal') {
    actions.closeDaily();
    return;
  }
  if (target && target.id === 'shopModal') {
    actions.closeShop();
    return;
  }
  const shopBtn = target?.closest?.(
    'button[data-shop-buy],button[data-shop-equip],button[data-shop-hero],button[data-shop-ruby-ad],button[data-shop-gem]',
  ) as HTMLButtonElement | null;
  if (shopBtn) {
    handleShopClick(shopBtn);
    return;
  }
  const dqBtn = target?.closest?.('button[data-daily-quest],button[data-daily-bonus]') as HTMLButtonElement | null;
  if (dqBtn) {
    if (dqBtn.disabled) return;
    const r = dqBtn.dataset.dailyBonus ? claimDailyBonus(S) : claimDailyQuest(S, Number(dqBtn.dataset.dailyQuest));
    if (r.ok) {
      save();
      syncUI();
      sfx.goblinKill();
      showToast(`${dqBtn.dataset.dailyBonus ? '🎁 완주 상자' : '📋 미션 완료'}! ♦️ +${formatCompactNum(r.rubies)} · 🪙 +${formatCompactNum(r.gold)}`);
    } else {
      renderDailyModal();
    }
    return;
  }
  const claimBtn = target?.closest?.('button[data-claim-ach]') as HTMLButtonElement | null;
  if (claimBtn) {
    const achId = claimBtn.getAttribute('data-claim-ach');
    if (achId) {
      sfx.unlock();
      claimAchievement(achId);
    }
    return;
  }
  const btn = target?.closest?.('button[data-act]') as HTMLButtonElement | null;
  if (!btn) return;
  const act = btn.getAttribute('data-act');
  if (!act || !actions[act]) return;
  const isSkillCast = act === 'castSkill0' || act === 'castSkill1';
  if (isSkillCast && Date.now() < snipeSuppressClickUntil) return;
  const now = Date.now();
  if (!isSkillCast && now - lastTap < 120) return;
  lastTap = now;
  sfx.unlock();
  if (act !== 'toggleMute' && !isSkillCast) sfx.uiClick();
  hideIconPopover();
  actions[act]();
});

const ICON_TIP_SEL = '.ic-badge[data-tip-title], .gm-ic-frame[data-tip-title]';
const appRootEl = $id('app');
appRootEl?.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = (e.target as HTMLElement | null)?.closest?.(ICON_TIP_SEL) as HTMLElement | null;
  if (el) showIconPopover(el);
});
appRootEl?.addEventListener('pointerout', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = (e.target as HTMLElement | null)?.closest?.(ICON_TIP_SEL) as HTMLElement | null;
  if (!el) return;
  const rel = e.relatedTarget as HTMLElement | null;
  if (rel && el.contains(rel)) return;
  if (popActiveTarget === el) hideIconPopover();
});
appRootEl?.addEventListener('pointerdown', (e) => {
  const el = (e.target as HTMLElement | null)?.closest?.(ICON_TIP_SEL) as HTMLElement | null;
  if (!el) {
    if (popActiveTarget) hideIconPopover();
    return;
  }
  if (e.pointerType !== 'mouse') {
    popTouchStartMs = Date.now();
    showIconPopover(el);
  }
});
const handleTouchRelease = (e: PointerEvent): void => {
  if (e.pointerType === 'mouse' || !popActiveTarget) return;
  const heldMs = Date.now() - popTouchStartMs;
  if (heldMs < 380) {
    if (popHideTimer !== null) window.clearTimeout(popHideTimer);
    popHideTimer = window.setTimeout(() => {
      hideIconPopover();
    }, 1400);
  } else {
    hideIconPopover();
  }
};
window.addEventListener('pointerup', handleTouchRelease);
window.addEventListener('pointercancel', () => {
  if (popActiveTarget) hideIconPopover();
});
window.addEventListener('scroll', hideIconPopover, true);
window.addEventListener('blur', hideIconPopover);
function flushGemBeforeHide(): void {
  if (S.gemPending) S.gemPendingAt = Date.now();
  syncPowerGems(S);
  save();
}
function syncGemFromResume(fromStorage = false): void {
  if (syncDailyReset(S)) save();
  if (!isDevSandbox()) {
    const disk = loadSave();
    if (disk.powerGems !== S.powerGems || disk.gemUpdatedAt !== S.gemUpdatedAt) {
      S.powerGems = disk.powerGems;
      S.gemUpdatedAt = disk.gemUpdatedAt;
    }
  }
  void fromStorage;
  void refreshGlobalInfiniteGems(false, true);
  syncGemUI(true);
}
document.addEventListener('visibilitychange', () => {
  sfx.setBgmPausedByVisibility(document.hidden);
  if (document.hidden) flushGemBeforeHide();
  else syncGemFromResume(false);
});
window.addEventListener('pagehide', () => flushGemBeforeHide());
window.addEventListener('pageshow', () => syncGemFromResume(false));
window.addEventListener('focus', () => syncGemFromResume(false));
window.addEventListener('storage', (e) => {
  if (e.key === 'top_lords_timber_v7') syncGemFromResume(true);
});
window.addEventListener('pointerdown', () => sfx.unlock(), { once: true });

showPortal();
if (syncDailyReset(S)) save();
let bootRubyRetro = 0;
if (!S.rubyRetroGranted) {
  bootRubyRetro = totalStars(S) * 10;
  S.rubies += bootRubyRetro;
  S.rubyRetroGranted = true;
  save();
}
syncUI();
syncDevUI();
window.setInterval(syncGemUI, 1000);
window.setInterval(() => void refreshGlobalInfiniteGems(false, true), 60_000);
void refreshGlobalInfiniteGems(true, false);
if (bootOfflineRecovered > 0) {
  showToast(`💎 자리를 비운 동안 파워젬 +${bootOfflineRecovered} 충전! (${S.powerGems}/${MAX_POWER_GEMS})`);
} else if (f5GemDeducted) {
  showToast('💎 이전 전투 비정상 종료로 파워젬 1개가 차감되었습니다.');
}
{
  const bootToasts: string[] = [];
  if (bootRubyRetro > 0) bootToasts.push(`♦️ 기존 별점 보너스 +${formatCompactNum(bootRubyRetro)} 루비 소급 지급!`);
  const hadGemToast = bootOfflineRecovered > 0 || f5GemDeducted;
  let delay = hadGemToast ? 2400 : 0;
  for (const msg of bootToasts) {
    window.setTimeout(() => showToast(msg), delay);
    delay += 2400;
  }
  window.setTimeout(() => {
    bootDone = true;
    maybeNotifyDailyOnHome();
  }, delay);
}

void fetchRemoteResetEpoch().then((remoteEpoch) => {
  if (remoteEpoch !== null && remoteEpoch > getLocalResetEpoch()) {
    clearAllLocalData('top_lords_timber_v7');
    memHiddenGimmicks = [];
    setLocalResetEpoch(remoteEpoch);
    S = defaultSave();
    battleScene.setDevGodMode(false);
    save();
    battleScene.startDemo(1);
    syncUI();
    syncDevUI();
    showToast('🔄 새 시즌 초기화가 적용되었습니다! (ST 1)');
  }
});
