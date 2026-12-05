import * as Phaser from 'phaser';
import {
  W,
  H,
  MAP_TOP,
  NECK_Y,
  DIV_TOP,
  DIV_BOT,
  DIV_L,
  DIV_R,
  BREACH_Y,
  CAN_Y,
  FONT,
  getSpec,
  getEnemySpawnRate,
  getEnemyHpForTime,
  wallBounds,
  rRect,
} from './stages';
import type { SaveData, StageSpec } from './stages';
import { sfx } from './audio';

type Lane = 'LEFT' | 'CENTER' | 'RIGHT';

interface BlueUnit {
  x: number;
  y: number;
  prevY: number;
  originLane: Lane;
  tier1Used: boolean;
  neckUsed: boolean;
  st: number;
  spread: number;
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

export interface HudSnapshot {
  stage: number;
  endless: boolean;
  timeSec: number;
  duration: number;
  spawnRate: number;
  blue: number;
  red: number;
}

export interface BattleResult {
  win: boolean;
  endless: boolean;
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
const INIT_SPR_POOL = 300;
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
  BARREL_19.push([Math.cos(a0 * 1.047) * 8, Math.sin(a0 * 1.047) * 6.5]);
}
for (let a1 = 0; a1 < 12; a1++) {
  BARREL_19.push([Math.cos(a1 * 0.5236) * 16, Math.sin(a1 * 0.5236) * 13]);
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
  private rings: RingFx[] = [];
  private pops: PopFx[] = [];
  private tracers: TracerFx[] = [];

  private spAcc = 0;

  private lRope = 14;
  private cRope = 30;
  private turHP = 24;
  private turMax = 24;
  private turCD = 0;
  private turShellCD = 0;
  private shrine = 14;

  private kills = 0;
  private goldAcc = 0;
  private goldPaid = 0;
  private hudAcc = 0;

  private keys: Record<string, boolean> = {};
  private dragging = false;

  private gridCap = 2048;
  private hA = new Int32Array(GW * GH);
  private nA = new Int32Array(2048);
  private rH = new Int32Array(GW * GH);
  private rN = new Int32Array(2048);
  private bH = new Int32Array(GW * GH);
  private bN = new Int32Array(2048);

  private bgImg!: Phaser.GameObjects.Image;
  private underlayTex!: Phaser.Textures.CanvasTexture;
  private overlayTex!: Phaser.Textures.CanvasTexture;
  private underlayDirty = true;

  private bluePool: Phaser.GameObjects.Image[] = [];
  private redPool: Phaser.GameObjects.Image[] = [];

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    sfx.unlock();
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
    this.createUnitTexture('unit-blue', '#172554', '#3b82f6', '#bae6fd');
    this.createUnitTexture('unit-red', '#450a0a', '#ef4444', '#fecaca');
    this.createUnitTexture('unit-red-2', '#7c2d12', '#f97316', '#fed7aa');
    this.createUnitTexture('unit-red-3', '#450a0a', '#dc2626', '#fde047', '#facc15');
    this.bakeBgTexture(0);
    this.bakeBgTexture(1);
    this.bakeBgTexture(2);

    this.bgImg = this.add.image(W * 0.5, H * 0.5, `bg-${this.spec.ti}`).setDepth(0);

    const uTex = this.textures.createCanvas('underlay', W, H);
    const oTex = this.textures.createCanvas('overlay', W, H);
    if (!uTex || !oTex) return;
    this.underlayTex = uTex;
    this.overlayTex = oTex;

    this.add.image(W * 0.5, H * 0.5, 'underlay').setDepth(5);
    this.add.image(W * 0.5, H * 0.5, 'overlay').setDepth(20);

    for (let i = 0; i < INIT_SPR_POOL; i++) {
      this.redPool.push(this.add.image(-50, -50, 'unit-red').setDepth(9).setVisible(false));
      this.bluePool.push(this.add.image(-50, -50, 'unit-blue').setDepth(10).setVisible(false));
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

  private addShake(amount: number): void {
    if (this.mode !== 'PLAYING') return;
    this.shakeAmt = Math.min(8, Math.max(this.shakeAmt, amount));
  }

  private moveCannonClient(clientX: number): void {
    const canvas = this.game?.canvas;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
    const prev = this.canX;
    this.canX = Math.max(66, Math.min(354, nx));
    this.wheelRot += (this.canX - prev) * 0.12;
    if (Math.abs(this.canX - prev) > 2) {
      this.cb.onPlayerMove?.();
    }
  }

  private createUnitTexture(key: string, dk: string, mn: string, hi: string, ring?: string): void {
    if (this.textures.exists(key)) return;
    const tex = this.textures.createCanvas(key, 14, 14);
    if (!tex) return;
    const g = tex.getContext();
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.beginPath();
    g.arc(7, 8.5, 4.8, 0, 6.283);
    g.fill();
    g.fillStyle = dk;
    g.beginPath();
    g.arc(7, 7.2, 4.75, 0, 6.283);
    g.fill();
    g.fillStyle = mn;
    g.beginPath();
    g.arc(7, 6.5, 4.6, 0, 6.283);
    g.fill();
    if (ring) {
      g.strokeStyle = ring;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(7, 6.5, 4.8, 0, 6.283);
      g.stroke();
    }
    g.fillStyle = hi;
    g.beginPath();
    g.arc(5.5, 5.0, 1.55, 0, 6.283);
    g.fill();
    tex.refresh();
  }

  private bakeBgTexture(ti: number): void {
    const key = `bg-${ti}`;
    if (this.textures.exists(key)) return;
    const tex = this.textures.createCanvas(key, W, H);
    if (!tex) return;
    const bgCtx = tex.getContext();
    bgCtx.fillStyle = ti === 0 ? '#dbeafe' : ti === 1 ? '#1e293b' : '#090d16';
    bgCtx.fillRect(0, 0, W, H);

    bgCtx.beginPath();
    for (let y = MAP_TOP; y <= H; y += 6) {
      const b = wallBounds(ti, y);
      if (y === MAP_TOP) bgCtx.moveTo(b[0], y);
      else bgCtx.lineTo(b[0], y);
    }
    for (let y2 = H; y2 >= MAP_TOP; y2 -= 6) {
      const b2 = wallBounds(ti, y2);
      bgCtx.lineTo(b2[1], y2);
    }
    bgCtx.closePath();
    bgCtx.fillStyle = ti === 0 ? '#d4ab7e' : ti === 1 ? '#cbb089' : '#9ca3af';
    bgCtx.fill();
    bgCtx.lineWidth = 9;
    bgCtx.strokeStyle = ti === 0 ? '#6e4727' : ti === 1 ? '#475569' : '#374151';
    bgCtx.stroke();

    if (ti === 1 || ti === 2) {
      // Completely seal off the right turret / knight-statue bay from the bottleneck
      const wallRight = ti === 1 ? 378 : 368;
      bgCtx.fillStyle = '#1f2937';
      bgCtx.fillRect(DIV_R - 3, 388, wallRight - (DIV_R - 3), 20);
      bgCtx.fillStyle = '#475569';
      bgCtx.fillRect(DIV_R - 3, 388, wallRight - (DIV_R - 3), 7);
      bgCtx.fillStyle = '#6b7280';
      for (let bx = DIV_R + 1; bx < wallRight - 4; bx += 16) {
        bgCtx.fillRect(bx, 384, 10, 5);
      }
      bgCtx.fillStyle = '#334155';
      bgCtx.fillRect(DIV_R - 3, 388, 6, DIV_BOT - 388);
    }
    const nb = wallBounds(ti, MAP_TOP);
    bgCtx.fillStyle = '#334155';
    bgCtx.fillRect(nb[0] - 7, 106, nb[1] - nb[0] + 14, 12);
    bgCtx.fillStyle = '#64748b';
    for (let bx = nb[0] - 5; bx < nb[1] + 5; bx += 18) {
      bgCtx.fillRect(bx, 102, 11, 5);
    }
    bgCtx.fillStyle = '#475569';
    bgCtx.fillRect(DIV_L - 3, DIV_TOP, 6, DIV_BOT - DIV_TOP);
    bgCtx.fillRect(DIV_R - 3, DIV_TOP, 6, DIV_BOT - DIV_TOP);

    bgCtx.strokeStyle = 'rgba(239,68,68,0.7)';
    bgCtx.setLineDash([7, 6]);
    bgCtx.lineWidth = 2;
    bgCtx.beginPath();
    bgCtx.moveTo(46, BREACH_Y);
    bgCtx.lineTo(374, BREACH_Y);
    bgCtx.stroke();
    bgCtx.setLineDash([]);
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
    this.nextBossSec = sp.endless ? 25 : Math.round(sp.duration * 0.7);
    this.deepestRedY = 122;
    this.shakeAmt = 0;
    this.canX = demo ? 295 : 210;
    this.fireCD = 0;
    this.barrels = [0, 0, 0];
    this.blue = [];
    this.red = [];
    this.heroes = [];
    this.rings = [];
    this.pops = [];
    this.tracers = [];
    this.spAcc = 0;
    this.lRope = sp.lHP;
    this.cRope = sp.cHP;
    this.turHP = sp.turHP;
    this.turMax = sp.turHP;
    this.turCD = 0.5;
    this.turShellCD = 0.8;
    this.shrine = sp.shrineMax;
    this.kills = 0;
    this.goldAcc = 0;
    this.goldPaid = 0;
    this.hudAcc = 1;
    this.underlayDirty = true;

    const vanDepth = sp.ti === 0 ? 115 : 90;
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
    const clampedHp = Math.max(1, Math.min(3, Math.round(hp)));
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
      dead: false,
    };
  }

  private addPop(x: number, y: number, txt: string, col: string): void {
    if (this.pops.length < 28) {
      this.pops.push({ x, y: Math.max(126, y), txt, col, t: 0.65 });
    }
  }

  private spawnBlue(x: number, y: number, lane: Lane, t1: boolean, nk: boolean): void {
    this.blue.push({
      x,
      y,
      prevY: y,
      originLane: lane,
      tier1Used: t1,
      neckUsed: nk,
      st: 0,
      spread: Math.random() * 2 - 1,
      dead: false,
    });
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

  private consumeShrineSoldier(b: BlueUnit, sp: StageSpec): void {
    b.dead = true;
    this.underlayDirty = true;
    this.rings.push({ x: 316, y: 426, r: 4, max: 18, col: '#93c5fd' });
    if (--this.shrine <= 0) {
      this.shrine = sp.shrineMax;
      // Spawn aligned toward the open soldier route (LEFT if center rope is still up, else CENTER)
      const hx = this.cRope > 0 ? 116 : 210;
      this.heroes.push({ x: hx, y: CAN_Y - 16, hp: 65, max: 65, awk: false, cd: 0.25, sw: 0, dead: false });
      this.addPop(hx, CAN_Y - 36, '⚡ 왕실 성기사 출격!', '#fde047');
      if (this.mode === 'PLAYING') {
        sfx.heroSpawn();
        this.addShake(3.8);
      }
    }
  }

  private isLaneBlockedForRed(ti: number, x: number): boolean {
    if (this.lRope > 0 && x < DIV_L + 3) return true;
    if (this.cRope > 0 && x >= DIV_L - 3 && x <= DIV_R + 3) return true;
    if ((ti === 1 || ti === 2) && x > DIV_R - 4) return true;
    return false;
  }

  private enforceRedRopeBlock(ti: number, r: RedUnit): void {
    if ((ti === 1 || ti === 2) && r.y >= 390 && r.x > DIV_R - RED_WALL_PAD) {
      r.x = DIV_R - RED_WALL_PAD;
    }
    if (r.y > 474 && this.isLaneBlockedForRed(ti, r.x)) {
      r.y = 474;
    }
  }

  private multBlue(b: BlueUnit, m: number, lbl: string, col: string, cloneSt?: number): void {
    if (b.dead) return;
    if (this.spec.ti === 2 && b.originLane === 'RIGHT') return;
    const add = m - 1;
    this.addPop(b.x, b.y - 8, lbl, col);
    if (this.mode === 'PLAYING') sfx.gate();
    for (let i = 0; i < add; i++) {
      const ox = ((i % 5) - 2) * 5.4 + (Math.random() - 0.5) * 2;
      const oy = Math.floor(i / 5) * 4.5;
      const sp = (i % 9) / 4 - 1 + (Math.random() - 0.5) * 0.2;
      let cx = b.x + ox;
      if (this.spec.ti === 2 && b.originLane === 'CENTER' && b.y >= 392) {
        cx = Math.max(DIV_L + 5, Math.min(DIV_R - 5, cx));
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
    this.rN = new Int32Array(cap);
    this.bN = new Int32Array(cap);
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
    const stars = win ? (this.deepestRedY < 475 ? 3 : this.deepestRedY < 555 ? 2 : 1) : 0;
    if (win) {
      sfx.win();
    } else {
      sfx.lose();
      this.shakeAmt = 6;
    }
    this.cb.onFinish({
      win,
      endless: this.spec.endless,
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
      this.stepSim(subDt);
      if (this.mode === 'PLAYING' && !this.paused) {
        this.stepSim(subDt);
      }
    } else {
      this.stepSim(rawDt);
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

  private stepSim(dt: number): void {
    const s = this.cb.getSave();
    const sp = this.spec;
    const ti = sp.ti;
    const demo = this.mode !== 'PLAYING';
    this.timeSec += dt;

    if (demo) {
      const tx =
        ti === 2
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

    // Mini-boss wave trigger (70% of stage duration, or every 25s in Endless mode)
    if (!demo && this.timeSec >= this.nextBossSec) {
      this.spawnBoss(sp);
      this.nextBossSec = sp.endless ? this.nextBossSec + 25 : 999999;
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
        this.red.push(this.createRedUnit(wb0[0] + pad + Math.random() * span, sy, eHp));
      }
    }

    const fRate = 3.0 * (1 + (s.upg.rate - 1) * 0.12);
    this.fireCD -= dt;
    for (let bi = 0; bi < 3; bi++) {
      this.barrels[bi] = Math.max(0, this.barrels[bi] - dt * 5);
    }
    if (this.fireCD <= 0) {
      this.fireCD = 1 / fRate;
      const cnt =
        1 +
        Math.floor((s.upg.multi - 1) * 0.5) +
        ((s.upg.multi - 1) % 2 === 1 && Math.random() < 0.5 ? 1 : 0);
      for (let c = 0; c < cnt; c++) {
        const sx = Math.max(58, Math.min(362, this.canX + (c - (cnt - 1) * 0.5) * 9));
        const ln: Lane = sx < DIV_L ? 'LEFT' : sx > DIV_R ? 'RIGHT' : 'CENTER';
        this.spawnBlue(sx, CAN_Y - 24, ln, false, false);
      }
      this.barrels[(Math.random() * 3) | 0] = 1;
      if (!demo) sfx.fire();
    }

    if (ti === 1 && this.turHP <= 0) {
      if ((this.turCD -= dt) <= 0) {
        this.turCD = 1.7;
        // Spawn turret reinforcements right before the bottleneck (NECK_Y = 368)
        const nbT = wallBounds(ti, NECK_Y + 12);
        const spanT = Math.max(40, nbT[1] - nbT[0] - 28);
        this.addPop((nbT[0] + nbT[1]) * 0.5, NECK_Y + 8, '🔥 다연장 지원 +6', '#fde047');
        if (this.tracers.length < 18) {
          this.tracers.push({ x1: 318, y1: 416, x2: (nbT[0] + nbT[1]) * 0.5, y2: NECK_Y + 12, t: 0.2, maxT: 0.2 });
        }
        for (let m = 0; m < 6; m++) {
          const tx = nbT[0] + 14 + ((m % 3) / 2) * spanT + (Math.random() - 0.5) * 6;
          const ty = NECK_Y + 8 + Math.floor(m / 3) * 8;
          this.spawnBlue(tx, ty, 'CENTER', true, false);
        }
      }
      if ((this.turShellCD -= dt) <= 0 && this.red.length > 0) {
        this.turShellCD = 2.7;
        // Fire 2 strategic anti-armor AoE shells at highest-priority threats (lowest Y / high HP)
        const picks: RedUnit[] = [];
        for (let sIdx = 0; sIdx < 2; sIdx++) {
          let best: RedUnit | null = null;
          let bestScore = -1e9;
          for (let j = 0; j < this.red.length; j++) {
            const cand = this.red[j];
            if (cand.dead || cand.y > 430) continue;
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
        const blastR2 = 28 * 28;
        for (let p = 0; p < picks.length; p++) {
          const tx = picks[p].x;
          const ty = picks[p].y;
          if (this.tracers.length < 18) {
            this.tracers.push({ x1: 318, y1: 418, x2: tx, y2: ty, t: 0.24, maxT: 0.24 });
          }
          if (this.rings.length < 36) {
            this.rings.push({ x: tx, y: ty, r: 6, max: 28, col: '#fbbf24' });
          }
          for (let j = 0; j < this.red.length; j++) {
            const rr = this.red[j];
            if (rr.dead) continue;
            const dxb = rr.x - tx;
            const dyb = rr.y - ty;
            if (dxb * dxb + dyb * dyb <= blastR2) {
              rr.hp -= 2;
              if (rr.hp <= 0) {
                rr.dead = true;
                blastKills++;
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
          this.addPop(318, 366, `💥 화포 포격 ${blastKills}처치`, '#fde047');
        }
      }
    }

    this.ensureGridCap(Math.max(this.red.length, this.blue.length));
    this.indexGrid(this.red, this.rH, this.rN);
    this.indexGrid(this.blue, this.bH, this.bN);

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
    for (let i = 0; i < this.red.length; i++) {
      const r0 = this.red[i];
      if (r0.dead) continue;
      if (r0.y > maxRY) maxRY = r0.y;
      if (r0.y > 356) {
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

    const rDmg = 1 + (s.upg.rope - 1) * 0.35;
    const nbP = wallBounds(ti, NECK_Y);
    const pMid = (nbP[0] + nbP[1]) * 0.5;
    const pHalf = (nbP[1] - nbP[0] - 16) * 0.5;

    const blueCount = this.blue.length;
    for (let i = 0; i < blueCount; i++) {
      const b = this.blue[i];
      if (b.dead) continue;
      b.prevY = b.y;
      if (b.originLane === 'LEFT' && this.lRope > 0 && b.y <= 492 && b.prevY >= 480) {
        this.lRope = Math.max(0, this.lRope - rDmg);
        this.underlayDirty = true;
        b.dead = true;
        this.rings.push({ x: b.x, y: 486, r: 3, max: 14, col: '#fde047' });
        if (this.lRope <= 0) {
          this.addPop(104, 468, '좌측 개방!', '#60a5fa');
          if (!demo) {
            sfx.ropeBreak();
            this.addShake(3.5);
          }
        }
        continue;
      }
      if (b.originLane === 'CENTER' && this.cRope > 0 && b.y <= 492 && b.prevY >= 480) {
        this.cRope = Math.max(0, this.cRope - rDmg);
        this.underlayDirty = true;
        b.dead = true;
        this.rings.push({ x: b.x, y: 486, r: 3, max: 15, col: '#fde047' });
        if (this.cRope <= 0) {
          this.addPop(210, 468, '⚡ 중앙 돌파!', '#c084fc');
          if (!demo) {
            sfx.ropeBreak();
            this.addShake(4.2);
          }
        }
        continue;
      }
      if (ti === 1 && ((b.originLane === 'RIGHT' && b.y <= 456) || (b.y <= 456 && b.y >= 390 && b.x >= DIV_R))) {
        b.dead = true;
        this.rings.push({ x: 318, y: 434, r: 4, max: 16, col: '#fde047' });
        if (this.turHP > 0) {
          this.turHP = Math.max(0, this.turHP - rDmg);
          this.underlayDirty = true;
          if (this.turHP <= 0) {
            this.addPop(318, 404, '⚡ 황금 화포 점령!', '#fde047');
            if (!demo) {
              sfx.ropeBreak();
              this.addShake(4.8);
            }
          }
        } else {
          // Overcharge captured turret slightly when shooting the sealed turret bay
          this.turCD = Math.max(0, this.turCD - 0.06);
          this.turShellCD = Math.max(0, this.turShellCD - 0.08);
        }
        continue;
      }
      if (ti === 2 && ((b.originLane === 'RIGHT' && b.y <= 452) || (b.y <= 452 && b.y >= 390 && b.x >= DIV_R))) {
        this.consumeShrineSoldier(b, sp);
        continue;
      }

      const bSpd = b.y > 520 ? 162.8 : 58.0;
      let vx = 0;
      let vy = -bSpd;
      if (b.y > DIV_TOP) {
        if (b.originLane === 'LEFT') b.x = Math.max(58, Math.min(DIV_L - 5, b.x));
        else if (b.originLane === 'CENTER') b.x = Math.max(DIV_L + 5, Math.min(DIV_R - 5, b.x));
        else b.x = Math.max(DIV_R + 5, Math.min(362, b.x));
      } else if (b.y > NECK_Y) {
        vx = (pMid + b.spread * pHalf - b.x) * 4.2;
        if (lkCnt > 0 && Math.abs(lkY - b.y) < 48) {
          const pd = Math.hypot(lkX - b.x, lkY - b.y) || 1;
          vx = ((lkX - b.x) / pd) * bSpd * 0.85;
        }
      } else if (this.red.length) {
        const bcx = (b.x / CELL) | 0;
        const bcy = (b.y / CELL) | 0;
        let vIdx = -1;
        let bestY = -1e9;
        for (let dy = -10; dy <= 10; dy++) {
          const ny = bcy + dy;
          if (ny < 0 || ny >= GH) continue;
          for (let dx = -10; dx <= 10; dx++) {
            const nx = bcx + dx;
            if (nx < 0 || nx >= GW) continue;
            for (let rj = this.rH[ny * GW + nx]; rj !== -1; rj = this.rN[rj]) {
              const cr = this.red[rj];
              if (cr.dead) continue;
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
        } else if (lkCnt > 0 && b.y > 235) {
          const ld = Math.hypot(lkX - b.x, lkY - b.y) || 1;
          vx = ((lkX - b.x) / ld) * 58.0;
          vy = ((lkY - b.y) / ld) * 58.0;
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

      if (ti === 1 && b.originLane === 'RIGHT') {
        b.x = Math.max(DIV_R + 5, Math.min(362, b.x));
        if (b.y <= 456) {
          b.dead = true;
          this.rings.push({ x: 318, y: 434, r: 4, max: 16, col: '#fde047' });
          if (this.turHP > 0) {
            this.turHP = Math.max(0, this.turHP - rDmg);
            this.underlayDirty = true;
            if (this.turHP <= 0) {
              this.addPop(318, 404, '⚡ 황금 화포 점령!', '#fde047');
              if (!demo) {
                sfx.ropeBreak();
                this.addShake(4.8);
              }
            }
          } else {
            this.turCD = Math.max(0, this.turCD - 0.06);
            this.turShellCD = Math.max(0, this.turShellCD - 0.08);
          }
        }
        continue;
      }
      if (ti === 2 && b.originLane === 'RIGHT') {
        b.x = Math.max(DIV_R + 5, Math.min(362, b.x));
        if (b.y <= 452) {
          this.consumeShrineSoldier(b, sp);
        }
        continue;
      }

      if (ti === 2 && b.originLane === 'LEFT') {
        const stp = [482, 448, 414];
        for (let si = 0; si < 3; si++) {
          if (!(b.st & (1 << si)) && b.prevY >= stp[si] && b.y < stp[si]) {
            b.st |= 1 << si;
            this.multBlue(b, 2, '+1', '#60a5fa', 7);
          }
        }
      } else if (!b.tier1Used) {
        if (b.originLane === 'LEFT' && this.lRope <= 0 && b.prevY >= 442 && b.y < 442) {
          b.tier1Used = true;
          const lm = ti === 1 ? 2 : 4;
          this.multBlue(b, lm, 'x' + lm, ti === 1 ? '#38bdf8' : '#60a5fa');
        } else if (b.originLane === 'CENTER' && this.cRope <= 0 && b.prevY >= 422 && b.y < 422) {
          b.tier1Used = true;
          this.multBlue(b, 6, 'x6', '#c084fc');
        } else if (b.originLane === 'RIGHT' && ti === 0 && b.prevY >= 442 && b.y < 442) {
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
      if ((ti === 1 || ti === 2) && b.originLane === 'CENTER' && b.y >= 392) {
        b.x = Math.max(DIV_L + 5, Math.min(DIV_R - 5, b.x));
      }
      b.y = Math.max(122, b.y);
    }

    const slow = !demo && this.timeSec < 3.0 ? 0.8 : 1.0;
    const hidLane = this.canX < DIV_L ? 0 : this.canX > DIV_R ? (ti === 0 ? 2 : 1) : 1;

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
      } else {
        const li = bu.x < DIV_L ? 0 : bu.x > DIV_R ? 2 : 1;
        blueLaneCnt[li]++;
      }
    }
    if (blueUpperCnt > 0) {
      blueUpperX /= blueUpperCnt;
      blueUpperY /= blueUpperCnt;
    }

    const cs = ti === 0 ? [104, 210, 316] : [104, 210, 210];
    const sps = [34, 44, 36];
    const openLanes: number[] = [];
    if (this.lRope <= 0) openLanes.push(0);
    if (this.cRope <= 0) openLanes.push(1);
    if (ti === 0) openLanes.push(2);
    if (openLanes.length === 0) openLanes.push(ti === 0 ? 2 : 0);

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

    for (let i = 0; i < this.red.length; i++) {
      const r = this.red[i];
      if (r.dead) continue;
      r.prevY = r.y;
      const rcx = (r.x / CELL) | 0;
      const rcy = (r.y / CELL) | 0;
      let nB = -1;
      let nBD2 = 138 * 138;
      for (let dy = -8; dy <= 10; dy++) {
        const ny = rcy + dy;
        if (ny < 0 || ny >= GH) continue;
        for (let dx = -11; dx <= 11; dx++) {
          const nx = rcx + dx;
          if (nx < 0 || nx >= GW) continue;
          for (let bj = this.bH[ny * GW + nx]; bj !== -1; bj = this.bN[bj]) {
            const cb = this.blue[bj];
            if (cb.dead) continue;
            // Don't chase blue units across an intact blocking rope
            if (r.y < 480 && cb.y > 480 && this.isLaneBlockedForRed(ti, cb.x)) continue;
            const qx = cb.x - r.x;
            const qy = cb.y - r.y;
            const qd2 = qx * qx + qy * qy;
            if (qy >= -72 && qy <= 116 && qd2 < nBD2) {
              nBD2 = qd2;
              nB = bj;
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

      const inBlockedPocket = r.y > DIV_TOP - 6 && r.y <= 478 && this.isLaneBlockedForRed(ti, r.x);

      if (inBlockedPocket) {
        // Blocked by an intact rope/turret: back out above DIV_TOP and detour to an open lane
        spd = 29.0 * slow;
        const aimX = cs[weakLane];
        const aimY = DIV_TOP - 16;
        const ad = Math.hypot(aimX - r.x, aimY - r.y) || 1;
        wantVx = ((aimX - r.x) / ad) * spd;
        wantVy = ((aimY - r.y) / ad) * spd;
      } else if (nH !== -1 && (nB === -1 || nHD2 < nBD2) && (r.y < BREACH_Y - 75 || nHD2 < 48 * 48)) {
        const th = this.heroes[nH];
        const dx = th.x - r.x;
        const dy = th.y - r.y;
        const dist = Math.sqrt(nHD2) || 1;
        spd = (dist < 42 ? 33.5 : 31.0) * upperRush * slow;
        wantVx = (dx / dist) * spd;
        wantVy = (dy / dist) * spd;
      } else if (nB !== -1 && (r.y < BREACH_Y - 75 || nBD2 < 44 * 44)) {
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
        if (r.y < 340) {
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
      const bossSpdScale = r.isBoss ? 0.68 : 1.0;
      r.x += r.vx * bossSpdScale * dt;
      r.y += r.vy * bossSpdScale * dt;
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
    }

    for (let h = 0; h < this.heroes.length; h++) {
      const hr = this.heroes[h];
      if (hr.dead) continue;
      if (!hr.awk && hr.y <= NECK_Y) {
        hr.awk = true;
        hr.hp = 105;
        hr.max = 105;
        this.addPop(hr.x, hr.y - 18, '⚡ 대교 각성 HP 105!', '#fde047');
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
      const hitCenterRope = this.cRope > 0 && hr.x >= DIV_L - 8 && hr.x <= DIV_R + 8 && hr.y <= 502 && hr.y >= 468;
      const hitLeftRope = this.lRope > 0 && hr.x < DIV_L + 8 && hr.y <= 502 && hr.y >= 468;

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
      if (this.cRope > 0 && hr.x >= DIV_L - 6 && hr.x <= DIV_R + 6 && hr.y < 498 && hr.y >= 460) {
        hr.y = 498;
      }
      if (this.lRope > 0 && hr.x < DIV_L + 6 && hr.y < 498 && hr.y >= 460) {
        hr.y = 498;
      }

      const wbH = wallBounds(ti, hr.y);
      let minHX = wbH[0] + HERO_BODY_RAD + 1;
      let maxHX = ti === 2 && hr.y >= 392 ? DIV_R - HERO_BODY_RAD + 2 : wbH[1] - HERO_BODY_RAD - 1;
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
        const mk = hr.awk ? 24 : 16;
        for (let j = 0; j < this.red.length && hits < mk; j++) {
          const r2 = this.red[j];
          const dxH = r2.x - hr.x;
          const dyH = r2.y - hr.y;
          const d2H = dxH * dxH + dyH * dyH;
          if (!r2.dead && dyH < 24 && d2H < HERO_CLEAVE_DIST * HERO_CLEAVE_DIST) {
            r2.hp -= 2;
            hits++;
            if (r2.hp <= 0) {
              r2.dead = true;
              kl++;
              if (r2.isBoss) {
                this.goldAcc += 15;
                this.addPop(r2.x, r2.y - 16, '👑 거인 처치 +15🪙!', '#fde047');
                if (!demo) {
                  sfx.bossKill();
                  this.addShake(5.0);
                }
              }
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

    this.ensureGridCap(this.red.length);
    this.indexGrid(this.red, this.hA, this.nA);
    for (let i = 0; i < this.blue.length; i++) {
      const bu = this.blue[i];
      if (bu.dead) continue;
      const cx = (bu.x / CELL) | 0;
      const cy = (bu.y / CELL) | 0;
      let hit = -1;
      let killed = false;
      const bD2 = COMBAT_HIT_DIST * COMBAT_HIT_DIST;
      for (let dy = -2; dy <= 2; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= GH) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= GW) continue;
          for (let j = this.hA[ny * GW + nx]; j !== -1; j = this.nA[j]) {
            const rr = this.red[j];
            if (rr.dead) continue;
            const d2 = (bu.x - rr.x) * (bu.x - rr.x) + (bu.y - rr.y) * (bu.y - rr.y);
            const hitSq = rr.isBoss ? (COMBAT_HIT_DIST + 7) * (COMBAT_HIT_DIST + 7) : bD2;
            if (d2 <= hitSq) {
              bu.dead = true;
              rr.hp--;
              hit = j;
              if (rr.hp <= 0) {
                rr.dead = true;
                killed = true;
              }
              break;
            }
          }
          if (hit !== -1) break;
        }
        if (hit !== -1) break;
      }
      if (hit !== -1) {
        const hitUnit = this.red[hit];
        if (killed) {
          this.kills++;
          this.goldAcc += sp.goldPerKill;
          if (hitUnit.isBoss) {
            this.goldAcc += 15;
            this.addPop(hitUnit.x, hitUnit.y - 16, '👑 거인 처치 +15🪙!', '#fde047');
            if (!demo) {
              sfx.bossKill();
              this.addShake(5.0);
            }
          } else if (!demo) {
            sfx.hit();
          }
        }
        if (this.rings.length < 36) {
          this.rings.push({
            x: (bu.x + hitUnit.x) * 0.5,
            y: (bu.y + hitUnit.y) * 0.5,
            r: 3,
            max: hitUnit.isBoss && killed ? 36 : killed ? 13 : 9,
            col: hitUnit.isBoss ? '#fbbf24' : killed ? '#fff' : '#fde047',
          });
        }
      }
    }

    for (let i = this.blue.length - 1; i >= 0; i--) if (this.blue[i].dead) swapPop(this.blue, i);
    for (let i = this.red.length - 1; i >= 0; i--) if (this.red[i].dead) swapPop(this.red, i);
    for (let i = this.heroes.length - 1; i >= 0; i--) if (this.heroes[i].dead) swapPop(this.heroes, i);

    this.separate(this.blue, BLUE_SEP_DIST, false, 1.4);
    this.separate(this.red, RED_SEP_DIST, false, 1.15);
    for (let i = 0; i < this.blue.length; i++) {
      const u = this.blue[i];
      const w1 = wallBounds(ti, u.y);
      u.x = Math.max(w1[0] + 5, Math.min(w1[1] - 5, u.x));
      if ((ti === 1 || ti === 2) && u.y >= 392) {
        if (u.originLane === 'CENTER') u.x = Math.max(DIV_L + 5, Math.min(DIV_R - 5, u.x));
        else if (u.originLane === 'RIGHT') u.x = Math.max(DIV_R + 5, Math.min(362, u.x));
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
      const totB = this.blue.length;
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
        });
      }
      if (!sp.endless && this.timeSec >= sp.duration && totR === 0) {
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
    ctx.fillStyle = '#334155';
    ctx.fillRect(x1 - 3, y - 8, 6, 20);
    ctx.fillRect(x2 - 3, y - 8, 6, 20);
    const g = ctx.createLinearGradient(0, y - 11, 0, y + 9);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    rRect(ctx, x1 + 2, y - 11, x2 - x1 - 4, 20, 5);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = '900 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.strokeText(txt, (x1 + x2) * 0.5, y + 4);
    ctx.fillStyle = '#fff';
    ctx.fillText(txt, (x1 + x2) * 0.5, y + 4);
  }

  private drawRope(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, hp: number): void {
    if (hp <= 0) return;
    ctx.strokeStyle = '#291709';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, y - 9, x2, y);
    ctx.stroke();
    ctx.strokeStyle = '#b47b44';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.font = '900 15px ' + FONT;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#1e1108';
    ctx.lineWidth = 4;
    ctx.strokeText(String(Math.ceil(hp)), (x1 + x2) * 0.5, y - 11);
    ctx.fillStyle = '#fde047';
    ctx.fillText(String(Math.ceil(hp)), (x1 + x2) * 0.5, y - 11);
  }

  private renderFrame(): void {
    const sp = this.spec;
    const ti = sp.ti;

    // 1. 기물·밧줄 레이어 (변경될 때만 GPU 업로드)
    if (this.underlayDirty) {
      this.underlayDirty = false;
      const uCtx = this.underlayTex.getContext();
      uCtx.clearRect(0, 0, W, H);
      if (ti === 1) {
        const cap = this.turHP <= 0;
        const rt = 1 - this.turHP / Math.max(1, this.turMax);
        uCtx.fillStyle = cap ? '#1e3a8a' : '#92400e';
        rRect(uCtx, 286, 412, 64, 44, 10);
        uCtx.fill();
        uCtx.fillStyle = cap ? '#60a5fa' : '#fbbf24';
        rRect(uCtx, 290, 408, 56, 40, 9);
        uCtx.fill();
        for (let p = 0; p < 19; p++) {
          uCtx.beginPath();
          uCtx.arc(318 + BARREL_19[p][0], 428 + BARREL_19[p][1], 2.6, 0, 6.283);
          uCtx.fillStyle = cap || p / 19 < rt ? '#2563eb' : '#451a03';
          uCtx.fill();
        }
        uCtx.font = '900 12px ' + FONT;
        uCtx.textAlign = 'center';
        uCtx.strokeStyle = '#1e1108';
        uCtx.lineWidth = 3.5;
        const tt = cap ? '지원 가동!' : String(Math.ceil(this.turHP));
        uCtx.strokeText(tt, 318, 462);
        uCtx.fillStyle = '#fff';
        uCtx.fillText(tt, 318, 462);
      } else if (ti === 2) {
        uCtx.fillStyle = '#cbd5e1';
        rRect(uCtx, 286, 410, 60, 44, 6);
        uCtx.fill();
        uCtx.strokeStyle = '#334155';
        uCtx.lineWidth = 2;
        uCtx.stroke();
        uCtx.fillStyle = '#f8fafc';
        uCtx.beginPath();
        uCtx.arc(316, 420, 9, 0, 6.283);
        uCtx.fill();
        uCtx.fillRect(306, 429, 20, 12);
        uCtx.fillStyle = '#1e293b';
        rRect(uCtx, 292, 448, 48, 18, 5);
        uCtx.fill();
        uCtx.fillStyle = '#fde047';
        uCtx.font = '900 12px ' + FONT;
        uCtx.textAlign = 'center';
        uCtx.fillText('⚡ ' + this.shrine, 316, 461);
      }
      if (ti !== 2) this.drawRope(uCtx, 56, DIV_L - 3, 486, this.lRope);
      this.drawRope(uCtx, DIV_L + 3, DIV_R - 3, 486, this.cRope);
      this.underlayTex.refresh();
    }

    // 2. Phaser 4 WebGL 병사 스프라이트 풀 동적 동기화 (필드 캡 없음)
    const rLen = this.red.length;
    while (this.redPool.length < rLen) {
      this.redPool.push(this.add.image(-50, -50, 'unit-red').setDepth(9).setVisible(false));
    }
    for (let i = 0; i < this.redPool.length; i++) {
      const spr = this.redPool[i];
      if (i < rLen) {
        const ru = this.red[i];
        if (ru.isBoss) {
          if (spr.visible) spr.setVisible(false);
        } else {
          const texKey = ru.hp >= 3 ? 'unit-red-3' : ru.hp === 2 ? 'unit-red-2' : 'unit-red';
          const scl = ru.hp >= 3 ? 1.24 : ru.hp === 2 ? 1.12 : 1.0;
          if (spr.texture?.key !== texKey) spr.setTexture(texKey);
          spr.setScale(scl).setPosition(ru.x, ru.y).setVisible(true);
        }
      } else if (spr.visible) {
        spr.setVisible(false);
      }
    }
    const bLen = this.blue.length;
    while (this.bluePool.length < bLen) {
      this.bluePool.push(this.add.image(-50, -50, 'unit-blue').setDepth(10).setVisible(false));
    }
    for (let i = 0; i < this.bluePool.length; i++) {
      const spr = this.bluePool[i];
      if (i < bLen) {
        spr.setPosition(this.blue[i].x, this.blue[i].y).setVisible(true);
      } else if (spr.visible) {
        spr.setVisible(false);
      }
    }

    // 3. 공성 거인 보스, 성기사 영웅, 오버헤드 게이트, 충격파, 2.5D 대포 레이어
    const ctx = this.overlayTex.getContext();
    ctx.clearRect(0, 0, W, H);

    for (let i = 0; i < this.red.length; i++) {
      const bs = this.red[i];
      if (!bs.isBoss || bs.dead) continue;
      ctx.save();
      ctx.translate(bs.x, bs.y);
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.arc(0, 5, 16, 0, 6.283);
      ctx.fill();
      ctx.strokeStyle = 'rgba(239,68,68,0.65)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 18 + Math.sin(this.timeSec * 8) * 1.5, 0, 6.283);
      ctx.stroke();
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, -1, 11.5, 0, 6.283);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Horns
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-10, -7);
      ctx.lineTo(-16, -15);
      ctx.lineTo(-5, -11);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(10, -7);
      ctx.lineTo(16, -15);
      ctx.lineTo(5, -11);
      ctx.closePath();
      ctx.fill();
      // Glowing eyes
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-5, -4, 3.5, 3);
      ctx.fillRect(1.5, -4, 3.5, 3);
      ctx.restore();
      const by = Math.max(120, bs.y - 24);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bs.x - 19, by, 38, 6);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bs.x - 18, by + 1, 36 * Math.max(0, Math.min(1, bs.hp / Math.max(1, bs.maxHp))), 4);
    }

    for (let h = 0; h < this.heroes.length; h++) {
      const hr = this.heroes[h];
      ctx.save();
      ctx.translate(hr.x, hr.y);
      ctx.save();
      ctx.rotate(this.timeSec * 2.2);
      ctx.strokeStyle = hr.awk ? '#fde047' : '#60a5fa';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 2, 19, 0, 6.283);
      ctx.stroke();
      ctx.restore();
      if (hr.sw > 0) {
        ctx.strokeStyle = `rgba(254,240,138,${hr.sw})`;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(0, -4, 38, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      }
      ctx.save();
      ctx.rotate(-0.9 + (1 - hr.sw) * 1.5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-2.5, -33, 5, 25);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-6, -10, 12, 3.5);
      ctx.restore();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(11, 0);
      ctx.lineTo(14 + Math.sin(this.timeSec * 9) * 2.2, 17);
      ctx.lineTo(-14, 17);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, -1, 11, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-15, -5, 7, 8);
      ctx.fillRect(8, -5, 7, 8);
      ctx.fillStyle = '#2563eb';
      rRect(ctx, -15, -3, 9, 12, 3);
      ctx.fill();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -5, 7.5, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-5, -13, 10, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -17, 3.8, 0, 6.283);
      ctx.fill();
      ctx.restore();
      const hy = Math.max(122, hr.y - 26);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(hr.x - 18, hy, 36, 5);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(hr.x - 17, hy + 1, 34 * Math.max(0, Math.min(1, hr.hp / Math.max(1, hr.max))), 3);
    }

    const nbG = wallBounds(ti, NECK_Y);
    this.drawGate(ctx, nbG[0], nbG[1], NECK_Y, 'x' + sp.neck, '#a855f7', '#6b21a8');
    if (ti === 2) {
      this.drawGate(ctx, 58, DIV_L - 4, 482, '+1', '#3b82f6', '#1d4ed8');
      this.drawGate(ctx, 58, DIV_L - 4, 448, '+1', '#3b82f6', '#1d4ed8');
      this.drawGate(ctx, 58, DIV_L - 4, 414, '+1', '#3b82f6', '#1d4ed8');
      this.drawGate(ctx, DIV_L + 4, DIV_R - 4, 422, 'x6', '#a855f7', '#6b21a8');
    } else if (ti === 1) {
      this.drawGate(ctx, 58, DIV_L - 4, 442, 'x2', '#38bdf8', '#0284c7');
      this.drawGate(ctx, DIV_L + 4, DIV_R - 4, 422, 'x6', '#a855f7', '#6b21a8');
    } else {
      this.drawGate(ctx, 58, DIV_L - 4, 442, 'x4', '#3b82f6', '#1d4ed8');
      this.drawGate(ctx, DIV_L + 4, DIV_R - 4, 422, 'x6', '#a855f7', '#6b21a8');
      this.drawGate(ctx, DIV_R + 4, 366, 442, 'x2', '#38bdf8', '#0284c7');
    }

    for (let i = 0; i < this.tracers.length; i++) {
      const tr = this.tracers[i];
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.max(0, tr.t / Math.max(0.01, tr.maxT));
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();
    }
    for (let i = 0; i < this.rings.length; i++) {
      const rg = this.rings[i];
      ctx.strokeStyle = rg.col;
      ctx.lineWidth = 2;
      ctx.globalAlpha = Math.max(0, 1 - rg.r / rg.max);
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, 6.283);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.font = '800 12px ' + FONT;
    ctx.textAlign = 'center';
    for (let i = 0; i < this.pops.length; i++) {
      const pp = this.pops[i];
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.strokeText(pp.txt, pp.x, pp.y);
      ctx.fillStyle = pp.col;
      ctx.fillText(pp.txt, pp.x, pp.y);
    }

    ctx.save();
    ctx.translate(this.canX, CAN_Y);
    ctx.strokeStyle = 'rgba(147,197,253,0.28)';
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(0, -155);
    ctx.stroke();
    ctx.setLineDash([]);
    const wy = [-10, 9];
    const wx = [-20, 15];
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = '#291709';
        rRect(ctx, wx[i], wy[j], 5, 11, 2);
        ctx.fill();
        ctx.fillStyle = '#b47b44';
        ctx.fillRect(wx[i] + 1, wy[j] + ((Math.abs(this.wheelRot * 8) | 0) % 7), 3, 3);
      }
    }
    for (let bIdx = 0; bIdx < 3; bIdx++) {
      const bx2 = (bIdx - 1) * 9;
      const rec = this.barrels[bIdx] * 5;
      ctx.fillStyle = '#475569';
      rRect(ctx, bx2 - 3.5, -28 + rec, 7, 18, 2);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(bx2 - 4, -28 + rec, 8, 3);
      if (this.barrels[bIdx] > 0.6) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(bx2, -37 + rec);
        ctx.lineTo(bx2 + 4, -31 + rec);
        ctx.lineTo(bx2, -27 + rec);
        ctx.lineTo(bx2 - 4, -31 + rec);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = '#1e3a8a';
    rRect(ctx, -16, -13, 32, 28, 7);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#2563eb';
    rRect(ctx, -12, -9, 24, 20, 5);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-13, -10, 2.5, 2.5);
    ctx.fillRect(10.5, -10, 2.5, 2.5);
    ctx.fillRect(-13, 9, 2.5, 2.5);
    ctx.fillRect(10.5, 9, 2.5, 2.5);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, 1, 6, 0, 6.283);
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    this.overlayTex.refresh();
  }
}
