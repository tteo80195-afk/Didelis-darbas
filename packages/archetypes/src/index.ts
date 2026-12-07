import type { ProjectInput } from '@hc/schema';
import { buildLT07, LT07_DEFAULTS, LT07_META } from './lt-07.ts';
import { buildLT08, LT08_DEFAULTS, LT08_META } from './lt-08.ts';
import { buildLT16, LT16_DEFAULTS, LT16_META } from './lt-16.ts';
import { buildLT17, LT17_DEFAULTS, LT17_META } from './lt-17.ts';

export { buildLT07, LT07_DEFAULTS, LT07_META, buildLT08, LT08_DEFAULTS, LT08_META, buildLT16, LT16_DEFAULTS, LT16_META, buildLT17, LT17_DEFAULTS, LT17_META };
export type { LT07Params } from './lt-07.ts';
export type { LT08Params } from './lt-08.ts';
export type { LT16Params } from './lt-16.ts';
export type { LT17Params } from './lt-17.ts';
export * from './helpers.ts';

export interface ArchetypeMeta {
  id: string;
  region: string;
  period: string;
  title: { lt: string; en: string };
  years: [number, number];
  ranges: Record<string, number[]>;
  recognition: string[];
}

export interface ArchetypeEntry {
  meta: ArchetypeMeta;
  defaults: Record<string, unknown>;
  build: (params?: Record<string, unknown>) => ProjectInput;
}

/** Registry used by the template gallery (plan 18). */
export const ARCHETYPES: Record<string, ArchetypeEntry> = {
  'LT-07': { meta: LT07_META, defaults: { ...LT07_DEFAULTS }, build: (p) => buildLT07(p) },
  'LT-08': { meta: LT08_META, defaults: { ...LT08_DEFAULTS }, build: (p) => buildLT08(p) },
  'LT-16': { meta: LT16_META, defaults: { ...LT16_DEFAULTS }, build: (p) => buildLT16(p) },
  'LT-17': { meta: LT17_META, defaults: { ...LT17_DEFAULTS }, build: (p) => buildLT17(p) },
};
export type ArchetypeId = keyof typeof ARCHETYPES;
