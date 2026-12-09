// Shared rewarded-ad bridge.
// AD_MODE 'simulated' shows a 3s placeholder modal (#adSimModal) and always rewards on completion.
// Replace the 'sdk' branch with a real SDK (AdSense H5 / Poki / Apps-in-Toss / AdMob) before launch.

export type AdPlacement = 'gem_refill' | 'battle_revive' | 'double_gold' | 'shop_ruby' | 'daily_checkin_2x';

export const AD_MODE = 'simulated' as 'simulated' | 'sdk' | 'disabled';
export const AD_SIM_DURATION_SEC = 3;
export const AD_REWARD_ENABLED = AD_MODE !== 'disabled';

export interface AdRewardResult {
  rewarded: boolean;
  reason?: 'completed' | 'dismissed' | 'disabled' | 'busy';
}

const PLACEMENT_COPY: Record<AdPlacement, { title: string; msg: string }> = {
  gem_refill: { title: '💎 파워젬 충전', msg: '💎 파워젬 풀충전 보급 준비 중…' },
  battle_revive: { title: '🔄 전선 부활', msg: '🔄 전선 부활 보급 준비 중…' },
  double_gold: { title: '🪙 전리품 2배', msg: '🪙 전리품 2배 보급 준비 중…' },
  shop_ruby: { title: '♦️ 무료 루비', msg: '♦️ 무료 루비 보급 준비 중…' },
  daily_checkin_2x: { title: '📅 출석 2배', msg: '📅 출석 2배 보급 준비 중…' },
};

let adBusy = false;

function runSimulatedAd(placement: AdPlacement): Promise<AdRewardResult> {
  const modal = document.getElementById('adSimModal');
  const titleEl = document.getElementById('adSimTitle');
  const msgEl = document.getElementById('adSimMsg');
  const countEl = document.getElementById('adSimCount');
  const barEl = document.getElementById('adSimBar');
  const cancelBtn = document.getElementById('btnAdSimCancel');
  if (!modal) return Promise.resolve({ rewarded: true, reason: 'completed' });
  const copy = PLACEMENT_COPY[placement];
  if (titleEl) titleEl.textContent = copy.title;
  if (msgEl) msgEl.textContent = copy.msg;
  if (countEl) countEl.textContent = `${AD_SIM_DURATION_SEC}s`;
  if (barEl) barEl.style.width = '0%';
  modal.classList.remove('hidden');

  return new Promise<AdRewardResult>((resolve) => {
    const startAt = performance.now();
    const totalMs = AD_SIM_DURATION_SEC * 1000;
    let timer = 0;
    let doneTimer = 0;
    const cleanup = (): void => {
      window.clearInterval(timer);
      window.clearTimeout(doneTimer);
      cancelBtn?.removeEventListener('click', onCancel);
      modal.classList.add('hidden');
    };
    const onCancel = (e: Event): void => {
      e.stopPropagation();
      cleanup();
      resolve({ rewarded: false, reason: 'dismissed' });
    };
    cancelBtn?.addEventListener('click', onCancel);
    timer = window.setInterval(() => {
      const elapsed = performance.now() - startAt;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      if (barEl) barEl.style.width = `${pct.toFixed(1)}%`;
      if (elapsed >= totalMs) {
        window.clearInterval(timer);
        if (countEl) countEl.textContent = '✅ 보상 지급!';
        doneTimer = window.setTimeout(() => {
          cleanup();
          resolve({ rewarded: true, reason: 'completed' });
        }, 350);
        return;
      }
      if (countEl) countEl.textContent = `${Math.max(1, Math.ceil((totalMs - elapsed) / 1000))}s`;
    }, 100);
  });
}

export async function requestRewardedAd(placement: AdPlacement, _devSim?: boolean): Promise<AdRewardResult> {
  if (adBusy) return { rewarded: false, reason: 'busy' };
  if (AD_MODE === 'disabled' && !_devSim) return { rewarded: false, reason: 'disabled' };
  adBusy = true;
  try {
    // 'sdk' mode: plug the real SDK call in here. Until then it falls back to the simulated modal.
    return await runSimulatedAd(placement);
  } finally {
    adBusy = false;
  }
}
