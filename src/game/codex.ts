export type CodexChipTone = 'is-buff' | 'is-warn' | 'is-gold' | 'is-mut';
export type CodexFieldTone = 'blue' | 'gold' | 'purple' | 'emerald' | 'danger';

export interface CodexBossDef {
  id: string;
  file: string;
  name: string;
  unlockStage: number;
  stageLabel: string;
  colossusTint?: boolean;
  chips: Array<{ text: string; tone: CodexChipTone }>;
}

export interface CodexModeDef {
  id: string;
  file: string;
  fallback: string;
  name: string;
  badge: string;
  desc: string;
  tone: CodexFieldTone;
}

export interface CodexGimmickDef {
  id: string;
  file: string;
  fallback: string;
  name: string;
  unlockStage: number;
  badge: string;
  desc: string;
  tone: CodexFieldTone;
}

export const CODEX_BOSSES: CodexBossDef[] = [
  {
    id: 'elite',
    file: 'elite.webp',
    name: '⚔️ 휩쓸기 정예병',
    unlockStage: 4,
    stageLabel: 'ST 4+',
    chips: [
      { text: '전방 광역 휩쓸기', tone: 'is-warn' },
      { text: '서리/독가스 유효', tone: 'is-buff' },
      { text: '처치 골드 보너스', tone: 'is-gold' },
    ],
  },
  {
    id: 'bomber',
    file: 'red-bomber.webp',
    name: '💣 영웅 저격 자폭병',
    unlockStage: 18,
    stageLabel: 'ST 18+',
    chips: [
      { text: '영웅 최우선 고속 돌진', tone: 'is-warn' },
      { text: '점화 중 처치 시 불발', tone: 'is-buff' },
      { text: '노업글 영웅 HP 50% 자폭', tone: 'is-mut' },
    ],
  },
  {
    id: 'werewolf',
    file: 'red-werewolf.webp',
    name: '🐺 늑대인간 (T5 야수)',
    unlockStage: 40,
    stageLabel: 'ST 40+ / HP 100+',
    chips: [
      { text: 'HP 100+ 달성 시 변신', tone: 'is-mut' },
      { text: '이동속도 +12% 고속 탱커', tone: 'is-warn' },
      { text: '처치 골드 1.5배', tone: 'is-gold' },
    ],
  },
  {
    id: 'giant',
    file: 'boss-giant.webp',
    name: '👹 공성 거인',
    unlockStage: 1,
    stageLabel: 'ST 1+ (중보스)',
    chips: [
      { text: '고체력 정면 돌파', tone: 'is-warn' },
      { text: '배수 집중 화력', tone: 'is-buff' },
      { text: '영웅전 1·2번 선봉', tone: 'is-mut' },
    ],
  },
  {
    id: 'overlord',
    file: 'boss-overlord.webp',
    name: '👑 심연의 패왕',
    unlockStage: 10,
    stageLabel: 'ST 10+ / 하드',
    chips: [
      { text: '빠른 이동 속도', tone: 'is-warn' },
      { text: '대마법사(×1.7) 유효', tone: 'is-buff' },
      { text: '빙결로 진격 차단', tone: 'is-gold' },
    ],
  },
  {
    id: 'summoner',
    file: 'boss-summoner-walk.webp',
    name: '🔮 공허의 소환군주',
    unlockStage: 11,
    stageLabel: 'ST 11+',
    chips: [
      { text: '전선 정예병 투척', tone: 'is-warn' },
      { text: '본체 처치 시 소환수 약화', tone: 'is-gold' },
      { text: '랜서/번개 저격', tone: 'is-buff' },
    ],
  },
  {
    id: 'behemoth',
    file: 'boss-behemoth-walk.webp',
    name: '🌋 용암 거수',
    unlockStage: 10,
    stageLabel: 'ST 10+',
    chips: [
      { text: '대지 강타 예고 장판', tone: 'is-warn' },
      { text: '강타 후 약점 ×1.25', tone: 'is-gold' },
      { text: '빙결로 선딜 지연', tone: 'is-buff' },
    ],
  },
  {
    id: 'colossus',
    file: 'boss-behemoth-walk.webp',
    name: '👁️ 심연의 수호 거신',
    unlockStage: 7,
    stageLabel: 'ST 7+ (7주기)',
    colossusTint: true,
    chips: [
      { text: '고정 왕좌 보스', tone: 'is-mut' },
      { text: '강타 후 5초 약점 ×1.5', tone: 'is-gold' },
      { text: 'A 3연폭탄·D 영웅성소', tone: 'is-buff' },
    ],
  },
  {
    id: 'golem_mini',
    file: 'golem-mini.webp',
    name: '🗿 소형 골렘',
    unlockStage: 25,
    stageLabel: 'ST 25+ (25관문)',
    chips: [
      { text: '넉백 완전 면역', tone: 'is-warn' },
      { text: '둔화 저항 50%', tone: 'is-mut' },
      { text: '대마법사·독가스 유효', tone: 'is-buff' },
    ],
  },
  {
    id: 'golem',
    file: 'boss-golem-walk.webp',
    name: '🗿 태고의 거대 골렘',
    unlockStage: 25,
    stageLabel: 'ST 25+ (25배수)',
    chips: [
      { text: '5공격로 거암 봉쇄', tone: 'is-warn' },
      { text: '구르기 후 3초 균열 ×1.35', tone: 'is-gold' },
      { text: 'HP 50% 광폭 · 근접 압살 오라', tone: 'is-mut' },
    ],
  },
];

