import type * as Phaser from 'phaser';

export interface SpriteAssetSpec {
  key: string;
  path: string;
  displayH: number;
}

export const SPRITE_MANIFEST: SpriteAssetSpec[] = [
  // Blue soldiers (3)
  { key: 'unit-blue', path: 'assets/units/blue-royal.png', displayH: 28 },
  { key: 'unit-blue-frost', path: 'assets/units/blue-frost.png', displayH: 28 },
  { key: 'unit-blue-siege', path: 'assets/units/blue-siege.png', displayH: 30 },
  // Red soldiers (4 — exact existing keys)
  { key: 'unit-red', path: 'assets/units/red-1.png', displayH: 28 },
  { key: 'unit-red-2', path: 'assets/units/red-2.png', displayH: 29 },
  { key: 'unit-red-3', path: 'assets/units/red-3.png', displayH: 30 },
  { key: 'unit-red-4', path: 'assets/units/red-4.png', displayH: 32 },
  // Large actors (5)
  { key: 'actor-paladin', path: 'assets/units/paladin.png', displayH: 52 },
  { key: 'actor-ram', path: 'assets/units/ram.png', displayH: 54 },
  { key: 'actor-elite', path: 'assets/units/elite.png', displayH: 46 },
  { key: 'actor-giant', path: 'assets/units/boss-giant.png', displayH: 64 },
  { key: 'actor-overlord', path: 'assets/units/boss-overlord.png', displayH: 76 },
  // Cannons (3)
  { key: 'cannon-royal', path: 'assets/props/cannon-royal.png', displayH: 94 },
  { key: 'cannon-frost', path: 'assets/props/cannon-frost.png', displayH: 94 },
  { key: 'cannon-siege', path: 'assets/props/cannon-siege.png', displayH: 94 },
];

const MANIFEST_MAP: Record<string, SpriteAssetSpec> = Object.fromEntries(
  SPRITE_MANIFEST.map((s) => [s.key, s]),
);

const loadedCustomKeys = new Set<string>();
const baseScaleCache = new Map<string, number>();

export function preloadGameAssets(scene: Phaser.Scene): void {
  const base = import.meta.env.BASE_URL || './';
  const manifestKeys = new Set(SPRITE_MANIFEST.map((s) => s.key));

  scene.load.on('filecomplete', (key: string, type: string) => {
    if (type === 'image' && manifestKeys.has(key)) {
      loadedCustomKeys.add(key);
      baseScaleCache.delete(key);
    }
  });

  scene.load.on('loaderror', (file: { key?: string }) => {
    if (file?.key && manifestKeys.has(file.key)) {
      loadedCustomKeys.delete(file.key);
    }
  });

  for (const spec of SPRITE_MANIFEST) {
    scene.load.image(spec.key, `${base}${spec.path}`);
  }
}

export function hasCustomAsset(key: string): boolean {
  return loadedCustomKeys.has(key);
}

export function getAssetBaseScale(scene: Phaser.Scene, key: string): number {
  if (!loadedCustomKeys.has(key)) return 1;
  const cached = baseScaleCache.get(key);
  if (cached !== undefined) return cached;
  const spec = MANIFEST_MAP[key];
  if (!spec || !scene.textures.exists(key)) return 1;
  const frame = scene.textures.getFrame(key);
  const h = frame?.height ?? 0;
  const scale = h > 0 ? spec.displayH / h : 1;
  baseScaleCache.set(key, scale);
  return scale;
}
