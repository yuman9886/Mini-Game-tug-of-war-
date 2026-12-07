import type * as Phaser from 'phaser';

export interface SpriteAssetSpec {
  key: string;
  path: string;
  displayH: number;
}

export const SPRITE_MANIFEST: SpriteAssetSpec[] = [
  // Blue soldiers (3)
  { key: 'unit-blue', path: 'assets/units/blue-royal.png', displayH: 30 },
  { key: 'unit-blue-frost', path: 'assets/units/blue-frost.png', displayH: 30 },
  { key: 'unit-blue-siege', path: 'assets/units/blue-siege.png', displayH: 32 },
  // Red soldiers (4 — exact existing keys)
  { key: 'unit-red', path: 'assets/units/red-1.png', displayH: 30 },
  { key: 'unit-red-2', path: 'assets/units/red-2.png', displayH: 31 },
  { key: 'unit-red-3', path: 'assets/units/red-3.png', displayH: 32 },
  { key: 'unit-red-4', path: 'assets/units/red-4.png', displayH: 34 },
  // Large actors (5)
  { key: 'actor-paladin', path: 'assets/units/paladin.png', displayH: 52 },
  { key: 'actor-archmage', path: 'assets/units/hero-archmage.png', displayH: 58 },
  { key: 'actor-bannerman', path: 'assets/units/hero-bannerman.png', displayH: 68 },
  { key: 'actor-lancer', path: 'assets/units/hero-lancer.png', displayH: 58 },
  { key: 'actor-ram', path: 'assets/units/ram.png', displayH: 54 },
  { key: 'actor-elite', path: 'assets/units/elite.png', displayH: 46 },
  { key: 'actor-giant', path: 'assets/units/boss-giant.png', displayH: 64 },
  { key: 'actor-overlord', path: 'assets/units/boss-overlord.png', displayH: 76 },
  { key: 'actor-behemoth-walk', path: 'assets/units/boss-behemoth-walk.png', displayH: 153 },
  { key: 'actor-behemoth-windup-1', path: 'assets/units/boss-behemoth-windup-1.png', displayH: 159 },
  { key: 'actor-behemoth-windup-2', path: 'assets/units/boss-behemoth-windup-2.png', displayH: 168 },
  { key: 'actor-behemoth-slam', path: 'assets/units/boss-behemoth-slam.png', displayH: 228 },
  { key: 'actor-summoner-walk', path: 'assets/units/boss-summoner-walk.png', displayH: 82 },
  { key: 'actor-summoner-cast', path: 'assets/units/boss-summoner-cast.png', displayH: 84 },
  { key: 'actor-goblin', path: 'assets/units/goblin-gold.png', displayH: 48 },
  // Cannons (3)
  { key: 'cannon-royal', path: 'assets/props/cannon-royal.png', displayH: 94 },
  { key: 'cannon-frost', path: 'assets/props/cannon-frost.png', displayH: 94 },
  { key: 'cannon-siege', path: 'assets/props/cannon-siege.png', displayH: 94 },
  // Map props, gates & banners (12)
  { key: 'prop-turret', path: 'assets/props/prop-turret.png', displayH: 64 },
  { key: 'prop-shrine', path: 'assets/props/prop-shrine.png', displayH: 68 },
  { key: 'prop-bomb-single', path: 'assets/props/prop-bomb-single.png', displayH: 60 },
  { key: 'prop-bomb-triple', path: 'assets/props/prop-bomb-triple.png', displayH: 60 },
  { key: 'prop-catapult', path: 'assets/props/prop-catapult.png', displayH: 64 },
  { key: 'prop-ram-workshop', path: 'assets/props/prop-ram-workshop.png', displayH: 64 },
  { key: 'prop-rope', path: 'assets/props/prop-rope.png', displayH: 32 },
  { key: 'prop-castle', path: 'assets/props/prop-castle.png', displayH: 112 },
  { key: 'prop-throne', path: 'assets/props/prop-throne.png', displayH: 132 },
  { key: 'gate-arch', path: 'assets/props/gate-arch.png', displayH: 60 },
  { key: 'banner-moving', path: 'assets/props/banner-moving.png', displayH: 34 },
  { key: 'banner-lane', path: 'assets/props/banner-lane.png', displayH: 30 },
  { key: 'banner-boost', path: 'assets/props/banner-boost.png', displayH: 34 },
  // Wind zone VFX (2, WebGL ADD blending)
  { key: 'vfx-wind-tail', path: 'assets/props/vfx-wind-tail.png', displayH: 220 },
  { key: 'vfx-wind-head', path: 'assets/props/vfx-wind-head.png', displayH: 220 },
  // Floor tiles (5)
  { key: 'tile-0', path: 'assets/maps/tile-0.png', displayH: 108 },
  { key: 'tile-1', path: 'assets/maps/tile-1.png', displayH: 108 },
  { key: 'tile-2', path: 'assets/maps/tile-2.png', displayH: 108 },
  { key: 'tile-3', path: 'assets/maps/tile-3.png', displayH: 108 },
  { key: 'tile-4', path: 'assets/maps/tile-4.png', displayH: 108 },
  // Stage full backdrops (5)
  { key: 'bg-0', path: 'assets/maps/bg-0.png', displayH: 760 },
  { key: 'bg-1', path: 'assets/maps/bg-1.png', displayH: 760 },
  { key: 'bg-2', path: 'assets/maps/bg-2.png', displayH: 760 },
  { key: 'bg-3', path: 'assets/maps/bg-3.png', displayH: 760 },
  { key: 'bg-4', path: 'assets/maps/bg-4.png', displayH: 760 },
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

export function getCustomImage(scene: Phaser.Scene, key: string): HTMLImageElement | null {
  if (!loadedCustomKeys.has(key) || !scene.textures.exists(key)) return null;
  const img = scene.textures.get(key)?.getSourceImage();
  return img instanceof HTMLImageElement ? img : null;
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
