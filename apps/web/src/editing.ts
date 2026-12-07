/**
 * Pure plan-editing operations on a building (no React): they mutate a draft building that the store
 * then validates and commits as one undo step. Kept separate so they can be unit-tested.
 */
import type { Building, Element } from '@hc/schema';

export type Pt = { x: number; y: number };
type WallEl = Element & { geometry: Extract<Element['geometry'], { type: 'wall' }> };

export const GRID = 50;
export const SNAP = 300;

const d2 = (a: Pt, b: Pt) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const same = (a: Pt, b: Pt) => d2(a, b) < 1;
export const roundTo = (v: number, g = GRID) => Math.round(v / g) * g;

export function wallsOf(b: Building, storeyId: string): WallEl[] {
  return b.elements.filter((e): e is WallEl => e.geometry.type === 'wall' && e.geometry.storeyId === storeyId);
}

/** Closest point on segment a-b to p, with its parameter t in [0, 1]. */
export function project(p: Pt, a: Pt, b: Pt): { q: Pt; t: number } {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return { q: { x: a.x + dx * t, y: a.y + dy * t }, t };
}

export interface Snap { p: Pt; kind: 'endpoint' | 'wall' | 'grid' | 'ortho'; wallId?: string }

/**
 * Snap a plan point: wall endpoints first, then wall axes (for T-joins), then orthogonal to `from`,
 * finally the grid. `ignore` excludes walls being edited.
 */
export function snapPoint(b: Building, storeyId: string, p: Pt, opts: { from?: Pt; ignore?: string[]; radius?: number } = {}): Snap {
  const r2 = (opts.radius ?? SNAP) ** 2;
  const walls = wallsOf(b, storeyId).filter((w) => !opts.ignore?.includes(w.id));
  let best: Snap | undefined, bestD = r2;
  for (const w of walls) for (const q of [w.geometry.start, w.geometry.end]) {
    const d = d2(p, q);
    if (d < bestD) { bestD = d; best = { p: { ...q }, kind: 'endpoint', wallId: w.id }; }
  }
  if (best) return best;
  for (const w of walls) {
    const { q } = project(p, w.geometry.start, w.geometry.end);
    const d = d2(p, q);
    if (d < bestD) { bestD = d; best = { p: { x: Math.round(q.x), y: Math.round(q.y) }, kind: 'wall', wallId: w.id }; }
  }
  if (best) return best;
  if (opts.from) {
    const dx = Math.abs(p.x - opts.from.x), dy = Math.abs(p.y - opts.from.y);
    if (dy < SNAP && dx > dy) return { p: { x: roundTo(p.x), y: opts.from.y }, kind: 'ortho' };
    if (dx < SNAP && dy >= dx) return { p: { x: opts.from.x, y: roundTo(p.y) }, kind: 'ortho' };
  }
  return { p: { x: roundTo(p.x), y: roundTo(p.y) }, kind: 'grid' };
}

/** One end of a wall, by id (stable during a drag, unlike positions). */
export interface EndRef { wallId: string; which: 'start' | 'end' }

/** Every wall end at `p`, on all storeys (walls stacked above / below move together). */
export function endsAt(b: Building, p: Pt): EndRef[] {
  const out: EndRef[] = [];
  for (const e of b.elements) {
    if (e.geometry.type !== 'wall') continue;
    if (same(e.geometry.start, p)) out.push({ wallId: e.id, which: 'start' });
    if (same(e.geometry.end, p)) out.push({ wallId: e.id, which: 'end' });
  }
  return out;
}

/**
 * Move the given wall ends by (dx, dy). A wall whose two ends both move is translated and its openings stay
 * on it; if only its start moves, its openings keep their place in the world (offsets are measured from the start).
 */
