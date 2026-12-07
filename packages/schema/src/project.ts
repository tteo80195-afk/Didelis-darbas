import { z } from 'zod';
import {
  CatalogRef, ColorValue, Deg, Id, Mm, Polygon, PropValue, Region, Vec2,
} from './primitives.ts';

// ===== Condition (14.2) =====
export const ConditionEffects = z.object({
  dirt: z.number().min(0).max(1).optional(),
  moss: z.number().min(0).max(1).optional(),
  peelingPaint: z.number().min(0).max(1).optional(),
  fading: z.number().min(0).max(1).optional(),
  cracks: z.number().min(0).max(1).optional(),
  rust: z.number().min(0).max(1).optional(),
});
export const Condition = z.object({
  age: z.enum(['new', '1-5y', '5-15y', '15-40y', '40y+', 'historic']),
  maintenance: z.enum(['pristine', 'maintained', 'worn', 'neglected', 'ruin']),
  completion: z.enum(['shell', 'partial-finish', 'finished']),
  effects: ConditionEffects.optional(),
});
export type Condition = z.infer<typeof Condition>;

// ===== Patterns, finishes, zones (9.1, H.3, H.4) =====
export const PatternSpec = z.object({
  patternId: CatalogRef,
  unitSize: z.object({ w: Mm, h: Mm, d: Mm.optional() }),
  joint: z.object({ width: Mm, colorRef: ColorValue, profile: CatalogRef }).optional(),
  origin: Vec2.optional(),
  rotationDeg: Deg.optional(),
  mixRatio: z.record(z.string(), z.number().min(0)).optional(),
});
export type PatternSpec = z.infer<typeof PatternSpec>;

export const TrimSpec = z.object({
  classRef: CatalogRef,
  props: z.record(z.string(), PropValue).default({}),
});
export type TrimSpec = z.infer<typeof TrimSpec>;

export const ZoneFinish = z.object({
  finishClass: CatalogRef,
  props: z.record(z.string(), PropValue).default({}),
  pattern: PatternSpec.optional(),
  trim: z.array(TrimSpec).optional(),
});
export type ZoneFinish = z.infer<typeof ZoneFinish>;

/**
 * Facade zone shapes (plan 9.1). Elevation coordinates of a wall: u along the wall axis from its start (mm),
 * z absolute height (mm). Height bands are measured from the building base elevation.
 */
export const ZoneShape = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('whole') }),
  /** A facade side: the listed exterior walls. */
  z.object({ kind: z.literal('walls'), wallIds: z.array(Id).min(1) }),
  /** All exterior walls of one volume (annex, bay, garage...). */
  z.object({ kind: z.literal('volume'), volumeId: Id }),
  z.object({ kind: z.literal('storey-band'), storeyId: Id }),
  z.object({ kind: z.literal('height-band'), from: Mm, to: Mm }),
  /** Above the eave line (the gable triangles). */
  z.object({ kind: z.literal('gable') }),
  /** Free polygon in the elevation coordinates of one wall (or of every wall when wallId is omitted). */
  z.object({ kind: z.literal('polygon'), points: z.array(Vec2).min(3), wallId: Id.optional() }),
  z.object({ kind: z.literal('around-openings'), margin: Mm.positive() }),
  z.object({ kind: z.literal('element-face'), elementId: Id, face: z.string() }),
]);
export type ZoneShape = z.infer<typeof ZoneShape>;

/** How a zone meets the zone below it (9.1 "sandūrų tipai"). */
export const ZoneJoint = z.enum(['butt', 'metal-l', 'metal-z', 'board-strip', 'shadow-gap']);

export const Zone = z.object({
  id: Id,
  shape: ZoneShape,
  finish: ZoneFinish,
  /** Higher priority covers lower. */
  priority: z.number().int(),
  joint: ZoneJoint.optional(),
  /** Projection (+) or recess (−) of the zone surface relative to the wall face, mm (e.g. brick slips proud of render). */
  relief: z.number().min(-200).max(200).optional(),
});
export type Zone = z.infer<typeof Zone>;

