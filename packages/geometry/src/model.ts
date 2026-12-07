/**
 * Derived model: everything visible is computed from the project JSON + catalog (plan 5.1, 6.5).
 * Nothing here is ever stored in the project.
 */
import type { Building, Element, Project, RoofSpec, Storey, Variant } from '@hc/schema';
import { extrudePolygon, meshStats, type Mesh } from './mesh.ts';
import { ensureCCW, pointInPolygon, pointSegment, signedArea, type P2 } from './math.ts';
import { roofBreakpoints, type RoofResult } from './roof/roof.ts';
import { generateVolumeRoofs } from './roof/composite.ts';
import { roofMeshes } from './roof/mesh.ts';
import { layoutWalls, type LayerIn, type LayerPiece, type WallFrame, type WallIn } from './wall/layout.ts';
import { wallPieceMesh, type TopProfile, type WallOpeningCut } from './wall/mesh.ts';
import { openingParts, type Part, type PartMaterial } from './openings.ts';
import { deriveFacade, type FacadePiece, type FacadeWallIn } from './facade.ts';

/** What the geometry kernel needs from the catalog (kept minimal so geometry stays catalog-agnostic). */
export interface CatalogResolver {
  assemblyLayers(assemblyRef: string): LayerIn[] | undefined;
  /** Material id attached to an enum value, e.g. roof.covering.type = steel-tile.classic. */
  enumMaterial?(classRef: string, prop: string, value: string): string | undefined;
}

export interface DerivedWall {
  elementId: string;
  storeyId: string;
  frame: WallFrame;
  zBase: number;
  /** Top of the wall: fixed height or the roof underside. */
  top: number | TopProfile;
  pieces: { piece: LayerPiece; mesh: Mesh; volumeM3: number }[];
}

export interface DerivedOpening {
  elementId: string;
  hostId: string;
  kind: Element['kind'];
  parts: Part[];
  u0: number; u1: number; z0: number; z1: number;
}

export interface DerivedSlab { elementId: string; storeyId: string; mesh: Mesh; materialId: string; areaM2: number; thickness: number }

export interface DerivedRoof { volumeId: string; roof: RoofResult; meshes: { faceIndex: number; mesh: Mesh }[]; coveringMaterial: string; thickness: number; /** Higher volumes this roof abuts or runs into. */ abutting: string[] }

/** Simple box-shaped elements (canopies, balcony slabs, porches) described by generic params x0,y0,x1,y1,zTop,thickness. */
export interface DerivedBox { elementId: string; kind: Element['kind']; mesh: Mesh; materialId: string; volumeM3: number }

export interface DerivedBuilding {
  id: string;
  placement: Building['placement'];
  walls: DerivedWall[];
  openings: DerivedOpening[];
  slabs: DerivedSlab[];
  roofs: DerivedRoof[];
  boxes: DerivedBox[];
  /** Facade zone pieces on the exterior walls (plan 9.1). */
  facade: DerivedFacadePiece[];
}

/** A facade zone piece with its resolved material (catalog enum value) and optional colour override. */
export interface DerivedFacadePiece extends FacadePiece { materialId: string; color?: string }

/** Net quantity: material volume / area, or for roof lines (`roof-line.<kind>`) a length in metres. */
export interface QuantityLine { materialId: string; unit: 'm3' | 'm2' | 'm'; net: number; source: string }

export interface DerivedModel {
  variantId: string;
  buildings: DerivedBuilding[];
  warnings: string[];
  quantities: QuantityLine[];
}

export function activeVariant(p: Project): Variant {
  return p.variants.find((v) => v.id === p.activeVariantId) ?? p.variants[0]!;
}

export function deriveModel(project: Project, catalog: CatalogResolver, variantId?: string): DerivedModel {
  const warnings: string[] = [];
  let variant = variantId ? project.variants.find((v) => v.id === variantId) : activeVariant(project);
  if (!variant) {
    warnings.push(`unknown variant ${variantId}; showing the active one`);
    variant = activeVariant(project);
  }
  const buildings = variant.buildings.map((b) => deriveBuilding(b, catalog, warnings));
  return { variantId: variant.id, buildings, warnings, quantities: quantities(buildings) };
}

const BOX_KINDS = new Set<Element['kind']>(['canopy', 'balcony', 'porch', 'terrace']);
const DEFAULT_WALL: LayerIn[] = [{ role: 'structure', materialId: 'material.generic.wall', thickness: 300, isCore: true }];