export function moveEnds(b: Building, ends: readonly EndRef[], dx: number, dy: number): void {
  if (dx === 0 && dy === 0) return;
  const byWall = new Map<string, Set<'start' | 'end'>>();
  for (const e of ends) { const s = byWall.get(e.wallId) ?? new Set(); s.add(e.which); byWall.set(e.wallId, s); }
  for (const [id, which] of byWall) {
    const w = b.elements.find((x) => x.id === id);
    if (!w || w.geometry.type !== 'wall') continue;
    const g = w.geometry;
    const oldLen = Math.hypot(g.end.x - g.start.x, g.end.y - g.start.y);
    if (which.has('start')) g.start = { x: g.start.x + dx, y: g.start.y + dy };
    if (which.has('end')) g.end = { x: g.end.x + dx, y: g.end.y + dy };
    if (which.has('start') && !which.has('end')) {
      const newLen = Math.hypot(g.end.x - g.start.x, g.end.y - g.start.y);
      for (const o of b.elements) if (o.host === id && o.geometry.type === 'opening') o.geometry.offset = Math.round(o.geometry.offset + (newLen - oldLen));
    }
  }
}

/** Move the roof footprint corner next to a building corner, and slab outline vertices at a point. */
function moveOutlines(b: Building, from: Pt, dx: number, dy: number, corner: boolean): void {
  if (corner) for (const v of b.volumes) {
    let bi = -1, bd = 1200 ** 2;
    v.footprint.forEach((c, i) => { const d = d2(c, from); if (d < bd) { bd = d; bi = i; } });
    if (bi >= 0) v.footprint[bi] = { x: v.footprint[bi]!.x + dx, y: v.footprint[bi]!.y + dy };
  }
  for (const e of b.elements) {
    if (e.geometry.type !== 'slab') continue;
    e.geometry.outline = e.geometry.outline.map((c) => (same(c, from) ? { x: c.x + dx, y: c.y + dy } : c));
  }
}

/** What a node drag moves, captured once at the start of the gesture. */
export interface NodeGrab { from: Pt; ends: EndRef[]; corner: boolean }

export function grabNode(b: Building, storeyId: string, at: Pt): NodeGrab {
  return { from: { ...at }, ends: endsAt(b, at), corner: isCorner(b, storeyId, at) };
}

/** Apply a node drag to `to` (call on a copy of the state at the start of the gesture). */
export function applyNodeGrab(b: Building, g: NodeGrab, to: Pt): void {
  const dx = to.x - g.from.x, dy = to.y - g.from.y;
  moveEnds(b, g.ends, dx, dy);
  moveOutlines(b, g.from, dx, dy, g.corner);
}

/**
 * Move every wall end of a storey at `from` to `to` (connected walls and walls stacked on other storeys follow),
 * keep hosted openings in place, and move the roof footprint corner if `from` is a building corner.
 */
export function moveNode(b: Building, storeyId: string, from: Pt, to: Pt): void {
  applyNodeGrab(b, grabNode(b, storeyId, from), to);
}

/** Translate a whole wall: its neighbours' ends follow (and their openings stay put), its own openings ride along. */
export function translateWall(b: Building, storeyId: string, wallId: string, dx: number, dy: number): void {
  const w = b.elements.find((x) => x.id === wallId);
  if (!w || w.geometry.type !== 'wall') return;
  const a = { ...w.geometry.start }, c = { ...w.geometry.end };
  const grabs = [grabNode(b, storeyId, a), grabNode(b, storeyId, c)];
  const ends = [...grabs[0]!.ends, ...grabs[1]!.ends];
  moveEnds(b, ends, dx, dy);
  for (const g of grabs) moveOutlines(b, g.from, dx, dy, g.corner);
}

/** Two or more walls end at p and they are not all collinear. */
export function isCorner(b: Building, storeyId: string, p: Pt): boolean {
  const dirs: Pt[] = [];
  for (const w of wallsOf(b, storeyId)) {
    const g = w.geometry;
    const other = same(g.start, p) ? g.end : same(g.end, p) ? g.start : undefined;
    if (!other) continue;
    const l = Math.hypot(other.x - p.x, other.y - p.y) || 1;
    dirs.push({ x: (other.x - p.x) / l, y: (other.y - p.y) / l });
  }
  return dirs.some((a, i) => dirs.some((c, j) => j > i && Math.abs(a.x * c.y - a.y * c.x) > 0.1));
}