// ===== Assemblies / layers (8.3) =====
export const LayerRole = z.enum([
  'finish-ext', 'cladding', 'ventilation-gap', 'wind-barrier', 'insulation',
  'structure', 'vapor-barrier', 'service-cavity', 'board', 'finish-int',
  'screed', 'underfloor-heating', 'damp-proof', 'base', 'covering', 'membrane',
]);
export type LayerRole = z.infer<typeof LayerRole>;

export const Layer = z.object({
  role: LayerRole,
  materialId: CatalogRef,
  thickness: Mm.nonnegative(),
  isCore: z.boolean().optional(),
});
export type Layer = z.infer<typeof Layer>;

export const AssemblyAppliesTo = z.enum(['wall-ext', 'wall-int', 'slab-ground', 'slab-floor', 'roof-pitched', 'roof-flat', 'ceiling']);
export const Assembly = z.object({
  id: CatalogRef,
  appliesTo: z.array(AssemblyAppliesTo).min(1),
  layers: z.array(Layer).min(1),
  uValue: z.number().positive().optional(),
});
export type Assembly = z.infer<typeof Assembly>;

export const LayerOverride = z.object({
  index: z.number().int().nonnegative(),
  materialId: CatalogRef.optional(),
  thickness: Mm.nonnegative().optional(),
});
export const AssemblyRef = z.object({ assemblyId: CatalogRef, overrides: z.array(LayerOverride).optional() });
export type AssemblyRef = z.infer<typeof AssemblyRef>;

// ===== Elements =====
export const ElementKind = z.enum([
  'wall', 'slab', 'roof', 'footing', 'column', 'beam',
  'window', 'door', 'garage-door', 'skylight', 'dormer',
  'stair', 'railing', 'balcony', 'terrace', 'porch', 'canopy',
  'chimney', 'fireplace', 'gutter', 'downpipe',
  'kitchen', 'bathroom-fixture', 'builtin', 'mep-device',
  'site-fence', 'site-gate', 'site-paving', 'site-plant', 'site-structure', 'site-water',
]);
export type ElementKind = z.infer<typeof ElementKind>;

export const ComponentValue = z.object({
  classRef: CatalogRef,
  props: z.record(z.string(), PropValue).default({}),
  productRef: CatalogRef.optional(),
  enabled: z.boolean().optional(),
});
export type ComponentValue = z.infer<typeof ComponentValue>;

/** Wall geometry: straight axis, layers from exterior (right of axis direction) to interior. */
export const WallGeometry = z.object({
  type: z.literal('wall'),
  start: Vec2,
  end: Vec2,
  storeyId: Id,
  /** Height above storey elevation; 'roof' means the top follows the roof underside. */
  height: z.union([Mm.positive(), z.literal('roof')]),
  /** Where the drawn axis sits inside the assembly. */
  axisRef: z.enum(['core-center', 'exterior-face', 'interior-face', 'center']).default('core-center'),
  baseOffset: Mm.default(0),
});
export const OpeningGeometry = z.object({
  type: z.literal('opening'),
  /** Distance along host wall axis from wall start to the opening centre. */
  offset: Mm,
  width: Mm.positive(),
  height: Mm.positive(),
  /** Sill height above storey finished floor. */
  sillHeight: Mm.nonnegative(),
  shape: z.enum(['rectangle', 'segmental-arch', 'semicircle', 'round', 'triangle', 'trapezoid', 'gothic']).default('rectangle'),
  /** Distance of the frame's exterior face from the wall's exterior face. */
  depthFromExterior: Mm.nonnegative().optional(),
});
export const SlabGeometry = z.object({
  type: z.literal('slab'),
  storeyId: Id,
  outline: Polygon,
  holes: z.array(Polygon).default([]),
  /** Top of slab relative to storey elevation. */
  topOffset: Mm.default(0),
});
export const GenericGeometry = z.object({
  type: z.literal('generic'),
  params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).default({}),
});
export const GeometryParams = z.discriminatedUnion('type', [WallGeometry, OpeningGeometry, SlabGeometry, GenericGeometry]);
export type GeometryParams = z.infer<typeof GeometryParams>;

