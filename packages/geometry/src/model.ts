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
import { roofAccessories } from './roof/accessories.ts';
import { placeSkylight } from './roof/skylight.ts';
import { railingParts } from './railing.ts';
import { layoutWalls, type LayerIn, type LayerPiece, type WallFrame, type WallIn } from './wall/layout.ts';
import { wallPieceMesh, type TopProfile, type WallOpeningCut } from './wall/mesh.ts';
import { openingParts, shutterParts, trimParts, type OpeningFill, type Part, type PartMaterial } from './openings.ts';
import { deriveFacade, type FacadeJoint, type FacadePiece, type FacadeWallIn } from './facade.ts';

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
  /** Accessories and small elements made of parts: roof eaves and gutters, chimneys, railings. */
  extras: DerivedExtra[];
}

export interface DerivedExtra {
  owner: { kind: 'element'; id: string } | { kind: 'roof'; volumeId: string };
  kind: 'roof-accessories' | 'chimney' | 'railing' | 'skylight' | 'facade-joint';
  parts: Part[];
  materialId?: string;
  volumeM3?: number;
}

const CHIMNEY_MATERIAL: Record<string, string> = {
  'brick.red': 'material.brick.face-red', 'brick.clinker': 'material.brick.clinker-red', rendered: 'material.render.mineral-white',
  'metal-clad': 'material.metal.steel-galvanized', 'stainless-pipe': 'material.metal.aluminium-anodised', 'ceramic-system': 'material.render.cement-grey',
};

/** A facade zone piece with its resolved material (catalog enum value) and optional colour override. */
export interface DerivedFacadePiece extends FacadePiece { materialId: string; color?: string }