export function roofWallPlateZ(b: Building, volume: Building['volumes'][number]): number {
  if (volume.roof.eaveElevation !== undefined) return volume.roof.eaveElevation;
  const storeys = b.storeys.filter((s) => volume.storeyIds.includes(s.id)).sort((x, y) => x.elevation - y.elevation);
  const attic = storeys.find((s) => s.kind === 'attic-habitable' || s.kind === 'attic-cold');
  if (attic) return attic.elevation + (attic.kneeWall ?? 0);
  const top = storeys[storeys.length - 1];
  return top ? top.elevation + top.height : 3000;
}

export function deriveBuilding(b: Building, catalog: CatalogResolver, warnings: string[]): DerivedBuilding {
  const storeyById = new Map<string, Storey>(b.storeys.map((s) => [s.id, s]));

  // ---- roofs (several volumes: lower roofs abut or run into higher ones) ----
  const roofs: DerivedRoof[] = [];
  const generated = generateVolumeRoofs(b.volumes.map((v) => ({ id: v.id, footprint: v.footprint, spec: v.roof as RoofSpec, wallPlateZ: roofWallPlateZ(b, v) })));
  for (const g of generated) {
    const v = b.volumes.find((x) => x.id === g.id)!;
    if ('error' in g) { warnings.push(`roof of volume ${v.id}: ${g.error}`); continue; }
    const roof = g.roof;
    const thickness = v.roof.thickness ?? 300;
    const meshes = roofMeshes(roof, thickness);
    const cov = v.roof.covering;
    const covType = cov?.props?.type;
    const coveringMaterial = (cov && typeof covType === 'string' && catalog.enumMaterial?.(cov.classRef, 'type', covType)) || 'material.roof.default';
    roofs.push({ volumeId: v.id, roof, meshes, coveringMaterial, thickness, abutting: g.abutting });
  }
  /** The roof over a plan point: of all volumes containing it, the one whose roof is highest there. */
  const roofFor = (p: P2): RoofResult | undefined => {
    let best: RoofResult | undefined, bestZ = -Infinity;
    for (const r of roofs) {
      const v = b.volumes.find((x) => x.id === r.volumeId)!;
      if (!pointInPolygon(p, v.footprint) && !onBoundary(p, v.footprint)) continue;
      const z = r.roof.heightAt(p.x, p.y) ?? -Infinity;
      if (z > bestZ) { bestZ = z; best = r.roof; }
    }
    return best ?? roofs[0]?.roof;
  };

  // ---- walls by storey ----
  const walls: DerivedWall[] = [];
  const openings: DerivedOpening[] = [];
  const wallEls = b.elements.filter((e) => e.geometry.type === 'wall');
  const byStorey = new Map<string, Element[]>();
  for (const e of wallEls) {
    const g = e.geometry as Extract<Element['geometry'], { type: 'wall' }>;
    const list = byStorey.get(g.storeyId) ?? [];
    list.push(e);
    byStorey.set(g.storeyId, list);
  }
  const frames = new Map<string, WallFrame>();
  for (const [storeyId, els] of byStorey) {
    const storey = storeyById.get(storeyId);
    if (!storey) { warnings.push(`unknown storey ${storeyId}`); continue; }
    const inputs: WallIn[] = els.map((e) => {
      const g = e.geometry as Extract<Element['geometry'], { type: 'wall' }>;
      let layers = e.assembly ? catalog.assemblyLayers(e.assembly.assemblyId) : undefined;
      if (!layers) { warnings.push(`wall ${e.id}: unknown assembly ${e.assembly?.assemblyId ?? '(none)'}`); layers = DEFAULT_WALL; }
      layers = applyOverrides(layers, e.assembly?.overrides);
      return { id: e.id, start: g.start, end: g.end, layers, axisRef: g.axisRef };
    });
    const layout = layoutWalls(inputs);
    for (const e of els) {
      const g = e.geometry as Extract<Element['geometry'], { type: 'wall' }>;
      const frame = layout.frames[e.id];
      if (!frame) continue;
      frames.set(e.id, frame);
      const zBase = storey.elevation + (g.baseOffset ?? 0);
      let top: number | TopProfile;
      if (g.height === 'roof') {
        const mid = { x: (g.start.x + g.end.x) / 2, y: (g.start.y + g.end.y) / 2 };
        const roof = roofFor(mid);
        const fallback = zBase + storey.height;
        top = roof
          ? { at: (p) => roof.heightAt(p.x, p.y) ?? fallback, breaks: (a, c) => roofBreakpoints(roof, a, c) }
          : fallback;
      } else top = zBase + g.height;
      // openings hosted by this wall
      const cuts: WallOpeningCut[] = [];
      for (const op of b.elements) {
        if (op.host !== e.id || op.geometry.type !== 'opening') continue;
        const og = op.geometry;
        const z0 = storey.elevation + og.sillHeight;
        const cut = { id: op.id, u0: og.offset - og.width / 2, u1: og.offset + og.width / 2, z0, z1: z0 + og.height };
        cuts.push(cut);
        openings.push({ elementId: op.id, hostId: e.id, kind: op.kind, parts: fillParts(op, frame, cut, warnings), ...cut });
      }
      // an opening must stay below the wall top (e.g. a gable window after switching to a hip roof)
      for (const c of cuts) {
        const topAt = (u: number) => (typeof top === 'number' ? top : top.at({ x: frame.origin.x + frame.u.x * u, y: frame.origin.y + frame.u.y * u }));
        if (Math.min(topAt(c.u0), topAt(c.u1)) < c.z1 - 1) warnings.push(`opening ${c.id} reaches above the top of wall ${e.id}`);
      }
      const pieces = layout.pieces.filter((p) => p.wallId === e.id).map((piece) => {
        const { mesh, clippedOpenings } = wallPieceMesh(frame, piece, zBase, top, cuts);
        if (piece.layer === 0) for (const id of clippedOpenings) warnings.push(`opening ${id} was clipped by a wall join`);
        return { piece, mesh, volumeM3: meshStats(mesh).volumeM3 };
      });
      walls.push({ elementId: e.id, storeyId, frame, zBase, top, pieces });
    }
  }

  // ---- slabs ----
  const slabs: DerivedSlab[] = [];
  for (const e of b.elements) {
    if (e.geometry.type !== 'slab') continue;
    const g = e.geometry;
    const storey = storeyById.get(g.storeyId);
    if (!storey) continue;
    const layers = (e.assembly && catalog.assemblyLayers(e.assembly.assemblyId)) || [{ role: 'structure' as const, materialId: 'material.concrete.slab', thickness: 220 }];
    const thickness = layers.reduce((s, l) => s + l.thickness, 0);
    const zTop = storey.elevation + (g.topOffset ?? 0);
    const outline = ensureCCW(g.outline);
    const mesh = extrudePolygon(outline, g.holes ?? [], zTop - thickness, zTop);
    const finish = layers[0]!;
    const area = Math.abs(signedArea(outline)) - (g.holes ?? []).reduce((s, h) => s + Math.abs(signedArea(h)), 0);
    slabs.push({ elementId: e.id, storeyId: g.storeyId, mesh, materialId: finish.materialId, areaM2: area / 1e6, thickness });
  }
  // ---- simple boxes (canopy, balcony slab, porch) ----
  const boxes: DerivedBox[] = [];
  for (const e of b.elements) {
    if (e.geometry.type !== 'generic' || !BOX_KINDS.has(e.kind)) continue;
    const g = e.geometry.params;
    const num = (k: string) => (typeof g[k] === 'number' ? (g[k] as number) : NaN);
    const [x0, y0, x1, y1, zTop, t] = ['x0', 'y0', 'x1', 'y1', 'zTop', 'thickness'].map(num) as [number, number, number, number, number, number];
    if (![x0, y0, x1, y1, zTop, t].every(Number.isFinite) || x1 <= x0 || y1 <= y0 || t <= 0) {
      warnings.push(`${e.kind} ${e.id}: needs numeric params x0<x1, y0<y1, zTop, thickness>0`);
      continue;
    }
    const mesh = extrudePolygon([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], [], zTop - t, zTop);
    boxes.push({ elementId: e.id, kind: e.kind, mesh, materialId: typeof g.material === 'string' ? g.material : 'material.concrete.reinforced-c25', volumeM3: meshStats(mesh).volumeM3 });
  }
  // ---- facade zones ----
  const facadeIn: FacadeWallIn[] = walls.map((w) => ({
    wallId: w.elementId, storeyId: w.storeyId, frame: w.frame, zBase: w.zBase, top: w.top,
    pieces: w.pieces.map((p) => p.piece),
    openings: openings.filter((o) => o.hostId === w.elementId).map((o) => ({ id: o.elementId, u0: o.u0, u1: o.u1, z0: o.z0, z1: o.z1 })),
    zones: b.elements.find((e) => e.id === w.elementId)?.zones,
  }));
  const facade: DerivedFacadePiece[] = deriveFacade(facadeIn, b.facade?.zones ?? [], {
    baseElevation: b.placement.baseElevation,
    terrainZ: b.placement.baseElevation,
    storeys: b.storeys,
    volumes: b.volumes,
    plateAt: (p) => roofFor(p)?.wallPlateZ,
  }).map((piece) => {
    const fin = piece.finish;
    const type = fin?.props?.type;
    const materialId = (fin && typeof type === 'string' && catalog.enumMaterial?.(fin.finishClass, 'type', type)) || (fin ? 'material.facade.default' : '');
    const color = typeof fin?.props?.color === 'string' ? fin.props.color : undefined;
    if (fin && materialId === 'material.facade.default') warnings.push(`facade zone ${piece.zoneId}: unknown finish ${fin.finishClass} type ${String(type)}`);
    return { ...piece, materialId, ...(color ? { color } : {}) };
  });
  return { id: b.id, placement: b.placement, walls, openings, slabs, roofs, boxes, facade };
}

