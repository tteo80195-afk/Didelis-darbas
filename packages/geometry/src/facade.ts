/**
 * Facade zoning (plan 9.1): the outer faces of the exterior walls are split into zones (whole facade, sides,
 * storey and height bands, gables, bands around openings, free polygons, volumes), highest priority first.
 * Each zone piece becomes a thin skin mesh with (u, z) texture coordinates in millimetres, so procedural
 * patterns (brick bonds, boards) line up along every wall. Pieces nobody claims keep the wall's own finish.
 */
import polygonClipping, { type MultiPolygon, type Polygon as PcPolygon } from 'polygon-clipping';
import earcut from 'earcut';
import type { Zone, ZoneFinish } from '@hc/schema';
import { add, mul, pointInPolygon, type P2 } from './math.ts';
import type { Mesh } from './mesh.ts';
import type { WallFrame, LayerPiece } from './wall/layout.ts';
import type { TopProfile } from './wall/mesh.ts';

export interface FacadeWallIn {
  wallId: string;
  storeyId: string;
  frame: WallFrame;
  zBase: number;
  top: number | TopProfile;
  /** Layer pieces of the wall (the outermost layer gives the facade extent along the wall). */
  pieces: LayerPiece[];
  openings: { id: string; u0: number; u1: number; z0: number; z1: number }[];
  /** Element-level zones (override the building facade). */
  zones?: Zone[];
}

export interface FacadeContext {
  baseElevation: number;
  /** Ground level at the walls (flat terrain for now): the facade is cut there. */
  terrainZ: number;
  storeys: { id: string; elevation: number; height: number }[];
  volumes: { id: string; footprint: P2[] }[];
  /** Wall plate (eave line) height above a plan point, for gable zones. */
  plateAt: (p: P2) => number | undefined;
}

export interface FacadePiece {
  wallId: string;
  storeyId: string;
  /** Zone id, or null for the part no zone claims (the wall's own outer layer stays visible). */
  zoneId: string | null;
  finish: ZoneFinish | null;
  /** Elevation polygons (u, z) with holes. */
  polygons: MultiPolygon;
  areaM2: number;
  /** Skin 2 mm in front of the wall face (plus the zone relief); uvs are (u, z) in mm. */
  mesh: Mesh & { uvs: number[] };
}

const BIG = 1e7;
const rectMP = (u0: number, z0: number, u1: number, z1: number): MultiPolygon => [[[[u0, z0], [u1, z0], [u1, z1], [u0, z1], [u0, z0]]]];
const EMPTY: MultiPolygon = [];
const SKIN = 2;

/** A wall is exterior when the ground just outside its outer face lies outside every volume footprint. */
export function isExteriorWall(f: WallFrame, volumes: FacadeContext['volumes']): boolean {
  const mid = add(add(f.origin, mul(f.u, f.length / 2)), mul(f.n, f.extFace - 150));
  return !volumes.some((v) => pointInPolygon(mid, v.footprint));
}

/**
 * Facade outline of a wall in elevation coordinates: outer-layer extent, top following the roof, minus openings,
 * cut at the ground. Walls of the lowest storey standing above the ground get the foundation band down to it
 * (the plinth face), so a plinth zone has something to cover.
 */
export function facadeOutline(w: FacadeWallIn, terrainZ = -Infinity, extendToTerrain = false): MultiPolygon {
  const f = w.frame;
  const outer = w.pieces.filter((p) => p.layer === 0);
  const at = (u: number) => add(add(f.origin, mul(f.u, u)), mul(f.n, f.extFace));
  const topAt = (u: number) => Math.max(typeof w.top === 'number' ? w.top : w.top.at(at(u)), w.zBase + 1);
  const polys: PcPolygon[] = outer.map((p) => {
    const [us, ue] = p.u1;
    const ts = typeof w.top === 'number' || !w.top.breaks ? [0, 1] : w.top.breaks(at(us), at(ue));
    const topLine = ts.map((t) => { const u = us + (ue - us) * t; return [u, topAt(u)] as [number, number]; });
    const bottom = extendToTerrain && w.zBase > terrainZ ? terrainZ : w.zBase;
    const ring: [number, number][] = [[us, bottom], [ue, bottom], ...topLine.reverse(), [us, bottom]];
    return [ring];
  });
  if (!polys.length) return EMPTY;
  const [first, ...rest] = polys.map((p) => [p] as MultiPolygon);
  let mp = polygonClipping.union(first!, ...rest);
  for (const o of w.openings) mp = polygonClipping.difference(mp, rectMP(o.u0, o.z0, o.u1, o.z1));
  if (Number.isFinite(terrainZ)) mp = polygonClipping.intersection(mp, rectMP(-BIG, terrainZ, BIG, BIG));
  return mp;
}