/** Net quantity: material volume / area, or for roof lines (`roof-line.<kind>`) a length in metres. */
export interface QuantityLine { materialId: string; unit: 'm3' | 'm2' | 'm' | 'pcs'; net: number; source: string }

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
  const skylightExtras: DerivedExtra[] = [];
  const generated = generateVolumeRoofs(b.volumes.map((v) => ({ id: v.id, footprint: v.footprint, spec: v.roof as RoofSpec, wallPlateZ: roofWallPlateZ(b, v) })));
  for (const g of generated) {
    const v = b.volumes.find((x) => x.id === g.id)!;
    if ('error' in g) { warnings.push(`roof of volume ${v.id}: ${g.error}`); continue; }
    let roof = g.roof;
    const thickness = v.roof.thickness ?? 300;
    // roof windows on this volume: cut their holes, keep their parts, take their area off the covering
    const holes = new Map<number, P2[][]>();
    let skyArea = 0;
    for (const e of b.elements) {
      if (e.kind !== 'skylight' || e.geometry.type !== 'generic') continue;
      const gp = e.geometry.params;
      const sx = typeof gp.x === 'number' ? gp.x : NaN, sy = typeof gp.y === 'number' ? gp.y : NaN;
      if (!Number.isFinite(sx) || !Number.isFinite(sy) || !pointInPolygon({ x: sx, y: sy }, roof.eaveOutline)) continue;
      const fr = Object.values(e.components ?? {})[0]?.props ?? {};
      const placed = placeSkylight(roof, {
        x: sx, y: sy,
        width: typeof gp.width === 'number' ? gp.width : 780, length: typeof gp.length === 'number' ? gp.length : 1180,
        frameColor: typeof fr.colorOutside === 'string' ? fr.colorOutside : 'RAL7016',
      }, thickness);
      if ('error' in placed) { warnings.push(`skylight ${e.id}: ${placed.error}`); continue; }
      holes.set(placed.faceIndex, [...(holes.get(placed.faceIndex) ?? []), placed.hole]);
      skyArea += placed.areaM2;
      skylightExtras.push({ owner: { kind: 'element', id: e.id }, kind: 'skylight', parts: placed.parts });
    }
    if (skyArea) roof = { ...roof, areaM2: roof.areaM2 - skyArea };
    const meshes = roofMeshes(roof, thickness, holes);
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
  // ---- accessories and small elements (plan 8.8, 9.3–9.7): roof eaves, gutters, chimneys, railings ----
  const extras: DerivedExtra[] = [...skylightExtras];
  const comp = (cv: Record<string, { classRef: string; props: Record<string, unknown>; enabled?: boolean }> | undefined, classId: string) =>
    Object.values(cv ?? {}).find((c) => c.classRef.replace(/@\d+$/, '') === classId && c.enabled !== false);
  const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
  const numv = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  for (const r of roofs) {
    const v = b.volumes.find((x) => x.id === r.volumeId)!;
    const cs = v.roof.components as Record<string, { classRef: string; props: Record<string, unknown>; enabled?: boolean }>;
    const gutter = comp(cs, 'roof.gutter');
    const eave = comp(cs, 'roof.eave');
    const detail = comp(cs, 'roof.eave.detail');
    const gType = str(gutter?.props.type, 'steel-coated');
    const parts = roofAccessories(r.roof, {
      terrainZ: b.placement.baseElevation,
      ...(eave && str(eave.props.fascia, 'board') !== 'none' ? { fascia: { height: numv(eave.props.fasciaHeight, 200), color: str(eave.props.fasciaColor, 'RAL8017') } } : {}),
      ...(detail && str(detail.props.type, 'soffit.boards') !== 'none' && !str(detail.props.type, '').startsWith('rafter-tails') ? { soffit: { color: str(detail.props.soffitColor, 'RAL9010') } } : {}),
      ...(gutter && gType !== 'none' && gType !== 'hidden' ? { gutter: { size: numv(gutter.props.size, 125), color: str(gutter.props.color, 'RAL8017'), downpipe: numv(gutter.props.downpipeDiameter, 90) } } : {}),
    });
    if (parts.length) extras.push({ owner: { kind: 'roof', volumeId: r.volumeId }, kind: 'roof-accessories', parts });
  }
  for (const e of b.elements) {
    if (e.kind === 'chimney') {
      const g = e.geometry.type === 'generic' ? e.geometry.params : {};
      const c = comp(e.components as never, 'roof.chimney');
      const w = numv(c?.props.width, 520), d = numv(c?.props.depth, 520), above = numv(c?.props.heightAboveRidge, 600);
      const x = numv(g.x, NaN), y = numv(g.y, NaN);
      if (!Number.isFinite(x) || !Number.isFinite(y)) { warnings.push(`chimney ${e.id}: needs numeric params x, y`); continue; }
      const roof = roofFor({ x, y });
      const corners = [[x - w / 2, y - d / 2], [x + w / 2, y - d / 2], [x + w / 2, y + d / 2], [x - w / 2, y + d / 2]] as const;
      // highest roof point over the stack: sample a grid (a ridge or hip can cross between the corners)
      let roofTop = -Infinity;
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) roofTop = Math.max(roofTop, roof?.heightAt(x - w / 2 + (w * i) / 8, y - d / 2 + (d * j) / 8) ?? -Infinity);
      if (!Number.isFinite(roofTop)) { warnings.push(`chimney ${e.id} is not under a roof`); continue; }
      const top = roofTop + (roof?.faces[0] ? 300 : 0) + above;
      const bottom = Math.min(...b.storeys.map((s) => s.elevation));
      const type = str(c?.props.type, 'brick.red');
      const mat = CHIMNEY_MATERIAL[type] ?? 'material.brick.face-red';
      const parts: Part[] = [{ name: 'stack', mesh: extrudePolygon(corners.map(([cx, cy]) => ({ x: cx, y: cy })), [], bottom, top), material: { kind: 'catalog', id: mat } }];
      if (str(c?.props.cap, 'metal-cap') !== 'none') {
        const k = 60;
        parts.push({ name: 'cap', mesh: extrudePolygon([{ x: x - w / 2 - k, y: y - d / 2 - k }, { x: x + w / 2 + k, y: y - d / 2 - k }, { x: x + w / 2 + k, y: y + d / 2 + k }, { x: x - w / 2 - k, y: y + d / 2 + k }], [], top, top + 60), material: { kind: 'color', code: str(c?.props.capColor, 'RAL8017') } });
      }
      extras.push({ owner: { kind: 'element', id: e.id }, kind: 'chimney', parts, materialId: mat, volumeM3: meshStats(parts[0]!.mesh).volumeM3 });
    }
  }
  for (const x of boxes) {
    const e = b.elements.find((el) => el.id === x.elementId)!;
    const rc = comp(e.components as never, 'outdoor-space.railing');
    if (!rc || e.geometry.type !== 'generic') continue;
    const g = e.geometry.params as Record<string, number>;
    const parts = railingParts(
      [{ x: g.x0!, y: g.y0! }, { x: g.x1!, y: g.y0! }, { x: g.x1!, y: g.y1! }, { x: g.x0!, y: g.y1! }],
      g.zTop!, b.volumes.map((v) => v.footprint),
      { height: numv(rc.props.height, 1000), type: str(rc.props.type, 'vertical-bars'), gap: numv(rc.props.balusterGap, 100), color: str(rc.props.color, 'RAL7016') },
    );
    if (parts.length) extras.push({ owner: { kind: 'element', id: e.id }, kind: 'railing', parts });
  }

  // ---- facade zones ----
  const facadeIn: FacadeWallIn[] = walls.map((w) => ({
    wallId: w.elementId, storeyId: w.storeyId, frame: w.frame, zBase: w.zBase, top: w.top,
    pieces: w.pieces.map((p) => p.piece),
    openings: openings.filter((o) => o.hostId === w.elementId).map((o) => ({ id: o.elementId, u0: o.u0, u1: o.u1, z0: o.z0, z1: o.z1 })),
    zones: b.elements.find((e) => e.id === w.elementId)?.zones,
  }));
  const facadeJoints: FacadeJoint[] = [];
  const facade: DerivedFacadePiece[] = deriveFacade(facadeIn, b.facade?.zones ?? [], {
    baseElevation: b.placement.baseElevation,
    terrainZ: b.placement.baseElevation,
    storeys: b.storeys,
    volumes: b.volumes,
    plateAt: (p) => roofFor(p)?.wallPlateZ,
  }, facadeJoints).map((piece) => {
    const fin = piece.finish;
    const type = fin?.props?.type;
    const materialId = (fin && typeof type === 'string' && catalog.enumMaterial?.(fin.finishClass, 'type', type)) || (fin ? 'material.facade.default' : '');
    const color = typeof fin?.props?.color === 'string' ? fin.props.color : undefined;
    if (fin && materialId === 'material.facade.default') warnings.push(`facade zone ${piece.zoneId}: unknown finish ${fin.finishClass} type ${String(type)}`);
    return { ...piece, materialId, ...(color ? { color } : {}) };
  });
  for (const j of facadeJoints) {
    extras.push({ owner: { kind: 'element', id: j.wallId }, kind: 'facade-joint', parts: [{ name: `joint-${j.type}`, mesh: j.mesh, material: { kind: 'color', code: j.color }, lengthMm: j.lengthMm }] });
  }
  return { id: b.id, placement: b.placement, walls, openings, slabs, roofs, boxes, facade, extras };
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
  const parts = openingParts(frame, {
    kind, ...cut,
    depth: og.depthFromExterior ?? defaultDepth,
    frameDepth: Math.min(frameDepth, frame.intFace - frame.extFace),
    frameWidth: isWindow ? 70 : 90,
    sections,
    colorOutside: color('colorOutside', isWindow ? 'RAL9016' : 'RAL8017'),
    colorInside: color('colorInside', 'RAL9016'),
    sillOutside: op.components?.sillOutside?.enabled !== false,
    sillInside: op.components?.sillInside?.enabled !== false,
    ...windowDetails(op),
  });
  // surround and shutters on the facade (plan 9.3)
  const comps = Object.values(op.components ?? {});
  const trim = comps.find((c) => c.classRef.replace(/@\d+$/, '').startsWith('facade.trim') && c.enabled !== false);
  const ttype = trim && typeof trim.props.type === 'string' ? trim.props.type : 'none';
  if (trim && ttype !== 'none') {
    const w = typeof trim.props.width === 'number' ? trim.props.width : 120;
    const crown = ttype === 'window-surround.carved-crown' ? (typeof trim.props.crownHeight === 'number' ? trim.props.crownHeight : 250) : w;
    parts.push(...trimParts(frame, { ...cut, door: kind !== 'window' && kind !== 'skylight' }, {
      type: ttype, width: w, projection: ttype.endsWith('render') ? 20 : 30, headHeight: crown,
      color: typeof trim.props.color === 'string' ? trim.props.color : 'RAL9010',
      ...(TRIM_MATERIAL[ttype] ? { materialId: TRIM_MATERIAL[ttype] } : {}),
    }));
  }
  const sh = comps.find((c) => c.classRef.replace(/@\d+$/, '') === 'facade.shutter' && c.enabled !== false);
  if (sh && kind === 'window') parts.push(...shutterParts(frame, cut, typeof sh.props.color === 'string' ? sh.props.color : 'RAL6005', typeof sh.props.type === 'string' ? sh.props.type : 'board-ledged'));
  return parts;
}

