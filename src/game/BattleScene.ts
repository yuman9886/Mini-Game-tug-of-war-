import * as Phaser from 'phaser';
import {
  W,
  H,
  MAP_TOP,
  NECK_Y,
  SEAL_TOP,
  SEAL_BOT,
  DIV_TOP,
  GATE_MID_Y,
  PROP_Y,
  GATE_SIDE_Y,
  STAIR_Y,
  ROPE_Y,
  DIV_BOT,
  DIV_L,
  DIV_R,
  DIV4_1,
  DIV4_2,
  DIV4_3,
  BREACH_Y,
  CAN_Y,
  FONT,
  SKILL_MAP,
  getFireRate,
  getMultiCount,
  getRopeDmg,
  getSkillStats,
  projectPoint,
  getSpec,
  getEnemySpawnRate,
  getEnemyHpForTime,
  wallBounds,
  rRect,
} from './stages';
import type { SaveData, StageSpec, SkillKey } from './stages';
import { sfx } from './audio';

type Lane = 'LEFT' | 'CENTER' | 'RIGHT' | 'A' | 'B' | 'C' | 'D';
type BossType = 'siege' | 'overlord';

interface BlueUnit {
  x: number;
  y: number;
  prevY: number;
  originLane: Lane;
  tier1Used: boolean;
  neckUsed: boolean;
  st: number;
  spread: number;
  animPhase: number;
  power: number;
  dead: boolean;
}

interface RedUnit {
  x: number;
  y: number;
  prevY: number;
  slot: number;
  flank: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  isBoss?: boolean;
  bossType?: BossType;
  isElite?: boolean;
  cleaveCd?: number;
  cleaveSw?: number;
  animPhase: number;
  dead: boolean;
}

interface HeroUnit {
  x: number;
  y: number;
  hp: number;
  max: number;
  awk: boolean;
  cd: number;
  sw: number;
  dead: boolean;
}

interface RamUnit {
  x: number;
  y: number;
  hp: number;
  max: number;
  cd: number;
  dead: boolean;
}

interface CastleVolley {
  tx: number;
  ty: number;
  t: number;
  dur: number;
  radius: number;
}

interface RingFx {
  x: number;
  y: number;
  r: number;
  max: number;
  col: string;
}

interface PopFx {
  x: number;
  y: number;
  txt: string;
  col: string;
  t: number;
}

interface TracerFx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  t: number;
  maxT: number;
}

interface BombDropFx {
  tx: number;
  ty: number;
  t: number;
  dur: number;
  dmg: number;
  radius: number;
  triple: boolean;
  meteor?: boolean;
  poisonDur?: number;
  poisonTickDmg?: number;
  siegeCastleDmg?: number;
}

interface PoisonCloud {
  x: number;
  y: number;
  radius: number;
  rem: number;
  maxDur: number;
  tickCd: number;
  dmg: number;
}

interface PendingBomb {
  delay: number;
  dmg: number;
  radius: number;
  triple: boolean;
  seq: number;
  meteor?: boolean;
}

export interface HudSkillState {
  id: SkillKey;
  cd: number;
  maxCd: number;
  active: number;
}

export interface HudSnapshot {
  stage: number;
  endless: boolean;
  timeSec: number;
  duration: number;
  spawnRate: number;
  blue: number;
  red: number;
  castleHp?: number;
  castleMaxHp?: number;
  skills: HudSkillState[];
}

export interface BattleResult {
  win: boolean;
  endless: boolean;
  isSiege?: boolean;
  timeSec: number;
  stars: number;
  kills: number;
  killGold: number;
  unpaidGold: number;
}

export interface BattleCallbacks {
  getSave: () => SaveData;
  onGoldEarned: (delta: number) => void;
  onHud: (hud: HudSnapshot) => void;
  onFinish: (result: BattleResult) => void;
  onBanner?: (text: string) => void;
  onPlayerMove?: () => void;
}

const CELL = 12;
const GW = 36;
const GH = 65;
const AI_CELL = 48;
const AI_GW = 9;
const AI_GH = 16;
const INIT_SPR_POOL = 300;
const MAX_BLUE_UNITS = 380;
const MAX_RED_UNITS = 340;
const BLUE_SEP_DIST = 7.8;
const RED_COLLISION_SCALE = 1.2;
const RED_SEP_DIST = BLUE_SEP_DIST * RED_COLLISION_SCALE;
const BLUE_HIT_RAD = 6.75;
const RED_HIT_RAD = BLUE_HIT_RAD * RED_COLLISION_SCALE;
const COMBAT_HIT_DIST = BLUE_HIT_RAD + RED_HIT_RAD;
const RED_WALL_PAD = 5 * RED_COLLISION_SCALE;
const HERO_CLEAVE_DIST = (48 + (RED_HIT_RAD - BLUE_HIT_RAD)) * 1.3 * 0.8;
const HERO_BODY_RAD = 17;
const HERO_COLLIDE_DIST = HERO_BODY_RAD + RED_HIT_RAD;
const HERO_MIN_Y = 210;

const BARREL_19: Array<[number, number]> = [[0, 0]];
for (let a0 = 0; a0 < 6; a0++) {
  BARREL_19.push([Math.cos(a0 * 1.047) * 8, Math.sin(a0 * 1.047) * 5.2]);
}
for (let a1 = 0; a1 < 12; a1++) {
  BARREL_19.push([Math.cos(a1 * 0.5236) * 15, Math.sin(a1 * 0.5236) * 10.2]);
}

function swapPop<T>(arr: T[], i: number): void {
  const last = arr.pop();
  if (last !== undefined && i < arr.length) arr[i] = last;
}

export class BattleScene extends Phaser.Scene {
  private cb: BattleCallbacks;
  private ready = false;
  private mode: 'DEMO' | 'PLAYING' | 'RESULT' = 'DEMO';
  private activeStage = 1;
  private paused = false;
  private speedMult = 1;
  private shakeAmt = 0;
  private bossCount = 0;
  private nextBossSec = 99999;
  private overlordSec = 99999;
  private overlordSpawned = false;
  private nextEliteSec = 99999;
  private deepestRedY = 122;

  private spec: StageSpec;
  private timeSec = 0;
  private curSpawnRate = 0;
  private redSpawnSeq = 0;
  private canX = 210;
  private wheelRot = 0;
  private fireCD = 0;
  private barrels: [number, number, number] = [0, 0, 0];

  private blue: BlueUnit[] = [];
  private red: RedUnit[] = [];
  private heroes: HeroUnit[] = [];
  private rams: RamUnit[] = [];
  private castleVolleys: CastleVolley[] = [];
  private rings: RingFx[] = [];
  private pops: PopFx[] = [];
  private tracers: TracerFx[] = [];
  private bombs: BombDropFx[] = [];
  private pendingBombs: PendingBomb[] = [];
  private poisonClouds: PoisonCloud[] = [];
  private skillCDs: Record<SkillKey, number> = { freeze: 0, poison: 0, meteor: 0 };
  private freezeTimer = 0;

  private spAcc = 0;

  private lRope = 14;
  private cRope = 30;
  private turHP = 24;
  private turMax = 24;
  private turCD = 0;
  private turShellCD = 0;
  private shrine = 14;
  private bombAHP = 10;
  private bombAMax = 10;
  private bombDHP = 22;
  private bombDMax = 22;
  private castleHP = 0;
  private castleMaxHP = 0;
  private castleFlash = 0;
  private castleBossStage = 0;
  private castleVolleyCD = 6.5;
  private catapultHP = 13;
  private catapultMax = 13;
  private ramCharge = 16;
  private ramChargeMax = 16;

  private kills = 0;
  private goldAcc = 0;
  private goldPaid = 0;
  private hudAcc = 0;

  private keys: Record<string, boolean> = {};
  private dragging = false;

  private gridCap = 2048;
  private hA = new Int32Array(GW * GH);
  private nA = new Int32Array(2048);
  private bH = new Int32Array(GW * GH);
  private bN = new Int32Array(2048);
  private aiRH = new Int32Array(AI_GW * AI_GH);
  private aiRN = new Int32Array(2048);
  private aiBH = new Int32Array(AI_GW * AI_GH);
  private aiBN = new Int32Array(2048);

  private bgImg!: Phaser.GameObjects.Image;
  private underlayTex!: Phaser.Textures.CanvasTexture;
  private overlayTex!: Phaser.Textures.CanvasTexture;
  private overlayImg!: Phaser.GameObjects.Image;
  private castleTex!: Phaser.Textures.CanvasTexture;
  private castleImg!: Phaser.GameObjects.Image;
  private gatesImg!: Phaser.GameObjects.Image;
  private cannonTex!: Phaser.Textures.CanvasTexture;
  private cannonImg!: Phaser.GameObjects.Image;
  private aimGfx!: Phaser.GameObjects.Graphics;
  private underlayDirty = true;
  private castleDirty = true;
  private overlayHasContent = false;
  private overlayFrame = 0;

