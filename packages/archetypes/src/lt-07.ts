/**
 * LT-07 — post-war brick "kolkhoz" house (1950–1965), plan 18.1.
 * One storey with a cold attic, exposed silicate brick, steep asbestos-slate gable roof,
 * small timber entrance porch with its own gable roof abutting the front wall.
 */
import type { ProjectInput } from '@hc/schema';
import { ElementList, eaveComponents, grow, project, pt, rect } from './helpers.ts';

export interface LT07Params {
  width: number;
  depth: number;
  pitchDeg: number;
  groundHeight: number;
  plinth: number;
  wallAssembly: string;
  wallCore: number;
  porch: boolean;
  covering: string;
  year: number;
}

export const LT07_DEFAULTS: LT07Params = {
  width: 10000, depth: 8000, pitchDeg: 45, groundHeight: 2800, plinth: 450,
  wallAssembly: 'assembly.wall.silicate-brick-510@1', wallCore: 510, porch: true,
  covering: 'asbestos-corrugated', year: 1958,
};

export const LT07_META = {
  id: 'LT-07', region: 'LT', period: '1940-1959',
  title: { lt: 'Pokario mūrinis „kolchozo“ namas', en: 'Post-war brick kolkhoz house' },
  years: [1950, 1965] as [number, number],
  ranges: { width: [8000, 12000], depth: [6500, 9500], pitchDeg: [38, 50] },
  recognition: ['single storey of exposed silicate brick', 'steep gable roof with asbestos slate', 'small timber porch at the entrance', 'low plinth'],
};

export function buildLT07(input: Partial<LT07Params> = {}): ProjectInput {
  const p = { ...LT07_DEFAULTS, ...input };
  const { width: W, depth: D } = p;
  const half = p.wallCore / 2;
  const axis = rect(0, 0, W, D);
  const el0 = p.plinth;
  const elA = el0 + p.groundHeight;
  const e = new ElementList();
  const wood = { material: 'wood', colorOutside: 'RAL9010', colorInside: 'RAL9010' };

  e.ring('W0', 'S0', axis, p.wallAssembly, [p.groundHeight, p.groundHeight, p.groundHeight, p.groundHeight])
    .ring('WA', 'SA', axis, p.wallAssembly, [null, 'roof', null, 'roof'])
    .wall('W0-spine', 'S0', pt(0, Math.round(D * 0.5)), pt(W, Math.round(D * 0.5)), 'assembly.wall.partition-brick-120@1', p.groundHeight)
    .wall('W0-cross', 'S0', pt(Math.round(W * 0.6), 0), pt(Math.round(W * 0.6), Math.round(D * 0.5)), 'assembly.wall.partition-brick-120@1', p.groundHeight);

  const doorU = Math.round(W * 0.45);
  e.window('O0-1', 'W01', Math.round(W * 0.18), 1200, 1350, 800, { ...wood, sections: 2 }, 'double-separate-sash')
    .door('D0-1', 'W01', doorU, 900, 2050, { material: 'wood', colorOutside: 'RAL8017' })
    .window('O0-2', 'W01', Math.round(W * 0.8), 1200, 1350, 800, { ...wood, sections: 2 }, 'double-separate-sash')
    .window('O0-3', 'W02', Math.round(D * 0.3), 1200, 1350, 800, { ...wood, sections: 2 }, 'double-separate-sash')
    .window('O0-4', 'W03', Math.round(W * 0.3), 1200, 1350, 800, { ...wood, sections: 2 }, 'double-separate-sash')
    .window('O0-5', 'W03', Math.round(W * 0.75), 600, 800, 1300, wood, 'double-separate-sash')
    .window('O0-6', 'W04', Math.round(D * 0.65), 1200, 1350, 800, { ...wood, sections: 2 }, 'double-separate-sash')
    .window('OA-1', 'WA2', Math.round(D * 0.5), 600, 800, 700, wood, 'single')
    .window('OA-2', 'WA4', Math.round(D * 0.5), 600, 800, 700, wood, 'single')
    .slab('SL-0', 'S0', axis, 'assembly.slab.ground-on-earth-soviet@1')
    .slab('SL-A', 'SA', axis, 'assembly.slab.timber-joists@1')
    // rural look: white board surrounds everywhere, green ledged shutters on the street windows
    .dress(['O0-1', 'O0-2', 'O0-3', 'O0-4', 'O0-5', 'O0-6'], { trim: { type: 'window-surround.wood-flat', color: 'RAL9010', width: 110 } })
    .dress(['O0-1', 'O0-2'], { shutters: { type: 'board-ledged', color: 'RAL6005' } })
    .dress(['O0-1', 'O0-2', 'O0-3', 'O0-4', 'O0-6'], { transom: 350 })
    .chimney('CH-1', Math.round(W * 0.6), Math.round(D * 0.5));

  const volumes: object[] = [{
    id: 'main', role: 'main', footprint: grow(axis, half), storeyIds: ['S0', 'SA'],
    roof: {
      shape: 'gable', pitchDeg: p.pitchDeg, ridgeEdge: 0, eaveOverhang: 400, vergeOverhang: 250, thickness: 200,
      assembly: { assemblyId: 'assembly.roof.asbestos-cold-soviet@1' },
      covering: { classRef: 'roof.covering@1', props: { type: p.covering } },
      components: eaveComponents({ gutter: { type: 'steel-galvanized', color: 'RAL9006' }, fascia: { color: 'RAL9010' } }),
    },
  }];

  if (p.porch) {
    // timber porch: axis 2.4 x 2.0 m in front of the door, side walls T-join the main front wall
    const px0 = doorU - 1200, px1 = doorU + 1200, py = -2000, core = 180;
    const porchWall = 'assembly.wall.log-180-board-clad@1';
    e.wall('WP1', 'S0', pt(px0, py), pt(px1, py), porchWall, 'roof')
      .wall('WP2', 'S0', pt(px1, py), pt(px1, 0), porchWall, 'roof')
      .wall('WP3', 'S0', pt(px0, 0), pt(px0, py), porchWall, 'roof')
      .door('DP-1', 'WP1', 1200, 900, 2000, { material: 'wood', colorOutside: 'RAL8017' })
      .slab('SL-P', 'S0', rect(px0, py, px1, 0), 'assembly.slab.ground-on-earth-soviet@1', -150);
    volumes.push({
      id: 'porch', role: 'porch', footprint: rect(px0 - core / 2, py - core / 2, px1 + core / 2, -half), storeyIds: ['S0'],
      roof: {
        shape: 'gable', pitchDeg: 40, ridgeEdge: 1, eaveOverhang: 300, vergeOverhang: 200, thickness: 150, eaveElevation: el0 + 2300,
        covering: { classRef: 'roof.covering@1', props: { type: p.covering } },
        components: {},
      },
    });
  }

  return project({
    id: 'archetype-lt-07', title: 'LT-07 Pokario mūrinis „kolchozo“ namas', archetype: 'LT-07', year: p.year,
    site: rect(-8000, -12000, W + 10000, D + 20000),
    condition: { age: '40y+', maintenance: 'worn', completion: 'finished' },
    storeys: [
      { id: 'S0', name: '1 aukštas', kind: 'ground', elevation: el0, height: p.groundHeight, spaces: [] },
      { id: 'SA', name: 'Pastogė', kind: 'attic-cold', elevation: elA, height: 2500, kneeWall: 0, spaces: [] },
    ],
    volumes,
    elements: e.items,
  });
}