/** Window components (plan 9.4): layout transom, grilles, shading, hardware. */
function windowDetails(op: Element): Pick<OpeningFill, 'transomHeight' | 'grille' | 'shading' | 'handleColor'> {
  const by = (cls: string) => Object.values(op.components ?? {}).find((c) => c.classRef.replace(/@\d+$/, '') === cls && c.enabled !== false);
  const s = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
  const out: Pick<OpeningFill, 'transomHeight' | 'grille' | 'shading' | 'handleColor'> = {};
  const layout = by('window.layout');
  if (layout && layout.props.type === 'transom') out.transomHeight = typeof layout.props.transomHeight === 'number' ? layout.props.transomHeight : 400;
  const gr = by('window.grilles');
  if (gr && s(gr.props.type, 'none') !== 'none') out.grille = { pattern: s(gr.props.pattern, 'cross').replace(/^window\.grille-pattern\./, ''), bar: typeof gr.props.barWidth === 'number' ? gr.props.barWidth : 26, color: s(gr.props.color, 'RAL9016') };
  const sh = by('window.shading');
  if (sh && s(sh.props.type, 'none') !== 'none') out.shading = { type: s(sh.props.type, 'roller.top-box'), color: s(sh.props.color, 'RAL7016') };
  const hw = by('window.hardware');
  const HANDLE: Record<string, string> = { white: 'RAL9016', silver: 'RAL9006', bronze: 'RAL8019', black: 'RAL9005', brass: 'RAL1013' };
  if (hw) out.handleColor = HANDLE[s(hw.props.handleColor, 'white')] ?? 'RAL9016';
  return out;
}

