/**
 * LT-08 — Soviet-era individual house with a habitable attic (1965–1985), plan 18.1.
 * Silicate (or red) brick walls, two storeys (ground + mansard attic), basement,
 * reinforced-concrete entrance canopy, asbestos-cement slate gable roof.
 *
 * The archetype is a parametric builder: every dimension a user would typically change is a parameter,
 * the result is a plain project JSON (decisions only; geometry is derived).
 */
import type { Element, ProjectInput } from '@hc/schema';

export interface LT08Params {
  /** Axis-to-axis (core-centre) dimensions of the external walls, mm. */
  width: number;
  depth: number;
  pitchDeg: number;
  kneeWall: number;
  groundHeight: number;
  atticHeight: number;
  basementHeight: number;
  /** Height of the ground floor above terrain (plinth), mm. */
  plinth: number;
  wallAssembly: string;
  /** Structural (core) thickness of the external wall assembly, mm: the roof footprint follows the outer face. */
  wallCore: number;
  basementAssembly: string;
  partitionAssembly: string;
  covering: string;
  year: number;
}

export const LT08_DEFAULTS: LT08Params = {
  width: 10000,
  depth: 9000,
  pitchDeg: 42,
  kneeWall: 1000,
  groundHeight: 2800,
  atticHeight: 2500,
  basementHeight: 2300,
  plinth: 600,
  wallAssembly: 'assembly.wall.silicate-brick-510@1',
  wallCore: 510,
  basementAssembly: 'assembly.wall.fbs-basement-soviet@1',
  partitionAssembly: 'assembly.wall.partition-brick-120@1',
  covering: 'asbestos-corrugated',
  year: 1976,
};

/** Typical bounds used by the template gallery and AI import (plan 18.5). */
export const LT08_META = {
  id: 'LT-08',
  region: 'LT',
  period: '1960-1992',
  title: { lt: 'Sovietinis individualus namas su mansarda', en: 'Soviet-era individual house with habitable attic' },
  years: [1965, 1985] as [number, number],
  ranges: { width: [8000, 12000], depth: [7500, 11000], pitchDeg: [35, 50], kneeWall: [600, 1400] },
  recognition: ['silicate or red brick', 'steep gable roof with asbestos slate', 'small gable windows in the attic', 'concrete entrance canopy', 'high plinth with basement windows'],
};

const pt = (x: number, y: number) => ({ x, y });