function onBoundary(p: P2, poly: readonly P2[]): boolean {
  return poly.some((a, i) => pointSegment(p, a, poly[(i + 1) % poly.length]!).d < 1);
}

function applyOverrides(layers: LayerIn[], overrides?: { index: number; materialId?: string; thickness?: number }[]): LayerIn[] {
  if (!overrides?.length) return layers;
  const out = layers.map((l) => ({ ...l }));
  for (const o of overrides) {
    const l = out[o.index];
    if (!l) continue;
    if (o.materialId) l.materialId = o.materialId.replace(/@\d+$/, '');
    if (o.thickness !== undefined) l.thickness = o.thickness;
  }
  return out.filter((l) => l.thickness > 0);
}

function prop(e: Element, comp: string, key: string): unknown {
  return e.components?.[comp]?.props?.[key];
}

function fillParts(op: Element, frame: WallFrame, cut: WallOpeningCut, warnings: string[]): Part[] {
  const og = op.geometry as Extract<Element['geometry'], { type: 'opening' }>;
  const isWindow = op.kind === 'window' || op.kind === 'skylight';
  const frameDepth = Number(prop(op, 'frame', 'profileDepth') ?? (isWindow ? 82 : 70));
  const structure = frame.layers.find((l) => l.role === 'structure');
  const defaultDepth = structure ? Math.max(0, structure.o1 - frame.extFace) : 0;
  const color = (key: string, dflt: string): string => {
    const v = prop(op, 'frame', key) ?? prop(op, 'leaf', key);
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object' && 'code' in v) return String((v as { system: string; code: string }).system === 'RAL' ? `RAL${(v as { code: string }).code}` : (v as { code: string }).code);
    return dflt;
  };
  const fallbackSections = og.width > 1200 ? 2 : 1;
  const rawSections = op.components?.layout?.props?.sections ?? prop(op, 'frame', 'sections');
  let sections = rawSections === undefined ? fallbackSections : Number(rawSections);
  if (!Number.isFinite(sections) || sections < 1) {
    warnings.push(`opening ${op.id}: sections "${String(rawSections)}" is not a number, using ${fallbackSections}`);
    sections = fallbackSections;
  }
  const kind = op.kind === 'door' ? 'door' : op.kind === 'garage-door' ? 'garage-door' : op.kind === 'skylight' ? 'skylight' : 'window';
  return openingParts(frame, {
    kind, ...cut,
    depth: og.depthFromExterior ?? defaultDepth,
    frameDepth: Math.min(frameDepth, frame.intFace - frame.extFace),
    frameWidth: isWindow ? 70 : 90,
    sections,
    colorOutside: color('colorOutside', isWindow ? 'RAL9016' : 'RAL8017'),
    colorInside: color('colorInside', 'RAL9016'),
    sillOutside: op.components?.sillOutside?.enabled !== false,
    sillInside: op.components?.sillInside?.enabled !== false,
  });
}