export function nextId(b: Building, prefix: string): string {
  const used = new Set(b.elements.map((e) => e.id));
  for (let i = 1; ; i++) if (!used.has(`${prefix}${i}`)) return `${prefix}${i}`;
}

export function addWall(b: Building, storeyId: string, a: Pt, c: Pt, assemblyId: string, height: number): string | undefined {
  if (d2(a, c) < 200 ** 2) return undefined;
  const id = nextId(b, 'W-');
  b.elements.push({
    id, kind: 'wall', classRef: 'wall.system@1',
    geometry: { type: 'wall', start: { ...a }, end: { ...c }, storeyId, height, axisRef: 'core-center', baseOffset: 0 },
    assembly: { assemblyId, overrides: [] },
    components: {},
  } as Element);
  return id;
}

export function addOpening(b: Building, wallId: string, at: Pt, kind: 'window' | 'door'): string | undefined {
  const w = b.elements.find((e) => e.id === wallId);
  if (!w || w.geometry.type !== 'wall') return undefined;
  const g = w.geometry;
  const len = Math.hypot(g.end.x - g.start.x, g.end.y - g.start.y);
  const width = kind === 'door' ? 900 : 1200;
  if (len < width + 200) return undefined;
  const { t } = project(at, g.start, g.end);
  const offset = Math.min(len - width / 2 - 100, Math.max(width / 2 + 100, roundTo(t * len)));
  const id = nextId(b, kind === 'door' ? 'D-' : 'O-');
  b.elements.push(kind === 'door'
    ? {
      id, kind: 'door', classRef: 'exterior-door@1', host: wallId,
      geometry: { type: 'opening', offset, width, height: 2100, sillHeight: 0, shape: 'rectangle' },
      components: { leaf: { classRef: 'exterior-door@1', props: { type: 'entrance' } } },
    } as Element
    : {
      id, kind: 'window', classRef: 'window@1', host: wallId,
      geometry: { type: 'opening', offset, width, height: 1400, sillHeight: 850, shape: 'rectangle' },
      components: {
        frame: { classRef: 'window.frame@4', props: { material: 'pvc', colorOutside: 'RAL9016', colorInside: 'RAL9016' } },
        glazing: { classRef: 'window.glazing@1', props: { type: 'ig-2' } },
      },
    } as Element);
  return id;
}

/** Slide an opening along its wall to the plan point (clamped inside the wall). */
export function moveOpening(b: Building, openingId: string, at: Pt): void {
  const o = b.elements.find((e) => e.id === openingId);
  if (!o || o.geometry.type !== 'opening' || !o.host) return;
  const w = b.elements.find((e) => e.id === o.host);
  if (!w || w.geometry.type !== 'wall') return;
  const g = w.geometry;
  const len = Math.hypot(g.end.x - g.start.x, g.end.y - g.start.y);
  const { t } = project(at, g.start, g.end);
  o.geometry.offset = Math.min(len - o.geometry.width / 2, Math.max(o.geometry.width / 2, roundTo(t * len)));
}

/** Delete an element together with the openings it hosts. */
export function deleteElement(b: Building, id: string): void {
  b.elements = b.elements.filter((e) => e.id !== id && e.host !== id);
}

/**
 * Change a storey height: storeys above move up or down by the difference, walls of the storey that were as
 * high as the storey keep filling it, and walls/slabs above keep their relation to their own storey.
 */