  private bluePool: Phaser.GameObjects.Image[] = [];
  private redPool: Phaser.GameObjects.Image[] = [];

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    sfx.unlock();
    if (this.mode === 'PLAYING' && !this.paused) {
      if (e.code === 'Digit1') this.castSkill(0);
      else if (e.code === 'Digit2') this.castSkill(1);
    }
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };
  private onPointerDown = (e: PointerEvent) => {
    if (this.mode !== 'PLAYING' || this.paused) return;
    sfx.unlock();
    this.dragging = true;
    this.moveCannonClient(e.clientX);
  };
  private onPointerMove = (e: PointerEvent) => {
    if (this.dragging && this.mode === 'PLAYING' && !this.paused) {
      this.moveCannonClient(e.clientX);
    }
  };
  private onPointerUp = () => {
    this.dragging = false;
  };
  private onBlur = () => {
    this.keys = {};
    this.dragging = false;
  };

  constructor(cb: BattleCallbacks) {
    super('BattleScene');
    this.cb = cb;
    const s = cb.getSave();
    this.activeStage = s.stage;
    this.spec = getSpec(s.stage, s.hard, s.upg.gold, s.mode === 'endless');
  }

  create(): void {
    this.createBlueSoldierTexture('unit-blue');
    this.createRedSoldierTexture('unit-red', 1);
    this.createRedSoldierTexture('unit-red-2', 2);
    this.createRedSoldierTexture('unit-red-3', 3);
    this.createRedSoldierTexture('unit-red-4', 4);
    this.bakeBgTexture(0);
    this.bakeBgTexture(1);
    this.bakeBgTexture(2);
    this.bakeBgTexture(3);
    this.bakeBgTexture(4);

    this.bgImg = this.add.image(W * 0.5, H * 0.5, `bg-${this.spec.ti}`).setDepth(0);

    const uTex = this.textures.createCanvas('underlay', W, H);
    const oTex = this.textures.createCanvas('overlay', W, H);
    const cTex = this.textures.createCanvas('castle-layer', W, 210);
    const canTex = this.textures.createCanvas('cannon-spr', 96, 112);
    if (!uTex || !oTex || !cTex || !canTex) return;
    this.underlayTex = uTex;
    this.overlayTex = oTex;
    this.castleTex = cTex;
    this.cannonTex = canTex;

    this.add.image(W * 0.5, H * 0.5, 'underlay').setDepth(5);
    this.castleImg = this.add.image(W * 0.5, 105, 'castle-layer').setDepth(17).setVisible(this.spec.ti === 4);
    this.gatesImg = this.add.image(W * 0.5, H * 0.5, this.ensureGatesTexture(this.spec.ti, this.spec.neck)).setDepth(18);
    this.aimGfx = this.add.graphics().setDepth(19);
    this.overlayImg = this.add.image(W * 0.5, H * 0.5, 'overlay').setDepth(20).setVisible(false);
    this.cannonImg = this.add.image(W * 0.5, CAN_Y, 'cannon-spr').setOrigin(0.5, 66 / 112).setDepth(22);

    for (let i = 0; i < INIT_SPR_POOL; i++) {
      this.redPool.push(this.add.image(-50, -50, 'unit-red').setOrigin(0.5, 0.82).setDepth(10).setVisible(false));
      this.bluePool.push(this.add.image(-50, -50, 'unit-blue').setOrigin(0.5, 0.82).setDepth(10).setVisible(false));
    }

    const canvas = this.game?.canvas;
    if (canvas) canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (canvas) canvas.removeEventListener('pointerdown', this.onPointerDown);
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
      window.removeEventListener('pointercancel', this.onPointerUp);
      window.removeEventListener('keydown', this.onKeyDown);
      window.removeEventListener('keyup', this.onKeyUp);
      window.removeEventListener('blur', this.onBlur);
    });

    this.ready = true;
    if (this.mode === 'PLAYING') {
      this.setupBattle(this.activeStage, false);
    } else {
      this.startDemo(this.activeStage);
    }
  }

  public startDemo(stage: number): void {
    this.activeStage = stage;
    this.mode = 'DEMO';
    this.paused = false;
    this.dragging = false;
    this.keys = {};
    this.setupBattle(stage, true);
  }

  public startBattle(stage: number): void {
    this.activeStage = stage;
    this.mode = 'PLAYING';
    this.paused = false;
    this.dragging = false;
    this.keys = {};
    this.setupBattle(stage, false);
  }

  public setPaused(p: boolean): void {
    if (this.mode !== 'PLAYING') {
      this.paused = false;
      return;
    }
    this.paused = p;
    if (p) {
      this.dragging = false;
      this.keys = {};
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setSpeed(mult: number): void {
    this.speedMult = mult > 1.2 ? 1.5 : 1;
  }

  public getSpeed(): number {
    return this.speedMult;
  }

  public castSkill(slotIdx: number): boolean {
    if (this.mode !== 'PLAYING' || this.paused) return false;
    const s = this.cb.getSave();
    const id = s.equippedSkills[slotIdx];
    if (!id || this.skillCDs[id] > 0) return false;
    const def = SKILL_MAP[id];
    const sk = getSkillStats(id, s.skillLv[id] ?? 1);
    const sp = this.spec;
    this.skillCDs[id] = def.cd;
    this.hudAcc = 1;

    if (id === 'freeze') {
      this.freezeTimer = sk.dur;
      let fKills = 0;
      for (let i = 0; i < this.red.length; i++) {
        const rr = this.red[i];
        if (rr.dead) continue;
        if (!rr.isBoss || rr.hp <= sk.freezeDmg) {
          rr.hp -= sk.freezeDmg;
          if (rr.hp <= 0) {
            rr.dead = true;
            fKills++;
            this.awardSpecialKill(rr, false, '빙결 ');
          }
        }
      }
      if (fKills > 0) {
        this.kills += fKills;
        this.goldAcc += fKills * sp.goldPerKill;
      }
      this.rings.push({ x: W * 0.5, y: NECK_Y - 60, r: 12, max: 170, col: '#38bdf8' });
      this.addPop(W * 0.5, NECK_Y - 70, fKills > 0 ? `❄️ 빙결! ${fKills}처치` : '❄️ 전장 동결!', '#7dd3fc');
      sfx.skillFreeze();
      this.addShake(3.2);
      const durTxt = sk.dur.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
      this.cb.onBanner?.(`❄️ 혹한의 동결! 적군 ${durTxt}초 빙결!`);
      return true;
    }

    if (id === 'poison') {
      const target = this.pickBombTarget(sk.poisonRadius);
      this.bombs.push({
        tx: target.x,
        ty: target.y,
        t: 0,
        dur: 0.4,
        dmg: sk.poisonTickDmg,
        radius: sk.poisonRadius,
        triple: false,
        poisonDur: sk.dur,
        poisonTickDmg: sk.poisonTickDmg,
      });
      this.rings.push({ x: this.canX, y: CAN_Y - 12, r: 8, max: 54, col: '#4ade80' });
      this.addPop(this.canX, CAN_Y - 40, '☠️ 독가스 투하!', '#bef264');
      sfx.skillPoison();
      this.addShake(2.4);
      const durTxt = sk.dur.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
      this.cb.onBanner?.(`☠️ 독가스 폭탄! ${durTxt}초간 범위 독성 피해!`);
      return true;
    }

    const cycle = sp.endless ? 0 : Math.floor((s.stage - 1) / 5);
    const mDmg = 5 + cycle + sk.meteorBonusDmg;
    const mRad = sk.meteorRadius;
    this.launchBomb(mDmg, mRad, true, true);
    for (let mi = 1; mi < sk.meteorCount; mi++) {
      this.pendingBombs.push({
        delay: 0.26 * mi,
        dmg: mDmg,
        radius: mRad,
        triple: true,
        seq: mi + 1,
        meteor: true,
      });
    }
    sfx.skillMeteor();
    this.addShake(5.0);
    this.cb.onBanner?.(`☄️ 왕실 운석 폭격 ${sk.meteorCount}연발!`);
    return true;
  }

  private addShake(amount: number): void {
    if (this.mode !== 'PLAYING') return;
    this.shakeAmt = Math.min(8, Math.max(this.shakeAmt, amount));
  }

  private moveCannonClient(clientX: number): void {
    const canvas = this.game?.canvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
    const canScale = projectPoint(W * 0.5, CAN_Y).s;
    const wx = W * 0.5 + (sx - W * 0.5) / Math.max(0.5, canScale);
    const prev = this.canX;
    this.canX = Math.max(66, Math.min(354, wx));
    this.wheelRot += (this.canX - prev) * 0.12;
    if (Math.abs(this.canX - prev) > 2) {
      this.cb.onPlayerMove?.();
    }
  }

  private createBlueSoldierTexture(key: string): void {
    if (this.textures.exists(key)) return;
    const tex = this.textures.createCanvas(key, 24, 30);
    if (!tex) return;
    const g = tex.getContext();

    // Ground contact shadow (foreshortened 2.5D ellipse)
    g.fillStyle = 'rgba(0,0,0,0.34)';
    g.beginPath();
    g.ellipse(12, 25, 6.8, 3.0, 0, 0, Math.PI * 2);
    g.fill();

    // Armored boots
    g.fillStyle = '#0f172a';
    rRect(g, 8.2, 21.5, 3.1, 4.2, 1.2);
    g.fill();
    rRect(g, 12.7, 21.5, 3.1, 4.2, 1.2);
    g.fill();

    // Upright spear / blade tip on right side (facing up-field)
    g.strokeStyle = '#cbd5e1';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(18.5, 20);
    g.lineTo(19.5, 5.5);
    g.stroke();
    g.fillStyle = '#e0f2fe';
    g.beginPath();
    g.moveTo(19.5, 2.5);
    g.lineTo(21.4, 7.2);
    g.lineTo(17.7, 7.2);
    g.closePath();
    g.fill();

    // Buckler shield rim on left side
    g.fillStyle = '#1d4ed8';
    g.strokeStyle = '#fbbf24';
    g.lineWidth = 1.2;
    g.beginPath();
    g.ellipse(5.8, 17, 2.6, 4.4, -0.15, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    // 2.5D rear-view torso & flowing royal blue cape
    const capeGrad = g.createLinearGradient(12, 11, 12, 23);
    capeGrad.addColorStop(0, '#3b82f6');
    capeGrad.addColorStop(0.55, '#1d4ed8');
    capeGrad.addColorStop(1, '#172554');
    g.fillStyle = capeGrad;
    g.beginPath();
    g.moveTo(7.2, 12.2);
    g.lineTo(16.8, 12.2);
    g.lineTo(18.0, 22.8);
    g.lineTo(6.0, 22.8);
    g.closePath();
    g.fill();

    // Gold cape hem & shoulder armor pauldrons
    g.fillStyle = '#93c5fd';
    g.fillRect(6.8, 21.2, 10.4, 1.2);
    g.fillStyle = '#cbd5e1';
    g.beginPath();
    g.ellipse(7.5, 13.0, 2.7, 2.2, 0, 0, Math.PI * 2);
    g.ellipse(16.5, 13.0, 2.7, 2.2, 0, 0, Math.PI * 2);
    g.fill();

    // 3D Knight helmet (seen slightly from behind/top)
    g.fillStyle = '#1e3a8a';
    g.beginPath();
    g.arc(12, 9.8, 5.2, 0, Math.PI * 2);
    g.fill();
    const helmGrad = g.createRadialGradient(10.4, 7.6, 0.8, 12, 9.4, 5.2);
    helmGrad.addColorStop(0, '#e0f2fe');
    helmGrad.addColorStop(0.5, '#60a5fa');
    helmGrad.addColorStop(1, '#1e40af');
    g.fillStyle = helmGrad;
    g.beginPath();
    g.arc(12, 9.1, 4.9, 0, Math.PI * 2);
    g.fill();

    // Crest plume on top of helmet
    g.fillStyle = '#fde047';
    g.beginPath();
    g.ellipse(12, 4.6, 1.6, 2.6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(10.3, 7.3, 1.3, 0, Math.PI * 2);
    g.fill();

    tex.refresh();
  }

  private createRedSoldierTexture(key: string, tier: 1 | 2 | 3 | 4): void {
    if (this.textures.exists(key)) return;
    const tex = this.textures.createCanvas(key, 26, 32);
    if (!tex) return;
    const g = tex.getContext();

    const bodyDark = tier === 4 ? '#064e3b' : tier === 2 ? '#7c2d12' : '#450a0a';
    const bodyMain = tier === 4 ? '#16a34a' : tier === 2 ? '#f97316' : tier === 3 ? '#dc2626' : '#ef4444';
    const bodyHi = tier === 4 ? '#86efac' : tier === 2 ? '#fed7aa' : tier === 3 ? '#fde047' : '#fca5a5';
    const trim = tier === 4 ? '#4ade80' : tier === 3 ? '#facc15' : tier === 2 ? '#fdba74' : '#94a3b8';

    // Ground contact shadow
    g.fillStyle = 'rgba(0,0,0,0.36)';
    g.beginPath();
    g.ellipse(13, 27, 7.4, 3.2, 0, 0, Math.PI * 2);
    g.fill();

    // Tier 3 & 4 cape billowing behind
    if (tier >= 3) {
      g.fillStyle = tier === 4 ? '#14532d' : '#7f1d1d';
      g.beginPath();
      g.moveTo(6.5, 13);
      g.lineTo(19.5, 13);
      g.lineTo(22.2, 26);
      g.lineTo(3.8, 26);
      g.closePath();
      g.fill();
    }

    // Boots
    g.fillStyle = '#111827';
    rRect(g, 8.5, 22.8, 3.5, 4.5, 1.2);
    g.fill();
    rRect(g, 14.0, 22.8, 3.5, 4.5, 1.2);
    g.fill();

    // Weapon on right hand
    g.strokeStyle = tier === 4 ? '#86efac' : tier === 3 ? '#fde047' : '#cbd5e1';
    g.lineWidth = tier >= 3 ? 2.0 : 1.6;
    g.beginPath();
    g.moveTo(20.4, 21.5);
    g.lineTo(22.2, 10.5);
    g.stroke();
    g.fillStyle = tier === 4 ? '#bbf7d0' : tier === 3 ? '#fef08a' : '#e2e8f0';
    g.beginPath();
    g.moveTo(22.2, 8.2);
    g.lineTo(24.5, 12.6);
    g.lineTo(20.0, 12.6);
    g.closePath();
    g.fill();

    // 2.5D upright armored chestplate (front view facing player)
    const torsoGrad = g.createLinearGradient(8, 12, 18, 24);
    torsoGrad.addColorStop(0, bodyMain);
    torsoGrad.addColorStop(1, bodyDark);
    g.fillStyle = torsoGrad;
    rRect(g, 7.2, 13.0, 11.6, 10.6, 3.2);
    g.fill();
    g.strokeStyle = trim;
    g.lineWidth = tier >= 3 ? 1.4 : 1.0;
    g.stroke();

    // Belt buckle
    g.fillStyle = '#1e293b';
    g.fillRect(7.4, 20.4, 11.2, 2.0);
    g.fillStyle = trim;
    g.fillRect(11.6, 20.1, 2.8, 2.5);

    // Shoulder pauldrons
    g.fillStyle = tier === 4 ? '#22c55e' : tier === 3 ? '#f59e0b' : bodyDark;
    g.beginPath();
    g.ellipse(7.0, 14.6, 3.0, 2.4, 0, 0, Math.PI * 2);
    g.ellipse(19.0, 14.6, 3.0, 2.4, 0, 0, Math.PI * 2);
    g.fill();

    // Shield on left arm for tier 2, 3 & 4
    if (tier >= 2) {
      g.fillStyle = tier === 4 ? '#064e3b' : tier === 3 ? '#7f1d1d' : '#431407';
      g.strokeStyle = trim;
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(3.2, 15.0);
      g.lineTo(8.8, 15.0);
      g.lineTo(8.4, 21.8);
      g.lineTo(6.0, 24.4);
      g.lineTo(3.6, 21.8);
      g.closePath();
      g.fill();
      g.stroke();
    }

    // Horns for tier 2, 3 & 4, iron spike for tier 1
    if (tier >= 2) {
      g.fillStyle = tier === 4 ? '#bbf7d0' : tier === 3 ? '#fef08a' : '#e2e8f0';
      g.beginPath();
      g.moveTo(8.6, 8.0);
      g.lineTo(4.4, 3.0);
      g.lineTo(10.6, 6.2);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(17.4, 8.0);
      g.lineTo(21.6, 3.0);
      g.lineTo(15.4, 6.2);
      g.closePath();
      g.fill();
    } else {
      g.fillStyle = '#cbd5e1';
      g.beginPath();
      g.moveTo(13, 2.2);
      g.lineTo(14.8, 6.6);
      g.lineTo(11.2, 6.6);
      g.closePath();
      g.fill();
    }

    // 3D Helmet head
    g.fillStyle = bodyDark;
    g.beginPath();
    g.arc(13, 10.2, 5.4, 0, Math.PI * 2);
    g.fill();
    const hGrad = g.createRadialGradient(11.4, 8.2, 0.8, 13, 9.8, 5.3);
    hGrad.addColorStop(0, bodyHi);
    hGrad.addColorStop(0.55, bodyMain);
    hGrad.addColorStop(1, bodyDark);
    g.fillStyle = hGrad;
    g.beginPath();
    g.arc(13, 9.7, 5.0, 0, Math.PI * 2);
    g.fill();
    if (tier >= 3) {
      g.strokeStyle = tier === 4 ? '#4ade80' : '#facc15';
      g.lineWidth = 1.2;
      g.stroke();
    }

    // Dark visor slit + glowing eyes looking toward player
    g.fillStyle = '#0f172a';
    rRect(g, 9.3, 9.4, 7.4, 2.8, 1.1);
    g.fill();
    g.fillStyle = tier === 4 ? '#bef264' : tier === 3 ? '#fef08a' : tier === 2 ? '#fdba74' : '#fee2e2';
    g.fillRect(10.4, 10.1, 1.9, 1.5);
    g.fillRect(13.7, 10.1, 1.9, 1.5);

    tex.refresh();
  }

  private draw3DWallStrip(
    ctx: CanvasRenderingContext2D,
    wx1: number,
    wy1: number,
    wx2: number,
    wy2: number,
    thick: number,
    height: number,
    topCol: string,
    frontCol: string,
    sideCol: string,
  ): void {
    const pTopL = projectPoint(wx1 - thick, wy1);
    const pTopR = projectPoint(wx2 + thick, wy1);
    const pBotL = projectPoint(wx1 - thick, wy2);
    const pBotR = projectPoint(wx2 + thick, wy2);
    const hTop = height * pTopL.s;
    const hBot = height * pBotL.s;

    // Ground drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.moveTo(pTopL.x + 3, pTopL.y + 2);
    ctx.lineTo(pTopR.x + 6, pTopR.y + 3);
    ctx.lineTo(pBotR.x + 8, pBotR.y + 5);
    ctx.lineTo(pBotL.x + 3, pBotL.y + 4);
    ctx.closePath();
    ctx.fill();

    // Left / right visible side wall faces
    ctx.fillStyle = sideCol;
    ctx.beginPath();
    ctx.moveTo(pTopL.x, pTopL.y - hTop);
    ctx.lineTo(pBotL.x, pBotL.y - hBot);
    ctx.lineTo(pBotL.x, pBotL.y);
    ctx.lineTo(pTopL.x, pTopL.y);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(pTopR.x, pTopR.y - hTop);
    ctx.lineTo(pBotR.x, pBotR.y - hBot);
    ctx.lineTo(pBotR.x, pBotR.y);
    ctx.lineTo(pTopR.x, pTopR.y);
    ctx.closePath();
    ctx.fill();

    // Front face facing the player
    ctx.fillStyle = frontCol;
    ctx.beginPath();
    ctx.moveTo(pBotL.x, pBotL.y - hBot);
    ctx.lineTo(pBotR.x, pBotR.y - hBot);
    ctx.lineTo(pBotR.x, pBotR.y);
    ctx.lineTo(pBotL.x, pBotL.y);
    ctx.closePath();
    ctx.fill();

    // Beveled top cap
    ctx.fillStyle = topCol;
    ctx.beginPath();
    ctx.moveTo(pTopL.x, pTopL.y - hTop);
    ctx.lineTo(pTopR.x, pTopR.y - hTop);
    ctx.lineTo(pBotR.x, pBotR.y - hBot);
    ctx.lineTo(pBotL.x, pBotL.y - hBot);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  private bakeBgTexture(ti: number): void {
    const key = `bg-${ti}`;
    if (this.textures.exists(key)) return;
    const tex = this.textures.createCanvas(key, W, H);
    if (!tex) return;
    const bgCtx = tex.getContext();

    // 1. Atmospheric 3D horizon sky & surrounding valley/chasm backdrop
    const skyGrad = bgCtx.createLinearGradient(0, 0, 0, H);
    if (ti === 0) {
      skyGrad.addColorStop(0, '#0c1c36');
      skyGrad.addColorStop(0.14, '#1e40af');
      skyGrad.addColorStop(0.23, '#7dd3fc');
      skyGrad.addColorStop(0.28, '#e0f2fe');
      skyGrad.addColorStop(0.55, '#cbd5e1');
      skyGrad.addColorStop(1, '#94a3b8');
    } else if (ti === 1) {
      skyGrad.addColorStop(0, '#0f172a');
      skyGrad.addColorStop(0.13, '#451a03');
      skyGrad.addColorStop(0.22, '#b45309');
      skyGrad.addColorStop(0.28, '#f59e0b');
      skyGrad.addColorStop(0.45, '#334155');
      skyGrad.addColorStop(1, '#0f172a');
    } else if (ti === 2) {
      skyGrad.addColorStop(0, '#02040a');
      skyGrad.addColorStop(0.15, '#1e1b4b');
      skyGrad.addColorStop(0.25, '#312e81');
      skyGrad.addColorStop(0.36, '#0f172a');
      skyGrad.addColorStop(1, '#020617');
    } else if (ti === 4) {
      skyGrad.addColorStop(0, '#0a1024');
      skyGrad.addColorStop(0.14, '#1e293b');
      skyGrad.addColorStop(0.24, '#7c2d12');
      skyGrad.addColorStop(0.35, '#1e1b24');
      skyGrad.addColorStop(0.7, '#0f172a');
      skyGrad.addColorStop(1, '#090d16');
    } else {
      skyGrad.addColorStop(0, '#120408');
      skyGrad.addColorStop(0.14, '#450a0a');
      skyGrad.addColorStop(0.24, '#9a3412');
      skyGrad.addColorStop(0.34, '#291512');
      skyGrad.addColorStop(0.7, '#1c0c0a');
      skyGrad.addColorStop(1, '#0c0505');
    }
    bgCtx.fillStyle = skyGrad;
    bgCtx.fillRect(0, 0, W, H);

    // Distant horizon landscape silhouettes (mountains / citadel spires / abyssal moon / volcanic caldera / imperial siege ramparts)
    if (ti === 0) {
      bgCtx.fillStyle = '#334155';
      bgCtx.beginPath();
      bgCtx.moveTo(0, 172);
      bgCtx.lineTo(36, 114);
      bgCtx.lineTo(84, 146);
      bgCtx.lineTo(138, 96);
      bgCtx.lineTo(192, 134);
      bgCtx.lineTo(258, 92);
      bgCtx.lineTo(318, 138);
      bgCtx.lineTo(376, 108);
      bgCtx.lineTo(W, 158);
      bgCtx.lineTo(W, 180);
      bgCtx.lineTo(0, 180);
      bgCtx.closePath();
      bgCtx.fill();

      // Snow caps on distant peaks
      bgCtx.fillStyle = '#e0f2fe';
      const peaks = [
        [36, 114, 18],
        [138, 96, 22],
        [258, 92, 24],
        [376, 108, 20],
      ];
      for (const [px, py, pw] of peaks) {
        bgCtx.beginPath();
        bgCtx.moveTo(px, py);
        bgCtx.lineTo(px + pw, py + pw * 0.85);
        bgCtx.lineTo(px + pw * 0.25, py + pw * 0.62);
        bgCtx.lineTo(px - pw * 0.2, py + pw * 0.82);
        bgCtx.lineTo(px - pw, py + pw * 0.85);
        bgCtx.closePath();
        bgCtx.fill();
      }
    } else if (ti === 1) {
      // Sunset sun glow + distant desert mesas & battlements
      const sunGrad = bgCtx.createRadialGradient(W * 0.5, 136, 6, W * 0.5, 136, 115);
      sunGrad.addColorStop(0, 'rgba(254,240,138,0.65)');
      sunGrad.addColorStop(0.5, 'rgba(245,158,11,0.22)');
      sunGrad.addColorStop(1, 'rgba(245,158,11,0)');
      bgCtx.fillStyle = sunGrad;
      bgCtx.fillRect(0, 40, W, 160);

      bgCtx.fillStyle = '#451a03';
      bgCtx.beginPath();
      bgCtx.moveTo(0, 168);
      bgCtx.lineTo(24, 126);
      bgCtx.lineTo(76, 126);
      bgCtx.lineTo(96, 152);
      bgCtx.lineTo(324, 152);
      bgCtx.lineTo(346, 122);
      bgCtx.lineTo(396, 122);
      bgCtx.lineTo(W, 164);
      bgCtx.lineTo(W, 182);
      bgCtx.lineTo(0, 182);
      bgCtx.closePath();
      bgCtx.fill();
    } else if (ti === 2) {
      // Abyssal night moon & glowing arcane chasm mist
      const moonGrad = bgCtx.createRadialGradient(W * 0.5, 116, 4, W * 0.5, 116, 95);
      moonGrad.addColorStop(0, 'rgba(196,181,253,0.75)');
      moonGrad.addColorStop(0.35, 'rgba(99,102,241,0.30)');
      moonGrad.addColorStop(1, 'rgba(30,27,75,0)');
      bgCtx.fillStyle = moonGrad;
      bgCtx.fillRect(0, 30, W, 170);

      // Stars
      bgCtx.fillStyle = 'rgba(224,231,255,0.6)';
      for (let st = 0; st < 28; st++) {
        const sx = ((st * 73 + 19) % (W - 20)) + 10;
        const sy = ((st * 37 + 11) % 125) + 12;
        bgCtx.fillRect(sx, sy, st % 3 === 0 ? 2 : 1.3, st % 3 === 0 ? 2 : 1.3);
      }

      // Deep chasm glowing mist lines on left & right of bridge
      const chasmL = bgCtx.createLinearGradient(0, 220, 0, H);
      chasmL.addColorStop(0, 'rgba(56,189,248,0.12)');
      chasmL.addColorStop(0.5, 'rgba(99,102,241,0.08)');
      chasmL.addColorStop(1, 'rgba(15,23,42,0)');
      bgCtx.fillStyle = chasmL;
      bgCtx.fillRect(0, 200, W, H - 200);
    } else if (ti === 4) {
      // Stormy siege twilight sky + flanking distant citadel towers & siege braziers
      const duskGrad = bgCtx.createRadialGradient(W * 0.5, 134, 12, W * 0.5, 134, 165);
      duskGrad.addColorStop(0, 'rgba(245,158,11,0.45)');
      duskGrad.addColorStop(0.5, 'rgba(153,27,27,0.24)');
      duskGrad.addColorStop(1, 'rgba(0,0,0,0)');
      bgCtx.fillStyle = duskGrad;
      bgCtx.fillRect(0, 20, W, 180);

      bgCtx.fillStyle = '#1e293b';
      bgCtx.beginPath();
      bgCtx.moveTo(0, 174);
      bgCtx.lineTo(18, 120);
      bgCtx.lineTo(54, 120);
      bgCtx.lineTo(72, 150);
      bgCtx.lineTo(348, 150);
      bgCtx.lineTo(366, 120);
      bgCtx.lineTo(402, 120);
      bgCtx.lineTo(W, 174);
      bgCtx.lineTo(W, 186);
      bgCtx.lineTo(0, 186);
      bgCtx.closePath();
      bgCtx.fill();

      // Glowing siege braziers along outer chasm flanks
      for (const [bx, by] of [
        [24, 240],
        [396, 240],
        [20, 410],
        [400, 410],
      ]) {
        const bGlow = bgCtx.createRadialGradient(bx, by, 2, bx, by, 24);
        bGlow.addColorStop(0, 'rgba(251,191,36,0.72)');
        bGlow.addColorStop(0.5, 'rgba(234,88,12,0.3)');
        bGlow.addColorStop(1, 'rgba(0,0,0,0)');
        bgCtx.fillStyle = bGlow;
        bgCtx.fillRect(bx - 24, by - 24, 48, 48);
        bgCtx.fillStyle = '#f97316';
        bgCtx.beginPath();
        bgCtx.arc(bx, by, 4, 0, Math.PI * 2);
        bgCtx.fill();
      }
    } else {
      // Volcanic ember glow + jagged obsidian volcanoes + lava fissures in chasm
      const caldera = bgCtx.createRadialGradient(W * 0.5, 130, 8, W * 0.5, 130, 150);
      caldera.addColorStop(0, 'rgba(251,146,60,0.55)');
      caldera.addColorStop(0.45, 'rgba(220,38,38,0.26)');
      caldera.addColorStop(1, 'rgba(0,0,0,0)');
      bgCtx.fillStyle = caldera;
      bgCtx.fillRect(0, 20, W, 180);

      bgCtx.fillStyle = '#271210';
      bgCtx.beginPath();
      bgCtx.moveTo(0, 172);
      bgCtx.lineTo(38, 108);
      bgCtx.lineTo(74, 142);
      bgCtx.lineTo(130, 102);
      bgCtx.lineTo(166, 102);
      bgCtx.lineTo(205, 146);
      bgCtx.lineTo(266, 98);
      bgCtx.lineTo(298, 98);
      bgCtx.lineTo(346, 138);
      bgCtx.lineTo(386, 112);
      bgCtx.lineTo(W, 162);
      bgCtx.lineTo(W, 184);
      bgCtx.lineTo(0, 184);
      bgCtx.closePath();
      bgCtx.fill();

      // Glowing magma veins along chasm flanks
      bgCtx.strokeStyle = 'rgba(249,115,22,0.45)';
      bgCtx.lineWidth = 3;
      const veins = [
        [18, 220, 44, 340, 16, 480],
        [402, 230, 376, 360, 404, 510],
        [14, 520, 34, 640, 10, 740],
        [406, 540, 386, 650, 410, 745],
      ];
      for (const [x1, y1, x2, y2, x3, y3] of veins) {
        bgCtx.beginPath();
        bgCtx.moveTo(x1, y1);
        bgCtx.lineTo(x2, y2);
        bgCtx.lineTo(x3, y3);
        bgCtx.stroke();
      }
    }

    // 2. Sample projected road edges along Y
    const leftPts: Array<{ x: number; y: number; s: number; wy: number }> = [];
    const rightPts: Array<{ x: number; y: number; s: number; wy: number }> = [];
    for (let y = MAP_TOP; y <= H; y += 6) {
      const b = wallBounds(ti, y);
      const pL = projectPoint(b[0], y);
      const pR = projectPoint(b[1], y);
      leftPts.push({ ...pL, wy: y });
      rightPts.push({ ...pR, wy: y });
    }

    // 3. 3D Extruded Outer Cliff / Bridge Drop Wall underneath road edges
    const dropPx = ti === 2 ? 34 : 20;
    bgCtx.fillStyle = ti === 0 ? '#64748b' : ti === 1 ? '#1e293b' : '#111827';
    // Left outer cliff face
    bgCtx.beginPath();
    bgCtx.moveTo(leftPts[0].x - 6 * leftPts[0].s, leftPts[0].y);
    for (let i = 1; i < leftPts.length; i++) {
      bgCtx.lineTo(leftPts[i].x - 6 * leftPts[i].s, leftPts[i].y);
    }
    for (let i = leftPts.length - 1; i >= 0; i--) {
      bgCtx.lineTo(leftPts[i].x - (14 + (ti === 2 ? 4 : 10)) * leftPts[i].s, leftPts[i].y + dropPx * leftPts[i].s);
    }
    bgCtx.closePath();
    bgCtx.fill();

    // Right outer cliff face
    bgCtx.beginPath();
    bgCtx.moveTo(rightPts[0].x + 6 * rightPts[0].s, rightPts[0].y);
    for (let i = 1; i < rightPts.length; i++) {
      bgCtx.lineTo(rightPts[i].x + 6 * rightPts[i].s, rightPts[i].y);
    }
    for (let i = rightPts.length - 1; i >= 0; i--) {
      bgCtx.lineTo(rightPts[i].x + (14 + (ti === 2 ? 4 : 10)) * rightPts[i].s, rightPts[i].y + dropPx * rightPts[i].s);
    }
    bgCtx.closePath();
    bgCtx.fill();

    // Theme 2 bridge support piers plunging into the abyss
    if (ti === 2) {
      for (const py of [235, 345, 455, 585]) {
        const b = wallBounds(ti, py);
        const pL = projectPoint(b[0] - 4, py);
        const pR = projectPoint(b[1] + 4, py);
        bgCtx.fillStyle = '#1e293b';
        bgCtx.fillRect(pL.x - 16 * pL.s, pL.y + 4, 14 * pL.s, 72 * pL.s);
        bgCtx.fillRect(pR.x + 2 * pR.s, pR.y + 4, 14 * pR.s, 72 * pR.s);
        bgCtx.fillStyle = '#334155';
        bgCtx.fillRect(pL.x - 16 * pL.s, pL.y + 4, 5 * pL.s, 72 * pL.s);
        bgCtx.fillRect(pR.x + 2 * pR.s, pR.y + 4, 5 * pR.s, 72 * pR.s);
      }
    }

    // Theme 0 snowy rocky embankments & layered 2.5D snow-dusted pine trees on sides
    if (ti === 0) {
      const trees = [
        [32, 224, 0.72],
        [388, 236, 0.72],
        [28, 312, 0.8],
        [392, 322, 0.8],
        [48, 396, 0.9],
        [372, 408, 0.9],
        [22, 530, 1.02],
        [398, 540, 1.02],
      ];
      for (const [tx, ty, ts] of trees) {
        // Ground shadow
        bgCtx.fillStyle = 'rgba(30,58,95,0.22)';
        bgCtx.beginPath();
        bgCtx.ellipse(tx + 3 * ts, ty + 2 * ts, 11 * ts, 4.2 * ts, 0, 0, Math.PI * 2);
        bgCtx.fill();
        // Trunk
        bgCtx.fillStyle = '#4a2e18';
        bgCtx.fillRect(tx - 2.2 * ts, ty - 4 * ts, 4.4 * ts, 6 * ts);
        // 3 stacked pine tiers with snow caps
        const tiers = [
          { yOff: -3, w: 13, h: 12 },
          { yOff: -11, w: 10.5, h: 11 },
          { yOff: -18, w: 7.5, h: 10 },
        ];
        for (const tr of tiers) {
          bgCtx.fillStyle = '#14532d';
          bgCtx.beginPath();
          bgCtx.moveTo(tx, ty + (tr.yOff - tr.h) * ts);
          bgCtx.lineTo(tx + tr.w * ts, ty + tr.yOff * ts);
          bgCtx.lineTo(tx - tr.w * ts, ty + tr.yOff * ts);
          bgCtx.closePath();
          bgCtx.fill();
          bgCtx.fillStyle = '#1e3a5f';
          bgCtx.beginPath();
          bgCtx.moveTo(tx, ty + (tr.yOff - tr.h) * ts);
          bgCtx.lineTo(tx + tr.w * ts, ty + tr.yOff * ts);
          bgCtx.lineTo(tx, ty + tr.yOff * ts);
          bgCtx.closePath();
          bgCtx.fill();
          bgCtx.fillStyle = '#e0f2fe';
          bgCtx.beginPath();
          bgCtx.moveTo(tx, ty + (tr.yOff - tr.h) * ts);
          bgCtx.lineTo(tx + tr.w * 0.56 * ts, ty + (tr.yOff - tr.h * 0.45) * ts);
          bgCtx.lineTo(tx - tr.w * 0.56 * ts, ty + (tr.yOff - tr.h * 0.45) * ts);
          bgCtx.closePath();
          bgCtx.fill();
        }
      }
    }

    // 4. Playable 3D Perspective Road Floor Polygon
    const traceRoad = () => {
      bgCtx.beginPath();
      bgCtx.moveTo(leftPts[0].x, leftPts[0].y);
      for (let i = 1; i < leftPts.length; i++) bgCtx.lineTo(leftPts[i].x, leftPts[i].y);
      for (let i = rightPts.length - 1; i >= 0; i--) bgCtx.lineTo(rightPts[i].x, rightPts[i].y);
      bgCtx.closePath();
    };

    const floorGrad = bgCtx.createLinearGradient(0, leftPts[0].y, 0, H);
    if (ti === 0) {
      floorGrad.addColorStop(0, '#9e7d5e');
      floorGrad.addColorStop(0.35, '#c2996f');
      floorGrad.addColorStop(0.75, '#d8ae80');
      floorGrad.addColorStop(1, '#e3bc8f');
    } else if (ti === 1) {
      floorGrad.addColorStop(0, '#8c765a');
      floorGrad.addColorStop(0.35, '#b69b75');
      floorGrad.addColorStop(0.75, '#cfb38a');
      floorGrad.addColorStop(1, '#dcc29a');
    } else if (ti === 2) {
      floorGrad.addColorStop(0, '#4b5563');
      floorGrad.addColorStop(0.35, '#6b7280');
      floorGrad.addColorStop(0.75, '#9ca3af');
      floorGrad.addColorStop(1, '#aeb6c2');
    } else if (ti === 4) {
      floorGrad.addColorStop(0, '#3f3f46');
      floorGrad.addColorStop(0.35, '#52525b');
      floorGrad.addColorStop(0.75, '#71717a');
      floorGrad.addColorStop(1, '#78716c');
    } else {
      floorGrad.addColorStop(0, '#443330');
      floorGrad.addColorStop(0.35, '#5c433c');
      floorGrad.addColorStop(0.75, '#78574c');
      floorGrad.addColorStop(1, '#8c6658');
    }
    traceRoad();
    bgCtx.fillStyle = floorGrad;
    bgCtx.fill();

    // Perspective ground tiling & converging tracks clipped to road
    bgCtx.save();
    traceRoad();
    bgCtx.clip();

    // Perspective horizontal stone/plank courses (spacing compresses toward top!)
    bgCtx.strokeStyle =
      ti === 2 || ti === 4 ? 'rgba(15,23,42,0.24)' : ti === 3 ? 'rgba(24,10,8,0.28)' : 'rgba(69,36,12,0.16)';
    bgCtx.lineWidth = 1.2;
    for (let wy = MAP_TOP + 22; wy < H; wy += 28) {
      const b = wallBounds(ti, wy);
      const pL = projectPoint(b[0], wy);
      const pR = projectPoint(b[1], wy);
      bgCtx.beginPath();
      bgCtx.moveTo(pL.x, pL.y);
      bgCtx.lineTo(pR.x, pR.y);
      bgCtx.stroke();
    }

    // Converging perspective longitudinal lane seams
    const laneXs = ti === 3 || ti === 4 ? [DIV4_1, DIV4_2, DIV4_3] : [95, DIV_L, 210, DIV_R, 325];
    bgCtx.strokeStyle =
      ti === 2
        ? 'rgba(30,41,59,0.24)'
        : ti === 4
          ? 'rgba(251,191,36,0.18)'
          : ti === 3
            ? 'rgba(249,115,22,0.18)'
            : 'rgba(80,44,16,0.13)';
    bgCtx.lineWidth = 1.3;
    for (const lx of laneXs) {
      const pTop = projectPoint(lx, MAP_TOP);
      const pBot = projectPoint(lx, H);
      bgCtx.beginPath();
      bgCtx.moveTo(pTop.x, pTop.y);
      bgCtx.lineTo(pBot.x, pBot.y);
      bgCtx.stroke();
    }

    // Subtle glowing rune carpet along center of Stage 3 abyssal bridge
    if (ti === 2) {
      const cTopL = projectPoint(188, MAP_TOP);
      const cTopR = projectPoint(232, MAP_TOP);
      const cBotL = projectPoint(188, H);
      const cBotR = projectPoint(232, H);
      bgCtx.fillStyle = 'rgba(99,102,241,0.13)';
      bgCtx.beginPath();
      bgCtx.moveTo(cTopL.x, cTopL.y);
      bgCtx.lineTo(cTopR.x, cTopR.y);
      bgCtx.lineTo(cBotR.x, cBotR.y);
      bgCtx.lineTo(cBotL.x, cBotL.y);
      bgCtx.closePath();
      bgCtx.fill();
    }

    // Inner parapet ambient occlusion shadow along road edges
    bgCtx.strokeStyle = 'rgba(0,0,0,0.24)';
    bgCtx.lineWidth = 10;
    traceRoad();
    bgCtx.stroke();

    // Distant atmospheric haze gradient near enemy fortress
    const hazeGrad = bgCtx.createLinearGradient(0, leftPts[0].y, 0, leftPts[0].y + 85);
    hazeGrad.addColorStop(
      0,
      ti === 0
        ? 'rgba(186,230,253,0.24)'
        : ti === 1
          ? 'rgba(251,191,36,0.18)'
          : ti === 2
            ? 'rgba(99,102,241,0.22)'
            : ti === 4
              ? 'rgba(245,158,11,0.22)'
              : 'rgba(249,115,22,0.24)',
    );
    hazeGrad.addColorStop(1, 'rgba(0,0,0,0)');
    bgCtx.fillStyle = hazeGrad;
    bgCtx.fillRect(0, leftPts[0].y, W, 90);

    bgCtx.restore();

    // 5. Raised 3D Left & Right Parapet Walls
    const wallDark = ti === 0 ? '#4a2e18' : ti === 1 || ti === 4 ? '#334155' : ti === 2 ? '#1f2937' : '#291512';
    const wallMid = ti === 0 ? '#7c4e2a' : ti === 1 || ti === 4 ? '#64748b' : ti === 2 ? '#4b5563' : '#572820';
    const wallTop = ti === 0 ? '#c79968' : ti === 1 ? '#cbd5e1' : ti === 2 ? '#94a3b8' : ti === 4 ? '#fbbf24' : '#ea580c';

    const drawSideParapet = (pts: Array<{ x: number; y: number; s: number }>, dir: -1 | 1) => {
      // Base wall body
      bgCtx.beginPath();
      bgCtx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) bgCtx.lineTo(pts[i].x, pts[i].y);
      for (let i = pts.length - 1; i >= 0; i--) {
        bgCtx.lineTo(pts[i].x + dir * 9 * pts[i].s, pts[i].y - 7 * pts[i].s);
      }
      bgCtx.closePath();
      bgCtx.fillStyle = wallDark;
      bgCtx.fill();

      // Raised bevel top coping
      bgCtx.beginPath();
      bgCtx.moveTo(pts[0].x, pts[0].y - 5 * pts[0].s);
      for (let i = 1; i < pts.length; i++) bgCtx.lineTo(pts[i].x, pts[i].y - 5 * pts[i].s);
      for (let i = pts.length - 1; i >= 0; i--) {
        bgCtx.lineTo(pts[i].x + dir * 9 * pts[i].s, pts[i].y - 9 * pts[i].s);
      }
      bgCtx.closePath();
      bgCtx.fillStyle = wallMid;
      bgCtx.fill();

      // Highlight edge line
      bgCtx.beginPath();
      bgCtx.moveTo(pts[0].x, pts[0].y - 5 * pts[0].s);
      for (let i = 1; i < pts.length; i++) bgCtx.lineTo(pts[i].x, pts[i].y - 5 * pts[i].s);
      bgCtx.strokeStyle = wallTop;
      bgCtx.lineWidth = 1.6;
      bgCtx.stroke();

      // Periodic 3D parapet pillars / posts
      for (let i = 4; i < pts.length - 4; i += 14) {
        const pt = pts[i];
        const pw = 6.5 * pt.s;
        const ph = 11 * pt.s;
        const px = pt.x + (dir < 0 ? -pw : 0);
        bgCtx.fillStyle = wallDark;
        bgCtx.fillRect(px, pt.y - ph, pw, ph);
        bgCtx.fillStyle = wallTop;
        bgCtx.fillRect(px, pt.y - ph, pw, 3 * pt.s);
      }
    };
    drawSideParapet(leftPts, -1);
    drawSideParapet(rightPts, 1);

    // 6. Imposing 3D Enemy Fortress Wall, Twin Watchtowers & War Gate at MAP_TOP (skipped on Siege ti===4 where live destructible castle draws in overlay)
    const nb = wallBounds(ti, MAP_TOP);
    const pFL = projectPoint(nb[0] - 8, MAP_TOP);
    const pFR = projectPoint(nb[1] + 8, MAP_TOP);
    const fortW = pFR.x - pFL.x;
    const fortY = pFL.y;
    const fortH = 38;

    if (ti === 4) {
      bgCtx.fillStyle = '#0f172a';
      bgCtx.fillRect(pFL.x, fortY - 6, fortW, 10);
      bgCtx.fillStyle = '#334155';
      bgCtx.fillRect(pFL.x + 2, fortY - 4, fortW - 4, 6);
    } else {
      // Main fortress curtain wall
      const fortGrad = bgCtx.createLinearGradient(0, fortY - fortH, 0, fortY);
      fortGrad.addColorStop(0, '#475569');
      fortGrad.addColorStop(0.55, '#334155');
      fortGrad.addColorStop(1, '#1e293b');
      bgCtx.fillStyle = fortGrad;
      bgCtx.fillRect(pFL.x, fortY - fortH, fortW, fortH + 3);
      bgCtx.strokeStyle = '#0f172a';
      bgCtx.lineWidth = 1.5;
      bgCtx.strokeRect(pFL.x, fortY - fortH, fortW, fortH + 3);

      // Battlement crenellations along top of enemy wall
      bgCtx.fillStyle = '#64748b';
      for (let bx = pFL.x + 2; bx < pFR.x - 6; bx += 13) {
        bgCtx.fillRect(bx, fortY - fortH - 7, 8, 8);
        bgCtx.fillStyle = '#94a3b8';
        bgCtx.fillRect(bx, fortY - fortH - 7, 8, 2);
        bgCtx.fillStyle = '#64748b';
      }

      // Twin flanking 3D watchtowers
      const drawTower = (tx: number) => {
        bgCtx.fillStyle = '#1e293b';
        bgCtx.fillRect(tx - 15, fortY - fortH - 18, 30, fortH + 22);
        bgCtx.fillStyle = '#334155';
        bgCtx.fillRect(tx - 13, fortY - fortH - 16, 20, fortH + 18);
        // Pointed roof
        bgCtx.fillStyle = '#7f1d1d';
        bgCtx.beginPath();
        bgCtx.moveTo(tx, fortY - fortH - 36);
        bgCtx.lineTo(tx + 18, fortY - fortH - 16);
        bgCtx.lineTo(tx - 18, fortY - fortH - 16);
        bgCtx.closePath();
        bgCtx.fill();
        bgCtx.fillStyle = '#b91c1c';
        bgCtx.beginPath();
        bgCtx.moveTo(tx, fortY - fortH - 36);
        bgCtx.lineTo(tx + 4, fortY - fortH - 16);
        bgCtx.lineTo(tx - 18, fortY - fortH - 16);
        bgCtx.closePath();
        bgCtx.fill();
        // War banner
        bgCtx.fillStyle = '#dc2626';
        bgCtx.fillRect(tx - 4, fortY - fortH - 4, 8, 17);
        bgCtx.fillStyle = '#fbbf24';
        bgCtx.fillRect(tx - 1.5, fortY - fortH + 1, 3, 7);
      };
      drawTower(pFL.x + 2);
      drawTower(pFR.x - 2);

      // Central arched enemy spawn war gate (ominous crimson interior)
      const gateX = W * 0.5;
      bgCtx.fillStyle = '#090d16';
      bgCtx.beginPath();
      bgCtx.arc(gateX, fortY - 14, 21, Math.PI, 0);
      bgCtx.lineTo(gateX + 21, fortY + 3);
      bgCtx.lineTo(gateX - 21, fortY + 3);
      bgCtx.closePath();
      bgCtx.fill();
      const gateGlow = bgCtx.createRadialGradient(gateX, fortY - 8, 2, gateX, fortY - 8, 24);
      gateGlow.addColorStop(0, 'rgba(239,68,68,0.68)');
      gateGlow.addColorStop(0.6, 'rgba(153,27,27,0.28)');
      gateGlow.addColorStop(1, 'rgba(0,0,0,0)');
      bgCtx.fillStyle = gateGlow;
      bgCtx.fillRect(gateX - 24, fortY - 34, 48, 38);
      // Stone arch frame & iron portcullis bars
      bgCtx.strokeStyle = '#64748b';
      bgCtx.lineWidth = 3;
      bgCtx.beginPath();
      bgCtx.arc(gateX, fortY - 14, 21, Math.PI, 0);
      bgCtx.stroke();
      bgCtx.strokeStyle = 'rgba(148,163,184,0.38)';
      bgCtx.lineWidth = 1.2;
      for (let gx = -12; gx <= 12; gx += 8) {
        bgCtx.beginPath();
        bgCtx.moveTo(gateX + gx, fortY - 32);
        bgCtx.lineTo(gateX + gx, fortY - 16);
        bgCtx.stroke();
      }
    }

    // 7. Sealed Bay 3D Bastion Walls & 8. 3D Extruded Lane Dividers
    if (ti === 3 || ti === 4) {
      const bayTop = ti === 4 ? '#b45309' : '#9a3412';
      const bayFront = ti === 4 ? '#1e293b' : '#1c0c0a';
      const baySide = ti === 4 ? '#475569' : '#451a03';
      const merlonCol = ti === 4 ? '#fbbf24' : '#ea580c';
      // Seal both Bay A (left bomb/catapult bay) and Bay D (right 3x bomb/ram bay) from bottleneck
      this.draw3DWallStrip(bgCtx, 54, SEAL_TOP, DIV4_1, SEAL_BOT, 2, 16, bayTop, bayFront, baySide);
      this.draw3DWallStrip(bgCtx, DIV4_3, SEAL_TOP, 366, SEAL_BOT, 2, 16, bayTop, bayFront, baySide);
      for (let bx = 62; bx < DIV4_1 - 6; bx += 18) {
        const bp = projectPoint(bx, SEAL_TOP + 8);
        bgCtx.fillStyle = merlonCol;
        bgCtx.fillRect(bp.x - 4 * bp.s, bp.y - 20 * bp.s, 8 * bp.s, 5 * bp.s);
      }
      for (let bx = DIV4_3 + 6; bx < 360; bx += 18) {
        const bp = projectPoint(bx, SEAL_TOP + 8);
        bgCtx.fillStyle = merlonCol;
        bgCtx.fillRect(bp.x - 4 * bp.s, bp.y - 20 * bp.s, 8 * bp.s, 5 * bp.s);
      }
      // 3 inner dividers separating 4 routes: A | B | C | D
      this.draw3DWallStrip(bgCtx, DIV4_1, SEAL_TOP, DIV4_1, DIV_BOT, 3.2, 11, merlonCol, bayFront, baySide);
      this.draw3DWallStrip(bgCtx, DIV4_2, DIV_TOP, DIV4_2, DIV_BOT, 3.2, 11, '#94a3b8', '#1e293b', '#475569');
      this.draw3DWallStrip(bgCtx, DIV4_3, SEAL_TOP, DIV4_3, DIV_BOT, 3.2, 11, merlonCol, bayFront, baySide);
    } else {
      if (ti === 1 || ti === 2) {
        const wallRight = ti === 1 ? 376 : 366;
        this.draw3DWallStrip(bgCtx, DIV_R, SEAL_TOP, wallRight, SEAL_BOT, 2, 16, '#64748b', '#1e293b', '#334155');
        for (let bx = DIV_R + 6; bx < wallRight - 8; bx += 18) {
          const bp = projectPoint(bx, SEAL_TOP + 8);
          bgCtx.fillStyle = '#94a3b8';
          bgCtx.fillRect(bp.x - 4 * bp.s, bp.y - 20 * bp.s, 8 * bp.s, 5 * bp.s);
        }
        this.draw3DWallStrip(bgCtx, DIV_R, SEAL_TOP, DIV_R, DIV_BOT, 3.5, 11, '#64748b', '#1e293b', '#334155');
      }
      this.draw3DWallStrip(bgCtx, DIV_L, DIV_TOP, DIV_L, DIV_BOT, 3.5, 11, '#94a3b8', '#1e293b', '#475569');
      if (ti === 0) {
        this.draw3DWallStrip(bgCtx, DIV_R, DIV_TOP, DIV_R, DIV_BOT, 3.5, 11, '#94a3b8', '#1e293b', '#475569');
      }
    }

    // 9. Perspective Breach Line (BREACH_Y)
    const wbBr = wallBounds(ti, BREACH_Y);
    const pBrL = projectPoint(wbBr[0] + 4, BREACH_Y);
    const pBrR = projectPoint(wbBr[1] - 4, BREACH_Y);
    bgCtx.strokeStyle = 'rgba(239,68,68,0.28)';
    bgCtx.lineWidth = 7;
    bgCtx.beginPath();
    bgCtx.moveTo(pBrL.x, pBrL.y);
    bgCtx.lineTo(pBrR.x, pBrR.y);
    bgCtx.stroke();
    bgCtx.strokeStyle = 'rgba(248,113,113,0.92)';
    bgCtx.setLineDash([8, 6]);
    bgCtx.lineWidth = 2.4;
    bgCtx.beginPath();
    bgCtx.moveTo(pBrL.x, pBrL.y);
    bgCtx.lineTo(pBrR.x, pBrR.y);
    bgCtx.stroke();
    bgCtx.setLineDash([]);

    // 10. Player Cannon Rail Track at CAN_Y
    const pCanL1 = projectPoint(60, CAN_Y - 12);
    const pCanR1 = projectPoint(360, CAN_Y - 12);
    const pCanL2 = projectPoint(60, CAN_Y + 12);
    const pCanR2 = projectPoint(360, CAN_Y + 12);
    bgCtx.strokeStyle = 'rgba(38,20,9,0.55)';
    bgCtx.lineWidth = 3.5;
    bgCtx.beginPath();
    bgCtx.moveTo(pCanL1.x, pCanL1.y);
    bgCtx.lineTo(pCanR1.x, pCanR1.y);
    bgCtx.moveTo(pCanL2.x, pCanL2.y);
    bgCtx.lineTo(pCanR2.x, pCanR2.y);
    bgCtx.stroke();
    bgCtx.strokeStyle = 'rgba(148,163,184,0.45)';
    bgCtx.lineWidth = 1.4;
    bgCtx.beginPath();
    bgCtx.moveTo(pCanL1.x, pCanL1.y - 1);
    bgCtx.lineTo(pCanR1.x, pCanR1.y - 1);
    bgCtx.moveTo(pCanL2.x, pCanL2.y - 1);
    bgCtx.lineTo(pCanR2.x, pCanR2.y - 1);
    bgCtx.stroke();
    // Wooden rail sleepers
    bgCtx.strokeStyle = 'rgba(69,36,12,0.45)';
    bgCtx.lineWidth = 3;
    for (let rx = 68; rx <= 352; rx += 22) {
      const rp1 = projectPoint(rx, CAN_Y - 15);
      const rp2 = projectPoint(rx, CAN_Y + 15);
      bgCtx.beginPath();
      bgCtx.moveTo(rp1.x, rp1.y);
      bgCtx.lineTo(rp2.x, rp2.y);
      bgCtx.stroke();
    }

    tex.refresh();
  }

  private setupBattle(st: number, demo: boolean): void {
    const s = this.cb.getSave();
    const sp = getSpec(st, s.hard, s.upg.gold, !demo && s.mode === 'endless');
    this.spec = sp;
    if (this.ready) {
      this.bgImg.setTexture(`bg-${sp.ti}`);
    }
    this.timeSec = 0;
    this.curSpawnRate = sp.baseRate;
    this.redSpawnSeq = 0;
    this.bossCount = 0;
    this.nextBossSec = sp.endless
      ? 25
      : sp.isSiege
        ? 999999
        : Math.round(sp.duration * (sp.hasOverlord ? 0.64 : 0.7));
    this.overlordSec = !sp.isSiege && sp.hasOverlord ? Math.max(sp.duration - 2.5, sp.duration * 0.9) : 999999;
    this.overlordSpawned = false;
    this.nextEliteSec = sp.eliteInterval > 0 ? Math.max(5.5, sp.eliteInterval * 0.9) : 999999;
    this.deepestRedY = 122;
    this.shakeAmt = 0;
    this.canX = demo ? 295 : 210;
    this.fireCD = 0;
    this.barrels = [0, 0, 0];
    this.blue = [];
    this.red = [];
    this.heroes = [];
    this.rams = [];
    this.castleVolleys = [];
    this.rings = [];
    this.pops = [];
    this.tracers = [];
    this.bombs = [];
    this.pendingBombs = [];
    this.poisonClouds = [];
    this.skillCDs = { freeze: 0, poison: 0, meteor: 0 };
    this.freezeTimer = 0;
    this.spAcc = 0;
    this.lRope = sp.lHP;
    this.cRope = sp.cHP;
    this.turHP = sp.turHP;
    this.turMax = sp.turHP;
    this.turCD = 0.5;
    this.turShellCD = 0.8;
    this.shrine = sp.shrineMax;
    this.bombAHP = sp.bombAHp;
    this.bombAMax = sp.bombAHp;
    this.bombDHP = sp.bombDHp;
    this.bombDMax = sp.bombDHp;
    this.castleHP = sp.isSiege ? sp.castleMaxHp : 0;
    this.castleMaxHP = sp.isSiege ? sp.castleMaxHp : 0;
    this.castleFlash = 0;
    this.castleBossStage = 0;
    this.castleVolleyCD = 6.5;
    this.catapultHP = sp.catapultHp;
    this.catapultMax = sp.catapultHp;
    this.ramCharge = sp.ramChargeMax;
    this.ramChargeMax = sp.ramChargeMax;
    this.kills = 0;
    this.goldAcc = 0;
    this.goldPaid = 0;
    this.hudAcc = 1;
    this.underlayDirty = true;
    this.castleDirty = true;
    this.overlayFrame = 0;
    if (this.gatesImg) {
      this.gatesImg.setTexture(this.ensureGatesTexture(sp.ti, sp.neck));
    }
    if (this.castleImg) {
      this.castleImg.setVisible(sp.ti === 4);
    }

    const vanDepth = sp.ti === 0 ? 150 : 125;
    for (let i = 0; i < sp.van; i++) {
      const ry = 124 + Math.random() * vanDepth;
      const wb = wallBounds(sp.ti, ry);
      const pad = RED_WALL_PAD + 4;
      const span = Math.max(8, wb[1] - wb[0] - pad * 2);
      this.red.push(this.createRedUnit(wb[0] + pad + Math.random() * span, ry, 1));
    }
  }

  private createRedUnit(x: number, y: number, hp: number): RedUnit {
    const seq = this.redSpawnSeq++ % 10;
    const flank = seq < 7 ? (seq % 2 === 0 ? -1 : 1) : 0;
    const clampedHp = Math.max(1, Math.min(99, Math.round(hp)));
    return {
      x,
      y,
      prevY: y,
      slot: Math.random() * 1.4 - 0.7,
      flank,
      vx: 0,
      vy: 25.5,
      hp: clampedHp,
      maxHp: clampedHp,
      animPhase: Math.random() * Math.PI * 2,
      dead: false,
    };
  }

  private addPop(x: number, y: number, txt: string, col: string): void {
    if (this.pops.length < 28) {
      this.pops.push({ x, y: Math.max(126, y), txt, col, t: 0.65 });
    }
  }

  private spawnBlue(x: number, y: number, lane: Lane, t1: boolean, nk: boolean, power = 1): void {
    if (this.blue.length >= MAX_BLUE_UNITS) {
      for (let i = this.blue.length - 1; i >= 0 && i >= this.blue.length - 48; i--) {
        const u = this.blue[i];
        if (!u.dead && u.originLane === lane && u.power < 12 && Math.abs(u.y - y) < 36) {
          u.power = Math.min(12, u.power + power);
          return;
        }
      }
    }
    this.blue.push({
      x,
      y,
      prevY: y,
      originLane: lane,
      tier1Used: t1,
      neckUsed: nk,
      st: 0,
      spread: Math.random() * 2 - 1,
      animPhase: Math.random() * Math.PI * 2,
      power,
      dead: false,
    });
  }

  private spawnElite(sp: StageSpec): void {
    const hp = sp.eliteHp;
    const wb = wallBounds(sp.ti, 134);
    const pad = RED_WALL_PAD + 10;
    const span = Math.max(16, wb[1] - wb[0] - pad * 2);
    const ex = wb[0] + pad + Math.random() * span;
    this.red.push({
      x: ex,
      y: 134,
      prevY: 134,
      slot: 0,
      flank: 0,
      vx: 0,
      vy: 22.5,
      hp,
      maxHp: hp,
      isElite: true,
      cleaveCd: 0.9,
      cleaveSw: 0,
      animPhase: Math.random() * Math.PI * 2,
      dead: false,
    });
    if (this.rings.length < 36) {
      this.rings.push({ x: ex, y: 134, r: 8, max: 32, col: '#f43f5e' });
    }
    this.addPop(ex, 150, `⚔️ 정예 출현 HP ${hp}!`, '#fda4af');
  }

  private awardSpecialKill(rr: RedUnit, demo: boolean, prefix: string): void {
    if (rr.isBoss) {
      const isOverlord = rr.bossType === 'overlord';
      this.goldAcc += isOverlord ? 30 : 15;
      this.addPop(
        rr.x,
        rr.y - 16,
        isOverlord ? `👑 ${prefix}패왕 격파 +30🪙!` : `👑 ${prefix}거인 처치 +15🪙!`,
        isOverlord ? '#e9d5ff' : '#fde047',
      );
      if (!demo) {
        sfx.bossKill();
        this.addShake(isOverlord ? 6.5 : 5.0);
      }
      return;
    }
    if (rr.isElite) {
      this.goldAcc += 5;
      this.addPop(rr.x, rr.y - 14, `⚔️ ${prefix}정예 처치 +5🪙!`, '#fda4af');
      if (!demo) sfx.hit();
    }
  }

  private damageCastle(dmg: number, hx: number, hy: number, demo: boolean): void {
    if (!this.spec.isSiege || this.castleHP <= 0) return;
    this.castleHP = Math.max(0, this.castleHP - dmg);
    this.castleFlash = Math.min(1, this.castleFlash + 0.45);
    this.castleDirty = true;
    if (!demo) this.goldAcc += dmg * 0.08;
    if (this.rings.length < 36) {
      this.rings.push({ x: hx, y: hy, r: 4, max: 18, col: '#fde047' });
    }
    if (!demo) {
      const ratio = this.castleHP / Math.max(1, this.castleMaxHP);
      if (this.spec.hasOverlord) {
        if (this.castleBossStage < 1 && ratio <= 0.65) {
          this.castleBossStage = 1;
          this.spawnBoss(this.spec);
        }
        if (this.castleBossStage < 2 && ratio <= 0.3) {
          this.castleBossStage = 2;
          this.spawnOverlordBoss(this.spec);
        }
      } else if (this.castleBossStage < 1 && ratio <= 0.5) {
        this.castleBossStage = 1;
        this.spawnBoss(this.spec);
      }
    }
    if (this.castleHP <= 0) {
      if (demo) {
        this.castleHP = this.castleMaxHP;
        return;
      }
      this.rings.push({ x: 210, y: 152, r: 12, max: 96, col: '#fde047' });
      this.rings.push({ x: 170, y: 156, r: 8, max: 72, col: '#f97316' });
      this.rings.push({ x: 250, y: 156, r: 8, max: 72, col: '#ef4444' });
      this.addPop(210, 152, '🏰 적 성채 붕괴!', '#fde047');
      this.addShake(8.0);
      sfx.artillery();
      this.finishBattle(true);
    }
  }

  private spawnBoss(sp: StageSpec): void {
    this.bossCount++;
    const hp = sp.endless ? sp.bossHp + (this.bossCount - 1) * 8 : sp.bossHp;
    const wb = wallBounds(sp.ti, 136);
    const bx = (wb[0] + wb[1]) * 0.5;
    this.red.push({
      x: bx,
      y: 136,
      prevY: 136,
      slot: 0,
      flank: 0,
      vx: 0,
      vy: 19,
      hp,
      maxHp: hp,
      isBoss: true,
      bossType: 'siege',
      animPhase: 0,
      dead: false,
    });
    this.rings.push({ x: bx, y: 136, r: 10, max: 52, col: '#ef4444' });
    this.addPop(bx, 152, `👹 공성 거인 HP ${hp}!`, '#fca5a5');
    if (this.mode === 'PLAYING') {
      sfx.bossWarn();
      this.addShake(5.5);
      this.cb.onBanner?.(sp.endless ? `⚠️ 보스 웨이브 #${this.bossCount}! 공성 거인 출현!` : '⚠️ 경고! 공성 거인 돌격!');
    }
  }

  private spawnOverlordBoss(sp: StageSpec): void {
    this.bossCount++;
    const hp = sp.overlordHp;
    const wb = wallBounds(sp.ti, 136);
    const bx = (wb[0] + wb[1]) * 0.5;
    this.red.push({
      x: bx,
      y: 136,
      prevY: 136,
      slot: 0,
      flank: 0,
      vx: 0,
      vy: 16.5,
      hp,
      maxHp: hp,
      isBoss: true,
      bossType: 'overlord',
      animPhase: 0,
      dead: false,
    });
    this.rings.push({ x: bx, y: 136, r: 12, max: 66, col: '#c084fc' });
    this.rings.push({ x: bx, y: 136, r: 6, max: 46, col: '#f43f5e' });
    this.addPop(bx, 154, `👑 심연의 패왕 HP ${hp}!`, '#e9d5ff');
    if (this.mode === 'PLAYING') {
      sfx.overlordWarn();
      this.addShake(7.0);
      this.cb.onBanner?.('🔥 최종 보스 강림! 심연의 패왕 출현!');
    }
  }

  private consumeShrineSoldier(b: BlueUnit, rDmg: number, sp: StageSpec): void {
    b.dead = true;
    this.underlayDirty = true;
    this.rings.push({ x: 316, y: PROP_Y - 8, r: 4, max: 18, col: '#93c5fd' });
    this.shrine = Math.max(0, this.shrine - rDmg);
    if (this.shrine <= 0) {
      this.shrine = sp.shrineMax;
      // Spawn aligned toward the open soldier route (LEFT if center rope is still up, else CENTER)
      const hx = this.cRope > 0 ? 116 : 210;
      this.heroes.push({
        x: hx,
        y: CAN_Y - 16,
        hp: sp.heroHp,
        max: sp.heroHp,
        awk: false,
        cd: 0.25,
        sw: 0,
        dead: false,
      });
      this.addPop(hx, CAN_Y - 36, `⚡ 성기사 출격 HP ${sp.heroHp}!`, '#fde047');
      if (this.mode === 'PLAYING') {
        sfx.heroSpawn();
        this.addShake(3.8);
      }
    }
  }

  private pickBombTarget(radius: number): { x: number; y: number } {
    if (this.red.length === 0) return { x: 210, y: Math.min(NECK_Y - 40, 260) };
    const r2 = radius * radius;
    const step = Math.max(1, Math.floor(this.red.length / 42));
    let bestX = 210;
    let bestY = 260;
    let bestScore = -1e9;
    for (let i = 0; i < this.red.length; i += step) {
      const cand = this.red[i];
      if (cand.dead) continue;
      let clusterVal = 0;
      for (let j = 0; j < this.red.length; j++) {
        const o = this.red[j];
        if (o.dead) continue;
        const dx = o.x - cand.x;
        const dy = o.y - cand.y;
        if (dx * dx + dy * dy <= r2) {
          clusterVal += o.isBoss ? 12 : o.isElite ? 7 : o.hp;
        }
      }
      // Slightly avoid stacking directly onto another in-flight bomb target
      let overlapPenalty = 0;
      for (let k = 0; k < this.bombs.length; k++) {
        const ob = this.bombs[k];
        const dx = ob.tx - cand.x;
        const dy = ob.ty - cand.y;
        if (dx * dx + dy * dy < radius * radius * 0.65) overlapPenalty += 10;
      }
      const urgency = Math.max(0, (cand.y - MAP_TOP) * 0.06);
      const score = clusterVal * 3 + urgency - overlapPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestX = cand.x;
        bestY = cand.y;
      }
    }
    return { x: bestX, y: Math.min(BREACH_Y - 12, bestY + 12) };
  }

  private launchBomb(dmg: number, radius: number, triple: boolean, meteor = false): void {
    const target = this.pickBombTarget(radius);
    this.bombs.push({
      tx: target.x,
      ty: target.y,
      t: 0,
      dur: meteor ? 0.38 : 0.44,
      dmg,
      radius,
      triple,
      meteor,
    });
    if (!meteor) {
      const srcX = triple ? 325.5 : 94.5;
      if (this.tracers.length < 18) {
        this.tracers.push({ x1: srcX, y1: PROP_Y - 16, x2: target.x, y2: target.y, t: 0.24, maxT: 0.24 });
      }
    }
  }

  private hitBombPropA(b: BlueUnit, rDmg: number, sp: StageSpec): void {
    b.dead = true;
    this.underlayDirty = true;
    this.rings.push({ x: 94.5, y: PROP_Y, r: 4, max: 16, col: '#fb923c' });
    this.bombAHP = Math.max(0, this.bombAHP - rDmg * b.power);
    if (this.bombAHP <= 0) {
      // Infinite refill!
      this.bombAHP = sp.bombAHp;
      this.bombAMax = sp.bombAHp;
      this.launchBomb(sp.bombDmg, sp.bombRadius + 4, false);
      this.addPop(94.5, PROP_Y - 28, '💣 화염 폭탄 투하!', '#fb923c');
      if (this.mode === 'PLAYING') {
        sfx.ropeBreak();
        this.addShake(2.8);
      }
    }
  }

  private hitBombPropD(b: BlueUnit, rDmg: number, sp: StageSpec): void {
    b.dead = true;
    this.underlayDirty = true;
    this.rings.push({ x: 325.5, y: PROP_Y, r: 4, max: 16, col: '#f43f5e' });
    this.bombDHP = Math.max(0, this.bombDHP - rDmg * b.power);
    if (this.bombDHP <= 0) {
      // Infinite refill + 3 staggered bombs (0s, 0.38s, 0.76s)
      this.bombDHP = sp.bombDHp;
      this.bombDMax = sp.bombDHp;
      this.launchBomb(sp.bombDmg, sp.bombRadius, true);
      this.pendingBombs.push(
        { delay: 0.38, dmg: sp.bombDmg, radius: sp.bombRadius, triple: true, seq: 2 },
        { delay: 0.76, dmg: sp.bombDmg, radius: sp.bombRadius, triple: true, seq: 3 },
      );
      this.addPop(325.5, PROP_Y - 28, '🔥 3연발 시차 폭격!', '#fda4af');
      if (this.mode === 'PLAYING') {
        sfx.ropeBreak();
        this.addShake(3.6);
      }
    }
  }

  private hitCatapultProp(b: BlueUnit, rDmg: number, sp: StageSpec): void {
    b.dead = true;
    this.underlayDirty = true;
    this.rings.push({ x: 94.5, y: PROP_Y, r: 4, max: 16, col: '#f59e0b' });
    this.catapultHP = Math.max(0, this.catapultHP - rDmg * b.power);
    if (this.catapultHP <= 0) {
      this.catapultHP = sp.catapultHp;
      this.catapultMax = sp.catapultHp;
      const fallback = !sp.isSiege ? this.pickBombTarget(56) : null;
      const tx = fallback ? fallback.x : 210 + (Math.random() - 0.5) * 90;
      const ty = fallback ? fallback.y : 154;
      this.bombs.push({
        tx,
        ty,
        t: 0,
        dur: 0.48,
        dmg: sp.bombDmg,
        radius: 56,
        triple: false,
        siegeCastleDmg: sp.isSiege ? sp.catapultCastleDmg : 0,
      });
      if (this.tracers.length < 18) {
        this.tracers.push({ x1: 94.5, y1: PROP_Y - 16, x2: tx, y2: ty, t: 0.28, maxT: 0.28 });
      }
      this.addPop(94.5, PROP_Y - 28, '🪨 공성 투석기 발사!', '#fde047');
      if (this.mode === 'PLAYING') {
        sfx.ropeBreak();
        this.addShake(3.2);
      }
    }
  }

  private hitRamProp(b: BlueUnit, rDmg: number, sp: StageSpec): void {
    b.dead = true;
    this.underlayDirty = true;
    this.rings.push({ x: 325.5, y: PROP_Y, r: 4, max: 16, col: '#60a5fa' });
    this.ramCharge = Math.max(0, this.ramCharge - rDmg * b.power);
    if (this.ramCharge <= 0) {
      this.ramCharge = sp.ramChargeMax;
      this.ramChargeMax = sp.ramChargeMax;
      this.rams.push({
        x: this.cRope <= 0 ? 248.5 : 171.5,
        y: CAN_Y - 34,
        hp: sp.ramHp,
        max: sp.ramHp,
        cd: 0,
        dead: false,
      });
      this.addPop(325.5, PROP_Y - 28, '🐏 공성추 출격!', '#93c5fd');
      if (this.mode === 'PLAYING') {
        sfx.heroSpawn();
        this.addShake(3.5);
      }
    }
  }

  private isLaneBlockedForRed(ti: number, x: number): boolean {
    if (ti === 3 || ti === 4) {
      if (x < DIV4_1 + 3 || x > DIV4_3 - 4) return true;
      if (this.cRope > 0 && x >= DIV4_2 - 3 && x <= DIV4_3 + 3) return true;
      return false;
    }
    if (this.lRope > 0 && x < DIV_L + 3) return true;
    if (this.cRope > 0 && x >= DIV_L - 3 && x <= DIV_R + 3) return true;
    if ((ti === 1 || ti === 2) && x > DIV_R - 4) return true;
    return false;
  }

  private enforceRedRopeBlock(ti: number, r: RedUnit): void {
    if (ti === 3 || ti === 4) {
      if (r.y >= SEAL_TOP + 2) {
        if (r.x < DIV4_1 + RED_WALL_PAD) r.x = DIV4_1 + RED_WALL_PAD;
        if (r.x > DIV4_3 - RED_WALL_PAD) r.x = DIV4_3 - RED_WALL_PAD;
      }
      if (r.y > ROPE_Y - 12 && this.isLaneBlockedForRed(ti, r.x)) {
        r.y = ROPE_Y - 12;
      }
      return;
    }
    if ((ti === 1 || ti === 2) && r.y >= SEAL_TOP + 2 && r.x > DIV_R - RED_WALL_PAD) {
      r.x = DIV_R - RED_WALL_PAD;
    }
    if (r.y > ROPE_Y - 12 && this.isLaneBlockedForRed(ti, r.x)) {
      r.y = ROPE_Y - 12;
    }
  }

  private multBlue(b: BlueUnit, m: number, lbl: string, col: string, cloneSt?: number): void {
    if (b.dead) return;
    if (this.spec.ti === 2 && b.originLane === 'RIGHT') return;
    if ((this.spec.ti === 3 || this.spec.ti === 4) && (b.originLane === 'A' || b.originLane === 'D')) return;
    const add = m - 1;
    this.addPop(b.x, b.y - 8, lbl, col);
    if (this.mode === 'PLAYING') sfx.gate();
    const room = Math.max(0, MAX_BLUE_UNITS - this.blue.length);
    const actualAdd = Math.min(add, room);
    let clonePower = b.power;
    if (actualAdd < add) {
      const totalPower = b.power * m;
      const totalCount = 1 + actualAdd;
      const perUnit = Math.floor(totalPower / totalCount);
      const rem = totalPower % totalCount;
      b.power = Math.min(12, perUnit + (rem > 0 ? 1 : 0));
      clonePower = perUnit;
      for (let i = 0; i < actualAdd; i++) {
        const ox = ((i % 5) - 2) * 5.4 + (Math.random() - 0.5) * 2;
        const oy = Math.floor(i / 5) * 4.5;
        const sp = (i % 9) / 4 - 1 + (Math.random() - 0.5) * 0.2;
        let cx = b.x + ox;
        if (this.spec.ti === 2 && b.originLane === 'CENTER' && b.y >= SEAL_TOP + 4) {
          cx = Math.max(DIV_L + 5, Math.min(DIV_R - 5, cx));
        } else if ((this.spec.ti === 3 || this.spec.ti === 4) && b.y >= SEAL_TOP + 4) {
          if (b.originLane === 'B') cx = Math.max(DIV4_1 + 5, Math.min(DIV4_2 - 5, cx));
          else if (b.originLane === 'C') cx = Math.max(DIV4_2 + 5, Math.min(DIV4_3 - 5, cx));
        }
        this.blue.push({
          x: cx,
          y: b.y + oy,
          prevY: b.y + oy,
          originLane: b.originLane,
          tier1Used: b.tier1Used,
          neckUsed: b.neckUsed,
          st: cloneSt ?? b.st,
          spread: Math.max(-0.92, Math.min(0.92, sp)),
          animPhase: Math.random() * Math.PI * 2,
          power: Math.min(12, clonePower + (i + 1 < rem ? 1 : 0)),
          dead: false,
        });
      }
      return;
    }
    for (let i = 0; i < add; i++) {
      const ox = ((i % 5) - 2) * 5.4 + (Math.random() - 0.5) * 2;
      const oy = Math.floor(i / 5) * 4.5;
      const sp = (i % 9) / 4 - 1 + (Math.random() - 0.5) * 0.2;
      let cx = b.x + ox;
      if (this.spec.ti === 2 && b.originLane === 'CENTER' && b.y >= SEAL_TOP + 4) {
        cx = Math.max(DIV_L + 5, Math.min(DIV_R - 5, cx));
      } else if ((this.spec.ti === 3 || this.spec.ti === 4) && b.y >= SEAL_TOP + 4) {
        if (b.originLane === 'B') cx = Math.max(DIV4_1 + 5, Math.min(DIV4_2 - 5, cx));
        else if (b.originLane === 'C') cx = Math.max(DIV4_2 + 5, Math.min(DIV4_3 - 5, cx));
      }
      this.blue.push({
        x: cx,
        y: b.y + oy,
        prevY: b.y + oy,
        originLane: b.originLane,
        tier1Used: b.tier1Used,
        neckUsed: b.neckUsed,
        st: cloneSt ?? b.st,
        spread: Math.max(-0.92, Math.min(0.92, sp)),
        animPhase: Math.random() * Math.PI * 2,
        power: clonePower,
        dead: false,
      });
    }
  }

  private ensureGridCap(len: number): void {
    if (len <= this.gridCap) return;
    let cap = this.gridCap;
    while (cap < len) cap *= 2;
    this.gridCap = cap;
    this.nA = new Int32Array(cap);
    this.bN = new Int32Array(cap);
    this.aiRN = new Int32Array(cap);
    this.aiBN = new Int32Array(cap);
  }

  private indexGrid(arr: Array<{ x: number; y: number; dead: boolean }>, hd: Int32Array, nx: Int32Array): void {
    hd.fill(-1);
    const n = arr.length;
    for (let i = 0; i < n; i++) {
      const u = arr[i];
      if (u.dead) continue;
      const ci =
        Math.max(0, Math.min(GH - 1, (u.y / CELL) | 0)) * GW +
        Math.max(0, Math.min(GW - 1, (u.x / CELL) | 0));
      nx[i] = hd[ci];
      hd[ci] = i;
    }
  }

  private indexAiGrid(arr: Array<{ x: number; y: number; dead: boolean }>, hd: Int32Array, nx: Int32Array): void {
    hd.fill(-1);
    const n = arr.length;
    for (let i = 0; i < n; i++) {
      const u = arr[i];
      if (u.dead) continue;
      const ci =
        Math.max(0, Math.min(AI_GH - 1, (u.y / AI_CELL) | 0)) * AI_GW +
        Math.max(0, Math.min(AI_GW - 1, (u.x / AI_CELL) | 0));
      nx[i] = hd[ci];
      hd[ci] = i;
    }
  }

  private separate(
    arr: Array<{ x: number; y: number; dead: boolean }>,
    minD: number,
    yLock: boolean,
    push: number,
  ): void {
    this.ensureGridCap(arr.length);
    this.indexGrid(arr, this.hA, this.nA);
    const minSq = minD * minD;
    const MAX_CHECKS = 10;
    const n = arr.length;
    for (let i = 0; i < n; i++) {
      const a = arr[i];
      if (a.dead) continue;
      const cx = (a.x / CELL) | 0;
      const cy = (a.y / CELL) | 0;
      let chk = 0;
      for (let dy = -1; dy <= 1 && chk < MAX_CHECKS; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= GH) continue;
        for (let dx = -1; dx <= 1 && chk < MAX_CHECKS; dx++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= GW) continue;
          for (let j = this.hA[ny * GW + nx]; j !== -1 && chk < MAX_CHECKS; j = this.nA[j]) {
            if (j <= i) continue;
            const b = arr[j];
            if (b.dead) continue;
            const ddx = b.x - a.x;
            const ddy = b.y - a.y;
            const d2 = ddx * ddx + ddy * ddy;
            if (d2 > 0.001 && d2 < minSq) {
              const d = Math.sqrt(d2);
              const ov = Math.min(push, (minD - d) * 0.42);
              const ux = ddx / d;
              const uy = ddy / d;
              a.x -= ux * ov;
              b.x += ux * ov;
              if (!yLock) {
                a.y -= uy * ov;
                b.y += uy * ov;
              }
            }
            chk++;
          }
        }
      }
    }
  }

  private finishBattle(win: boolean): void {
    if (this.mode !== 'PLAYING') return;
    this.mode = 'RESULT';
    this.paused = false;
    this.dragging = false;
    const killGold = Math.ceil(this.goldAcc);
    const unpaidGold = Math.max(0, killGold - this.goldPaid);
    const stars = win ? (this.deepestRedY < ROPE_Y - 15 ? 3 : this.deepestRedY < BREACH_Y - 30 ? 2 : 1) : 0;
    if (win) {
      sfx.win();
    } else {
      sfx.lose();
      this.shakeAmt = 6;
    }
    this.cb.onFinish({
      win,
      endless: this.spec.endless,
      isSiege: this.spec.isSiege,
      timeSec: this.timeSec,
      stars,
      kills: this.kills,
      killGold,
      unpaidGold,
    });
  }

  update(_time: number, delta: number): void {
    if (!this.ready) return;
    const rawDt = Math.min(0.05, Math.max(0.001, delta / 1000));
    if (this.mode === 'RESULT' || this.paused) {
      this.shakeAmt = Math.max(0, this.shakeAmt - rawDt * 24);
      this.applyCameraShake();
      this.renderFrame();
      return;
    }
    const mult = this.mode === 'PLAYING' ? this.speedMult : 1;
    if (mult > 1.05) {
      const subDt = (rawDt * mult) * 0.5;
      this.stepSim(subDt, false);
      if (this.mode === 'PLAYING' && !this.paused) {
        this.stepSim(subDt, true);
      }
    } else {
      this.stepSim(rawDt, true);
    }
    this.shakeAmt = Math.max(0, this.shakeAmt - rawDt * 22);
    this.applyCameraShake();
    this.renderFrame();
  }

  private applyCameraShake(): void {
    const cam = this.cameras?.main;
    if (!cam) return;
    if (this.shakeAmt > 0.15) {
      cam.setScroll((Math.random() - 0.5) * this.shakeAmt * 2, (Math.random() - 0.5) * this.shakeAmt * 2);
    } else {
      cam.setScroll(0, 0);
    }
  }

  private stepSim(dt: number, runSeparate = true): void {
    const s = this.cb.getSave();
    const sp = this.spec;
    const ti = sp.ti;
    const demo = this.mode !== 'PLAYING';
    this.timeSec += dt;
    this.castleFlash = Math.max(0, this.castleFlash - dt * 3.5);

    if (demo) {
      const tx =
        ti === 3 || ti === 4
          ? Math.sin(this.timeSec * 1.2) > 0.45
            ? 325
            : Math.sin(this.timeSec * 1.2) < -0.45
              ? 95
              : this.cRope > 0
                ? 248
                : 171
          : ti === 2
            ? Math.sin(this.timeSec * 1.3) > 0.25
              ? 314
              : this.cRope > 0
                ? 210
                : 104
            : ti === 1
              ? this.turHP > 0
                ? Math.sin(this.timeSec * 1.5) > 0
                  ? 316
                  : 104
                : 210
              : this.cRope > 0
                ? Math.sin(this.timeSec * 1.6) > 0.1
                  ? 210
                  : 312
                : 210;
      const pc = this.canX;
      this.canX += (tx - this.canX) * dt * 3.5;
      this.wheelRot += (this.canX - pc) * 0.08;
      if (this.timeSec > Math.min(26, sp.duration + 2)) this.setupBattle(s.stage, true);
    } else {
      const mv =
        (this.keys.ArrowRight || this.keys.KeyD ? 1 : 0) -
        (this.keys.ArrowLeft || this.keys.KeyA ? 1 : 0);
      if (mv) {
        this.canX = Math.max(66, Math.min(354, this.canX + mv * 230 * dt));
        this.wheelRot += mv * 18 * dt;
        this.cb.onPlayerMove?.();
      }
    }

    // Mini-boss wave trigger (64-70% of stage duration, or every 25s in Endless mode)
    if (!demo && this.timeSec >= this.nextBossSec) {
      this.spawnBoss(sp);
      this.nextBossSec = sp.endless ? this.nextBossSec + 25 : 999999;
    }

    // Hardcore / Stage 10+ extra final boss near the end of the stage
    if (!demo && !this.overlordSpawned && this.timeSec >= this.overlordSec) {
      this.overlordSpawned = true;
      this.spawnOverlordBoss(sp);
    }

    // Periodic cleave-wielding elite soldiers (non-boss)
    if (
      !demo &&
      sp.eliteInterval > 0 &&
      this.timeSec >= this.nextEliteSec &&
      (sp.endless || sp.isSiege || this.timeSec < sp.duration - 2)
    ) {
      this.spawnElite(sp);
      this.nextEliteSec += sp.eliteInterval;
    }

    const rate = getEnemySpawnRate(sp, this.timeSec);
    this.curSpawnRate = rate;

    this.spAcc += rate * dt;
    const nAdd = this.spAcc | 0;
    if (nAdd > 0) {
      this.spAcc -= nAdd;
      const spawnBand = ti === 0 ? 52 : 20;
      for (let rs = 0; rs < nAdd; rs++) {
        const sy = 122 + Math.random() * spawnBand;
        const wb0 = wallBounds(ti, sy);
        const pad = RED_WALL_PAD + 3;
        const span = Math.max(8, wb0[1] - wb0[0] - pad * 2);
        const eHp = getEnemyHpForTime(sp, this.timeSec);
        if (this.red.length >= MAX_RED_UNITS) {
          let merged = false;
          for (let tries = 0; tries < 6; tries++) {
            const idx = (Math.random() * this.red.length) | 0;
            const ru = this.red[idx];
            if (ru && !ru.dead && !ru.isBoss && !ru.isElite && ru.hp < 30) {
              ru.hp += eHp;
              ru.maxHp = Math.max(ru.maxHp, ru.hp);
              merged = true;
              break;
            }
          }
          if (!merged) {
            this.red.push(this.createRedUnit(wb0[0] + pad + Math.random() * span, sy, eHp));
          }
        } else {
          this.red.push(this.createRedUnit(wb0[0] + pad + Math.random() * span, sy, eHp));
        }
      }
    }

    if (!demo) {
      this.skillCDs.freeze = Math.max(0, this.skillCDs.freeze - dt);
      this.skillCDs.poison = Math.max(0, this.skillCDs.poison - dt);
      this.skillCDs.meteor = Math.max(0, this.skillCDs.meteor - dt);
      this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    }

    const fRate = getFireRate(s.upg.rate);
    this.fireCD -= dt;
    for (let bi = 0; bi < 3; bi++) {
      this.barrels[bi] = Math.max(0, this.barrels[bi] - dt * 5);
    }
    if (this.fireCD <= 0) {
      this.fireCD = 1 / fRate;
      const avgMulti = getMultiCount(s.upg.multi);
      const baseCnt = Math.floor(avgMulti);
      const cnt = baseCnt + (Math.random() < avgMulti - baseCnt ? 1 : 0);
      for (let c = 0; c < cnt; c++) {
        const sx = Math.max(58, Math.min(362, this.canX + (c - (cnt - 1) * 0.5) * 9));
        let ln: Lane;
        if (ti === 3 || ti === 4) {
          ln = sx < DIV4_1 ? 'A' : sx < DIV4_2 ? 'B' : sx < DIV4_3 ? 'C' : 'D';
        } else {
          ln = sx < DIV_L ? 'LEFT' : sx > DIV_R ? 'RIGHT' : 'CENTER';
        }
        this.spawnBlue(sx, CAN_Y - 24, ln, false, false);
      }
      this.barrels[(Math.random() * 3) | 0] = 1;
      if (!demo) sfx.fire();
    }

    // Staggered bomb drop queue (Lane D triple bomber / meteor)
    for (let i = this.pendingBombs.length - 1; i >= 0; i--) {
      const pb = this.pendingBombs[i];
      pb.delay -= dt;
      if (pb.delay <= 0) {
        this.launchBomb(pb.dmg, pb.radius, pb.triple, !!pb.meteor);
        swapPop(this.pendingBombs, i);
      }
    }

    // Falling bombs & AoE detonation
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bm = this.bombs[i];
      bm.t += dt;
      if (bm.t >= bm.dur) {
        const isPoison = !!(bm.poisonDur && bm.poisonDur > 0);
        const br2 = bm.radius * bm.radius;
        let bKills = 0;
        for (let j = 0; j < this.red.length; j++) {
          const rr = this.red[j];
          if (rr.dead) continue;
          const dx = rr.x - bm.tx;
          const dy = rr.y - bm.ty;
          if (dx * dx + dy * dy <= br2) {
            const hitDmg = isPoison
              ? rr.isBoss
                ? Math.max(bm.dmg * 2, 2)
                : bm.dmg
              : rr.isBoss
                ? Math.max(bm.dmg * 2, 5)
                : bm.dmg;
            rr.hp -= hitDmg;
            if (rr.hp <= 0) {
              rr.dead = true;
              bKills++;
              this.awardSpecialKill(rr, demo, '폭격 ');
            }
          }
        }
        if (isPoison) {
          this.poisonClouds.push({
            x: bm.tx,
            y: bm.ty,
            radius: bm.radius,
            rem: bm.poisonDur!,
            maxDur: bm.poisonDur!,
            tickCd: 0.5,
            dmg: bm.poisonTickDmg ?? 1,
          });
          if (this.rings.length < 36) {
            this.rings.push({ x: bm.tx, y: bm.ty, r: 8, max: bm.radius, col: '#4ade80' });
            this.rings.push({ x: bm.tx, y: bm.ty, r: 4, max: bm.radius * 0.65, col: '#bef264' });
          }
          if (bKills > 0) {
            this.kills += bKills;
            this.goldAcc += bKills * sp.goldPerKill;
            this.addPop(bm.tx, bm.ty - 14, `☠️ 독가스 ${bKills}처치!`, '#bef264');
          } else {
            this.addPop(bm.tx, bm.ty - 12, '☠️ 독가스 전개!', '#86efac');
          }
          if (!demo) {
            sfx.skillPoison();
            this.addShake(2.6);
          }
        } else {
          if (this.rings.length < 36) {
            this.rings.push({ x: bm.tx, y: bm.ty, r: 8, max: bm.radius, col: bm.triple ? '#f43f5e' : '#fb923c' });
            this.rings.push({ x: bm.tx, y: bm.ty, r: 4, max: bm.radius * 0.62, col: '#fde047' });
          }
          if (bm.siegeCastleDmg && bm.siegeCastleDmg > 0 && sp.isSiege) {
            if (bKills > 0) {
              this.kills += bKills;
              this.goldAcc += bKills * sp.goldPerKill;
            }
            this.addPop(bm.tx, 162, `🪨 성벽 강타 -${bm.siegeCastleDmg}!`, '#fde047');
            if (!demo) {
              sfx.artillery();
              this.addShake(4.8);
            }
            swapPop(this.bombs, i);
            this.damageCastle(bm.siegeCastleDmg, bm.tx, 154, demo);
            if (this.mode === 'RESULT') return;
            continue;
          }
          if (bKills > 0) {
            this.kills += bKills;
            this.goldAcc += bKills * sp.goldPerKill;
            this.addPop(bm.tx, bm.ty - 14, `💥 ${bKills}처치!`, '#fde047');
          } else {
            this.addPop(bm.tx, bm.ty - 12, '💥 폭격!', '#fb923c');
          }
          if (!demo) {
            sfx.artillery();
            this.addShake(bm.triple ? 3.8 : 4.4);
          }
          if (bm.meteor && sp.isSiege && bm.ty <= 215) {
            const cDmg = bm.dmg * 3;
            this.addPop(bm.tx, 162, `☄️ 성채 강타 -${cDmg}!`, '#fde047');
            swapPop(this.bombs, i);
            this.damageCastle(cDmg, bm.tx, 154, demo);
            if (this.mode === 'RESULT') return;
            continue;
          }
        }
        swapPop(this.bombs, i);
      }
    }

    // Active poison gas clouds (periodic fixed-area DoT)
    for (let i = this.poisonClouds.length - 1; i >= 0; i--) {
      const pc = this.poisonClouds[i];
      pc.rem -= dt;
      pc.tickCd -= dt;
      if (pc.tickCd <= 0 && pc.rem > 0) {
        pc.tickCd += 0.5;
        const pr2 = pc.radius * pc.radius;
        let pKills = 0;
        for (let j = 0; j < this.red.length; j++) {
          const rr = this.red[j];
          if (rr.dead) continue;
          const dx = rr.x - pc.x;
          const dy = rr.y - pc.y;
          if (dx * dx + dy * dy <= pr2) {
            rr.hp -= rr.isBoss ? pc.dmg * 2 : pc.dmg;
            if (rr.hp <= 0) {
              rr.dead = true;
              pKills++;
              this.awardSpecialKill(rr, demo, '독살 ');
            }
          }
        }
        if (pKills > 0) {
          this.kills += pKills;
          this.goldAcc += pKills * sp.goldPerKill;
        }
        if (this.rings.length < 36) {
          this.rings.push({ x: pc.x, y: pc.y, r: 10, max: pc.radius, col: '#84cc16' });
        }
      }
      if (pc.rem <= 0) {
        swapPop(this.poisonClouds, i);
      }
    }

    // Castle Rampart Defense Volleys (Siege theme 4)
    if (sp.isSiege && !demo) {
      if ((this.castleVolleyCD -= dt) <= 0) {
        this.castleVolleyCD = this.castleHP < this.castleMaxHP * 0.5 ? 5.5 : 7.5;
        let upperPower = 0;
        for (let bi = 0; bi < this.blue.length; bi++) {
          const bu = this.blue[bi];
          if (!bu.dead && bu.y < NECK_Y - 10) upperPower += bu.power;
        }
        if (upperPower >= 6) {
          const targets: Array<{ x: number; y: number }> = [];
          for (let pick = 0; pick < 2; pick++) {
            let bestScore = 0;
            let bx = 210;
            let by = 260;
            const stepB = Math.max(1, Math.floor(this.blue.length / 26));
            for (let i = 0; i < this.blue.length; i += stepB) {
              const cand = this.blue[i];
              if (cand.dead || cand.y >= NECK_Y - 12) continue;
              let tooClose = false;
              for (const t0 of targets) {
                if ((cand.x - t0.x) * (cand.x - t0.x) + (cand.y - t0.y) * (cand.y - t0.y) < 55 * 55) {
                  tooClose = true;
                  break;
                }
              }
              if (tooClose) continue;
              let cluster = 0;
              for (let j = 0; j < this.blue.length; j += stepB) {
                const o = this.blue[j];
                if (o.dead || o.y >= NECK_Y) continue;
                const d2 = (o.x - cand.x) * (o.x - cand.x) + (o.y - cand.y) * (o.y - cand.y);
                if (d2 <= 34 * 34) cluster += o.power;
              }
              if (cluster > bestScore) {
                bestScore = cluster;
                bx = cand.x;
                by = cand.y;
              }
            }
            if (bestScore >= 3) {
              targets.push({ x: bx, y: by });
              this.castleVolleys.push({ tx: bx, ty: by, t: 0, dur: 0.95, radius: 34 });
            }
          }
        }
      }
    }
    for (let i = this.castleVolleys.length - 1; i >= 0; i--) {
      const cv = this.castleVolleys[i];
      cv.t += dt;
      if (cv.t >= cv.dur) {
        const cr2 = cv.radius * cv.radius;
        let remDmg = 12;
        for (let j = 0; j < this.blue.length && remDmg > 0; j++) {
          const bu = this.blue[j];
          if (bu.dead || bu.power <= 0) continue;
          const dx = bu.x - cv.tx;
          const dy = bu.y - cv.ty;
          if (dx * dx + dy * dy <= cr2) {
            const take = Math.min(bu.power, remDmg);
            bu.power -= take;
            remDmg -= take;
            if (bu.power <= 0) bu.dead = true;
          }
        }
        if (this.rings.length < 36) {
          this.rings.push({ x: cv.tx, y: cv.ty, r: 6, max: cv.radius, col: '#ef4444' });
        }
        this.addPop(cv.tx, cv.ty - 12, '🔥 성벽 포격!', '#fca5a5');
        if (!demo) {
          sfx.artillery();
          this.addShake(3.2);
        }
        swapPop(this.castleVolleys, i);
      }
    }

    if (ti === 1 && this.turHP <= 0) {
      if ((this.turCD -= dt) <= 0) {
        this.turCD = sp.turInterval;
        // Spawn turret reinforcements right before the bottleneck
        const nbT = wallBounds(ti, NECK_Y + 12);
        const spanT = Math.max(40, nbT[1] - nbT[0] - 28);
        this.addPop((nbT[0] + nbT[1]) * 0.5, NECK_Y + 8, `🔥 다연장 지원 +${sp.turReinforce}`, '#fde047');
        if (this.tracers.length < 18) {
          this.tracers.push({
            x1: 318,
            y1: PROP_Y - 18,
            x2: (nbT[0] + nbT[1]) * 0.5,
            y2: NECK_Y + 12,
            t: 0.2,
            maxT: 0.2,
          });
        }
        const cols = 3;
        for (let m = 0; m < sp.turReinforce; m++) {
          const tx = nbT[0] + 14 + ((m % cols) / (cols - 1)) * spanT + (Math.random() - 0.5) * 6;
          const ty = NECK_Y + 8 + Math.floor(m / cols) * 7;
          this.spawnBlue(tx, ty, 'CENTER', true, false);
        }
      }
      if ((this.turShellCD -= dt) <= 0 && this.red.length > 0) {
        this.turShellCD = sp.endless ? 2.7 : Math.max(2.0, 2.7 - Math.floor((s.stage - 1) / 5) * 0.15);
        // Fire strategic anti-armor AoE shells at highest-priority threats (lowest Y / high HP)
        const picks: RedUnit[] = [];
        for (let sIdx = 0; sIdx < sp.turShells; sIdx++) {
          let best: RedUnit | null = null;
          let bestScore = -1e9;
          for (let j = 0; j < this.red.length; j++) {
            const cand = this.red[j];
            if (cand.dead || cand.y > NECK_Y + 62) continue;
            let tooClose = false;
            for (let p = 0; p < picks.length; p++) {
              const dxp = cand.x - picks[p].x;
              const dyp = cand.y - picks[p].y;
              if (dxp * dxp + dyp * dyp < 46 * 46) {
                tooClose = true;
                break;
              }
            }
            if (tooClose) continue;
            const score = cand.y + cand.hp * 26;
            if (score > bestScore) {
              bestScore = score;
              best = cand;
            }
          }
          if (best) picks.push(best);
        }
        let blastKills = 0;
        const blastR2 = 30 * 30;
        for (let p = 0; p < picks.length; p++) {
          const tx = picks[p].x;
          const ty = picks[p].y;
          if (this.tracers.length < 18) {
            this.tracers.push({ x1: 318, y1: PROP_Y - 16, x2: tx, y2: ty, t: 0.24, maxT: 0.24 });
          }
          if (this.rings.length < 36) {
            this.rings.push({ x: tx, y: ty, r: 6, max: 30, col: '#fbbf24' });
          }
          for (let j = 0; j < this.red.length; j++) {
            const rr = this.red[j];
            if (rr.dead) continue;
            const dxb = rr.x - tx;
            const dyb = rr.y - ty;
            if (dxb * dxb + dyb * dyb <= blastR2) {
              rr.hp -= sp.turShellDmg;
              if (rr.hp <= 0) {
                rr.dead = true;
                blastKills++;
                this.awardSpecialKill(rr, demo, '포격 ');
              }
            }
          }
        }
        if (picks.length > 0 && !demo) {
          sfx.artillery();
          this.addShake(2.6);
        }
        if (blastKills > 0) {
          this.kills += blastKills;
          this.goldAcc += blastKills * sp.goldPerKill;
          this.addPop(318, NECK_Y - 2, `💥 화포 포격 ${blastKills}처치`, '#fde047');
        }
      }
    }

    this.ensureGridCap(Math.max(this.red.length, this.blue.length));
    this.indexAiGrid(this.red, this.aiRH, this.aiRN);

    let maxRY = -1;
    let lkCnt = 0;
    let lkX = 0;
    let lkY = 0;
    let hasBluePast = false;
    for (let i = 0; i < this.blue.length; i++) {
      if (!this.blue[i].dead && this.blue[i].y < NECK_Y) {
        hasBluePast = true;
        break;
      }
    }
    for (let h0 = 0; h0 < this.heroes.length; h0++) {
      if (!this.heroes[h0].dead && this.heroes[h0].y < NECK_Y) hasBluePast = true;
    }
    for (let rm0 = 0; rm0 < this.rams.length; rm0++) {
      if (!this.rams[rm0].dead && this.rams[rm0].y < NECK_Y) hasBluePast = true;
    }
    for (let i = 0; i < this.red.length; i++) {
      const r0 = this.red[i];
      if (r0.dead) continue;
      if (r0.y > maxRY) maxRY = r0.y;
      if (r0.y > NECK_Y - 12) {
        lkCnt++;
        lkX += r0.x;
        lkY += r0.y;
      }
    }
    let vanX = 210;
    let vanY = 220;
    if (this.red.length) {
      let vxS = 0;
      let vyS = 0;
      let vC = 0;
      for (let i = 0; i < this.red.length; i++) {
        const r1 = this.red[i];
        if (!r1.dead && r1.y >= maxRY - 34) {
          vxS += r1.x;
          vyS += r1.y;
          vC++;
        }
      }
      if (vC) {
        vanX = vxS / vC;
        vanY = vyS / vC;
      }
    }
    if (lkCnt) {
      lkX /= lkCnt;
      lkY /= lkCnt;
    } else {
      lkX = vanX;
      lkY = vanY;
    }

    const rDmg = getRopeDmg(s.upg.rope);
    const nbP = wallBounds(ti, NECK_Y);
    const pMid = (nbP[0] + nbP[1]) * 0.5;
    const pHalf = (nbP[1] - nbP[0] - 16) * 0.5;
    const isFourLane = ti === 3 || ti === 4;

    const blueCount = this.blue.length;
    for (let i = 0; i < blueCount; i++) {
      const b = this.blue[i];
      if (b.dead) continue;
      b.prevY = b.y;
      if (b.originLane === 'LEFT' && this.lRope > 0 && b.y <= ROPE_Y + 6 && b.prevY >= ROPE_Y - 6) {
        this.lRope = Math.max(0, this.lRope - rDmg * b.power);
        this.underlayDirty = true;
        b.dead = true;
        this.rings.push({ x: b.x, y: ROPE_Y, r: 3, max: 14, col: '#fde047' });
        if (this.lRope <= 0) {
          this.addPop(104, ROPE_Y - 18, '좌측 개방!', '#60a5fa');
          if (!demo) {
            sfx.ropeBreak();
            this.addShake(3.5);
          }
        }
        continue;
      }
      if (
        (b.originLane === 'CENTER' || b.originLane === 'C') &&
        this.cRope > 0 &&
        b.y <= ROPE_Y + 6 &&
        b.prevY >= ROPE_Y - 6
      ) {
        this.cRope = Math.max(0, this.cRope - rDmg * b.power);
        this.underlayDirty = true;
        b.dead = true;
        this.rings.push({ x: b.x, y: ROPE_Y, r: 3, max: 15, col: '#fde047' });
        if (this.cRope <= 0) {
          this.addPop(isFourLane ? 248.5 : 210, ROPE_Y - 18, isFourLane ? '⚡ C루트 돌파!' : '⚡ 중앙 돌파!', '#c084fc');
          if (!demo) {
            sfx.ropeBreak();
            this.addShake(4.2);
          }
        }
        continue;
      }
      if (
        ti === 1 &&
        ((b.originLane === 'RIGHT' && b.y <= PROP_Y + 22) ||
          (b.y <= PROP_Y + 22 && b.y >= SEAL_TOP + 2 && b.x >= DIV_R))
      ) {
        b.dead = true;
        this.rings.push({ x: 318, y: PROP_Y, r: 4, max: 16, col: '#fde047' });
        if (this.turHP > 0) {
          this.turHP = Math.max(0, this.turHP - rDmg * b.power);
          this.underlayDirty = true;
          if (this.turHP <= 0) {
            this.addPop(318, PROP_Y - 30, '⚡ 황금 화포 점령!', '#fde047');
            if (!demo) {
              sfx.ropeBreak();
              this.addShake(4.8);
            }
          }
        } else {
          // Overcharge captured turret slightly when shooting the sealed turret bay
          this.turCD = Math.max(0, this.turCD - 0.06 * b.power);
          this.turShellCD = Math.max(0, this.turShellCD - 0.08 * b.power);
        }
        continue;
      }
      if (
        ti === 2 &&
        ((b.originLane === 'RIGHT' && b.y <= PROP_Y + 18) ||
          (b.y <= PROP_Y + 18 && b.y >= SEAL_TOP + 2 && b.x >= DIV_R))
      ) {
        this.consumeShrineSoldier(b, rDmg * b.power, sp);
        continue;
      }
      if (
        ti === 3 &&
        ((b.originLane === 'A' && b.y <= PROP_Y + 20) ||
          (b.y <= PROP_Y + 20 && b.y >= SEAL_TOP + 2 && b.x <= DIV4_1))
      ) {
        this.hitBombPropA(b, rDmg, sp);
        continue;
      }
      if (
        ti === 3 &&
        ((b.originLane === 'D' && b.y <= PROP_Y + 20) ||
          (b.y <= PROP_Y + 20 && b.y >= SEAL_TOP + 2 && b.x >= DIV4_3))
      ) {
        this.hitBombPropD(b, rDmg, sp);
        continue;
      }
      if (
        ti === 4 &&
        ((b.originLane === 'A' && b.y <= PROP_Y + 20) ||
          (b.y <= PROP_Y + 20 && b.y >= SEAL_TOP + 2 && b.x <= DIV4_1))
      ) {
        this.hitCatapultProp(b, rDmg, sp);
        continue;
      }
      if (
        ti === 4 &&
        ((b.originLane === 'D' && b.y <= PROP_Y + 20) ||
          (b.y <= PROP_Y + 20 && b.y >= SEAL_TOP + 2 && b.x >= DIV4_3))
      ) {
        this.hitRamProp(b, rDmg, sp);
        continue;
      }

      const bSpd = b.y > DIV_BOT + 10 ? 162.8 : 58.0;
      let vx = 0;
      let vy = -bSpd;
      if (b.y > DIV_TOP) {
        if (isFourLane) {
          if (b.originLane === 'A') b.x = Math.max(58, Math.min(DIV4_1 - 5, b.x));
          else if (b.originLane === 'B') b.x = Math.max(DIV4_1 + 5, Math.min(DIV4_2 - 5, b.x));
          else if (b.originLane === 'C') b.x = Math.max(DIV4_2 + 5, Math.min(DIV4_3 - 5, b.x));
          else b.x = Math.max(DIV4_3 + 5, Math.min(362, b.x));
        } else {
          if (b.originLane === 'LEFT') b.x = Math.max(58, Math.min(DIV_L - 5, b.x));
          else if (b.originLane === 'CENTER') b.x = Math.max(DIV_L + 5, Math.min(DIV_R - 5, b.x));
          else b.x = Math.max(DIV_R + 5, Math.min(362, b.x));
        }
      } else if (b.y > NECK_Y) {
        vx = (pMid + b.spread * pHalf - b.x) * 4.2;
        if (lkCnt > 0 && Math.abs(lkY - b.y) < 48) {
          const pd = Math.hypot(lkX - b.x, lkY - b.y) || 1;
          vx = ((lkX - b.x) / pd) * bSpd * 0.85;
        }
      } else if (this.red.length || sp.isSiege) {
        const bcx = (b.x / AI_CELL) | 0;
        const bcy = (b.y / AI_CELL) | 0;
        let vIdx = -1;
        let bestY = -1e9;
        let chk = 0;
        for (let dy = -2; dy <= 2 && chk < 18; dy++) {
          const ny = bcy + dy;
          if (ny < 0 || ny >= AI_GH) continue;
          for (let dx = -2; dx <= 2 && chk < 18; dx++) {
            const nx = bcx + dx;
            if (nx < 0 || nx >= AI_GW) continue;
            for (let rj = this.aiRH[ny * AI_GW + nx]; rj !== -1 && chk < 18; rj = this.aiRN[rj]) {
              const cr = this.red[rj];
              if (cr.dead) continue;
              chk++;
              const d2 = (cr.x - b.x) * (cr.x - b.x) + (cr.y - b.y) * (cr.y - b.y);
              if (d2 <= 115 * 115) {
                const pri = cr.y - Math.sqrt(d2) * 0.18;
                if (pri > bestY) {
                  bestY = pri;
                  vIdx = rj;
                }
              }
            }
          }
        }
        if (vIdx !== -1) {
          const tr = this.red[vIdx];
          const td = Math.hypot(tr.x - b.x, tr.y - b.y) || 1;
          vx = ((tr.x - b.x) / td) * 58.0;
          vy = ((tr.y - b.y) / td) * 58.0;
        } else if (sp.isSiege && b.y < 210) {
          const gateAimX = Math.max(115, Math.min(305, b.x));
          const gd = Math.hypot(gateAimX - b.x, 148 - b.y) || 1;
          vx = ((gateAimX - b.x) / gd) * 58.0;
          vy = Math.min(-32, ((148 - b.y) / gd) * 58.0);
        } else if (lkCnt > 0 && b.y > 235) {
          const ld = Math.hypot(lkX - b.x, lkY - b.y) || 1;
          vx = ((lkX - b.x) / ld) * 58.0;
          vy = ((lkY - b.y) / ld) * 58.0;
        } else if (sp.isSiege && !this.red.length) {
          const gateAimX = Math.max(115, Math.min(305, b.x));
          const gd = Math.hypot(gateAimX - b.x, 148 - b.y) || 1;
          vx = ((gateAimX - b.x) / gd) * 58.0;
          vy = Math.min(-32, ((148 - b.y) / gd) * 58.0);
        } else {
          const wf = wallBounds(ti, Math.max(140, vanY));
          const aimX = Math.max(wf[0] + 10, Math.min(wf[1] - 10, vanX + b.spread * (wf[1] - wf[0] - 22) * 0.38));
          const ad = Math.hypot(aimX - b.x, vanY - b.y) || 1;
          vx = ((aimX - b.x) / ad) * 50;
          vy = Math.min(-24, ((vanY - b.y) / ad) * 58.0);
        }
      }
      b.x += vx * dt;
      b.y += vy * dt;

      if (sp.isSiege && b.y <= 156) {
        b.dead = true;
        this.damageCastle(b.power, b.x, 154, demo);
        if (this.mode === 'RESULT') return;
        continue;
      }

      if (ti === 1 && b.originLane === 'RIGHT') {
        b.x = Math.max(DIV_R + 5, Math.min(362, b.x));
        if (b.y <= PROP_Y + 22) {
          b.dead = true;
          this.rings.push({ x: 318, y: PROP_Y, r: 4, max: 16, col: '#fde047' });
          if (this.turHP > 0) {
            this.turHP = Math.max(0, this.turHP - rDmg * b.power);
            this.underlayDirty = true;
            if (this.turHP <= 0) {
              this.addPop(318, PROP_Y - 30, '⚡ 황금 화포 점령!', '#fde047');
              if (!demo) {
                sfx.ropeBreak();
                this.addShake(4.8);
              }
            }
          } else {
            this.turCD = Math.max(0, this.turCD - 0.06 * b.power);
            this.turShellCD = Math.max(0, this.turShellCD - 0.08 * b.power);
          }
        }
        continue;
      }
      if (ti === 2 && b.originLane === 'RIGHT') {
        b.x = Math.max(DIV_R + 5, Math.min(362, b.x));
        if (b.y <= PROP_Y + 18) {
          this.consumeShrineSoldier(b, rDmg * b.power, sp);
        }
        continue;
      }
      if (ti === 3 && b.originLane === 'A') {
        b.x = Math.max(58, Math.min(DIV4_1 - 5, b.x));
        if (b.y <= PROP_Y + 20) this.hitBombPropA(b, rDmg, sp);
        continue;
      }
      if (ti === 3 && b.originLane === 'D') {
        b.x = Math.max(DIV4_3 + 5, Math.min(362, b.x));
        if (b.y <= PROP_Y + 20) this.hitBombPropD(b, rDmg, sp);
        continue;
      }
      if (ti === 4 && b.originLane === 'A') {
        b.x = Math.max(58, Math.min(DIV4_1 - 5, b.x));
        if (b.y <= PROP_Y + 20) this.hitCatapultProp(b, rDmg, sp);
        continue;
      }
      if (ti === 4 && b.originLane === 'D') {
        b.x = Math.max(DIV4_3 + 5, Math.min(362, b.x));
        if (b.y <= PROP_Y + 20) this.hitRamProp(b, rDmg, sp);
        continue;
      }

      if (ti === 2 && b.originLane === 'LEFT') {
        for (let si = 0; si < 3; si++) {
          if (!(b.st & (1 << si)) && b.prevY >= STAIR_Y[si] && b.y < STAIR_Y[si]) {
            b.st |= 1 << si;
            this.multBlue(b, 2, '+1', '#60a5fa', 7);
          }
        }
      } else if (!b.tier1Used) {
        if (isFourLane) {
          if (b.originLane === 'B' && b.prevY >= GATE_SIDE_Y && b.y < GATE_SIDE_Y) {
            b.tier1Used = true;
            this.multBlue(b, 3, 'x3', '#38bdf8');
          } else if (b.originLane === 'C' && this.cRope <= 0 && b.prevY >= GATE_MID_Y && b.y < GATE_MID_Y) {
            b.tier1Used = true;
            this.multBlue(b, 6, 'x6', '#c084fc');
          }
        } else if (b.originLane === 'LEFT' && this.lRope <= 0 && b.prevY >= GATE_SIDE_Y && b.y < GATE_SIDE_Y) {
          b.tier1Used = true;
          const lm = ti === 1 ? 2 : 4;
          this.multBlue(b, lm, 'x' + lm, ti === 1 ? '#38bdf8' : '#60a5fa');
        } else if (b.originLane === 'CENTER' && this.cRope <= 0 && b.prevY >= GATE_MID_Y && b.y < GATE_MID_Y) {
          b.tier1Used = true;
          this.multBlue(b, 6, 'x6', '#c084fc');
        } else if (b.originLane === 'RIGHT' && ti === 0 && b.prevY >= GATE_SIDE_Y && b.y < GATE_SIDE_Y) {
          b.tier1Used = true;
          this.multBlue(b, 2, 'x2', '#38bdf8');
        }
      }
      if (!b.neckUsed && b.prevY >= NECK_Y && b.y < NECK_Y) {
        b.neckUsed = true;
        b.x = Math.max(nbP[0] + 7, Math.min(nbP[1] - 7, pMid + b.spread * pHalf * 0.85));
        this.multBlue(b, sp.neck, 'x' + sp.neck, '#c084fc');
      }
      const wbb = wallBounds(ti, b.y);
      b.x = Math.max(wbb[0] + 5, Math.min(wbb[1] - 5, b.x));
      if ((ti === 1 || ti === 2) && b.originLane === 'CENTER' && b.y >= SEAL_TOP + 4) {
        b.x = Math.max(DIV_L + 5, Math.min(DIV_R - 5, b.x));
      } else if (isFourLane && b.y >= SEAL_TOP + 4) {
        if (b.originLane === 'B') b.x = Math.max(DIV4_1 + 5, Math.min(DIV4_2 - 5, b.x));
        else if (b.originLane === 'C') b.x = Math.max(DIV4_2 + 5, Math.min(DIV4_3 - 5, b.x));
      }
      b.y = Math.max(122, b.y);
    }

    const slow = !demo && this.timeSec < 3.0 ? 0.8 : 1.0;
    const hidLane = isFourLane
      ? this.canX < DIV4_2
        ? 0
        : 1
      : this.canX < DIV_L
        ? 0
        : this.canX > DIV_R
          ? ti === 0
            ? 2
            : 1
          : 1;

    let blueUpperCnt = 0;
    let blueUpperX = 0;
    let blueUpperY = 0;
    let blueUpperMinX = W;
    let blueUpperMaxX = 0;
    const blueLaneCnt: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < this.blue.length; i++) {
      const bu = this.blue[i];
      if (bu.dead) continue;
      if (bu.y < NECK_Y + 24) {
        blueUpperCnt++;
        blueUpperX += bu.x;
        blueUpperY += bu.y;
        if (bu.x < blueUpperMinX) blueUpperMinX = bu.x;
        if (bu.x > blueUpperMaxX) blueUpperMaxX = bu.x;
      } else if (isFourLane) {
        if (bu.x >= DIV4_1 && bu.x < DIV4_2) blueLaneCnt[0] += bu.power;
        else if (bu.x >= DIV4_2 && bu.x <= DIV4_3) blueLaneCnt[1] += bu.power;
      } else {
        const li = bu.x < DIV_L ? 0 : bu.x > DIV_R ? 2 : 1;
        blueLaneCnt[li] += bu.power;
      }
    }
    if (blueUpperCnt > 0) {
      blueUpperX /= blueUpperCnt;
      blueUpperY /= blueUpperCnt;
    }

    const cs = isFourLane ? [171.5, 248.5, 248.5] : ti === 0 ? [104, 210, 316] : [104, 210, 210];
    const sps = isFourLane ? [26, 26, 26] : [34, 44, 36];
    const openLanes: number[] = [];
    if (isFourLane) {
      openLanes.push(0); // Route B (open x3)
      if (this.cRope <= 0) openLanes.push(1); // Route C (x6 behind rope)
    } else {
      if (this.lRope <= 0) openLanes.push(0);
      if (this.cRope <= 0) openLanes.push(1);
      if (ti === 0) openLanes.push(2);
      if (openLanes.length === 0) openLanes.push(ti === 0 ? 2 : 0);
    }

    let weakLane = openLanes[0];
    let bestLaneScore = 1e9;
    for (let oi = 0; oi < openLanes.length; oi++) {
      const li = openLanes[oi];
      const score = blueLaneCnt[li] + (li === hidLane ? 12 : 0);
      if (score < bestLaneScore) {
        bestLaneScore = score;
        weakLane = li;
      }
    }

    const steerRate = Math.min(1, 8.5 * dt);
    const wbUpper = blueUpperCnt > 0 ? wallBounds(ti, Math.min(NECK_Y, blueUpperY + 20)) : null;

    this.ensureGridCap(this.blue.length);
    this.indexGrid(this.blue, this.bH, this.bN);
    this.indexAiGrid(this.blue, this.aiBH, this.aiBN);

    for (let i = 0; i < this.red.length; i++) {
      const r = this.red[i];
      if (r.dead) continue;
      r.prevY = r.y;
      const rcx = (r.x / AI_CELL) | 0;
      const rcy = (r.y / AI_CELL) | 0;
      let nB = -1;
      let nBD2 = 138 * 138;
      let chk = 0;
      for (let dy = -2; dy <= 3 && chk < 18 && nBD2 > 24 * 24; dy++) {
        const ny = rcy + dy;
        if (ny < 0 || ny >= AI_GH) continue;
        for (let dx = -3; dx <= 3 && chk < 18 && nBD2 > 24 * 24; dx++) {
          const nx = rcx + dx;
          if (nx < 0 || nx >= AI_GW) continue;
          for (let bj = this.aiBH[ny * AI_GW + nx]; bj !== -1 && chk < 18; bj = this.aiBN[bj]) {
            const cb = this.blue[bj];
            if (cb.dead) continue;
            chk++;
            // Don't chase blue units across an intact blocking rope
            if (r.y < ROPE_Y - 6 && cb.y > ROPE_Y - 6 && this.isLaneBlockedForRed(ti, cb.x)) continue;
            const qx = cb.x - r.x;
            const qy = cb.y - r.y;
            const qd2 = qx * qx + qy * qy;
            if (qy >= -72 && qy <= 116 && qd2 < nBD2) {
              nBD2 = qd2;
              nB = bj;
              if (nBD2 <= 24 * 24) break;
            }
          }
        }
      }

      let nH = -1;
      let nHD2 = 128 * 128;
      for (let h0 = 0; h0 < this.heroes.length; h0++) {
        const ch = this.heroes[h0];
        if (ch.dead) continue;
        const hdx = ch.x - r.x;
        const hdy = ch.y - r.y;
        const hd2 = hdx * hdx + hdy * hdy;
        if (hdy >= -70 && hdy <= 110 && hd2 < nHD2) {
          nHD2 = hd2;
          nH = h0;
        }
      }

      const upperRush = hasBluePast && r.y < NECK_Y ? 1.24 : 1.0;
      let wantVx = 0;
      let wantVy = 25.5 * slow;
      let spd = 25.5 * upperRush * slow;

      const inBlockedPocket = r.y > DIV_TOP - 6 && r.y <= ROPE_Y - 8 && this.isLaneBlockedForRed(ti, r.x);

      if (inBlockedPocket) {
        // Blocked by an intact rope/turret: back out above DIV_TOP and detour to an open lane
        spd = 29.0 * slow;
        const aimX = cs[weakLane];
        const aimY = DIV_TOP - 16;
        const ad = Math.hypot(aimX - r.x, aimY - r.y) || 1;
        wantVx = ((aimX - r.x) / ad) * spd;
        wantVy = ((aimY - r.y) / ad) * spd;
      } else if (nH !== -1 && (nB === -1 || nHD2 < nBD2) && (r.y < BREACH_Y - 52 || nHD2 < 48 * 48)) {
        const th = this.heroes[nH];
        const dx = th.x - r.x;
        const dy = th.y - r.y;
        const dist = Math.sqrt(nHD2) || 1;
        spd = (dist < 42 ? 33.5 : 31.0) * upperRush * slow;
        wantVx = (dx / dist) * spd;
        wantVy = (dy / dist) * spd;
      } else if (nB !== -1 && (r.y < BREACH_Y - 52 || nBD2 < 44 * 44)) {
        const tb = this.blue[nB];
        const dx = tb.x - r.x;
        const dy = tb.y - r.y;
        const dist = Math.sqrt(nBD2) || 1;
        if (dist < 34) {
          // Close-range melee pounce from any angle (including side/rear wrap)
          spd = 34.0 * upperRush * slow;
          wantVx = (dx / dist) * spd;
          wantVy = (dy / dist) * spd;
        } else if (r.flank === 0) {
          // Direct frontline charger pins blue units in place
          spd = 30.5 * upperRush * slow;
          wantVx = (dx / dist) * spd;
          wantVy = (dy / dist) * spd;
        } else if (r.y > tb.y + 42) {
          // Already slipped past blue — surge to breach line instead of stalling back
          spd = 30.0 * slow;
          wantVx = (dx / dist) * spd * 0.25;
          wantVy = spd * 0.96;
        } else {
          // Flanker: arc wide around the outside of the blue group, then snap inward ("쌈싸먹기")
          const wbT = wallBounds(ti, tb.y);
          let side = r.flank;
          if (side < 0 && tb.x - wbT[0] < 24) side = 1;
          else if (side > 0 && wbT[1] - tb.x < 24) side = -1;

          let aimX: number;
          let aimY: number;
          if (r.y < tb.y - 10) {
            const anchorX =
              side < 0
                ? Math.min(tb.x, blueUpperCnt > 0 && r.y < NECK_Y ? blueUpperMinX : tb.x)
                : Math.max(tb.x, blueUpperCnt > 0 && r.y < NECK_Y ? blueUpperMaxX : tb.x);
            const offset = Math.max(24, Math.min(54, dist * 0.55));
            aimX = Math.max(wbT[0] + RED_WALL_PAD + 2, Math.min(wbT[1] - RED_WALL_PAD - 2, anchorX + side * offset));
            aimY = Math.min(BREACH_Y, tb.y + 18);
            spd = 32.0 * upperRush * slow;
          } else {
            // Alongside or slightly behind target -> collapse sharply inward to surround
            aimX = tb.x;
            aimY = tb.y - 3;
            spd = 33.0 * upperRush * slow;
          }
          const ad = Math.hypot(aimX - r.x, aimY - r.y) || 1;
          wantVx = ((aimX - r.x) / ad) * spd;
          wantVy = ((aimY - r.y) / ad) * spd;
        }
      } else if (r.y < NECK_Y + 24 && blueUpperCnt > 0 && wbUpper) {
        // Swarm rally: trailing/flank enemies rush in immediately instead of waiting their turn
        spd = 31.5 * slow;
        let aimX = blueUpperX;
        let aimY = Math.min(NECK_Y + 12, blueUpperY + 22);
        if (r.flank < 0) {
          aimX = Math.max(wbUpper[0] + RED_WALL_PAD + 2, blueUpperMinX - 28);
        } else if (r.flank > 0) {
          aimX = Math.min(wbUpper[1] - RED_WALL_PAD - 2, blueUpperMaxX + 28);
        }
        const ad = Math.hypot(aimX - r.x, aimY - r.y) || 1;
        wantVx = ((aimX - r.x) / ad) * spd;
        wantVy = ((aimY - r.y) / ad) * spd;
      } else {
        // Open advance: catch-up pack above neck, multi-lane split below neck
        let desX: number;
        if (r.y < NECK_Y - 28) {
          const wbr = wallBounds(ti, Math.min(NECK_Y, r.y + 22));
          desX = (wbr[0] + wbr[1]) * 0.5 + r.slot * (wbr[1] - wbr[0]) * 0.44;
          const catchUp = maxRY > 0 && r.y < maxRY - 30 ? 1.2 : 1.0;
          spd = 25.5 * upperRush * catchUp * slow;
        } else {
          let targetLane: number;
          if (openLanes.length === 1) {
            targetLane = openLanes[0];
          } else if (r.flank < 0) {
            const leftOpen = openLanes[0];
            targetLane = leftOpen === hidLane ? weakLane : leftOpen;
          } else if (r.flank > 0) {
            const rightOpen = openLanes[openLanes.length - 1];
            targetLane = rightOpen === hidLane ? weakLane : rightOpen;
          } else {
            targetLane = weakLane;
          }
          desX = cs[targetLane] + r.slot * sps[targetLane];
          spd = 27.5 * slow;
        }
        const steerX = Math.max(-0.78, Math.min(0.78, (desX - r.x) / 24));
        wantVx = steerX * spd;
        wantVy = Math.sqrt(Math.max(0, 1 - steerX * steerX)) * spd;
      }

      r.vx += (wantVx - r.vx) * steerRate;
      r.vy += (wantVy - r.vy) * steerRate;
      const bossSpdScale = r.isBoss ? (r.bossType === 'overlord' ? 0.6 : 0.68) : r.isElite ? 0.85 : 1.0;
      const freezeSlow = !demo && this.freezeTimer > 0 ? 1 - getSkillStats('freeze', s.skillLv.freeze).freezeSlow : 1.0;
      r.x += r.vx * bossSpdScale * freezeSlow * dt;
      r.y += r.vy * bossSpdScale * freezeSlow * dt;
      const wb4 = wallBounds(ti, r.y);
      r.x = Math.max(wb4[0] + RED_WALL_PAD, Math.min(wb4[1] - RED_WALL_PAD, r.x));
      r.y = Math.max(122, r.y);
      this.enforceRedRopeBlock(ti, r);
      if (!demo && r.y > this.deepestRedY) this.deepestRedY = r.y;
      if (!demo && r.y >= BREACH_Y) {
        this.finishBattle(false);
        return;
      }
      if (demo && r.y >= BREACH_Y) r.dead = true;

      // Elite enemy sweeping cleave attack (non-boss elite mob)
      if (r.isElite && !r.dead) {
        r.cleaveSw = Math.max(0, (r.cleaveSw ?? 0) - dt * 3.6);
        const cdRate = !demo && this.freezeTimer > 0 ? 0.25 : 1.0;
        r.cleaveCd = (r.cleaveCd ?? 0.8) - dt * cdRate;
        if (r.cleaveCd <= 0) {
          let cleavedPower = 0;
          const cleaveMax = sp.eliteCleaveMax;
          const crx = (r.x / CELL) | 0;
          const cry = (r.y / CELL) | 0;
          const clD2 = 34 * 34;
          for (let dy = -3; dy <= 3 && cleavedPower < cleaveMax; dy++) {
            const ny = cry + dy;
            if (ny < 0 || ny >= GH) continue;
            for (let dx = -3; dx <= 3 && cleavedPower < cleaveMax; dx++) {
              const nx = crx + dx;
              if (nx < 0 || nx >= GW) continue;
              for (let bj = this.bH[ny * GW + nx]; bj !== -1 && cleavedPower < cleaveMax; bj = this.bN[bj]) {
                const cb = this.blue[bj];
                if (cb.dead || cb.power <= 0) continue;
                const dxb = cb.x - r.x;
                const dyb = cb.y - r.y;
                if (dyb >= -16 && dyb <= 34 && dxb * dxb + dyb * dyb <= clD2) {
                  const take = Math.min(cb.power, cleaveMax - cleavedPower);
                  cb.power -= take;
                  cleavedPower += take;
                  if (cb.power <= 0) cb.dead = true;
                }
              }
            }
          }
          let hitSpecial = false;
          for (let h0 = 0; h0 < this.heroes.length; h0++) {
            const hr0 = this.heroes[h0];
            if (hr0.dead) continue;
            const dxH = hr0.x - r.x;
            const dyH = hr0.y - r.y;
            if (dxH * dxH + dyH * dyH <= 38 * 38) {
              hr0.hp -= 4;
              hitSpecial = true;
              if (hr0.hp <= 0) {
                hr0.hp = 0;
                hr0.dead = true;
                this.addPop(hr0.x, hr0.y - 20, '🛡️ 성기사 전사!', '#fda4af');
              }
            }
          }
          for (let rm0 = 0; rm0 < this.rams.length; rm0++) {
            const rmU = this.rams[rm0];
            if (rmU.dead) continue;
            const dxR = rmU.x - r.x;
            const dyR = rmU.y - r.y;
            if (dxR * dxR + dyR * dyR <= 38 * 38) {
              rmU.hp -= 4;
              hitSpecial = true;
              if (rmU.hp <= 0) {
                rmU.hp = 0;
                rmU.dead = true;
                this.addPop(rmU.x, rmU.y - 20, '🐏 공성추 파괴!', '#fda4af');
              }
            }
          }
          if (cleavedPower > 0 || hitSpecial) {
            r.cleaveCd = 1.55;
            r.cleaveSw = 1.0;
            if (this.rings.length < 36) {
              this.rings.push({ x: r.x, y: r.y + 8, r: 8, max: 34, col: '#fb7185' });
            }
            this.addPop(r.x, r.y - 22, `⚔️ 휩쓸기!`, '#fda4af');
          } else {
            r.cleaveCd = 0.25;
          }
        }
      }
    }

    for (let h = 0; h < this.heroes.length; h++) {
      const hr = this.heroes[h];
      if (hr.dead) continue;
      if (!hr.awk && hr.y <= NECK_Y) {
        hr.awk = true;
        hr.hp = sp.heroAwkHp;
        hr.max = sp.heroAwkHp;
        this.addPop(hr.x, hr.y - 18, `⚡ 대교 각성 HP ${sp.heroAwkHp}!`, '#fde047');
      }

      // Physical collision detection: hero stops when blocked by enemies (no strange passive push)
      let frontBlocked = 0;
      let contactCnt = 0;
      const colD2 = HERO_COLLIDE_DIST * HERO_COLLIDE_DIST;
      const blkD2 = (HERO_COLLIDE_DIST + 7) * (HERO_COLLIDE_DIST + 7);
      for (let j = 0; j < this.red.length; j++) {
        const r2 = this.red[j];
        if (r2.dead) continue;
        const dxH = r2.x - hr.x;
        const dyH = r2.y - hr.y;
        const d2H = dxH * dxH + dyH * dyH;
        if (d2H < blkD2 && dyH <= 14) {
          frontBlocked++;
        }
        if (d2H < colD2) {
          contactCnt++;
        }
      }

      // Follow regular soldiers' open route; hero cannot bypass intact ropes
      const openHeroLaneX = this.cRope <= 0 ? 210 : this.lRope <= 0 ? 104 : 316;
      const hitCenterRope =
        this.cRope > 0 && hr.x >= DIV_L - 8 && hr.x <= DIV_R + 8 && hr.y <= ROPE_Y + 16 && hr.y >= ROPE_Y - 18;
      const hitLeftRope = this.lRope > 0 && hr.x < DIV_L + 8 && hr.y <= ROPE_Y + 16 && hr.y >= ROPE_Y - 18;

      let targetX: number;
      if (hr.y > DIV_BOT) {
        targetX = openHeroLaneX;
      } else if (hr.y > DIV_TOP) {
        if (hitCenterRope || hitLeftRope) {
          targetX = openHeroLaneX;
        } else {
          targetX = hr.x < DIV_L ? 104 : hr.x > DIV_R ? 316 : 210;
        }
      } else if (hr.y > NECK_Y) {
        targetX = ti === 2 ? 185 : 210;
      } else {
        targetX = lkCnt ? lkX : vanX;
      }

      const xMoveScale = frontBlocked > 0 ? 1.5 : hr.y > DIV_BOT ? 5.2 : 3.2;
      hr.x += (targetX - hr.x) * dt * xMoveScale;

      if (hitCenterRope || hitLeftRope) {
        // Blocked by intact rope: step down below divider to route through the open lane
        hr.y = Math.min(CAN_Y - 16, hr.y + 42 * dt);
      } else if (frontBlocked === 0) {
        // Wait at divider entrance briefly if still aligning horizontally to open lane
        const needsAlign = hr.y > DIV_BOT && hr.y < DIV_BOT + 18 && Math.abs(hr.x - openHeroLaneX) > 22;
        if (!needsAlign) {
          hr.y = Math.max(HERO_MIN_Y, hr.y - 46.2 * dt);
        }
      } else {
        // Blocked by enemy collision: hold frontline or yield slightly if heavily swarmed
        const swarmPush = frontBlocked >= 6 ? Math.min(12, (frontBlocked - 5) * 1.8) * dt : 0;
        hr.y = Math.min(CAN_Y - 16, Math.max(HERO_MIN_Y, hr.y + swarmPush));
      }

      // Hard clamp against intact ropes and lane dividers
      if (this.cRope > 0 && hr.x >= DIV_L - 6 && hr.x <= DIV_R + 6 && hr.y < ROPE_Y + 12 && hr.y >= ROPE_Y - 26) {
        hr.y = ROPE_Y + 12;
      }
      if (this.lRope > 0 && hr.x < DIV_L + 6 && hr.y < ROPE_Y + 12 && hr.y >= ROPE_Y - 26) {
        hr.y = ROPE_Y + 12;
      }

      const wbH = wallBounds(ti, hr.y);
      let minHX = wbH[0] + HERO_BODY_RAD + 1;
      let maxHX = ti === 2 && hr.y >= SEAL_TOP + 4 ? DIV_R - HERO_BODY_RAD + 2 : wbH[1] - HERO_BODY_RAD - 1;
      if (hr.y >= DIV_TOP && hr.y <= DIV_BOT) {
        if (hr.x < DIV_L) {
          minHX = Math.max(minHX, 58 + HERO_BODY_RAD * 0.7);
          maxHX = DIV_L - 12;
        } else if (hr.x <= DIV_R) {
          minHX = DIV_L + 12;
          maxHX = DIV_R - 12;
        }
      }
      hr.x = Math.max(minHX, Math.min(Math.max(minHX, maxHX), hr.x));

      if (contactCnt > 0) {
        hr.hp -= Math.min(13, contactCnt * 1.6) * dt;
        if (hr.hp <= 0) {
          hr.hp = 0;
          hr.dead = true;
          this.addPop(hr.x, hr.y - 20, '🛡️ 성기사 전사!', '#fda4af');
          continue;
        }
      }

      hr.sw = Math.max(0, hr.sw - dt * 3.2);
      if ((hr.cd -= dt) <= 0) {
        let hits = 0;
        let kl = 0;
        const mk = hr.awk ? Math.round(sp.heroCleave * 1.5) : sp.heroCleave;
        for (let j = 0; j < this.red.length && hits < mk; j++) {
          const r2 = this.red[j];
          const dxH = r2.x - hr.x;
          const dyH = r2.y - hr.y;
          const d2H = dxH * dxH + dyH * dyH;
          if (!r2.dead && dyH < 24 && d2H < HERO_CLEAVE_DIST * HERO_CLEAVE_DIST) {
            r2.hp -= sp.heroDmg;
            hits++;
            if (r2.hp <= 0) {
              r2.dead = true;
              kl++;
              this.awardSpecialKill(r2, demo, '');
            } else if (!r2.isBoss) {
              // Slight knockback exclusively from the swiping attack
              r2.y = Math.max(122, r2.y - 7);
              r2.x += (dxH >= 0 ? 1 : -1) * 3.5;
              const wbR = wallBounds(ti, r2.y);
              r2.x = Math.max(wbR[0] + RED_WALL_PAD, Math.min(wbR[1] - RED_WALL_PAD, r2.x));
            }
          }
        }
        if (hits > 0) {
          hr.cd = 0.38;
          hr.sw = 1;
          if (!demo) {
            sfx.heroSwipe();
            this.addShake(2.0);
          }
          if (kl > 0) {
            this.kills += kl;
            this.goldAcc += kl * sp.goldPerKill;
          }
          hr.hp -= Math.max(2, Math.ceil(hits * 0.22));
          this.rings.push({ x: hr.x, y: hr.y - 10, r: 10, max: 48, col: '#fde047' });
          this.addPop(hr.x, hr.y - 24, kl > 0 ? '⚔️ ' + kl + '명 휩쓸기!' : '⚔️ ' + hits + '명 타격!', '#fef08a');
          if (hr.hp <= 0) {
            hr.hp = 0;
            hr.dead = true;
          }
        }
      }
    }

    // Battering Rams (Siege theme 4) marching up open lane toward Enemy Castle gate
    for (let rm = 0; rm < this.rams.length; rm++) {
      const ram = this.rams[rm];
      if (ram.dead) continue;
      const openRamX = this.cRope <= 0 ? 248.5 : 171.5;
      const targetX = ram.y > DIV_BOT ? openRamX : ram.y > DIV_TOP ? (ram.x >= DIV4_2 && this.cRope <= 0 ? 248.5 : 171.5) : 210;
      ram.x += (targetX - ram.x) * Math.min(1, dt * 4.5);
      ram.y -= 52 * dt;

      const wbRm = wallBounds(ti, ram.y);
      ram.x = Math.max(wbRm[0] + 16, Math.min(wbRm[1] - 16, ram.x));
      if (ram.y >= SEAL_TOP + 4 && ram.y <= DIV_BOT) {
        if (this.cRope > 0) {
          ram.x = Math.max(DIV4_1 + 14, Math.min(DIV4_2 - 14, ram.x));
        } else {
          ram.x = Math.max(DIV4_1 + 14, Math.min(DIV4_3 - 14, ram.x));
        }
      }

      let ramContacts = 0;
      let ramKills = 0;
      const ramAttack = (ram.cd -= dt) <= 0;
      let ramHits = 0;
      for (let j = 0; j < this.red.length; j++) {
        const rr = this.red[j];
        if (rr.dead) continue;
        const dxR = rr.x - ram.x;
        const dyR = rr.y - ram.y;
        const d2R = dxR * dxR + dyR * dyR;
        if (d2R <= 26 * 26) ramContacts++;
        if (ramAttack && ramHits < 6 && d2R <= 34 * 34 && dyR <= 22) {
          rr.hp -= sp.heroDmg;
          ramHits++;
          if (rr.hp <= 0) {
            rr.dead = true;
            ramKills++;
            this.awardSpecialKill(rr, demo, '공성추 ');
          } else if (!rr.isBoss) {
            rr.x += (dxR >= 0 ? 1 : -1) * 7;
            const wbR = wallBounds(ti, rr.y);
            rr.x = Math.max(wbR[0] + RED_WALL_PAD, Math.min(wbR[1] - RED_WALL_PAD, rr.x));
          }
        }
      }
      if (ramHits > 0) {
        ram.cd = 0.35;
        if (ramKills > 0) {
          this.kills += ramKills;
          this.goldAcc += ramKills * sp.goldPerKill;
        }
      }
      if (ramContacts > 0) {
        ram.hp -= Math.min(11, ramContacts * 1.4) * dt;
        if (ram.hp <= 0) {
          ram.hp = 0;
          ram.dead = true;
          this.addPop(ram.x, ram.y - 20, '🐏 공성추 파괴!', '#fda4af');
          continue;
        }
      }
      if (ram.y <= 162) {
        ram.dead = true;
        const gBr2 = 65 * 65;
        let gKills = 0;
        for (let j = 0; j < this.red.length; j++) {
          const rr = this.red[j];
          if (rr.dead) continue;
          const dxG = rr.x - ram.x;
          const dyG = rr.y - ram.y;
          if (dxG * dxG + dyG * dyG <= gBr2) {
            rr.hp -= sp.bombDmg;
            if (rr.hp <= 0) {
              rr.dead = true;
              gKills++;
              this.awardSpecialKill(rr, demo, '성문 ');
            }
          }
        }
        if (gKills > 0) {
          this.kills += gKills;
          this.goldAcc += gKills * sp.goldPerKill;
        }
        this.addPop(ram.x, 166, `🐏 성문 강타 -${sp.ramCastleDmg}!`, '#fde047');
        if (!demo) {
          sfx.artillery();
          this.addShake(6.2);
        }
        this.damageCastle(sp.ramCastleDmg, ram.x, 154, demo);
        if (this.mode === 'RESULT') return;
      }
    }

    this.ensureGridCap(this.red.length);
    this.indexGrid(this.red, this.hA, this.nA);
    for (let i = 0; i < this.blue.length; i++) {
      const bu = this.blue[i];
      if (bu.dead || bu.power <= 0) continue;
      const cx = (bu.x / CELL) | 0;
      const cy = (bu.y / CELL) | 0;
      const bD2 = COMBAT_HIT_DIST * COMBAT_HIT_DIST;
      for (let dy = -2; dy <= 2 && !bu.dead; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= GH) continue;
        for (let dx = -2; dx <= 2 && !bu.dead; dx++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= GW) continue;
          for (let j = this.hA[ny * GW + nx]; j !== -1 && !bu.dead; j = this.nA[j]) {
            const rr = this.red[j];
            if (rr.dead) continue;
            const d2 = (bu.x - rr.x) * (bu.x - rr.x) + (bu.y - rr.y) * (bu.y - rr.y);
            const unitPad = rr.isBoss ? (rr.bossType === 'overlord' ? 10 : 7) : rr.isElite ? 4 : 0;
            const hitSq = unitPad > 0 ? (COMBAT_HIT_DIST + unitPad) * (COMBAT_HIT_DIST + unitPad) : bD2;
            if (d2 <= hitSq) {
              const deal = Math.min(bu.power, rr.hp);
              rr.hp -= deal;
              bu.power -= deal;
              let killed = false;
              if (rr.hp <= 0) {
                rr.dead = true;
                killed = true;
                this.kills++;
                this.goldAcc += sp.goldPerKill;
                if (rr.isBoss || rr.isElite) {
                  this.awardSpecialKill(rr, demo, '');
                } else if (!demo) {
                  sfx.hit();
                }
              }
              if (bu.power <= 0) {
                bu.dead = true;
              }
              if (this.rings.length < 36) {
                const isOverlord = rr.bossType === 'overlord';
                this.rings.push({
                  x: (bu.x + rr.x) * 0.5,
                  y: (bu.y + rr.y) * 0.5,
                  r: 3,
                  max: rr.isBoss && killed ? (isOverlord ? 48 : 36) : rr.isElite && killed ? 22 : killed ? 13 : 9,
                  col: isOverlord
                    ? '#c084fc'
                    : rr.isBoss
                      ? '#fbbf24'
                      : rr.isElite
                        ? '#fb7185'
                        : killed
                          ? '#fff'
                          : '#fde047',
                });
              }
            }
          }
        }
      }
    }

    for (let i = this.blue.length - 1; i >= 0; i--) if (this.blue[i].dead) swapPop(this.blue, i);
    for (let i = this.red.length - 1; i >= 0; i--) if (this.red[i].dead) swapPop(this.red, i);
    for (let i = this.heroes.length - 1; i >= 0; i--) if (this.heroes[i].dead) swapPop(this.heroes, i);
    for (let i = this.rams.length - 1; i >= 0; i--) if (this.rams[i].dead) swapPop(this.rams, i);

    if (runSeparate) {
      this.separate(this.blue, BLUE_SEP_DIST, false, 1.4);
      this.separate(this.red, RED_SEP_DIST, false, 1.15);
    }
    for (let i = 0; i < this.blue.length; i++) {
      const u = this.blue[i];
      const w1 = wallBounds(ti, u.y);
      u.x = Math.max(w1[0] + 5, Math.min(w1[1] - 5, u.x));
      if ((ti === 1 || ti === 2) && u.y >= SEAL_TOP + 4) {
        if (u.originLane === 'CENTER') u.x = Math.max(DIV_L + 5, Math.min(DIV_R - 5, u.x));
        else if (u.originLane === 'RIGHT') u.x = Math.max(DIV_R + 5, Math.min(362, u.x));
      } else if ((ti === 3 || ti === 4) && u.y >= SEAL_TOP + 4) {
        if (u.originLane === 'A') u.x = Math.max(58, Math.min(DIV4_1 - 5, u.x));
        else if (u.originLane === 'B') u.x = Math.max(DIV4_1 + 5, Math.min(DIV4_2 - 5, u.x));
        else if (u.originLane === 'C') u.x = Math.max(DIV4_2 + 5, Math.min(DIV4_3 - 5, u.x));
        else if (u.originLane === 'D') u.x = Math.max(DIV4_3 + 5, Math.min(362, u.x));
      }
      u.y = Math.max(122, u.y);
    }
    for (let i = 0; i < this.red.length; i++) {
      const u2 = this.red[i];
      const w2 = wallBounds(ti, u2.y);
      u2.x = Math.max(w2[0] + RED_WALL_PAD, Math.min(w2[1] - RED_WALL_PAD, u2.x));
      u2.y = Math.max(122, u2.y);
      this.enforceRedRopeBlock(ti, u2);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].r += 68 * dt;
      if (this.rings[i].r >= this.rings[i].max) swapPop(this.rings, i);
    }
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      if ((this.tracers[i].t -= dt) <= 0) swapPop(this.tracers, i);
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      this.pops[i].y = Math.max(124, this.pops[i].y - 26 * dt);
      if ((this.pops[i].t -= dt) <= 0) swapPop(this.pops, i);
    }

    if (!demo) {
      const earned = Math.floor(this.goldAcc);
      if (earned > this.goldPaid) {
        const diff = earned - this.goldPaid;
        this.goldPaid = earned;
        this.cb.onGoldEarned(diff);
      }
      let totB = 0;
      for (let i = 0; i < this.blue.length; i++) totB += this.blue[i].power;
      const totR = this.red.length;
      this.hudAcc += dt;
      if (this.hudAcc >= 0.08) {
        this.hudAcc = 0;
        this.cb.onHud({
          stage: s.stage,
          endless: sp.endless,
          timeSec: this.timeSec,
          duration: sp.duration,
          spawnRate: this.curSpawnRate,
          blue: totB,
          red: totR,
          castleHp: sp.isSiege ? this.castleHP : undefined,
          castleMaxHp: sp.isSiege ? this.castleMaxHP : undefined,
          skills: s.equippedSkills.map((id) => ({
            id,
            cd: this.skillCDs[id],
            maxCd: SKILL_MAP[id].cd,
            active:
              id === 'freeze'
                ? this.freezeTimer
                : id === 'poison'
                  ? this.poisonClouds.reduce((m, c) => Math.max(m, c.rem), 0)
                  : 0,
          })),
        });
      }
      if (!sp.endless && !sp.isSiege && this.timeSec >= sp.duration && totR === 0) {
        this.finishBattle(true);
      }
    }
  }

  private drawGate(
    ctx: CanvasRenderingContext2D,
    x1: number,
    x2: number,
    y: number,
    txt: string,
    c1: string,
    c2: string,
  ): void {
    const p1 = projectPoint(x1, y);
    const p2 = projectPoint(x2, y);
    const s = p1.s;
    const gx1 = p1.x;
    const gx2 = p2.x;
    const gy = p1.y;
    const pillarH = 26 * s;
    const pillarW = Math.max(4, 6.2 * s);
    const signH = 19 * s;
    const signY = gy - pillarH - signH * 0.4;

    // Ground shadows under pillars & portal threshold
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.fillRect(gx1 + 1, gy - 2 * s, gx2 - gx1 - 2, 4.5 * s);

    // Translucent glowing energy curtain under the arch (units visibly pass through!)
    const fieldGrad = ctx.createLinearGradient(0, signY + signH, 0, gy);
    fieldGrad.addColorStop(0, c1);
    fieldGrad.addColorStop(1, 'rgba(255,255,255,0.04)');
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = fieldGrad;
    ctx.fillRect(gx1 + pillarW * 0.4, signY + signH * 0.85, gx2 - gx1 - pillarW * 0.8, gy - (signY + signH * 0.85));
    ctx.restore();

    // 3D Stone & Iron Gate Pillars
    const drawPillar = (px: number) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px - pillarW * 0.5, gy - pillarH, pillarW, pillarH + 2 * s);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(px - pillarW * 0.5, gy - pillarH, pillarW * 0.45, pillarH);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(px - pillarW * 0.65, gy - pillarH - 2.5 * s, pillarW * 1.3, 3.5 * s);
    };
    drawPillar(gx1);
    drawPillar(gx2);

    // Elevated 3D Beveled Arch Banner
    const bw = Math.max(16, gx2 - gx1 - 2);
    // Underside 3D thickness lip
    ctx.fillStyle = '#0f172a';
    rRect(ctx, gx1 + 1, signY + 3 * s, bw, signH, 5 * s);
    ctx.fill();

    const g = ctx.createLinearGradient(0, signY, 0, signY + signH);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    rRect(ctx, gx1 + 1, signY, bw, signH, 5 * s);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.1, 1.5 * s);
    ctx.stroke();

    // Specular highlight strip on top edge of banner
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    rRect(ctx, gx1 + 3, signY + 1.5 * s, Math.max(6, bw - 4), 3.5 * s, 2 * s);
    ctx.fill();

    const fontPx = Math.max(10, Math.round(13.5 * s));
    ctx.font = `900 ${fontPx}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(2.2, 3.2 * s);
    ctx.strokeText(txt, (gx1 + gx2) * 0.5, signY + signH * 0.72);
    ctx.fillStyle = '#fff';
    ctx.fillText(txt, (gx1 + gx2) * 0.5, signY + signH * 0.72);
  }

  private drawRope(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, hp: number): void {
    if (hp <= 0) return;
    const p1 = projectPoint(x1, y);
    const p2 = projectPoint(x2, y);
    const s = p1.s;
    const postH = 12 * s;
    const midX = (p1.x + p2.x) * 0.5;
    const ry = p1.y - postH * 0.7;

    // Ground shadow cast by rope
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = Math.max(3, 5.5 * s);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y + 1);
    ctx.quadraticCurveTo(midX, p1.y + 4 * s, p2.x, p2.y + 1);
    ctx.stroke();

    // 3D wooden anchor stakes
    for (const px of [p1.x, p2.x]) {
      ctx.fillStyle = '#3b1e0a';
      rRect(ctx, px - 3.5 * s, p1.y - postH, 7 * s, postH + 2 * s, 2 * s);
      ctx.fill();
      ctx.fillStyle = '#b47b44';
      ctx.fillRect(px - 2.5 * s, p1.y - postH, 3 * s, 3 * s);
    }

    // Braided tension rope spanning stakes
    ctx.strokeStyle = '#291709';
    ctx.lineWidth = Math.max(5, 8 * s);
    ctx.beginPath();
    ctx.moveTo(p1.x, ry);
    ctx.quadraticCurveTo(midX, ry - 7 * s, p2.x, ry);
    ctx.stroke();
    ctx.strokeStyle = '#c48a4e';
    ctx.lineWidth = Math.max(3, 4.8 * s);
    ctx.stroke();
    ctx.strokeStyle = '#fde68a';
    ctx.setLineDash([4 * s, 5 * s]);
    ctx.lineWidth = Math.max(1.2, 1.8 * s);
    ctx.stroke();
    ctx.setLineDash([]);

    const fontPx = Math.max(11, Math.round(14.5 * s));
    ctx.font = `900 ${fontPx}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#1e1108';
    ctx.lineWidth = Math.max(3, 4 * s);
    ctx.strokeText(String(Math.ceil(hp)), midX, ry - 8 * s);
    ctx.fillStyle = '#fde047';
    ctx.fillText(String(Math.ceil(hp)), midX, ry - 8 * s);
  }

  private drawSiegeBoss(ctx: CanvasRenderingContext2D, bs: RedUnit): void {
    const p = projectPoint(bs.x, bs.y);
    const s = p.s;
    const bob = Math.abs(Math.sin(this.timeSec * 6.5)) * 2.2;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    // Foreshortened ground shadow & pulsing crimson war-ring
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 19, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(239,68,68,0.68)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    const pr = 21 + Math.sin(this.timeSec * 8) * 1.8;
    ctx.ellipse(0, 2, pr, pr * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.translate(0, -bob);

    // Heavy armored legs/boots
    ctx.fillStyle = '#111827';
    rRect(ctx, -11, -7, 8, 9, 2.5);
    ctx.fill();
    rRect(ctx, 3, -7, 8, 9, 2.5);
    ctx.fill();

    // Massive war-hammer held on right side
    ctx.save();
    ctx.translate(15, -16);
    ctx.rotate(0.28 + Math.sin(this.timeSec * 6.5) * 0.12);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-2, -16, 4, 24);
    ctx.fillStyle = '#334155';
    rRect(ctx, -8, -22, 16, 10, 2.5);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // Barrel-chested 2.5D armored torso
    const chestGrad = ctx.createLinearGradient(-15, -26, 15, -4);
    chestGrad.addColorStop(0, '#ef4444');
    chestGrad.addColorStop(0.55, '#b91c1c');
    chestGrad.addColorStop(1, '#450a0a');
    ctx.fillStyle = chestGrad;
    rRect(ctx, -15, -25, 30, 21, 7);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Iron belt & skull buckle
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-15, -10, 30, 4.5);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-4, -11, 8, 6);

    // Spiked shoulder pauldrons
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(-15, -21, 6.5, 5.2, -0.25, 0, Math.PI * 2);
    ctx.ellipse(15, -21, 6.5, 5.2, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Brutal horned head
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-9, -31);
    ctx.lineTo(-19, -42);
    ctx.lineTo(-4, -36);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(9, -31);
    ctx.lineTo(19, -42);
    ctx.lineTo(4, -36);
    ctx.closePath();
    ctx.fill();

    const headGrad = ctx.createRadialGradient(-3, -34, 1.5, 0, -31, 11);
    headGrad.addColorStop(0, '#f87171');
    headGrad.addColorStop(0.6, '#b91c1c');
    headGrad.addColorStop(1, '#450a0a');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(0, -31, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Glowing eyes
    ctx.fillStyle = '#0f172a';
    rRect(ctx, -7, -33, 14, 5, 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-5.2, -32, 3.6, 2.8);
    ctx.fillRect(1.6, -32, 3.6, 2.8);

    ctx.restore();

    // Boss HP Bar
    const barW = 42 * s;
    const barH = Math.max(5, 6.5 * s);
    const by = Math.max(96, p.y - 50 * s);
    ctx.fillStyle = '#0f172a';
    rRect(ctx, p.x - barW * 0.5 - 1, by - 1, barW + 2, barH + 2, 3);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(p.x - barW * 0.5, by, barW * Math.max(0, Math.min(1, bs.hp / Math.max(1, bs.maxHp))), barH);
  }

  private drawOverlordBoss(ctx: CanvasRenderingContext2D, bs: RedUnit): void {
    const p = projectPoint(bs.x, bs.y);
    const s = p.s;
    const t = this.timeSec;
    const floatBob = Math.sin(t * 4.6) * 2.4;
    const wingFlare = Math.sin(t * 5.2) * 3.2;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    // 1. Foreshortened Dark Void Runic Ground Circle
    ctx.fillStyle = 'rgba(15, 6, 32, 0.56)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 27, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(0, 3);
    ctx.scale(1, 0.5);
    ctx.rotate(t * 1.45);
    ctx.strokeStyle = 'rgba(192,132,252,0.85)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 29, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(244,63,94,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
    // 4 glowing arcane diamonds orbiting the sigil
    ctx.fillStyle = '#f0abfc';
    for (let k = 0; k < 4; k++) {
      const ang = k * Math.PI * 0.5;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * 29, Math.sin(ang) * 29, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.translate(0, -floatBob);

    // 2. Twin Jagged Obsidian-Crimson Spectral Wings / War Mantle
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.scale(dir, 1);
      // Crimson-violet glowing wing membrane
      const wGrad = ctx.createLinearGradient(8, -32, 34, -12);
      wGrad.addColorStop(0, '#581c87');
      wGrad.addColorStop(0.5, '#be123c');
      wGrad.addColorStop(1, '#f43f5e');
      ctx.fillStyle = wGrad;
      ctx.beginPath();
      ctx.moveTo(8, -28);
      ctx.lineTo(31 + wingFlare, -44 - wingFlare * 0.4);
      ctx.lineTo(25 + wingFlare * 0.6, -24);
      ctx.lineTo(34 + wingFlare * 0.8, -19);
      ctx.lineTo(19, -9);
      ctx.lineTo(10, -14);
      ctx.closePath();
      ctx.fill();
      // Sharp obsidian wing spine rim
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(10, -28);
      ctx.lineTo(30 + wingFlare, -43 - wingFlare * 0.4);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Flowing Tattered Obsidian Cloak behind legs
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.moveTo(-14, -18);
    ctx.lineTo(14, -18);
    ctx.lineTo(19, 3);
    ctx.lineTo(8, -1);
    ctx.lineTo(0, 5);
    ctx.lineTo(-8, -1);
    ctx.lineTo(-19, 3);
    ctx.closePath();
    ctx.fill();

    // 4. Armored Greaves
    ctx.fillStyle = '#1e1b4b';
    rRect(ctx, -10.5, -9, 7.2, 11, 2.2);
    ctx.fill();
    rRect(ctx, 3.3, -9, 7.2, 11, 2.2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.0;
    ctx.strokeRect(-10, -8, 6.2, 5);
    ctx.strokeRect(3.8, -8, 6.2, 5);

    // 5. Runic Crimson-Plasma Greatsword angled menacingly forward
    ctx.save();
    ctx.translate(18, -18);
    ctx.rotate(0.42 + Math.sin(t * 4.5) * 0.08);
    // Glowing plasma aura around blade (fast outer stroke instead of CPU shadowBlur)
    const bladeGrad = ctx.createLinearGradient(0, -34, 0, 2);
    bladeGrad.addColorStop(0, '#fef08a');
    bladeGrad.addColorStop(0.35, '#fb7185');
    bladeGrad.addColorStop(1, '#7e22ce');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(0, -35);
    ctx.lineTo(5.5, -25);
    ctx.lineTo(3.8, 0);
    ctx.lineTo(-3.8, 0);
    ctx.lineTo(-5.5, -25);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(244,63,94,0.45)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fill();
    // Inner obsidian rune fuller
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(-1.4, -27, 2.8, 25);
    // Gold ornate crossguard & grip
    ctx.fillStyle = '#fbbf24';
    rRect(ctx, -8.5, -1.5, 17, 4, 1.5);
    ctx.fill();
    ctx.fillStyle = '#312e81';
    ctx.fillRect(-2, 2.5, 4, 9);
    ctx.restore();

    // 6. Sleek Sculpted Obsidian-Gold Plate Torso
    const armorGrad = ctx.createLinearGradient(0, -33, 0, -6);
    armorGrad.addColorStop(0, '#312e81');
    armorGrad.addColorStop(0.45, '#1e1b4b');
    armorGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = armorGrad;
    ctx.beginPath();
    ctx.moveTo(-16, -30);
    ctx.lineTo(16, -30);
    ctx.lineTo(12, -7);
    ctx.lineTo(0, -3);
    ctx.lineTo(-12, -7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Glowing Molten Abyssal Chest Core
    const corePulse = 0.78 + Math.sin(t * 9) * 0.22;
    ctx.fillStyle = `rgba(244,63,94,${corePulse})`;
    ctx.beginPath();
    ctx.moveTo(0, -25.5);
    ctx.lineTo(5.5, -19.5);
    ctx.lineTo(0, -13.5);
    ctx.lineTo(-5.5, -19.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, -19.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 7. Layered Spiked Royal Shoulder Pauldrons
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(10, -32);
      ctx.lineTo(24, -36);
      ctx.lineTo(22, -23);
      ctx.lineTo(11, -21);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Shoulder crimson gem
      ctx.fillStyle = '#e879f9';
      ctx.beginPath();
      ctx.arc(17, -28.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. Crowned Demon-Knight Obsidian Helm & Sweeping Curved Horns
    // Twin sweeping curved horns (obsidian base -> crimson-gold tips)
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.scale(dir, 1);
      const hornGrad = ctx.createLinearGradient(7, -38, 22, -55);
      hornGrad.addColorStop(0, '#1e1b4b');
      hornGrad.addColorStop(0.6, '#be123c');
      hornGrad.addColorStop(1, '#fde047');
      ctx.fillStyle = hornGrad;
      ctx.beginPath();
      ctx.moveTo(7, -39);
      ctx.quadraticCurveTo(21, -42, 23, -55);
      ctx.quadraticCurveTo(15, -49, 10, -45);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    // Crown centerpiece crest
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(4.5, -43);
    ctx.lineTo(-4.5, -43);
    ctx.closePath();
    ctx.fill();

    // Angular obsidian helmet face
    const helmGrad = ctx.createLinearGradient(0, -47, 0, -29);
    helmGrad.addColorStop(0, '#312e81');
    helmGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = helmGrad;
    ctx.beginPath();
    ctx.moveTo(-10, -41);
    ctx.lineTo(0, -47);
    ctx.lineTo(10, -41);
    ctx.lineTo(8.5, -31);
    ctx.lineTo(0, -27.5);
    ctx.lineTo(-8.5, -31);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Blazing V-shaped Visor Eyes
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.moveTo(-7.5, -38);
    ctx.lineTo(0, -35.2);
    ctx.lineTo(7.5, -38);
    ctx.lineTo(6.5, -33.8);
    ctx.lineTo(0, -32.2);
    ctx.lineTo(-6.5, -33.8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-6.2, -37.2);
    ctx.lineTo(-1.4, -35.5);
    ctx.lineTo(-5.2, -34.2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6.2, -37.2);
    ctx.lineTo(1.4, -35.5);
    ctx.lineTo(5.2, -34.2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // 9. Styled Boss Nameplate & Gradient HP Bar
    const barW = 54 * s;
    const barH = Math.max(6, 7.2 * s);
    const by = Math.max(106, p.y - 62 * s);
    ctx.font = `900 ${Math.max(9.5, Math.round(11 * s))}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 3;
    ctx.strokeText('👑 심연의 패왕', p.x, by - 4 * s);
    ctx.fillStyle = '#f5d0fe';
    ctx.fillText('👑 심연의 패왕', p.x, by - 4 * s);

    ctx.fillStyle = '#09090b';
    rRect(ctx, p.x - barW * 0.5 - 1.5, by - 1.5, barW + 3, barH + 3, 3.5);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const fillW = barW * Math.max(0, Math.min(1, bs.hp / Math.max(1, bs.maxHp)));
    if (fillW > 0.5) {
      const hpGrad = ctx.createLinearGradient(p.x - barW * 0.5, by, p.x + barW * 0.5, by);
      hpGrad.addColorStop(0, '#a855f7');
      hpGrad.addColorStop(0.55, '#e11d48');
      hpGrad.addColorStop(1, '#fbbf24');
      ctx.fillStyle = hpGrad;
      rRect(ctx, p.x - barW * 0.5, by, fillW, barH, 2);
      ctx.fill();
    }
  }

  private drawPaladinHero(ctx: CanvasRenderingContext2D, hr: HeroUnit): void {
    const p = projectPoint(hr.x, hr.y);
    const s = p.s;
    const t = this.timeSec;
    const bob = Math.abs(Math.sin(t * 7.2)) * 2.2;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    // Foreshortened holy aura ground ring
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(0, 2);
    ctx.scale(1, 0.52);
    ctx.rotate(t * 2.4);
    ctx.strokeStyle = hr.awk ? '#fde047' : '#60a5fa';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Golden sweeping cleave slash arc
    if (hr.sw > 0) {
      ctx.save();
      ctx.scale(1, 0.65);
      ctx.strokeStyle = `rgba(254,240,138,${hr.sw})`;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(0, -18, 42, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();
      ctx.restore();
    }

    ctx.translate(0, -bob);

    // Greatsword swinging ahead
    ctx.save();
    ctx.translate(10, -20);
    ctx.rotate(-0.85 + (1 - hr.sw) * 1.45);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(3.5, -26);
    ctx.lineTo(2.8, -4);
    ctx.lineTo(-2.8, -4);
    ctx.lineTo(-3.5, -26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-7, -5, 14, 3.5);
    ctx.restore();

    // Boots
    ctx.fillStyle = '#1e293b';
    rRect(ctx, -8.5, -6, 6, 7.5, 2);
    ctx.fill();
    rRect(ctx, 2.5, -6, 6, 7.5, 2);
    ctx.fill();

    // 2.5D Royal Blue Flowing Cape (rear view charging up-field!)
    const capeWave = Math.sin(t * 9) * 2.5;
    const capeGrad = ctx.createLinearGradient(0, -24, 0, 2);
    capeGrad.addColorStop(0, '#3b82f6');
    capeGrad.addColorStop(0.5, '#1d4ed8');
    capeGrad.addColorStop(1, '#172554');
    ctx.fillStyle = capeGrad;
    ctx.beginPath();
    ctx.moveTo(-12, -23);
    ctx.lineTo(12, -23);
    ctx.lineTo(15 + capeWave, 1);
    ctx.lineTo(-15 + capeWave * 0.5, 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Silver-Gold Armored Shoulders & Kite Shield
    ctx.fillStyle = '#e2e8f0';
    rRect(ctx, -12, -26, 24, 10, 4);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(-13, -22, 5.2, 4.4, 0, 0, Math.PI * 2);
    ctx.ellipse(13, -22, 5.2, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Kite shield on left arm
    ctx.fillStyle = '#2563eb';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-18, -22);
    ctx.lineTo(-9, -22);
    ctx.lineTo(-9.5, -10);
    ctx.lineTo(-13.5, -6);
    ctx.lineTo(-17.5, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3D Plumed Paladin Helmet
    const helmGrad = ctx.createRadialGradient(-2.5, -33, 1.2, 0, -30, 9.5);
    helmGrad.addColorStop(0, '#ffffff');
    helmGrad.addColorStop(0.6, '#cbd5e1');
    helmGrad.addColorStop(1, '#475569');
    ctx.fillStyle = helmGrad;
    ctx.beginPath();
    ctx.arc(0, -30, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-5.5, -36, 11, 3.5);
    ctx.fillStyle = hr.awk ? '#fde047' : '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(0, -40, 3.2, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    const barW = 38 * s;
    const hy = Math.max(98, p.y - 49 * s);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(p.x - barW * 0.5 - 1, hy - 1, barW + 2, 6);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(p.x - barW * 0.5, hy, barW * Math.max(0, Math.min(1, hr.hp / Math.max(1, hr.max))), 4);
  }

  private drawSiegeCastle(ctx: CanvasRenderingContext2D): void {
    const nb = wallBounds(4, MAP_TOP);
    const pFL = projectPoint(nb[0] - 8, MAP_TOP);
    const pFR = projectPoint(nb[1] + 8, MAP_TOP);
    const fortW = pFR.x - pFL.x;
    const fortY = pFL.y;
    const fortH = 44;
    const isSiege = this.spec.isSiege;
    const ratio = isSiege ? Math.max(0, Math.min(1, this.castleHP / Math.max(1, this.castleMaxHP))) : 1;

    ctx.save();
    // Main Citadel Wall
    const wallGrad = ctx.createLinearGradient(0, fortY - fortH, 0, fortY);
    wallGrad.addColorStop(0, '#64748b');
    wallGrad.addColorStop(0.5, '#334155');
    wallGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(pFL.x, fortY - fortH, fortW, fortH + 4);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.strokeRect(pFL.x, fortY - fortH, fortW, fortH + 4);

    // Golden-bronze Battlement Crenellations
    ctx.fillStyle = '#94a3b8';
    for (let bx = pFL.x + 2; bx < pFR.x - 6; bx += 13) {
      ctx.fillRect(bx, fortY - fortH - 7, 8, 8);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(bx, fortY - fortH - 7, 8, 2);
      ctx.fillStyle = '#94a3b8';
    }

    // Twin Citadel Keep Towers
    for (const tx of [pFL.x + 4, pFR.x - 4]) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(tx - 16, fortY - fortH - 22, 32, fortH + 26);
      ctx.fillStyle = '#475569';
      ctx.fillRect(tx - 14, fortY - fortH - 20, 22, fortH + 22);
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.moveTo(tx, fortY - fortH - 42);
      ctx.lineTo(tx + 19, fortY - fortH - 20);
      ctx.lineTo(tx - 19, fortY - fortH - 20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(tx, fortY - fortH - 42);
      ctx.lineTo(tx + 4, fortY - fortH - 20);
      ctx.lineTo(tx - 19, fortY - fortH - 20);
      ctx.closePath();
      ctx.fill();
    }

    // Center Imperial Iron Gate (cracks visually as castleHP drops)
    const gx = W * 0.5;
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(gx, fortY - 14, 24, Math.PI, 0);
    ctx.lineTo(gx + 24, fortY + 4);
    ctx.lineTo(gx - 24, fortY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(gx, fortY - 14, 24, Math.PI, 0);
    ctx.stroke();

    // Structural damage cracks & embers based on remaining HP
    if (isSiege && ratio < 0.72) {
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(gx - 38, fortY - 34);
      ctx.lineTo(gx - 28, fortY - 18);
      ctx.lineTo(gx - 34, fortY - 4);
      ctx.stroke();
    }
    if (isSiege && ratio < 0.42) {
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gx + 34, fortY - 38);
      ctx.lineTo(gx + 24, fortY - 22);
      ctx.lineTo(gx + 32, fortY - 3);
      ctx.stroke();
      const ember = 0.55 + Math.sin(this.timeSec * 12) * 0.3;
      ctx.fillStyle = `rgba(249,115,22,${ember})`;
      ctx.beginPath();
      ctx.arc(gx - 28, fortY - 20, 6, 0, Math.PI * 2);
      ctx.arc(gx + 26, fortY - 24, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // White-gold hit flash when damaged
    if (isSiege && this.castleFlash > 0.02) {
      ctx.fillStyle = `rgba(254,240,138,${Math.min(0.5, this.castleFlash * 0.5)})`;
      ctx.fillRect(pFL.x, fortY - fortH, fortW, fortH + 4);
    }

    // Overhead Castle Boss HP Bar
    if (isSiege) {
      const barW = Math.min(200, fortW * 0.78);
      const barX = W * 0.5 - barW * 0.5;
      const barY = Math.max(82, fortY - fortH - 22);
      ctx.fillStyle = '#0f172a';
      rRect(ctx, barX - 2, barY - 2, barW + 4, 14, 5);
      ctx.fill();
      const hpGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
      hpGrad.addColorStop(0, '#f59e0b');
      hpGrad.addColorStop(1, '#ef4444');
      ctx.fillStyle = hpGrad;
      rRect(ctx, barX, barY, barW * ratio, 10, 4);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.4;
      rRect(ctx, barX - 2, barY - 2, barW + 4, 14, 5);
      ctx.stroke();

      ctx.font = '900 10.5px ' + FONT;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      const label = `🏰 적 성채 ${Math.ceil(this.castleHP)} / ${this.castleMaxHP}`;
      ctx.strokeText(label, W * 0.5, barY - 5);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(label, W * 0.5, barY - 5);
    }
    ctx.restore();
  }

  private drawCleaveElite(ctx: CanvasRenderingContext2D, el: RedUnit): void {
    const p = projectPoint(el.x, el.y);
    const s = p.s;
    const bob = Math.abs(Math.sin(this.timeSec * 8 + el.animPhase)) * 1.8;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    // Dark crimson aura shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 13, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244,63,94,0.68)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Sweeping Crimson Cleave Crescent Arc when swinging!
    if ((el.cleaveSw ?? 0) > 0) {
      const sw = el.cleaveSw!;
      ctx.save();
      ctx.globalAlpha = Math.min(1, sw * 1.2);
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 5 * sw;
      ctx.beginPath();
      ctx.arc(0, -10, 32, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2 * sw;
      ctx.stroke();
      ctx.restore();
    }

    ctx.translate(0, -bob);

    // Tattered dark crimson cape
    ctx.fillStyle = '#4c0519';
    ctx.beginPath();
    ctx.moveTo(-10, -20);
    ctx.lineTo(10, -20);
    ctx.lineTo(14, 0);
    ctx.lineTo(-14, 0);
    ctx.closePath();
    ctx.fill();

    // Heavy Greaves
    ctx.fillStyle = '#0f172a';
    rRect(ctx, -7, -6, 5, 7, 1.5);
    ctx.fill();
    rRect(ctx, 2, -6, 5, 7, 1.5);
    ctx.fill();

    // Giant Executioner Halberd / Cleaver
    ctx.save();
    const swAng = (el.cleaveSw ?? 0) > 0 ? Math.sin((1 - el.cleaveSw!) * Math.PI) * 1.4 : 0;
    ctx.translate(10, -14);
    ctx.rotate(-0.35 + swAng);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-1.5, -18, 3, 24);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(1.5, -20);
    ctx.lineTo(12, -14);
    ctx.lineTo(10, -4);
    ctx.lineTo(1.5, -8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // Heavy Obsidian-Crimson Chestplate
    const tGrad = ctx.createLinearGradient(0, -23, 0, -4);
    tGrad.addColorStop(0, '#9f1239');
    tGrad.addColorStop(1, '#1f2937');
    ctx.fillStyle = tGrad;
    rRect(ctx, -9.5, -22, 19, 17, 4);
    ctx.fill();
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Spiked Pauldrons
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(-10.5, -18, 4, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(10.5, -18, 4, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Horned Dark Knight Helm
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(-5, -26);
    ctx.lineTo(-10, -34);
    ctx.lineTo(-2, -29);
    ctx.moveTo(5, -26);
    ctx.lineTo(10, -34);
    ctx.lineTo(2, -29);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -24.5, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(-3.6, -24.8, 2.4, 1.8);
    ctx.fillRect(1.2, -24.8, 2.4, 1.8);

    ctx.restore();

    // Elite HP bar
    const barW = 28 * s;
    const by = Math.max(96, p.y - 38 * s);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(p.x - barW * 0.5 - 1, by - 1, barW + 2, 5);
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(p.x - barW * 0.5, by, barW * Math.max(0, Math.min(1, el.hp / Math.max(1, el.maxHp))), 3);
  }

  private drawBatteringRam(ctx: CanvasRenderingContext2D, ram: RamUnit): void {
    const p = projectPoint(ram.x, ram.y);
    const s = p.s;
    const bob = Math.abs(Math.sin(this.timeSec * 12)) * 1.4;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 21, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -bob);

    // Wooden wheels
    ctx.fillStyle = '#291709';
    for (const wx of [-15, 11]) {
      for (const wy of [-6, 4]) {
        rRect(ctx, wx, wy - 4, 4, 8, 1.5);
        ctx.fill();
      }
    }

    // Iron-plated timber battering ram log pointing upward
    ctx.fillStyle = '#78350f';
    rRect(ctx, -6, -34, 12, 34, 4);
    ctx.fill();
    // Golden-steel ram snout
    const snoutGrad = ctx.createLinearGradient(-8, -42, 8, -28);
    snoutGrad.addColorStop(0, '#fde047');
    snoutGrad.addColorStop(0.5, '#f59e0b');
    snoutGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = snoutGrad;
    ctx.beginPath();
    ctx.moveTo(0, -43);
    ctx.lineTo(8, -32);
    ctx.lineTo(-8, -32);
    ctx.closePath();
    ctx.fill();

    // Pitched Blue-Gold Shield Canopy Roof
    ctx.fillStyle = '#1e3a8a';
    rRect(ctx, -14, -22, 28, 22, 5);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(-1.5, -22, 3, 22);

    ctx.restore();

    const barW = 34 * s;
    const hy = Math.max(98, p.y - 46 * s);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(p.x - barW * 0.5 - 1, hy - 1, barW + 2, 5.5);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(p.x - barW * 0.5, hy, barW * Math.max(0, Math.min(1, ram.hp / Math.max(1, ram.max))), 3.5);
  }

  private ensureGatesTexture(ti: number, neck: number): string {
    const key = `gates-${ti}-${neck}`;
    if (this.textures.exists(key)) return key;
    const gTex = this.textures.createCanvas(key, W, H);
    if (!gTex) return key;
    const ctx = gTex.getContext();
    ctx.clearRect(0, 0, W, H);
    const nbG = wallBounds(ti, NECK_Y);
    this.drawGate(ctx, nbG[0], nbG[1], NECK_Y, 'x' + neck, '#a855f7', '#6b21a8');
    if (ti === 3 || ti === 4) {
      this.drawGate(ctx, DIV4_2 + 4, DIV4_3 - 4, GATE_MID_Y, 'x6', '#a855f7', '#6b21a8');
      this.drawGate(ctx, DIV4_1 + 4, DIV4_2 - 4, GATE_SIDE_Y, 'x3', '#38bdf8', '#0284c7');
    } else if (ti === 2) {
      this.drawGate(ctx, 58, DIV_L - 4, STAIR_Y[2], '+1', '#3b82f6', '#1d4ed8');
      this.drawGate(ctx, DIV_L + 4, DIV_R - 4, GATE_MID_Y, 'x6', '#a855f7', '#6b21a8');
      this.drawGate(ctx, 58, DIV_L - 4, STAIR_Y[1], '+1', '#3b82f6', '#1d4ed8');
      this.drawGate(ctx, 58, DIV_L - 4, STAIR_Y[0], '+1', '#3b82f6', '#1d4ed8');
    } else if (ti === 1) {
      this.drawGate(ctx, DIV_L + 4, DIV_R - 4, GATE_MID_Y, 'x6', '#a855f7', '#6b21a8');
      this.drawGate(ctx, 58, DIV_L - 4, GATE_SIDE_Y, 'x2', '#38bdf8', '#0284c7');
    } else {
      this.drawGate(ctx, DIV_L + 4, DIV_R - 4, GATE_MID_Y, 'x6', '#a855f7', '#6b21a8');
      this.drawGate(ctx, 58, DIV_L - 4, GATE_SIDE_Y, 'x4', '#3b82f6', '#1d4ed8');
      this.drawGate(ctx, DIV_R + 4, 366, GATE_SIDE_Y, 'x2', '#38bdf8', '#0284c7');
    }
    gTex.refresh();
    return key;
  }

  private updateCannonAndAim(): void {
    const pCan = projectPoint(this.canX, CAN_Y);
    const pAim = projectPoint(this.canX, CAN_Y - 175);
    const s = pCan.s;

    // WebGL dashed perspective aim line (always 60fps)
    const g = this.aimGfx;
    g.clear();
    g.lineStyle(2, 0x93c5fd, 0.34);
    const x0 = pCan.x;
    const y0 = pCan.y - 26 * s;
    const dx = pAim.x - x0;
    const dy = pAim.y - y0;
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      const dash = 5;
      const gap = 6;
      const step = dash + gap;
      const ux = dx / dist;
      const uy = dy / dist;
      for (let d = 0; d < dist; d += step) {
        const dEnd = Math.min(dist, d + dash);
        g.beginPath();
        g.moveTo(x0 + ux * d, y0 + uy * d);
        g.lineTo(x0 + ux * dEnd, y0 + uy * dEnd);
        g.strokePath();
      }
    }

    // Small 96x112 cannon sprite texture (always 60fps)
    const cCtx = this.cannonTex.getContext();
    cCtx.clearRect(0, 0, 96, 112);
    this.drawCannonBody(cCtx);
    this.cannonTex.refresh();
    this.cannonImg.setPosition(pCan.x, pCan.y).setScale(s);
  }

  private drawCannonBody(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(48, 66);

    // 3D Ground Shadow under cannon carriage
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 9, 27, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D Carriage Wheels (4 wheels seen in 3/4 rear perspective)
    const wy = [-11, 7];
    const wx = [-22, 16];
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = '#1c0f06';
        rRect(ctx, wx[i], wy[j], 6.5, 12.5, 2.5);
        ctx.fill();
        ctx.fillStyle = '#8b5732';
        rRect(ctx, wx[i] + 1, wy[j] + 1, 4.5, 10.5, 1.5);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(wx[i] + 1.5, wy[j] + 1 + ((Math.abs(this.wheelRot * 8) | 0) % 7), 3.5, 2.6);
      }
    }

    // 3 Elevated Forward-Pointing Artillery Barrels (pointing up the 3D battlefield)
    for (let bIdx = 0; bIdx < 3; bIdx++) {
      const bx2 = (bIdx - 1) * 9.5;
      const rec = this.barrels[bIdx] * 5.5;
      // Barrel shadow
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(bx2 - 3, -24 + rec, 7, 16);
      // Tapered 3D gun barrel (narrower at top muzzle for perspective!)
      const brlGrad = ctx.createLinearGradient(bx2 - 4, 0, bx2 + 4, 0);
      brlGrad.addColorStop(0, '#334155');
      brlGrad.addColorStop(0.45, '#94a3b8');
      brlGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = brlGrad;
      ctx.beginPath();
      ctx.moveTo(bx2 - 3.0, -34 + rec);
      ctx.lineTo(bx2 + 3.0, -34 + rec);
      ctx.lineTo(bx2 + 4.2, -12 + rec);
      ctx.lineTo(bx2 - 4.2, -12 + rec);
      ctx.closePath();
      ctx.fill();
      // Brass muzzle ring
      ctx.fillStyle = '#fbbf24';
      rRect(ctx, bx2 - 3.8, -35 + rec, 7.6, 3.6, 1.2);
      ctx.fill();
      if (this.barrels[bIdx] > 0.55) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(bx2, -45 + rec);
        ctx.lineTo(bx2 + 5, -37 + rec);
        ctx.lineTo(bx2, -33 + rec);
        ctx.lineTo(bx2 - 5, -37 + rec);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 3D Vertical Rear Armor Plate (visible because camera looks from behind!)
    ctx.fillStyle = '#0f172a';
    rRect(ctx, -18, 4, 36, 13, 5);
    ctx.fill();
    ctx.fillStyle = '#1e3a8a';
    rRect(ctx, -16.5, 4, 33, 10.5, 4);
    ctx.fill();

    // Main Top Deck Chassis (beveled 2.5D armor box)
    const deckGrad = ctx.createLinearGradient(0, -16, 0, 10);
    deckGrad.addColorStop(0, '#3b82f6');
    deckGrad.addColorStop(0.6, '#1d4ed8');
    deckGrad.addColorStop(1, '#172554');
    ctx.fillStyle = deckGrad;
    rRect(ctx, -18, -16, 36, 25, 7);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Inner deck plate & gold rivets
    ctx.fillStyle = '#2563eb';
    rRect(ctx, -13, -12, 26, 17, 4.5);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-14.5, -13, 2.6, 2.6);
    ctx.fillRect(11.9, -13, 2.6, 2.6);
    ctx.fillRect(-14.5, 3, 2.6, 2.6);
    ctx.fillRect(11.9, 3, 2.6, 2.6);

    // Glowing Royal Power Core Gem on top deck
    const coreGrad = ctx.createRadialGradient(-1.5, -5, 1, 0, -3.5, 6.5);
    coreGrad.addColorStop(0, '#e0f2fe');
    coreGrad.addColorStop(0.55, '#38bdf8');
    coreGrad.addColorStop(1, '#0284c7');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, -3.5, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  private renderFrame(): void {
    const sp = this.spec;
    const ti = sp.ti;

    // 1. 기물·밧줄 레이어 (변경될 때만 GPU 업로드, 3D 투영 좌표)
    if (this.underlayDirty) {
      this.underlayDirty = false;
      const uCtx = this.underlayTex.getContext();
      uCtx.clearRect(0, 0, W, H);
      if (ti === 1) {
        const cap = this.turHP <= 0;
        const rt = 1 - this.turHP / Math.max(1, this.turMax);
        const pt = projectPoint(318, PROP_Y);
        const s = pt.s;

        uCtx.save();
        uCtx.translate(pt.x, pt.y);
        uCtx.scale(s, s);
        // 3D ground shadow
        uCtx.fillStyle = 'rgba(0,0,0,0.38)';
        rRect(uCtx, -31, -12, 66, 40, 9);
        uCtx.fill();
        // 3D Front Masonry/Metal Base Face
        uCtx.fillStyle = cap ? '#172554' : '#78350f';
        rRect(uCtx, -32, -16, 64, 42, 10);
        uCtx.fill();
        // Top angled golden/blue turret housing
        const tGrad = uCtx.createLinearGradient(0, -28, 0, 14);
        tGrad.addColorStop(0, cap ? '#93c5fd' : '#fde047');
        tGrad.addColorStop(1, cap ? '#2563eb' : '#d97706');
        uCtx.fillStyle = tGrad;
        rRect(uCtx, -28, -26, 56, 38, 9);
        uCtx.fill();
        uCtx.strokeStyle = '#1e1108';
        uCtx.lineWidth = 2;
        uCtx.stroke();
        // 19-barrel cluster tilted upward in 2.5D
        for (let p = 0; p < 19; p++) {
          uCtx.beginPath();
          uCtx.ellipse(BARREL_19[p][0], -8 + BARREL_19[p][1], 2.7, 2.0, 0, 0, Math.PI * 2);
          uCtx.fillStyle = cap || p / 19 < rt ? '#1d4ed8' : '#451a03';
          uCtx.fill();
        }
        uCtx.font = '900 12px ' + FONT;
        uCtx.textAlign = 'center';
        uCtx.strokeStyle = '#1e1108';
        uCtx.lineWidth = 3.5;
        const tt = cap ? '지원 가동!' : String(Math.ceil(this.turHP));
        uCtx.strokeText(tt, 0, 26);
        uCtx.fillStyle = '#fff';
        uCtx.fillText(tt, 0, 26);
        uCtx.restore();
      } else if (ti === 2) {
        const ps = projectPoint(316, PROP_Y);
        const s = ps.s;

        uCtx.save();
        uCtx.translate(ps.x, ps.y);
        uCtx.scale(s, s);
        // 3D Stepped Marble Pedestal
        uCtx.fillStyle = 'rgba(0,0,0,0.36)';
        rRect(uCtx, -28, -8, 60, 34, 6);
        uCtx.fill();
        uCtx.fillStyle = '#475569';
        rRect(uCtx, -30, -10, 60, 32, 6);
        uCtx.fill();
        uCtx.fillStyle = '#cbd5e1';
        rRect(uCtx, -27, -20, 54, 30, 5);
        uCtx.fill();
        uCtx.strokeStyle = '#334155';
        uCtx.lineWidth = 1.8;
        uCtx.stroke();

        // 2.5D Upright Carved Silver-Gold Paladin Statue
        uCtx.fillStyle = '#e2e8f0';
        rRect(uCtx, -11, -36, 22, 22, 5);
        uCtx.fill();
        uCtx.fillStyle = '#f8fafc';
        uCtx.beginPath();
        uCtx.arc(0, -40, 8.5, 0, Math.PI * 2);
        uCtx.fill();
        uCtx.fillStyle = '#fbbf24';
        uCtx.fillRect(-5, -47, 10, 3.5);
        uCtx.fillStyle = '#38bdf8';
        uCtx.beginPath();
        uCtx.arc(0, -50, 3.2, 0, Math.PI * 2);
        uCtx.fill();

        // Charge Counter Plaque
        uCtx.fillStyle = '#0f172a';
        rRect(uCtx, -24, 6, 48, 19, 5);
        uCtx.fill();
        uCtx.strokeStyle = '#fbbf24';
        uCtx.lineWidth = 1.2;
        uCtx.stroke();
        uCtx.fillStyle = '#fde047';
        uCtx.font = '900 12px ' + FONT;
        uCtx.textAlign = 'center';
        uCtx.fillText('⚡ ' + Math.ceil(this.shrine), 0, 20);
        uCtx.restore();
      } else if (ti === 3) {
        // Bay A: 2.5D Single Heavy Bomb Mortar (infinite refill)
        const pA = projectPoint(94.5, PROP_Y);
        const sA = pA.s;
        const pctA = 1 - this.bombAHP / Math.max(1, this.bombAMax);
        uCtx.save();
        uCtx.translate(pA.x, pA.y);
        uCtx.scale(sA, sA);
        uCtx.fillStyle = 'rgba(0,0,0,0.4)';
        rRect(uCtx, -28, -10, 58, 36, 7);
        uCtx.fill();
        uCtx.fillStyle = '#291512';
        rRect(uCtx, -28, -14, 56, 36, 8);
        uCtx.fill();
        const aGrad = uCtx.createLinearGradient(0, -24, 0, 10);
        aGrad.addColorStop(0, '#fb923c');
        aGrad.addColorStop(1, '#9a3412');
        uCtx.fillStyle = aGrad;
        rRect(uCtx, -24, -22, 48, 32, 7);
        uCtx.fill();
        uCtx.strokeStyle = '#fde047';
        uCtx.lineWidth = 1.6;
        uCtx.stroke();
        // Big dark iron bomb orb + lit fuse
        uCtx.fillStyle = '#0f172a';
        uCtx.beginPath();
        uCtx.arc(0, -8, 10, 0, Math.PI * 2);
        uCtx.fill();
        uCtx.fillStyle = '#fb923c';
        uCtx.beginPath();
        uCtx.arc(-3, -11, 3, 0, Math.PI * 2);
        uCtx.fill();
        uCtx.fillStyle = '#fde047';
        uCtx.beginPath();
        uCtx.arc(4, -20, 3.2, 0, Math.PI * 2);
        uCtx.fill();
        // Refill charge bar + HP label
        uCtx.fillStyle = '#0f172a';
        rRect(uCtx, -22, 6, 44, 18, 5);
        uCtx.fill();
        if (pctA > 0.01) {
          uCtx.fillStyle = 'rgba(251,146,60,0.45)';
          rRect(uCtx, -21, 7, 42 * Math.min(1, pctA), 16, 4);
          uCtx.fill();
        }
        uCtx.fillStyle = '#fde047';
        uCtx.font = '900 11.5px ' + FONT;
        uCtx.textAlign = 'center';
        uCtx.fillText('💣 ' + Math.ceil(this.bombAHP), 0, 19);
        uCtx.restore();

        // Bay D: 2.5D Triple Staggered Bomb Battery (infinite refill)
        const pD = projectPoint(325.5, PROP_Y);
        const sD = pD.s;
        const pctD = 1 - this.bombDHP / Math.max(1, this.bombDMax);
        uCtx.save();
        uCtx.translate(pD.x, pD.y);
        uCtx.scale(sD, sD);
        uCtx.fillStyle = 'rgba(0,0,0,0.4)';
        rRect(uCtx, -28, -10, 58, 36, 7);
        uCtx.fill();
        uCtx.fillStyle = '#3b0712';
        rRect(uCtx, -28, -14, 56, 36, 8);
        uCtx.fill();
        const dGrad = uCtx.createLinearGradient(0, -24, 0, 10);
        dGrad.addColorStop(0, '#fb7185');
        dGrad.addColorStop(1, '#9f1239');
        uCtx.fillStyle = dGrad;
        rRect(uCtx, -24, -22, 48, 32, 7);
        uCtx.fill();
        uCtx.strokeStyle = '#fde047';
        uCtx.lineWidth = 1.6;
        uCtx.stroke();
        // 3 mini bomb warheads
        for (const ox of [-11, 0, 11]) {
          uCtx.fillStyle = '#0f172a';
          uCtx.beginPath();
          uCtx.arc(ox, -8, 6.2, 0, Math.PI * 2);
          uCtx.fill();
          uCtx.fillStyle = '#fde047';
          uCtx.beginPath();
          uCtx.arc(ox + 1.5, -15.5, 2.2, 0, Math.PI * 2);
          uCtx.fill();
        }
        uCtx.fillStyle = '#0f172a';
        rRect(uCtx, -23, 6, 46, 18, 5);
        uCtx.fill();
        if (pctD > 0.01) {
          uCtx.fillStyle = 'rgba(244,63,94,0.5)';
          rRect(uCtx, -22, 7, 44 * Math.min(1, pctD), 16, 4);
          uCtx.fill();
        }
        uCtx.fillStyle = '#fef08a';
        uCtx.font = '900 11px ' + FONT;
        uCtx.textAlign = 'center';
        uCtx.fillText('🔥x3 ' + Math.ceil(this.bombDHP), 0, 19);
        uCtx.restore();
      } else if (ti === 4) {
        // Bay A: 2.5D Siege Catapult (infinite refill)
        const pA = projectPoint(94.5, PROP_Y);
        const sA = pA.s;
        const pctA = 1 - this.catapultHP / Math.max(1, this.catapultMax);
        uCtx.save();
        uCtx.translate(pA.x, pA.y);
        uCtx.scale(sA, sA);
        uCtx.fillStyle = 'rgba(0,0,0,0.4)';
        rRect(uCtx, -28, -10, 58, 36, 7);
        uCtx.fill();
        uCtx.fillStyle = '#3b210e';
        rRect(uCtx, -28, -14, 56, 36, 8);
        uCtx.fill();
        const cGrad = uCtx.createLinearGradient(0, -24, 0, 10);
        cGrad.addColorStop(0, '#d97706');
        cGrad.addColorStop(1, '#78350f');
        uCtx.fillStyle = cGrad;
        rRect(uCtx, -24, -22, 48, 32, 7);
        uCtx.fill();
        uCtx.strokeStyle = '#fbbf24';
        uCtx.lineWidth = 1.6;
        uCtx.stroke();
        // Wooden catapult throwing arm & boulder cup
        uCtx.strokeStyle = '#451a03';
        uCtx.lineWidth = 5;
        uCtx.beginPath();
        uCtx.moveTo(-10, -2);
        uCtx.lineTo(8, -20);
        uCtx.stroke();
        uCtx.fillStyle = '#78716c';
        uCtx.beginPath();
        uCtx.arc(10, -20, 6.5, 0, Math.PI * 2);
        uCtx.fill();
        uCtx.fillStyle = '#f97316';
        uCtx.beginPath();
        uCtx.arc(11, -21, 2.5, 0, Math.PI * 2);
        uCtx.fill();
        // Refill charge bar + HP label
        uCtx.fillStyle = '#0f172a';
        rRect(uCtx, -22, 6, 44, 18, 5);
        uCtx.fill();
        if (pctA > 0.01) {
          uCtx.fillStyle = 'rgba(245,158,11,0.5)';
          rRect(uCtx, -21, 7, 42 * Math.min(1, pctA), 16, 4);
          uCtx.fill();
        }
        uCtx.fillStyle = '#fde047';
        uCtx.font = '900 11.5px ' + FONT;
        uCtx.textAlign = 'center';
        uCtx.fillText('🪨 ' + Math.ceil(this.catapultHP), 0, 19);
        uCtx.restore();

        // Bay D: 2.5D Battering Ram Workshop (infinite refill)
        const pD = projectPoint(325.5, PROP_Y);
        const sD = pD.s;
        const pctD = 1 - this.ramCharge / Math.max(1, this.ramChargeMax);
        uCtx.save();
        uCtx.translate(pD.x, pD.y);
        uCtx.scale(sD, sD);
        uCtx.fillStyle = 'rgba(0,0,0,0.4)';
        rRect(uCtx, -28, -10, 58, 36, 7);
        uCtx.fill();
        uCtx.fillStyle = '#1e293b';
        rRect(uCtx, -28, -14, 56, 36, 8);
        uCtx.fill();
        const rGrad = uCtx.createLinearGradient(0, -24, 0, 10);
        rGrad.addColorStop(0, '#60a5fa');
        rGrad.addColorStop(1, '#1e3a8a');
        uCtx.fillStyle = rGrad;
        rRect(uCtx, -24, -22, 48, 32, 7);
        uCtx.fill();
        uCtx.strokeStyle = '#fde047';
        uCtx.lineWidth = 1.6;
        uCtx.stroke();
        // Iron ram log & golden ram head
        uCtx.fillStyle = '#78350f';
        rRect(uCtx, -13, -15, 26, 10, 3);
        uCtx.fill();
        uCtx.fillStyle = '#fbbf24';
        uCtx.beginPath();
        uCtx.arc(0, -18, 5.5, 0, Math.PI * 2);
        uCtx.fill();
        uCtx.fillStyle = '#0f172a';
        rRect(uCtx, -23, 6, 46, 18, 5);
        uCtx.fill();
        if (pctD > 0.01) {
          uCtx.fillStyle = 'rgba(96,165,250,0.5)';
          rRect(uCtx, -22, 7, 44 * Math.min(1, pctD), 16, 4);
          uCtx.fill();
        }
        uCtx.fillStyle = '#fef08a';
        uCtx.font = '900 11.5px ' + FONT;
        uCtx.textAlign = 'center';
        uCtx.fillText('🐏 ' + Math.ceil(this.ramCharge), 0, 19);
        uCtx.restore();
      }
      if (ti === 3 || ti === 4) {
        this.drawRope(uCtx, DIV4_2 + 3, DIV4_3 - 3, ROPE_Y, this.cRope);
      } else {
        if (ti !== 2) this.drawRope(uCtx, 56, DIV_L - 3, ROPE_Y, this.lRope);
        this.drawRope(uCtx, DIV_L + 3, DIV_R - 3, ROPE_Y, this.cRope);
      }
      this.underlayTex.refresh();
    }

    // 2. Phaser 4 WebGL 2.5D 병사 스프라이트 풀 (3D 원근 투영 + 5px 양자화 깊이 정렬 + 행군 바운스)
    const rLen = this.red.length;
    while (this.redPool.length < rLen) {
      this.redPool.push(this.add.image(-50, -50, 'unit-red').setOrigin(0.5, 0.82).setDepth(10).setVisible(false));
    }
    const strideT = this.timeSec * 11;
    for (let i = 0; i < this.redPool.length; i++) {
      const spr = this.redPool[i];
      if (i < rLen) {
        const ru = this.red[i];
        if (ru.isBoss || ru.isElite) {
          if (spr.visible) spr.setVisible(false);
        } else {
          const texKey =
            ru.hp >= 4 ? 'unit-red-4' : ru.hp >= 3 ? 'unit-red-3' : ru.hp === 2 ? 'unit-red-2' : 'unit-red';
          const tierScale = ru.hp >= 4 ? 0.96 : ru.hp >= 3 ? 0.9 : ru.hp === 2 ? 0.82 : 0.74;
          const p = projectPoint(ru.x, ru.y);
          const bob = Math.abs(Math.sin(strideT + ru.animPhase)) * 1.9 * p.s;
          const depth = 10 + ((ru.y * 0.2) | 0) * 0.01;
          if (spr.texture?.key !== texKey) spr.setTexture(texKey);
          spr.setScale(tierScale * p.s).setPosition(p.x, p.y - bob);
          if (spr.depth !== depth) spr.setDepth(depth);
          if (!spr.visible) spr.setVisible(true);
        }
      } else if (spr.visible) {
        spr.setVisible(false);
      }
    }
    const bLen = this.blue.length;
    while (this.bluePool.length < bLen) {
      this.bluePool.push(this.add.image(-50, -50, 'unit-blue').setOrigin(0.5, 0.82).setDepth(10).setVisible(false));
    }
    for (let i = 0; i < this.bluePool.length; i++) {
      const spr = this.bluePool[i];
      if (i < bLen) {
        const bu = this.blue[i];
        const p = projectPoint(bu.x, bu.y);
        const bob = Math.abs(Math.sin(strideT * 1.2 + bu.animPhase)) * 2.1 * p.s;
        const pwrScale = bu.power > 1 ? 0.76 + Math.min(0.16, (bu.power - 1) * 0.035) : 0.76;
        const depth = 10 + ((bu.y * 0.2) | 0) * 0.01 + 0.002;
        spr.setScale(pwrScale * p.s).setPosition(p.x, p.y - bob);
        if (spr.depth !== depth) spr.setDepth(depth);
        if (!spr.visible) spr.setVisible(true);
      } else if (spr.visible) {
        spr.setVisible(false);
      }
    }

    // 3. 공성전 성채 상단 전용 레이어 (420x210, depth 17 — 변경/피격 플래시 시에만 갱신)
    if (ti === 4) {
      if (!this.castleImg.visible) this.castleImg.setVisible(true);
      if (this.castleDirty || this.castleFlash > 0.02) {
        this.castleDirty = false;
        const cCtx = this.castleTex.getContext();
        cCtx.clearRect(0, 0, W, 210);
        this.drawSiegeCastle(cCtx);
        this.castleTex.refresh();
      }
    } else if (this.castleImg.visible) {
      this.castleImg.setVisible(false);
    }

    // 4. 2.5D 대포 본체(96x112, depth 22) + WebGL 조준선(depth 19) — 드래그 시 항상 60fps
    this.updateCannonAndAim();

    // 5. 동적 이펙트·보스·정예·영웅·공성추·폭탄 레이어 (비어있으면 업로드 스킵, 활성 시 30fps)
    const actors: Array<{
      y: number;
      kind: 'boss' | 'elite' | 'hero' | 'ram';
      boss?: RedUnit;
      hero?: HeroUnit;
      ram?: RamUnit;
    }> = [];
    for (let i = 0; i < this.red.length; i++) {
      const ru = this.red[i];
      if (ru.dead) continue;
      if (ru.isBoss) actors.push({ y: ru.y, kind: 'boss', boss: ru });
      else if (ru.isElite) actors.push({ y: ru.y, kind: 'elite', boss: ru });
    }
    for (let h = 0; h < this.heroes.length; h++) {
      const hr = this.heroes[h];
      if (!hr.dead) actors.push({ y: hr.y, kind: 'hero', hero: hr });
    }
    for (let rm = 0; rm < this.rams.length; rm++) {
      const ram = this.rams[rm];
      if (!ram.dead) actors.push({ y: ram.y, kind: 'ram', ram });
    }

    const hasDynamic =
      actors.length > 0 ||
      this.poisonClouds.length > 0 ||
      this.castleVolleys.length > 0 ||
      this.bombs.length > 0 ||
      this.tracers.length > 0 ||
      this.rings.length > 0 ||
      this.pops.length > 0 ||
      this.freezeTimer > 0;

    if (!hasDynamic) {
      if (this.overlayHasContent) {
        const ctx = this.overlayTex.getContext();
        ctx.clearRect(0, 0, W, H);
        this.overlayTex.refresh();
        this.overlayHasContent = false;
      }
      if (this.overlayImg.visible) this.overlayImg.setVisible(false);
      return;
    }

    if (!this.overlayImg.visible) this.overlayImg.setVisible(true);
    this.overlayFrame++;
    if (this.overlayHasContent && (this.overlayFrame & 1) === 0) {
      return;
    }
    this.overlayHasContent = true;

    const ctx = this.overlayTex.getContext();
    ctx.clearRect(0, 0, W, H);

    actors.sort((a, b) => a.y - b.y);
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.kind === 'boss' && a.boss) {
        if (a.boss.bossType === 'overlord') this.drawOverlordBoss(ctx, a.boss);
        else this.drawSiegeBoss(ctx, a.boss);
      } else if (a.kind === 'elite' && a.boss) {
        this.drawCleaveElite(ctx, a.boss);
      } else if (a.kind === 'hero' && a.hero) {
        this.drawPaladinHero(ctx, a.hero);
      } else if (a.kind === 'ram' && a.ram) {
        this.drawBatteringRam(ctx, a.ram);
      }
    }

    // Active Poison Gas Clouds (ground-plane toxic fog + rising bubbles)
    for (let i = 0; i < this.poisonClouds.length; i++) {
      const pc = this.poisonClouds[i];
      const p = projectPoint(pc.x, pc.y);
      const s = p.s;
      const rad = pc.radius * s;
      const fade = Math.min(1, pc.rem / 0.7);
      const pulse = 1 + Math.sin(this.timeSec * 6 + i) * 0.04;
      ctx.save();
      ctx.globalAlpha = fade;
      const fogGrad = ctx.createRadialGradient(p.x, p.y, rad * 0.12, p.x, p.y, rad * pulse);
      fogGrad.addColorStop(0, 'rgba(132,204,22,0.44)');
      fogGrad.addColorStop(0.62, 'rgba(34,197,94,0.28)');
      fogGrad.addColorStop(1, 'rgba(21,128,61,0.04)');
      ctx.fillStyle = fogGrad;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad * pulse, rad * 0.54 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(163,230,53,0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      // Rising toxic bubbles
      for (let bi = 0; bi < 6; bi++) {
        const ang = bi * 1.05 + this.timeSec * 1.4;
        const dist = (0.28 + ((bi * 0.37) % 0.58)) * rad;
        const bx = p.x + Math.cos(ang) * dist;
        const rise = ((this.timeSec * 22 + bi * 13) % 24) * s;
        const by = p.y + Math.sin(ang) * dist * 0.48 - rise;
        const br = (2.6 + (bi % 3) * 1.2) * s;
        ctx.fillStyle = 'rgba(190,242,100,0.65)';
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Falling Castle Defense Volleys (Siege mode telegraph circles & fireballs)
    for (let i = 0; i < this.castleVolleys.length; i++) {
      const cv = this.castleVolleys[i];
      const prog = Math.max(0, Math.min(1, cv.t / Math.max(0.01, cv.dur)));
      const p = projectPoint(cv.tx, cv.ty);
      const s = p.s;
      const rad = cv.radius * s;
      ctx.save();
      ctx.fillStyle = `rgba(239,68,68,${0.14 + prog * 0.22})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad, rad * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Filling inner charge ring
      ctx.fillStyle = 'rgba(249,115,22,0.34)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad * prog, rad * 0.52 * prog, 0, 0, Math.PI * 2);
      ctx.fill();
      // Incoming siege fireball from fortress rampart
      const alt = (1 - prog * prog) * 190 * s;
      const fy = p.y - alt;
      const fRad = (7.5 + 3 * prog) * s;
      const fGrad = ctx.createRadialGradient(p.x, fy, 1, p.x, fy, fRad);
      fGrad.addColorStop(0, '#fef08a');
      fGrad.addColorStop(0.55, '#f97316');
      fGrad.addColorStop(1, '#dc2626');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.arc(p.x, fy, fRad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Falling 2.5D Bombs & Siege Catapult Boulders (target danger reticle + shrinking shadow + descending projectile)
    for (let i = 0; i < this.bombs.length; i++) {
      const bm = this.bombs[i];
      const isPoison = !!(bm.poisonDur && bm.poisonDur > 0);
      const isBoulder = !!(bm.siegeCastleDmg && bm.siegeCastleDmg > 0);
      const prog = Math.max(0, Math.min(1, bm.t / Math.max(0.01, bm.dur)));
      const p = projectPoint(bm.tx, bm.ty);
      const s = p.s;
      const rad = bm.radius * s;

      // Ground danger zone blast preview
      ctx.save();
      ctx.fillStyle = isPoison
        ? 'rgba(34,197,94,0.22)'
        : bm.triple
          ? 'rgba(244,63,94,0.18)'
          : 'rgba(251,146,60,0.18)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad, rad * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isPoison ? '#84cc16' : bm.triple ? '#fb7185' : '#fb923c';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Shrinking ground shadow as projectile approaches
      const shR = (16 - 9 * prog) * s;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, shR, shR * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Descending 2.5D heavy bomb or flaming boulder body
      const alt = (1 - prog * prog) * 165 * s;
      const by = p.y - alt;
      const bRad = (isBoulder ? 12 + 3 * (1 - prog) : 10.5 + 3 * (1 - prog)) * s;
      // Fire/toxic trail behind bomb
      const trailGrad = ctx.createLinearGradient(p.x, by - bRad * 3.2, p.x, by);
      trailGrad.addColorStop(0, isPoison ? 'rgba(190,242,100,0)' : 'rgba(254,240,138,0)');
      trailGrad.addColorStop(
        1,
        isPoison ? 'rgba(74,222,128,0.82)' : bm.triple ? 'rgba(244,63,94,0.75)' : 'rgba(251,146,60,0.75)',
      );
      ctx.fillStyle = trailGrad;
      ctx.beginPath();
      ctx.moveTo(p.x - bRad * 0.7, by);
      ctx.lineTo(p.x, by - bRad * 3.4);
      ctx.lineTo(p.x + bRad * 0.7, by);
      ctx.closePath();
      ctx.fill();

      // Bomb or boulder casing
      const orbGrad = ctx.createRadialGradient(p.x - bRad * 0.3, by - bRad * 0.3, bRad * 0.15, p.x, by, bRad);
      if (isPoison) {
        orbGrad.addColorStop(0, '#bef264');
        orbGrad.addColorStop(0.55, '#16a34a');
        orbGrad.addColorStop(1, '#052e16');
      } else if (isBoulder) {
        orbGrad.addColorStop(0, '#fed7aa');
        orbGrad.addColorStop(0.45, '#c2410c');
        orbGrad.addColorStop(1, '#431407');
      } else {
        orbGrad.addColorStop(0, '#64748b');
        orbGrad.addColorStop(0.55, '#1e293b');
        orbGrad.addColorStop(1, '#020617');
      }
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(p.x, by, bRad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isPoison ? '#a3e635' : bm.triple ? '#fb7185' : '#fb923c';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Glowing spark fuse
      ctx.fillStyle = isPoison ? '#d9f99d' : '#fef08a';
      ctx.beginPath();
      ctx.arc(p.x, by - bRad * 1.15, 3.6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Perspective parabolic artillery tracers
    for (let i = 0; i < this.tracers.length; i++) {
      const tr = this.tracers[i];
      const p1 = projectPoint(tr.x1, tr.y1);
      const p2 = projectPoint(tr.x2, tr.y2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.max(0, tr.t / Math.max(0.01, tr.maxT));
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y - 16 * p1.s);
      ctx.quadraticCurveTo((p1.x + p2.x) * 0.5, Math.min(p1.y, p2.y) - 42, p2.x, p2.y);
      ctx.stroke();
    }

    // Perspective ground-plane shockwave ellipses
    for (let i = 0; i < this.rings.length; i++) {
      const rg = this.rings[i];
      const pr = projectPoint(rg.x, rg.y);
      ctx.strokeStyle = rg.col;
      ctx.lineWidth = Math.max(1.5, 2.2 * pr.s);
      ctx.globalAlpha = Math.max(0, 1 - rg.r / rg.max);
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y, rg.r * pr.s, rg.r * pr.s * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Floating combat pop text (projected)
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (let i = 0; i < this.pops.length; i++) {
      const pp = this.pops[i];
      const pt = projectPoint(pp.x, pp.y);
      const fp = Math.max(10, Math.round(12.5 * pt.s));
      ctx.font = `800 ${fp}px ${FONT}`;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.strokeText(pp.txt, pt.x, pt.y - 14 * pt.s);
      ctx.fillStyle = pp.col;
      ctx.fillText(pp.txt, pt.x, pt.y - 14 * pt.s);
    }

    if (this.freezeTimer > 0) {
      const fa = Math.min(0.28, this.freezeTimer * 0.14);
      const fGrad = ctx.createRadialGradient(W * 0.5, H * 0.48, 120, W * 0.5, H * 0.48, 360);
      fGrad.addColorStop(0, 'rgba(56,189,248,0)');
      fGrad.addColorStop(1, `rgba(56,189,248,${fa})`);
      ctx.fillStyle = fGrad;
      ctx.fillRect(0, 0, W, H);
    }

    this.overlayTex.refresh();
  }
}
