/**
 * LT-16 — A++ single-storey house with a gable roof (2018+), plan 18.1.
 * Aerated-concrete block with mineral-wool ETICS, anthracite windows, standing-seam steel roof,
 * large terrace glazing, underfloor heating slab, timber deck.
 */
import type { ProjectInput } from '@hc/schema';
import { ElementList, eaveComponents, finish, grow, project, pt, rect } from './helpers.ts';

export interface LT16Params {
  width: number;
  depth: number;
  pitchDeg: number;
  wallHeight: number;
  plinth: number;
  wallAssembly: string;
  /** Distance from the wall axis to the outer face of the external wall (half core + insulation + render), mm. */
  wallOuter: number;
  covering: string;
  roofColor: string;
  windowColor: string;
  terrace: boolean;
  year: number;
}

export const LT16_DEFAULTS: LT16Params = {
  width: 15000, depth: 9500, pitchDeg: 30, wallHeight: 3000, plinth: 300,
  wallAssembly: 'assembly.wall.aac-wool-etics-150@1', wallOuter: 310,
  covering: 'standing-seam.steel', roofColor: 'RAL7016', windowColor: 'RAL7016', terrace: true, year: 2022,
};

export const LT16_META = {
  id: 'LT-16', region: 'LT', period: '2010+',
  title: { lt: 'A++ vieno aukšto namas su dvišlaičiu stogu', en: 'A++ single-storey house with gable roof' },
  years: [2018, 2026] as [number, number],
  ranges: { width: [11000, 20000], depth: [8000, 12000], pitchDeg: [20, 40] },
  recognition: ['single storey', 'white render with anthracite windows', 'standing-seam or steel-tile roof', 'large sliding terrace door', 'timber terrace'],
};

export function buildLT16(input: Partial<LT16Params> = {}): ProjectInput {
  const p = { ...LT16_DEFAULTS, ...input };
  const { width: W, depth: D } = p;
  const axis = rect(0, 0, W, D);
  const el0 = p.plinth;
  const elA = el0 + p.wallHeight;
  const e = new ElementList();
  const win = { material: 'pvc', colorOutside: p.windowColor, colorInside: 'RAL9016' };

  e.ring('W0', 'S0', axis, p.wallAssembly, [p.wallHeight, p.wallHeight, p.wallHeight, p.wallHeight])
    .ring('WA', 'SA', axis, p.wallAssembly, [null, 'roof', null, 'roof'])
    .wall('W0-spine', 'S0', pt(Math.round(W * 0.42), 0), pt(Math.round(W * 0.42), D), 'assembly.wall.internal-loadbearing-silicate-250@1', p.wallHeight)
    .wall('W0-p1', 'S0', pt(Math.round(W * 0.42), Math.round(D * 0.45)), pt(W, Math.round(D * 0.45)), 'assembly.wall.partition-aac-100@1', p.wallHeight)
    .wall('W0-p2', 'S0', pt(Math.round(W * 0.7), 0), pt(Math.round(W * 0.7), Math.round(D * 0.45)), 'assembly.wall.partition-aac-100@1', p.wallHeight);

  e.window('O0-1', 'W01', Math.round(W * 0.15), 1500, 1500, 900, win, 'ig-3')
    .window('O0-2', 'W01', Math.round(W * 0.32), 600, 2300, 200, win, 'ig-3')
    .door('D0-1', 'W01', Math.round(W * 0.5), 1100, 2300, { colorOutside: p.windowColor })
    .window('O0-3', 'W01', Math.round(W * 0.85), 1500, 1500, 900, win, 'ig-3')
    .window('O0-4', 'W02', Math.round(D * 0.25), 1200, 1500, 900, win, 'ig-3')
    .window('O0-5', 'W02', Math.round(D * 0.75), 1200, 1500, 900, win, 'ig-3')
    // W03 runs from x = W back to x = 0 (offsets are measured from its start): the sliding door opens onto
    // the terrace at x = 0.25 W, the living-room window sits at x = 0.7 W
    .door('D0-2', 'W03', Math.round(W * 0.75), 3000, 2300, { type: 'lift-slide-glass', colorOutside: p.windowColor })
    .window('O0-6', 'W03', Math.round(W * 0.3), 2400, 1500, 800, { ...win, sections: 2 }, 'ig-3')
    .window('O0-7', 'W04', Math.round(D * 0.5), 1500, 1500, 900, win, 'ig-3')
    .slab('SL-0', 'S0', axis, 'assembly.slab.ground-underfloor-heating@1')
    .slab('SL-A', 'SA', axis, 'assembly.slab.timber-joists-modern@1');

  if (p.terrace) e.box('T-1', 'terrace', 'outdoor-space.decking@1', 0, D + p.wallOuter, Math.round(W * 0.5), D + p.wallOuter + 3500, el0 - 20, 150, 'material.wood.thermo-pine');

  return project({
    id: 'archetype-lt-16', title: 'LT-16 A++ vieno aukšto namas su dvišlaičiu stogu', archetype: 'LT-16', year: p.year,
    site: rect(-10000, -12000, W + 10000, D + 20000),
    storeys: [
      { id: 'S0', name: '1 aukštas', kind: 'ground', elevation: el0, height: p.wallHeight, spaces: [] },
      { id: 'SA', name: 'Pastogė', kind: 'attic-cold', elevation: elA, height: 2500, kneeWall: 0, spaces: [] },
    ],
    volumes: [{
      id: 'main', role: 'main', footprint: grow(axis, p.wallOuter), storeyIds: ['S0', 'SA'],
      roof: {
        shape: 'gable', pitchDeg: p.pitchDeg, ridgeEdge: 0, eaveOverhang: 500, vergeOverhang: 400, thickness: 300,
        assembly: { assemblyId: 'assembly.roof.standing-seam-deck@1' },
        covering: { classRef: 'roof.covering@1', props: { type: p.covering, color: p.roofColor } },
        components: eaveComponents({ gutter: { type: 'steel-coated', color: p.roofColor }, fascia: { color: p.roofColor, kind: 'metal-clad' }, soffit: { color: p.roofColor } }),
      },
    }],
    elements: e.items,
    zones: [
      { id: 'render', priority: 0, shape: { kind: 'whole' }, finish: finish('render.silicone') },
      // dark plinth up to the floor level
      { id: 'plinth', priority: 10, shape: { kind: 'height-band', from: -1000, to: p.plinth }, finish: finish('render.silicone-dark') },
      // timber insert around the entrance (u along the front wall from its start, z absolute)
      {
        id: 'entrance', priority: 5, joint: 'shadow-gap',
        shape: { kind: 'polygon', wallId: 'W01', points: [pt(Math.round(W * 0.5) - 1400, p.plinth), pt(Math.round(W * 0.5) + 1400, p.plinth), pt(Math.round(W * 0.5) + 1400, el0 + p.wallHeight), pt(Math.round(W * 0.5) - 1400, el0 + p.wallHeight)] },
        finish: finish('wood.thermo', { pattern: { id: 'pattern.board.vertical', w: 120, h: 4000, joint: 10 } }),
      },
    ],
  });
}