export function buildLT08(input: Partial<LT08Params> = {}): ProjectInput {
  const p = { ...LT08_DEFAULTS, ...input };
  const { width: W, depth: D } = p;
  const half = p.wallCore / 2; // axis = core centre
  const ext = [pt(-half, -half), pt(W + half, -half), pt(W + half, D + half), pt(-half, D + half)];
  const axis = [pt(0, 0), pt(W, 0), pt(W, D), pt(0, D)];

  const elB = -p.basementHeight + p.plinth;
  const el0 = p.plinth;
  const el1 = el0 + p.groundHeight;

  const elements: Element[] = [];
  const wall = (id: string, storeyId: string, a: { x: number; y: number }, b: { x: number; y: number }, assembly: string, height: number | 'roof'): void => {
    elements.push({
      id, kind: 'wall', classRef: 'wall.system@1',
      geometry: { type: 'wall', start: a, end: b, storeyId, height, axisRef: 'core-center', baseOffset: 0 },
      assembly: { assemblyId: assembly },
      components: {},
    } as Element);
  };
  const ring = (prefix: string, storeyId: string, assembly: string, heights: (number | 'roof')[]) => {
    axis.forEach((a, i) => wall(`${prefix}${i + 1}`, storeyId, a, axis[(i + 1) % 4]!, assembly, heights[i]!));
  };
  // walls: 1 = front (street, y=0), 2 = right gable, 3 = back, 4 = left gable
  ring('WB', 'SB', p.basementAssembly, [p.basementHeight, p.basementHeight, p.basementHeight, p.basementHeight]);
  ring('W0', 'S0', p.wallAssembly, [p.groundHeight, p.groundHeight, p.groundHeight, p.groundHeight]);
  ring('W1', 'S1', p.wallAssembly, [p.kneeWall, 'roof', p.kneeWall, 'roof']);
  // interior: load-bearing spine + one cross partition on the ground floor, attic partition
  const spineY = Math.round(D * 0.55);
  wall('W0-spine', 'S0', pt(0, spineY), pt(W, spineY), p.partitionAssembly, p.groundHeight);
  wall('W0-cross', 'S0', pt(Math.round(W * 0.45), 0), pt(Math.round(W * 0.45), spineY), p.partitionAssembly, p.groundHeight);
  wall('W1-cross', 'S1', pt(Math.round(W / 2), 0), pt(Math.round(W / 2), D), p.partitionAssembly, 'roof');

  const window = (id: string, host: string, offset: number, width: number, height: number, sill: number, sections?: number) => {
    elements.push({
      id, kind: 'window', classRef: 'window@1', host,
      geometry: { type: 'opening', offset, width, height, sillHeight: sill, shape: 'rectangle' },
      components: {
        frame: { classRef: 'window.frame@4', props: { material: 'wood', colorOutside: 'RAL9010', colorInside: 'RAL9010', ...(sections ? { sections } : {}) } },
        glazing: { classRef: 'window.glazing@1', props: { panes: 2 } },
      },
    } as Element);
  };
  // ground floor (u measured from the wall start along its axis)
  const doorU = Math.round(W * 0.45) + 900;
  window('O0-1', 'W01', Math.round(W * 0.2), 1500, 1450, 850, 2);
  elements.push({
    id: 'D0-1', kind: 'door', classRef: 'exterior-door@1', host: 'W01',
    geometry: { type: 'opening', offset: doorU, width: 1000, height: 2100, sillHeight: 0, shape: 'rectangle' },
    components: { leaf: { classRef: 'exterior-door@1', props: { colorOutside: 'RAL8017' } } },
  } as Element);
  window('O0-2', 'W01', Math.round(W * 0.8), 1500, 1450, 850, 2);
  window('O0-3', 'W02', Math.round(D * 0.3), 1200, 1450, 850);
  window('O0-4', 'W02', Math.round(D * 0.75), 900, 1200, 1100);
  window('O0-5', 'W03', Math.round(W * 0.3), 1500, 1450, 850, 2);
  window('O0-6', 'W03', Math.round(W * 0.75), 600, 900, 1350);
  window('O0-7', 'W04', Math.round(D * 0.5), 1200, 1450, 850);
  // Soviet double-sash windows with a fixed fanlight above
  for (const e of elements) if (['O0-1', 'O0-2', 'O0-5'].includes(e.id)) e.components.layout = { classRef: 'window.layout@1', props: { type: 'transom', transomHeight: 380 } } as never;
  // attic gable windows
  window('O1-1', 'W12', Math.round(D * 0.5), 1200, 1200, 900, 2);
  window('O1-2', 'W14', Math.round(D * 0.5), 1200, 1200, 900, 2);
  // basement strip windows just above the terrain
  window('OB-1', 'WB1', Math.round(W * 0.2), 800, 400, p.basementHeight - p.plinth + 50);
  window('OB-2', 'WB3', Math.round(W * 0.7), 800, 400, p.basementHeight - p.plinth + 50);

  // slabs: basement floor, ground floor, attic floor
  const slab = (id: string, storeyId: string, assembly: string) => elements.push({
    id, kind: 'slab', classRef: 'slab@1',
    geometry: { type: 'slab', storeyId, outline: axis, holes: [], topOffset: 0 },
    assembly: { assemblyId: assembly },
    components: {},
  } as Element);
  slab('SL-B', 'SB', 'assembly.slab.ground-on-earth-soviet@1');
  slab('SL-0', 'S0', 'assembly.slab.hollowcore-soviet-linoleum@1');
  slab('SL-1', 'S1', 'assembly.slab.timber-joists@1');

  // brick chimney on the load-bearing spine, through the ridge
  elements.push({
    id: 'CH-1', kind: 'chimney', classRef: 'roof.chimney@1',
    geometry: { type: 'generic', params: { x: Math.round(W * 0.3), y: Math.round(D / 2) } },
    components: { chimney: { classRef: 'roof.chimney@1', props: { type: 'brick.red', width: 510, depth: 510, heightAboveRidge: 600, cap: 'metal-cap' } } },
  } as Element);

  // reinforced-concrete entrance canopy above the door
  elements.push({
    id: 'C-1', kind: 'canopy', classRef: 'outdoor-space.entrance-canopy@1',
    geometry: { type: 'generic', params: { x0: doorU - 1000, y0: -half - 1200, x1: doorU + 1000, y1: -half, zTop: el0 + 2500, thickness: 120, material: 'material.concrete.reinforced-c25' } },
    components: {},
  } as Element);

  return {
    id: 'archetype-lt-08',
    schemaVersion: 1,
    catalogVersion: '2026.12.0',
    region: 'LT',
    units: 'metric',
    codeSet: ['LT-STR'],
    variants: [{
      id: 'existing',
      name: 'Esama būklė',
      site: { boundary: [pt(-8000, -10000), pt(W + 12000, -10000), pt(W + 12000, D + 25000), pt(-8000, D + 25000)], northAngle: 0, terrain: { kind: 'flat', groundCover: [] }, context: { neighbors: [] } },
      condition: { age: '40y+', maintenance: 'maintained', completion: 'finished' },
      buildings: [{
        id: 'house',
        name: 'Gyvenamasis namas',
        use: 'building.use@1',
        yearBuilt: p.year,
        placement: { origin: pt(0, 0), rotationDeg: 0, baseElevation: 0 },
        storeys: [
          { id: 'SB', name: 'Rūsys', kind: 'basement', elevation: elB, height: p.basementHeight, spaces: [] },
          { id: 'S0', name: '1 aukštas', kind: 'ground', elevation: el0, height: p.groundHeight, spaces: [] },
          { id: 'S1', name: 'Mansarda', kind: 'attic-habitable', elevation: el1, height: p.atticHeight, kneeWall: p.kneeWall, spaces: [] },
        ],
        volumes: [{
          id: 'main', role: 'main', footprint: ext, storeyIds: ['SB', 'S0', 'S1'],
          roof: {
            shape: 'gable', pitchDeg: p.pitchDeg, ridgeEdge: 0, eaveOverhang: 450, vergeOverhang: 250, thickness: 250,
            assembly: { assemblyId: 'assembly.roof.rafters-insulated-200@1' },
            covering: { classRef: 'roof.covering@1', props: { type: p.covering } },
            components: {
              gutter: { classRef: 'roof.gutter@1', props: { type: 'steel-galvanized', color: 'RAL9006', size: 125, downpipeDiameter: 90 } },
              eave: { classRef: 'roof.eave@1', props: { fascia: 'board', fasciaColor: 'RAL8017', fasciaHeight: 200 } },
            },
          },
        }],
        elements,
        facade: {
          zones: [
            // rendered grey plinth below the ground floor, exposed silicate brick above
            { id: 'plinth', priority: 10, shape: { kind: 'height-band', from: -1000, to: p.plinth }, finish: { finishClass: 'facade.finish@1', props: { type: 'render.cement' } } },
          ],
        },
      }],
    }],
    activeVariantId: 'existing',
    meta: { title: 'LT-08 Sovietinis individualus namas su mansarda', createdAt: '2026-12-07T00:00:00Z', archetype: 'LT-08' },
  } as unknown as ProjectInput;
}