export function setStoreyHeight(b: Building, storeyId: string, height: number): void {
  const s = b.storeys.find((x) => x.id === storeyId);
  if (!s || height <= 0) return;
  const delta = height - s.height;
  if (delta === 0) return;
  for (const o of b.storeys) if (o.elevation > s.elevation) o.elevation += delta;
  for (const w of wallsOf(b, storeyId)) if (w.geometry.height === s.height) w.geometry.height = height;
  s.height = height;
  // an explicit eave level moves only with volumes that sit entirely above the changed storey
  for (const v of b.volumes) {
    if (v.roof.eaveElevation === undefined) continue;
    const lowest = Math.min(...v.storeyIds.map((id) => b.storeys.find((x) => x.id === id)?.elevation ?? Infinity));
    if (lowest > s.elevation) v.roof.eaveElevation += delta;
  }
}

/** Knee wall of an attic storey: its eave walls (as high as the old knee wall) follow. */
export function setKneeWall(b: Building, storeyId: string, kneeWall: number): void {
  const s = b.storeys.find((x) => x.id === storeyId);
  if (!s || kneeWall < 0) return;
  const old = s.kneeWall ?? 0;
  for (const w of wallsOf(b, storeyId)) if (w.geometry.height === old) w.geometry.height = kneeWall;
  s.kneeWall = kneeWall;
}

// ---------------------------------------------------------------------------------------------
// Facade zones (plan 9.1)

type Zone = Building['facade']['zones'][number];

export function addZone(b: Building, shape: Zone['shape'], type: string): string {
  const used = new Set(b.facade.zones.map((z) => z.id));
  let n = 1;
  while (used.has(`zone-${n}`)) n++;
  const id = `zone-${n}`;
  const top = Math.max(0, ...b.facade.zones.map((z) => z.priority + 1));
  b.facade.zones.push({ id, shape, priority: top, finish: { finishClass: 'facade.finish@1', props: { type } } } as Zone);
  return id;
}

export function updateZone(b: Building, id: string, fn: (z: Zone) => void): void {
  const z = b.facade.zones.find((x) => x.id === id);
  if (z) fn(z);
}

export function deleteZone(b: Building, id: string): void {
  b.facade.zones = b.facade.zones.filter((z) => z.id !== id);
}

/** Swap priorities with the neighbour above (+1) or below (−1) in the covering order. */
export function moveZone(b: Building, id: string, dir: 1 | -1): void {
  const sorted = [...b.facade.zones].sort((x, y) => y.priority - x.priority);
  const i = sorted.findIndex((z) => z.id === id);
  const j = i - dir; // list is highest first
  const a = sorted[i], c = sorted[j];
  if (!a || !c) return;
  if (a.priority === c.priority) { a.priority += dir; return; }
  [a.priority, c.priority] = [c.priority, a.priority];
}

/** A chimney at a plan point (plan 8.8): brick stack, 600 mm above the roof, metal cap. */
export function addChimney(b: Building, at: Pt): string {
  const id = nextId(b, 'CH-');
  b.elements.push({
    id, kind: 'chimney', classRef: 'roof.chimney@1',
    geometry: { type: 'generic', params: { x: roundTo(at.x), y: roundTo(at.y) } },
    components: { chimney: { classRef: 'roof.chimney@1', props: { type: 'brick.red', width: 520, depth: 520, heightAboveRidge: 600, cap: 'metal-cap' } } },
  } as Element);
  return id;
}

/** A roof window at a plan point (standard 78 x 118 cm); the roof face is found when the model is derived. */
export function addSkylight(b: Building, at: Pt): string {
  const id = nextId(b, 'RW-');
  b.elements.push({
    id, kind: 'skylight', classRef: 'window@1',
    geometry: { type: 'generic', params: { x: roundTo(at.x), y: roundTo(at.y), width: 780, length: 1180 } },
    components: { frame: { classRef: 'window.frame@4', props: { material: 'wood', colorOutside: 'RAL7016', colorInside: 'RAL9016' } } },
  } as Element);
  return id;
}

/** Edit a numeric geometry parameter of a generic element (position, size). */
export function setParam(b: Building, id: string, key: string, value: number): void {
  const e = b.elements.find((x) => x.id === id);
  if (e && e.geometry.type === 'generic') e.geometry.params = { ...e.geometry.params, [key]: value };
}