export const CODEX_MODES: CodexModeDef[] = [
  {
    id: 'std',
    file: 'icon-swords.webp',
    fallback: '⚔️',
    name: '일반 전선전',
    badge: 'ST 1+',
    desc: '제한시간 웨이브 방어 후 잔여 적 전멸 · 4종 테마(설원·화포·대교·폭격로) 순환',
    tone: 'blue',
  },
  {
    id: 'siege',
    file: 'icon-mode-siege.webp',
    fallback: '🏰',
    name: '황제 성채 공성전',
    badge: '5배수',
    desc: '상단 적 성채 파괴 시 승리 · A 투석기 · D 공성추 활용',
    tone: 'gold',
  },
  {
    id: 'raid',
    file: 'icon-mode-raid.webp',
    fallback: '👑',
    name: '거신 토벌 레이드',
    badge: '7주기',
    desc: '45초 내 수호 거신 격파 · A 3연폭탄 · D 영웅성소 · 강타 후 약점 ×1.5',
    tone: 'purple',
  },
  {
    id: 'hero',
    file: 'icon-mode-hero.webp',
    fallback: '🔱',
    name: '왕실 영웅단 결전',
    badge: '8주기',
    desc: '하단 3성소(성기사·마법사·랜서, 최대 8기) 소환 · 적 5보스 러시 격파',
    tone: 'emerald',
  },
  {
    id: 'golem',
    file: 'icon-mode-golem.webp',
    fallback: '🗿',
    name: '거대 골렘 대관문',
    badge: '25배수',
    desc: '50초 5공격로 총력전 · A 화포·D 3연폭탄·E 영웅성소 · 돌무더기 철거',
    tone: 'gold',
  },
];

export const CODEX_GIMMICKS: CodexGimmickDef[] = [
  {
    id: 'moving',
    file: 'icon-gm-moving.webp',
    fallback: '⚠️',
    name: '이동 감산 배너',
    unlockStage: 6,
    badge: 'ST 6+',
    desc: '입구 왕복 장애물 · 통과 아군 병력 -1~ 감산 (후반 스테이지일수록 증가 · 피해서 사격)',
    tone: 'danger',
  },
  {
    id: 'cursed',
    file: 'icon-gm-cursed.webp',
    fallback: '💀',
    name: '저주 배너',
    unlockStage: 11,
    badge: 'ST 11+',
    desc: '공격로 봉쇄 · 정화 시 4.5초 황금 x2 반전 (방치 시 이동)',
    tone: 'danger',
  },
  {
    id: 'goblin',
    file: 'icon-gm-goblin.webp',
    fallback: '💰',
    name: '황금 고블린',
    unlockStage: 16,
    badge: 'ST 16+',
    desc: '대포 앞 질주 · 처치 시 영웅 즉시 출격 + 7초 황금 피버',
    tone: 'gold',
  },
  {
    id: 'wind',
    file: 'icon-gm-wind.webp',
    fallback: '🌪️',
    name: '바람 지대',
    unlockStage: 21,
    badge: 'ST 21+',
    desc: '파랑(+2·HP+35%(최소+2)·가속) / 빨강(÷2·약화·감속)',
    tone: 'blue',
  },
];
