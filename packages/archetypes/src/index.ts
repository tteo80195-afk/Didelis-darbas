import { buildLT08, LT08_DEFAULTS, LT08_META } from './lt-08.ts';

export { buildLT08, LT08_DEFAULTS, LT08_META };
export type { LT08Params } from './lt-08.ts';

/** Registry used by the template gallery (plan 18). */
export const ARCHETYPES = {
  'LT-08': { meta: LT08_META, build: buildLT08, defaults: LT08_DEFAULTS },
} as const;
export type ArchetypeId = keyof typeof ARCHETYPES;