function zoneRegion(z: Zone, w: FacadeWallIn, ctx: FacadeContext): MultiPolygon {
  const s = z.shape;
  const f = w.frame;
  switch (s.kind) {
    case 'whole': return rectMP(-BIG, -BIG, BIG, BIG);
    case 'walls': return s.wallIds.includes(w.wallId) ? rectMP(-BIG, -BIG, BIG, BIG) : EMPTY;
    case 'volume': {
      const v = ctx.volumes.find((x) => x.id === s.volumeId);
      const inside = add(add(f.origin, mul(f.u, f.length / 2)), mul(f.n, f.extFace + 50));
      return v && pointInPolygon(inside, v.footprint) ? rectMP(-BIG, -BIG, BIG, BIG) : EMPTY;
    }
    case 'storey-band': {
      const st = ctx.storeys.find((x) => x.id === s.storeyId);
      return st ? rectMP(-BIG, st.elevation, BIG, st.elevation + st.height) : EMPTY;
    }
    case 'height-band': {
      const z0 = ctx.baseElevation + Math.min(s.from, s.to), z1 = ctx.baseElevation + Math.max(s.from, s.to);
      return z1 > z0 ? rectMP(-BIG, z0, BIG, z1) : EMPTY;
    }
    case 'gable': {
      const plate = ctx.plateAt(add(f.origin, mul(f.u, f.length / 2)));
      return plate === undefined ? EMPTY : rectMP(-BIG, plate, BIG, BIG);
    }
    case 'around-openings': {
      const m = s.margin;
      const rings = w.openings.map((o) => rectMP(o.u0 - m, o.z0 - m, o.u1 + m, o.z1 + m));
      const [r0, ...rs] = rings;
      return r0 ? polygonClipping.union(r0, ...rs) : EMPTY;
    }
    case 'polygon': {
      if (s.wallId && s.wallId !== w.wallId) return EMPTY;
      const ring = s.points.map((p) => [p.x, p.y] as [number, number]);
      return [[[...ring, ring[0]!]]];
    }
    case 'element-face':
      return EMPTY; // balconies, chimneys... (later stage)
  }
}

function mpArea(mp: MultiPolygon): number {
  let a = 0;
  for (const poly of mp) poly.forEach((ring, i) => {
    let s = 0;
    for (let k = 0; k + 1 < ring.length; k++) s += ring[k]![0] * ring[k + 1]![1] - ring[k + 1]![0] * ring[k]![1];
    a += (i === 0 ? 1 : -1) * Math.abs(s) / 2;
  });
  return a;
}

function skinMesh(f: WallFrame, mp: MultiPolygon, offset: number): Mesh & { uvs: number[] } {
  const positions: number[] = [], indices: number[] = [], uvs: number[] = [];
  const o = f.extFace - offset; // outward = towards smaller offsets (the exterior is on the right of the axis)
  for (const poly of mp) {
    const flat: number[] = [], holes: number[] = [];
    poly.forEach((ring, i) => {
      if (i > 0) holes.push(flat.length / 2);
      for (let k = 0; k + 1 < ring.length; k++) flat.push(ring[k]![0], ring[k]![1]); // drop the closing point
    });
    const tri = earcut(flat, holes, 2);
    const base = positions.length / 3;
    for (let k = 0; k < flat.length; k += 2) {
      const u = flat[k]!, z = flat[k + 1]!;
      const p = add(add(f.origin, mul(f.u, u)), mul(f.n, o));
      positions.push(p.x, p.y, z);
      uvs.push(u, z);
    }
    // earcut returns counter-clockwise triangles in (u, z); seen from outside (-n) that is clockwise -> flip
    for (let k = 0; k < tri.length; k += 3) indices.push(base + tri[k]!, base + tri[k + 2]!, base + tri[k + 1]!);
  }
  return { positions, indices, uvs };
}

/** Split the facade of every exterior wall into zone pieces. */
export function deriveFacade(walls: readonly FacadeWallIn[], zones: readonly Zone[], ctx: FacadeContext): FacadePiece[] {
  const out: FacadePiece[] = [];
  const lowest = Math.min(...ctx.storeys.map((s) => s.elevation));
  const lowestIds = new Set(ctx.storeys.filter((s) => s.elevation === lowest).map((s) => s.id));
  for (const w of walls) {
    if (!isExteriorWall(w.frame, ctx.volumes)) continue;
    let remaining = facadeOutline(w, ctx.terrainZ, lowestIds.has(w.storeyId));
    if (!remaining.length) continue;
    const all = [...(w.zones ?? []), ...zones].sort((a, b) => b.priority - a.priority);
    for (const z of all) {
      const region = zoneRegion(z, w, ctx);
      if (!region.length || !remaining.length) continue;
      const piece = polygonClipping.intersection(remaining, region);
      if (!piece.length) continue;
      remaining = polygonClipping.difference(remaining, region);
      const area = mpArea(piece);
      if (area < 1) continue;
      out.push({ wallId: w.wallId, storeyId: w.storeyId, zoneId: z.id, finish: z.finish, polygons: piece, areaM2: area / 1e6, mesh: skinMesh(w.frame, piece, SKIN + (z.relief ?? 0)) });
    }
    const rest = mpArea(remaining);
    if (rest >= 1) out.push({ wallId: w.wallId, storeyId: w.storeyId, zoneId: null, finish: null, polygons: remaining, areaM2: rest / 1e6, mesh: { positions: [], indices: [], uvs: [] } });
  }
  return out;
}