const TRIM_MATERIAL: Record<string, string> = { 'window-surround.brick': 'material.brick.face-red', 'window-surround.stone': 'material.stone.limestone-dolomite' };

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
    for (const x of b.extras) {
      if (x.kind === 'chimney' && x.materialId) addQ(x.materialId, 'm3', x.volumeM3 ?? 0, 'chimney');
      if (x.kind === 'roof-accessories') for (const p of x.parts) if (p.lengthMm) addQ(`accessory.${p.name.replace(/-\d+$/, '')}`, 'm', p.lengthMm / 1000, 'roof');
      if (x.kind === 'skylight') addQ('accessory.roof-window', 'pcs', 1, 'roof');
      if (x.kind === 'facade-joint') for (const p of x.parts) addQ(`accessory.${p.name}`, 'm', (p.lengthMm ?? 0) / 1000, 'facade');
      if (x.kind === 'railing') addQ('accessory.railing', 'm', x.parts.filter((p) => p.name === 'handrail').reduce((s, p) => s + (p.lengthMm ?? 0), 0) / 1000, 'railing');
    }
    for (const r of b.roofs) {
      addQ(r.coveringMaterial, 'm2', r.roof.areaM2, 'roof');
      for (const l of r.roof.lines) addQ(`roof-line.${l.kind}`, 'm', l.lengthMm / 1000, 'roof');
    }
  }
  return [...acc.values()].map((q) => ({ ...q, net: Math.round(q.net * 1000) / 1000 })).sort((a, b) => a.materialId.localeCompare(b.materialId) || a.source.localeCompare(b.source));
}

export type { PartMaterial };
