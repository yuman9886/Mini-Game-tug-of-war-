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
    desc: '적 처치 시 25% 확률로 반경 26px 광역 1피해 폭발',
    tone: 'atk',
  },
  {
    id: 'rapid_fire',
    icon: '⚡',
    name: '연사 폭주',
    tag: '공격',
    desc: '이번 전투 대포 연사 속도 +30%',
    tone: 'atk',
  },
  {
    id: 'extra_volley',
    icon: '👥',
    name: '군단 증원',
    tag: '공격',
    desc: '이번 전투 포격당 병사 +1명 추가 출격',
    tone: 'atk',
  },
  {
    id: 'prop_breaker',
    icon: '🪓',
    name: '공성 파쇄',
    tag: '공격',
    desc: '기물 타격력 +60% (공성 성채 피해 +25%)',
    tone: 'atk',
  },
  {
    id: 'skill_haste',
    icon: '⏱️',
    name: '전술 가속',
    tag: '전술',
    desc: '스킬 쿨타임 -30% & 남은 쿨타임 즉시 50% 단축',
    tone: 'util',
  },
  {
    id: 'instant_hero',
    icon: '🛡️',
    name: '성기사 긴급 지원',
    tag: '즉발',
    desc: '열린 차선으로 왕실 성기사 1기 즉시 출격',
    tone: 'inst',
  },
  {
    id: 'instant_barrage',
    icon: '☄️',
    name: '긴급 화력 폭격',
    tag: '즉발',
    desc: '적 밀집군에 폭탄 3연발 즉시 시차 투하',
    tone: 'inst',
  },
  {
    id: 'chill_aura',
    icon: '❄️',
    name: '한파 방어막',
    tag: '전술',
    desc: '적군 전체 이동속도 -18% 상시 둔화',
    tone: 'util',
  },
  {
    id: 'gold_rush',
    icon: '🪙',
    name: '황금 약탈',
    tag: '전술',
    desc: '이번 전투 처치·성채 골드 획득량 +40%',
    tone: 'util',
  },
  {
    id: 'swift_march',
    icon: '🏃',
    name: '기동 강행군',
    tag: '공격',
    desc: '아군 이동속도 +25% & 성기사·공성추 체력 +30%',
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

export function pickTacticalCards(exclude: CardKey[], count = 3): TacticalCardDef[] {
  const pool = TACTICAL_CARDS.filter((c) => !exclude.includes(c.id));
  const src = pool.length >= count ? pool.slice() : TACTICAL_CARDS.slice();
  for (let i = src.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    const tmp = src[i];
    src[i] = src[j];
    src[j] = tmp;
  }
  return src.slice(0, Math.min(count, src.length));
}
