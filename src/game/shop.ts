// 🏪 왕실 상점 카탈로그 (에셋 0 KB 치장 · 스페셜 · 보급)
// 이 모듈은 런타임 import 없이 독립적이어야 함 (stages.ts가 값 import → 순환 방지)

export type CannonSkinId = 'default' | 'gold_dragon' | 'obsidian' | 'crystal_frost';
export type SoldierThemeId = 'default' | 'golden_guard' | 'dark_knight' | 'emerald_order';
export type ProfileFrameId = 'default' | 'royal_gold' | 'abyss_purple' | 'flame_crimson' | 'emerald_gale';

export interface CannonSkinDef {
  id: Exclude<CannonSkinId, 'default'>;
  name: string;
  cost: number;
  tint: number;
  ring: string;
}

export interface SoldierThemeDef {
  id: Exclude<SoldierThemeId, 'default'>;
  name: string;
  cost: number;
  tint: number;
}

export interface ProfileFrameDef {
  id: Exclude<ProfileFrameId, 'default'>;
  name: string;
  cost: number;
  title: string;
}

export const CANNON_SKINS: CannonSkinDef[] = [
  { id: 'gold_dragon', name: '🐉 황금 용포', cost: 300, tint: 0xfde047, ring: '#fde047' },
  { id: 'obsidian', name: '🔮 흑요석 마도포', cost: 350, tint: 0xc084fc, ring: '#c084fc' },
  { id: 'crystal_frost', name: '❄️ 수정 서리포', cost: 400, tint: 0x67e8f9, ring: '#67e8f9' },
];

export const SOLDIER_THEMES: SoldierThemeDef[] = [
  { id: 'golden_guard', name: '👑 황금 근위대', cost: 350, tint: 0xfef08a },
  { id: 'dark_knight', name: '⚔️ 다크 나이트', cost: 400, tint: 0xa78bfa },
  { id: 'emerald_order', name: '🌿 에메랄드 기사단', cost: 450, tint: 0x6ee7b7 },
];

export const PROFILE_FRAMES: ProfileFrameDef[] = [
  { id: 'royal_gold', name: '👑 황금 왕관', cost: 200, title: '왕실 사령관' },
  { id: 'abyss_purple', name: '🔮 심연의 군주', cost: 250, title: '거신 학살자' },
  { id: 'flame_crimson', name: '🔥 불멸의 화염', cost: 300, title: '공성 정복자' },
  { id: 'emerald_gale', name: '🔱 질풍의 기사', cost: 350, title: '질풍의 지휘관' },
];

export const CANNON_SKIN_IDS: CannonSkinId[] = ['default', ...CANNON_SKINS.map((d) => d.id)];
export const SOLDIER_THEME_IDS: SoldierThemeId[] = ['default', ...SOLDIER_THEMES.map((d) => d.id)];
export const PROFILE_FRAME_IDS: ProfileFrameId[] = ['default', ...PROFILE_FRAMES.map((d) => d.id)];

export const LANCER_RUBY_COST = 500;
export const BANNERMAN_RUBY_COST = 650;
export const SHOP_FREE_RUBY_AMT = 25;
export const SHOP_FREE_RUBY_DAILY_MAX = 3;
export const SHOP_GEM_REFILL_RUBY = 30;

export function getCannonSkin(id: CannonSkinId | undefined): CannonSkinDef | null {
  return CANNON_SKINS.find((d) => d.id === id) ?? null;
}

export function getSoldierTheme(id: SoldierThemeId | undefined): SoldierThemeDef | null {
  return SOLDIER_THEMES.find((d) => d.id === id) ?? null;
}

export function getProfileFrame(id: ProfileFrameId | undefined): ProfileFrameDef | null {
  return PROFILE_FRAMES.find((d) => d.id === id) ?? null;
}
