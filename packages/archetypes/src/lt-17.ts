/**
 * LT-17 — modern barnhouse (2018+), plan 18.1.
 * Long narrow plan, steep gable roof without overhangs, standing-seam steel, timber-frame walls
 * with vertical boards, full-height glazing in the gable end.
 */
import type { ProjectInput } from '@hc/schema';
import { ElementList, finish, grow, project, pt, rect } from './helpers.ts';

export interface LT17Params {
  width: number;
  depth: number;
  pitchDeg: number;
  groundHeight: number;
  kneeWall: number;
  plinth: number;
  wallAssembly: string;
  wallOuter: number;
  cladding: string;
  covering: string;
  roofColor: string;
  windowColor: string;
  year: number;
}

export const LT17_DEFAULTS: LT17Params = {
  width: 16000, depth: 7000, pitchDeg: 45, groundHeight: 2900, kneeWall: 400, plinth: 300,
  wallAssembly: 'assembly.wall.timber-frame-200@1', wallOuter: 171.5, cladding: 'material.wood.thermo-pine',
  covering: 'standing-seam.steel', roofColor: 'RAL7016', windowColor: 'RAL7016', year: 2023,
};

export const LT17_META = {
  id: 'LT-17', region: 'LT', period: '2010+',
  title: { lt: 'Modernus barnhouse', en: 'Modern barnhouse' },
  years: [2018, 2026] as [number, number],
  ranges: { width: [12000, 22000], depth: [6000, 8500], pitchDeg: [40, 50] },
  recognition: ['long narrow gable volume', 'no eaves or verges', 'standing-seam roof', 'vertical timber cladding', 'glazed gable end'],
};

export function buildLT17(input: Partial<LT17Params> = {}): ProjectInput {
  const p = { ...LT17_DEFAULTS, ...input };
  const { width: W, depth: D } = p;
  const axis = rect(0, 0, W, D);
  const el0 = p.plinth;
  const el1 = el0 + p.groundHeight;
  const e = new ElementList();
  const win = { material: 'alu', colorOutside: p.windowColor, colorInside: p.windowColor };
  const clad = (id: string) => ({ ...e.items.find((x) => x.id === id)!, assembly: { assemblyId: p.wallAssembly, overrides: [{ index: 0, materialId: `${p.cladding}@1` }] } });

  e.ring('W0', 'S0', axis, p.wallAssembly, [p.groundHeight, p.groundHeight, p.groundHeight, p.groundHeight])
    .ring('W1', 'S1', axis, p.wallAssembly, [p.kneeWall, 'roof', p.kneeWall, 'roof'])
    .wall('W0-p1', 'S0', pt(Math.round(W * 0.55), 0), pt(Math.round(W * 0.55), D), 'assembly.wall.partition-plasterboard-100@1', p.groundHeight)
    .wall('W1-p1', 'S1', pt(Math.round(W * 0.55), 0), pt(Math.round(W * 0.55), D), 'assembly.wall.partition-plasterboard-100@1', 'roof');
  // vertical cladding of the chosen timber on every external wall
  for (let i = 0; i < e.items.length; i++) if (/^W[01]\d$/.test(e.items[i]!.id)) e.items[i] = clad(e.items[i]!.id);

  const gableTop = (u: number) => (p.kneeWall + (D / 2 - Math.abs(u - D / 2)) * Math.tan((p.pitchDeg * Math.PI) / 180));
  const gw = Math.min(D - 1600, 4200);
  e.window('O0-1', 'W02', D / 2, gw, 2500, 100, { ...win, sections: 3 }, 'ig-3')
    .door('D0-1', 'W01', Math.round(W * 0.62), 1000, 2400, { colorOutside: p.windowColor })
    .window('O0-2', 'W01', Math.round(W * 0.2), 2400, 1400, 900, win, 'ig-3')
    .window('O0-3', 'W01', Math.round(W * 0.85), 1200, 1400, 900, win, 'ig-3')
    .door('D0-2', 'W03', Math.round(W * 0.3), 2400, 2400, { type: 'lift-slide-glass', colorOutside: p.windowColor })
    .window('O0-4', 'W03', Math.round(W * 0.75), 1200, 1400, 900, win, 'ig-3')
    .window('O0-5', 'W04', D / 2, 1000, 1400, 900, win, 'ig-3');
  // attic gable glazing: as wide as the gable allows at its sill and head
  const head = Math.min(gableTop(D / 2 - 900) - 300, 3000);
  e.window('O1-1', 'W12', D / 2, 1800, head - 200, 200, { ...win, sections: 2 }, 'ig-3')
    .window('O1-2', 'W14', D / 2, 1000, Math.min(1400, head - 700), 700, win, 'ig-3')
    // roof windows on the back slope of the attic
    .skylight('RW-1', Math.round(W * 0.2), Math.round(D * 0.72))
    .skylight('RW-2', Math.round(W * 0.38), Math.round(D * 0.72))
    .slab('SL-0', 'S0', axis, 'assembly.slab.ground-underfloor-heating@1')
    .slab('SL-1', 'S1', axis, 'assembly.slab.timber-joists-modern@1');

  return project({
    id: 'archetype-lt-17', title: 'LT-17 Modernus barnhouse', archetype: 'LT-17', year: p.year,
    site: rect(-10000, -12000, W + 10000, D + 20000),
    storeys: [
      { id: 'S0', name: '1 aukštas', kind: 'ground', elevation: el0, height: p.groundHeight, spaces: [] },
      { id: 'S1', name: 'Mansarda', kind: 'attic-habitable', elevation: el1, height: 3000, kneeWall: p.kneeWall, spaces: [] },
    ],
    volumes: [{
      id: 'main', role: 'main', footprint: grow(axis, p.wallOuter), storeyIds: ['S0', 'S1'],
      roof: {
        shape: 'gable', pitchDeg: p.pitchDeg, ridgeEdge: 0, eaveOverhang: 0, vergeOverhang: 0, thickness: 300,
        assembly: { assemblyId: 'assembly.roof.standing-seam-deck@1' },
        covering: { classRef: 'roof.covering@1', props: { type: p.covering, color: p.roofColor } },
        components: {},
      },
    }],
    elements: e.items,
    zones: [
      // vertical boards all round (plan 9.2 "vertikalios lentos"), 145 mm wide with 8 mm dark gaps
      { id: 'cladding', priority: 0, shape: { kind: 'whole' }, finish: finish('wood.thermo', { pattern: { id: 'pattern.board.vertical', w: 145, h: 4000, joint: 8 } }) },
    ],
  });
}
