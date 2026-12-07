/**
 * Procedural pattern textures (plan 16, H.3): a catalog pattern (cells in unit multiples) drawn at its real
 * size with joints and per-unit colour variation. Cached per look; deterministic (seeded) so it never flickers.
 */
import * as THREE from 'three';
import { catalog } from './catalog.ts';
import type { PatternLook } from './scene.ts';

const cache = new Map<string, THREE.CanvasTexture>();
const MAX_PX = 1024;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

/** Texture for a pattern look; `repeatMm` is the size of one texture tile in mm (set texture.repeat = 1 / repeatMm). */
export function patternTexture(p: PatternLook, baseColor: string): { texture: THREE.CanvasTexture; repeatMm: { w: number; h: number } } | undefined {
  const def = catalog.patterns[p.patternId];
  if (!def) return undefined;
  const W = def.repeat.w * p.unitW, H = def.repeat.h * p.unitH;
  if (!(W > 0 && H > 0)) return undefined;
  const key = `${p.patternId}|${p.unitW}|${p.unitH}|${p.joint}|${p.jointColor}|${p.variation}|${baseColor}`;
  const hit = cache.get(key);
  if (hit) return { texture: hit, repeatMm: { w: W, h: H } };
  // at least ~1 px per 2 mm, at most MAX_PX per side; repeat several tiles if the tile is tiny
  const scale = Math.min(MAX_PX / Math.max(W, H), 1);
  const cw = Math.max(8, Math.round(W * scale)), ch = Math.max(8, Math.round(H * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const g = canvas.getContext('2d')!;
  g.fillStyle = p.jointColor;
  g.fillRect(0, 0, cw, ch);
  const rand = rng(key.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7));
  // Cells are rotated in UNIT space (1 x 1 = one unit) and only then scaled to millimetres, so a rotated
  // board keeps the material's module (e.g. 500 mm seams on 6 m sheets).
  const toPx = (X: number, Y: number): [number, number] => [X * p.unitW * scale, ch - Y * p.unitH * scale];
  g.lineJoin = 'miter';
  for (const c of def.cells) {
    const k = 1 + (rand() - 0.5) * 2 * p.variation;
    const a = ((c.rot ?? 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
    const corners = [[0, 0], [c.w, 0], [c.w, c.h], [0, c.h]].map(([dx, dy]) => [c.x + dx! * ca - dy! * sa, c.y + dx! * sa + dy! * ca] as const);
    // the cell and its wrapped copies, so running bonds and overhanging cells tile seamlessly
    for (const ox of [-def.repeat.w, 0, def.repeat.w]) for (const oy of [-def.repeat.h, 0, def.repeat.h]) {
      g.beginPath();
      corners.forEach(([X, Y], i) => { const [px, py] = toPx(X + ox, Y + oy); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
      g.closePath();
      g.fillStyle = shade(baseColor, k);
      g.fill();
      if (p.joint > 0) { g.lineWidth = p.joint * scale; g.strokeStyle = p.jointColor; g.stroke(); }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  cache.set(key, texture);
  return { texture, repeatMm: { w: W, h: H } };
}