export const Element = z.object({
  id: Id,
  kind: ElementKind,
  classRef: CatalogRef,
  host: Id.optional(),
  geometry: GeometryParams,
  assembly: AssemblyRef.optional(),
  components: z.record(z.string(), ComponentValue).default({}),
  zones: z.array(Zone).optional(),
  condition: Condition.optional(),
  productRef: CatalogRef.optional(),
  tags: z.array(z.string()).optional(),
});
export type Element = z.infer<typeof Element>;

// ===== Roof (8.6, 7.4) =====
export const RoofSlopeStep = z.object({
  /** Height above eave level from which this slope applies. */
  fromHeight: Mm.nonnegative(),
  /** 0 = flat, 90 = vertical (gable). */
  slopeDeg: Deg.min(0).max(90),
});
export const RoofEdgeSpec = z.object({
  profile: z.array(RoofSlopeStep).min(1),
  overhang: Mm.nonnegative().default(0),
});
export type RoofEdgeSpec = z.infer<typeof RoofEdgeSpec>;

export const RoofShape = z.enum([
  'flat', 'mono-pitch', 'gable', 'hip', 'pyramid', 'half-hip', 'mansard', 'gable-kick-eave',
  'saltbox', 'butterfly', 'custom',
]);
export type RoofShape = z.infer<typeof RoofShape>;

export const RoofSpec = z.object({
  shape: RoofShape,
  /** Main pitch, degrees. */
  pitchDeg: Deg.min(0).max(75),
  /** Eave overhang (sides with slope). */
  eaveOverhang: Mm.nonnegative().default(400),
  /** Verge overhang (gable sides). */
  vergeOverhang: Mm.nonnegative().default(300),
  /** Index of the footprint edge the ridge runs parallel to (gable / half-hip / mono-pitch low side). */
  ridgeEdge: z.number().int().nonnegative().default(0),
  halfHipHeight: Mm.nonnegative().optional(),
  mansard: z.object({ breakHeight: Mm.positive(), upperSlopeDeg: Deg.min(0).max(75) }).optional(),
  /** Explicit per-edge specs; required for shape 'custom', overrides presets otherwise. */
  edges: z.array(RoofEdgeSpec).optional(),
  /** Absolute level of the wall plate (top of the wall the roof bears on), mm; defaults from the storeys. */
  eaveElevation: Mm.optional(),
  thickness: Mm.positive().default(300),
  assembly: AssemblyRef.optional(),
  covering: ComponentValue.optional(),
  components: z.record(z.string(), ComponentValue).default({}),
});
export type RoofSpec = z.infer<typeof RoofSpec>;

// ===== Spaces, storeys, volumes, buildings =====
export const SpaceFinishes = z.object({
  floor: ZoneFinish.optional(),
  walls: ZoneFinish.optional(),
  ceiling: ZoneFinish.optional(),
  skirting: ZoneFinish.optional(),
  zones: z.array(Zone).optional(),
});
export const CeilingSpec = z.object({
  shape: z.enum(['flat', 'sloped', 'cathedral', 'tray', 'coffered', 'vaulted', 'stepped', 'dropped-zone']),
  params: z.record(z.string(), z.number()).optional(),
});
export const Space = z.object({
  id: Id,
  name: z.string(),
  use: CatalogRef,
  boundary: Polygon,
  finishes: SpaceFinishes.default({}),
  ceilingShape: CeilingSpec.optional(),
});
export type Space = z.infer<typeof Space>;