/** Net quantities per material (plan H.6, first cut: wall layers by volume, slabs and roofs by area). */
function quantities(buildings: DerivedBuilding[]): QuantityLine[] {
  const acc = new Map<string, QuantityLine>();
  const addQ = (materialId: string, unit: QuantityLine['unit'], v: number, source: string) => {
    const k = `${materialId}|${unit}|${source}`;
    const cur = acc.get(k) ?? { materialId, unit, net: 0, source };
    cur.net += v;
    acc.set(k, cur);
  };
  for (const b of buildings) {
    for (const w of b.walls) for (const p of w.pieces) addQ(p.piece.materialId, 'm3', p.volumeM3, 'wall');
    for (const s of b.slabs) addQ(s.materialId, 'm2', s.areaM2, 'slab');
    for (const x of b.boxes) addQ(x.materialId, 'm3', x.volumeM3, x.kind);
    for (const f of b.facade) if (f.finish) addQ(f.materialId, 'm2', f.areaM2, 'facade');
    for (const r of b.roofs) {
      addQ(r.coveringMaterial, 'm2', r.roof.areaM2, 'roof');
      for (const l of r.roof.lines) addQ(`roof-line.${l.kind}`, 'm', l.lengthMm / 1000, 'roof');
    }
  }
  return [...acc.values()].map((q) => ({ ...q, net: Math.round(q.net * 1000) / 1000 })).sort((a, b) => a.materialId.localeCompare(b.materialId) || a.source.localeCompare(b.source));
}

export type { PartMaterial };
