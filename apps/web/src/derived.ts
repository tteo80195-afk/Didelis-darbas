import { useMemo } from 'react';
import { deriveModel, type DerivedModel } from '@hc/geometry';
import { useStore } from './store.ts';
import { resolver } from './catalog.ts';

/** The derived model is recomputed from the project on every change (plan 5.1: nothing derived is stored). */
export function useDerived(): DerivedModel {
  const project = useStore((s) => s.project);
  return useMemo(() => deriveModel(project, resolver), [project]);
}
