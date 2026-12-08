export type CardKey =
  | 'explosive'
  | 'rapid_fire'
  | 'extra_volley'
  | 'prop_breaker'
  | 'skill_haste'
  | 'instant_hero'
  | 'instant_barrage'
  | 'chill_aura'
  | 'gold_rush'
  | 'swift_march';

export interface TacticalCardDef {
  id: CardKey;
  icon: string;
  name: string;
  tag: string;
  desc: string;
  tone: 'atk' | 'util' | 'inst';
}

export const TACTICAL_CARDS: TacticalCardDef[] = [
  {
    id: 'explosive',
    icon: '💥',
    name: '폭발 병사',
    tag: '공격',
    desc: '처치 시 18% 반경 26px 광역 폭발 (병사 체력 40% 피해)',
    tone: 'atk',
  },
  {
    id: 'rapid_fire',
    icon: '⚡',
    name: '연사 폭주',
    tag: '공격',
    desc: '대포 연사 속도 +15%',
    tone: 'atk',
  },
  {
    id: 'extra_volley',
    icon: '👥',
    name: '군단 증원',
    tag: '공격',
    desc: '추가 발사 확률 +35%',
    tone: 'atk',
  },
  {
    id: 'prop_breaker',
    icon: '🪓',
    name: '공성 파쇄',
    tag: '공격',
    desc: '기물 피해 +30% · 성채 피해 +15%',
    tone: 'atk',
  },
  {
    id: 'skill_haste',
    icon: '⏱️',
    name: '전술 가속',
    tag: '전술',
    desc: '스킬 쿨 -20% · 남은 쿨 즉시 35% 단축',
    tone: 'util',
  },
  {
    id: 'instant_hero',
    icon: '🛡️',
    name: '영웅 긴급 지원',
    tag: '즉발',
    desc: '열린 공격로에 장착 영웅 1기 즉시 출격',
    tone: 'inst',
  },
  {
    id: 'instant_barrage',
    icon: '☄️',
    name: '긴급 화력 폭격',
    tag: '즉발',
    desc: '적 밀집군 폭탄 3연발 시차 투하',
    tone: 'inst',
  },
  {
    id: 'chill_aura',
    icon: '❄️',
    name: '한파 방어막',
    tag: '전술',
    desc: '적 전체 이속 -12% 상시 둔화',
    tone: 'util',
  },
  {
    id: 'gold_rush',
    icon: '🪙',
    name: '황금 약탈',
    tag: '전술',
    desc: '처치·성채 골드 획득 +25%',
    tone: 'util',
  },
  {
    id: 'swift_march',
    icon: '🏃',
    name: '기동 강행군',
    tag: '공격',
    desc: '아군 이속 +15% · 영웅·공성추 HP +20%',
    tone: 'atk',
  },
];

export const CARD_MAP: Record<CardKey, TacticalCardDef> = {
  explosive: TACTICAL_CARDS[0],
  rapid_fire: TACTICAL_CARDS[1],
  extra_volley: TACTICAL_CARDS[2],
  prop_breaker: TACTICAL_CARDS[3],
  skill_haste: TACTICAL_CARDS[4],
  instant_hero: TACTICAL_CARDS[5],
  instant_barrage: TACTICAL_CARDS[6],
  chill_aura: TACTICAL_CARDS[7],
  gold_rush: TACTICAL_CARDS[8],
  swift_march: TACTICAL_CARDS[9],
};

export type SynergyKey =
  | 'firestorm'
  | 'cavalry'
  | 'absolute_zero'
  | 'orbital_strike'
  | 'golden_crusade';

export interface SynergyDef {
  id: SynergyKey;
  pair: [CardKey, CardKey];
  icon: string;
  name: string;
  desc: string;
}

export const CARD_SYNERGIES: SynergyDef[] = [
  {
    id: 'firestorm',
    pair: ['explosive', 'rapid_fire'],
    icon: '🌋',
    name: '연쇄 화염 폭풍',
    desc: '폭발 35%·반경 38·병사 체력 70% 피해 + 처치 시 1회 연쇄 폭발',
  },
  {
    id: 'cavalry',
    pair: ['extra_volley', 'swift_march'],
    icon: '⚔️',
    name: '왕실 기병 돌격',
    desc: '병목 통과 시 20% +1명 + 첫 충돌 병력 35% 추가피해·넉백',
  },
  {
    id: 'absolute_zero',
    pair: ['chill_aura', 'skill_haste'],
    icon: '🧊',
    name: '절대영도 결계',
    desc: '적 둔화 -30% + 6초마다 병목 전방 서리 파동 (스테이지 비례 피해)',
  },
  {
    id: 'orbital_strike',
    pair: ['prop_breaker', 'instant_barrage'],
    icon: '💣',
    name: '궤도 포격 지휘',
    desc: '기물·성채 피해 +20% + 8.5초마다 유도 폭격',
  },
  {
    id: 'golden_crusade',
    pair: ['instant_hero', 'gold_rush'],
    icon: '👑',
    name: '황금 성전군',
    desc: '각성 영웅 출격 + 골드 2배·흡혈 + 20초마다 지원',
  },
];

export function findNewSynergies(activeCards: CardKey[], activeSynergies: SynergyKey[]): SynergyDef[] {
  const out: SynergyDef[] = [];
  for (let i = 0; i < CARD_SYNERGIES.length; i++) {
    const syn = CARD_SYNERGIES[i];
    if (activeSynergies.includes(syn.id)) continue;
    if (activeCards.includes(syn.pair[0]) && activeCards.includes(syn.pair[1])) {
      out.push(syn);
    }
  }
  return out;
}

export function getSynergyMatchFor(
  cardId: CardKey,
  activeCards: CardKey[],
  activeSynergies: SynergyKey[],
): SynergyDef | null {
  for (let i = 0; i < CARD_SYNERGIES.length; i++) {
    const syn = CARD_SYNERGIES[i];
    if (activeSynergies.includes(syn.id)) continue;
    if (syn.pair[0] === cardId && activeCards.includes(syn.pair[1])) return syn;
    if (syn.pair[1] === cardId && activeCards.includes(syn.pair[0])) return syn;
  }
  return null;
}

export function pickTacticalCards(
  exclude: CardKey[],
  count = 3,
  synergyUnlocked = false,
  activeSynergies: SynergyKey[] = [],
): TacticalCardDef[] {
  const pool = TACTICAL_CARDS.filter((c) => !exclude.includes(c.id));
  const src = pool.length >= count ? pool.slice() : TACTICAL_CARDS.slice();

  const picked: TacticalCardDef[] = [];
  if (synergyUnlocked && exclude.length > 0) {
    const partners = src.filter((c) => getSynergyMatchFor(c.id, exclude, activeSynergies) !== null);
    if (partners.length > 0 && Math.random() < 0.7) {
      const chosen = partners[(Math.random() * partners.length) | 0];
      picked.push(chosen);
      const idx = src.indexOf(chosen);
      if (idx >= 0) src.splice(idx, 1);
    }
  }

  for (let i = src.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const tmp = src[i];
    src[i] = src[j];
    src[j] = tmp;
  }

  while (picked.length < count && src.length > 0) {
    const next = src.pop();
    if (next) picked.push(next);
  }

  // Shuffle final hand so the partner card is not always in slot 0
  for (let i = picked.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const tmp = picked[i];
    picked[i] = picked[j];
    picked[j] = tmp;
  }
  return picked;
}
