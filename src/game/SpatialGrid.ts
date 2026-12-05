import { CELL, GW, GH, AI_CELL, AI_GW, AI_GH } from './types';

export interface GridUnit {
  x: number;
  y: number;
  dead: boolean;
}

export class SpatialGrid {
  private gridCap = 2048;
  public hA = new Int32Array(GW * GH);
  public nA = new Int32Array(2048);
  public bH = new Int32Array(GW * GH);
  public bN = new Int32Array(2048);
  public aiRH = new Int32Array(AI_GW * AI_GH);
  public aiRN = new Int32Array(2048);
  public aiBH = new Int32Array(AI_GW * AI_GH);
  public aiBN = new Int32Array(2048);

  public ensureCap(len: number): void {
    if (len <= this.gridCap) return;
    let cap = this.gridCap;
    while (cap < len) cap *= 2;
    this.gridCap = cap;
    this.nA = new Int32Array(cap);
    this.bN = new Int32Array(cap);
    this.aiRN = new Int32Array(cap);
    this.aiBN = new Int32Array(cap);
  }

  private indexGrid(arr: GridUnit[], hd: Int32Array, nx: Int32Array): void {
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

  private indexAiGrid(arr: GridUnit[], hd: Int32Array, nx: Int32Array): void {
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

  public indexMain(arr: GridUnit[]): void {
    this.indexGrid(arr, this.hA, this.nA);
  }

  public indexBlue(arr: GridUnit[]): void {
    this.indexGrid(arr, this.bH, this.bN);
  }

  public indexAiRed(arr: GridUnit[]): void {
    this.indexAiGrid(arr, this.aiRH, this.aiRN);
  }

  public indexAiBlue(arr: GridUnit[]): void {
    this.indexAiGrid(arr, this.aiBH, this.aiBN);
  }

  public separate(arr: GridUnit[], minD: number, yLock: boolean, push: number): void {
    this.ensureCap(arr.length);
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
}