export const StoreyKind = z.enum(['basement', 'semi-basement', 'ground', 'upper', 'attic-habitable', 'attic-cold']);
export const Storey = z.object({
  id: Id,
  name: z.string().optional(),
  kind: StoreyKind,
  elevation: Mm,
  height: Mm.positive(),
  kneeWall: Mm.nonnegative().optional(),
  spaces: z.array(Space).default([]),
});
export type Storey = z.infer<typeof Storey>;

export const Volume = z.object({
  id: Id,
  role: z.enum(['main', 'wing', 'annex', 'bay', 'garage', 'porch', 'dormer-body']),
  footprint: Polygon,
  storeyIds: z.array(Id),
  roof: RoofSpec,
});
export type Volume = z.infer<typeof Volume>;

export const FacadeLayout = z.object({
  /** Facade zones applied to all exterior walls unless overridden on the element. */
  zones: z.array(Zone).default([]),
  plinth: z.object({ height: Mm.nonnegative(), finish: ZoneFinish.optional() }).optional(),
});
export type FacadeLayout = z.infer<typeof FacadeLayout>;

export const Building = z.object({
  id: Id,
  name: z.string().optional(),
  use: CatalogRef,
  yearBuilt: z.number().int().min(1000).max(2100).optional(),
  yearRenovated: z.number().int().min(1000).max(2100).optional(),
  placement: z.object({ origin: Vec2, rotationDeg: Deg, baseElevation: Mm }),
  volumes: z.array(Volume),
  storeys: z.array(Storey).min(1),
  elements: z.array(Element),
  facade: FacadeLayout.default({ zones: [] }),
});
export type Building = z.infer<typeof Building>;

// ===== Site =====
export const Terrain = z.object({
  kind: z.enum(['flat', 'slope', 'heightfield']),
  slope: z.object({ directionDeg: Deg, percent: z.number() }).optional(),
  heightfield: z.object({ resolution: Mm.positive(), heights: z.array(z.number()), cols: z.number().int().positive() }).optional(),
  groundCover: z.array(ZoneFinish).default([]),
});
export const SiteContext = z.object({
  street: z.object({ side: z.number().int().nonnegative(), surface: CatalogRef }).optional(),
  neighbors: z.array(z.object({ footprint: Polygon, height: Mm.positive(), style: CatalogRef.optional() })).default([]),
  horizon: CatalogRef.optional(),
});
export const SiteElement = z.object({
  id: Id,
  kind: ElementKind,
  classRef: CatalogRef,
  path: z.array(Vec2).optional(),
  position: Vec2.optional(),
  props: z.record(z.string(), PropValue).default({}),
  components: z.record(z.string(), ComponentValue).default({}),
});
export const Site = z.object({
  boundary: Polygon,
  northAngle: Deg,
  geo: z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).optional(),
  terrain: Terrain,
  context: SiteContext.default({ neighbors: [] }),
  elements: z.array(SiteElement).default([]),
});
export type Site = z.infer<typeof Site>;

// ===== Project root =====
export const Variant = z.object({
  id: Id,
  name: z.string(),
  parentId: Id.optional(),
  site: Site,
  buildings: z.array(Building).min(1),
  condition: Condition,
  stylePackIds: z.array(CatalogRef).default([]),
});
export type Variant = z.infer<typeof Variant>;

export const Project = z.object({
  id: Id,
  schemaVersion: z.number().int().positive(),
  catalogVersion: z.string().min(1),
  region: Region,
  units: z.enum(['metric', 'imperial']),
  codeSet: z.array(z.string()).default([]),
  variants: z.array(Variant).min(1),
  activeVariantId: Id,
  meta: z.object({
    title: z.string(),
    sourceUrl: z.string().url().optional(),
    createdAt: z.string(),
    archetype: z.string().optional(),
  }),
});
export type Project = z.infer<typeof Project>;
/** Input shape (before defaults are applied). */
export type ProjectInput = z.input<typeof Project>;
