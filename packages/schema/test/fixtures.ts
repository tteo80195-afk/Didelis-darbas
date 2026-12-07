import type { ProjectInput } from '../src/index.ts';

export function rect(w: number, d: number) {
  return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }];
}

export function makeProject(): ProjectInput {
  return {
    id: 'P1',
    schemaVersion: 1,
    catalogVersion: '2026.12.0',
    region: 'LT',
    units: 'metric',
    variants: [{
      id: 'A',
      name: 'Esama būklė',
      site: { boundary: rect(30000, 40000), northAngle: 0, terrain: { kind: 'flat' } },
      condition: { age: '40y+', maintenance: 'maintained', completion: 'finished' },
      buildings: [{
        id: 'B1',
        use: 'building.use.residential@1',
        placement: { origin: { x: 10000, y: 10000 }, rotationDeg: 0, baseElevation: 0 },
        storeys: [
          { id: 'S0', kind: 'ground', elevation: 0, height: 2900 },
          { id: 'S1', kind: 'attic-habitable', elevation: 2900, height: 2600, kneeWall: 1000 },
        ],
        volumes: [{ id: 'V1', role: 'main', footprint: rect(10000, 8000), storeyIds: ['S0', 'S1'], roof: { shape: 'gable', pitchDeg: 45 } }],
        elements: [
          {
            id: 'W1', kind: 'wall', classRef: 'wall.system@1',
            geometry: { type: 'wall', start: { x: 0, y: 0 }, end: { x: 10000, y: 0 }, storeyId: 'S0', height: 2900 },
            assembly: { assemblyId: 'assembly.wall.silicate-brick-510@1' },
          },
          {
            id: 'O1', kind: 'window', classRef: 'window@1', host: 'W1',
            geometry: { type: 'opening', offset: 2500, width: 1500, height: 1500, sillHeight: 850 },
            components: { frame: { classRef: 'window.frame@3', props: { material: 'wood', colorOutside: 'RAL9016' } } },
          },
        ],
      }],
    }],
    activeVariantId: 'A',
    meta: { title: 'LT-08 test', createdAt: '2026-12-07T00:00:00Z' },
  };
}
