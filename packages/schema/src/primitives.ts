import { z } from 'zod';

/** ULID-like identifier (we accept any non-empty token so that hand-written fixtures stay readable). */
export const Id = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, 'Id must be [A-Za-z0-9_-]');
export type Id = z.infer<typeof Id>;

/** Reference to a catalog entry with version, e.g. "window.frame.pvc@3". */
export const CATALOG_REF_RE = /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)*@\d+$/;
export const CatalogRef = z.string().regex(CATALOG_REF_RE, 'CatalogRef must look like "domain.element.component@1"');
export type CatalogRef = z.infer<typeof CatalogRef>;

export const Region = z.enum(['LT', 'DE', 'US', 'GENERIC']);
export type Region = z.infer<typeof Region>;

/** All internal lengths are millimetres. Imperial units exist only in the UI layer. */
export const Mm = z.number().finite();
export type Mm = number;
export const Deg = z.number().finite();
export type Deg = number;

export const Vec2 = z.object({ x: Mm, y: Mm });
export type Vec2 = z.infer<typeof Vec2>;
export const Vec3 = z.object({ x: Mm, y: Mm, z: Mm });
export type Vec3 = z.infer<typeof Vec3>;

export const Polygon = z.array(Vec2).min(3, 'Polygon needs at least 3 points');
export type Polygon = z.infer<typeof Polygon>;

export const ColorValue = z.object({
  system: z.enum(['RAL', 'NCS', 'RGB', 'MANUFACTURER', 'WOOD_STAIN']),
  code: z.string().min(1),
  finish: z.enum(['matte', 'satin', 'gloss', 'textured']).optional(),
});
export type ColorValue = z.infer<typeof ColorValue>;

export const TextureTransform = z.object({
  rotationDeg: Deg.optional(),
  offset: Vec2.optional(),
  scale: z.number().positive().optional(),
});
export type TextureTransform = z.infer<typeof TextureTransform>;

export const MaterialRef = z.object({
  materialId: CatalogRef,
  transform: TextureTransform.optional(),
  variantSeed: z.number().int().optional(),
});
export type MaterialRef = z.infer<typeof MaterialRef>;

export const PropValue = z.union([z.string(), z.number(), z.boolean(), MaterialRef, ColorValue]);
export type PropValue = z.infer<typeof PropValue>;
