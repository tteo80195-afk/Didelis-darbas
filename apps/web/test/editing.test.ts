import { describe, expect, it } from 'vitest';
import { validateProject, type Building, type Project } from '@hc/schema';
import { ARCHETYPES } from '@hc/archetypes';
import { addOpening, addWall, deleteElement, isCorner, moveNode, moveOpening, snapPoint, wallsOf } from '../src/editing.ts';

const fresh = (id = 'LT-08'): Building => (validateProject(ARCHETYPES[id]!.build()).project as Project).variants[0]!.buildings[0]!;
const wall = (b: Building, id: string) => b.elements.find((e) => e.id === id)!.geometry as Extract<Building['elements'][number]['geometry'], { type: 'wall' }>;

describe('snapPoint', () => {
  const b = fresh();
  it('snaps to wall endpoints first', () => {
    expect(snapPoint(b, 'S0', { x: 120, y: -90 })).toMatchObject({ kind: 'endpoint', p: { x: 0, y: 0 } });
  });
  it('snaps onto a wall axis for T-joins', () => {
    expect(snapPoint(b, 'S0', { x: 2345, y: 180 })).toMatchObject({ kind: 'wall', p: { x: 2345, y: 0 } });
  });
  it('falls back to orthogonal and grid', () => {
    expect(snapPoint(b, 'S0', { x: 5023, y: 3020 }, { from: { x: 2000, y: 3000 } })).toMatchObject({ kind: 'ortho', p: { x: 5000, y: 3000 } });
    expect(snapPoint(b, 'S0', { x: 5023, y: 3377 })).toMatchObject({ kind: 'grid', p: { x: 5000, y: 3400 } });
  });
});

describe('moveNode', () => {
  it('moves both walls at a corner, the walls above and the roof footprint corner', () => {
    const b = fresh();
    expect(isCorner(b, 'S0', { x: 10000, y: 0 })).toBe(true);
    const fpBefore = b.volumes[0]!.footprint[1]!;
    moveNode(b, 'S0', { x: 10000, y: 0 }, { x: 11000, y: 0 });
    expect(wall(b, 'W01').end).toEqual({ x: 11000, y: 0 });
    expect(wall(b, 'W02').start).toEqual({ x: 11000, y: 0 });
    expect(wall(b, 'W11').end).toEqual({ x: 11000, y: 0 }); // attic storey follows
    expect(b.volumes[0]!.footprint[1]).toEqual({ x: fpBefore.x + 1000, y: fpBefore.y });
  });
  it('keeps openings fixed when the wall start moves', () => {
    const b = fresh();
    const o = b.elements.find((e) => e.id === 'O0-3')!; // on W02, which starts at (10000, 0)
    const before = (o.geometry as { offset: number }).offset;
    moveNode(b, 'S0', { x: 10000, y: 0 }, { x: 10000, y: -1000 });
    expect((o.geometry as { offset: number }).offset).toBe(before + 1000);
  });
  it('a T-join end is not a corner and leaves the footprint alone', () => {
    const b = fresh();
    const fp = structuredClone(b.volumes[0]!.footprint);
    const p = wall(b, 'W0-cross').start;
    expect(isCorner(b, 'S0', p)).toBe(false);
    moveNode(b, 'S0', p, { x: p.x + 500, y: p.y });
    expect(b.volumes[0]!.footprint).toEqual(fp);
  });
  it('result stays a valid project', () => {
    const p = validateProject(ARCHETYPES['LT-16']!.build()).project as Project;
    moveNode(p.variants[0]!.buildings[0]!, 'S0', { x: 15000, y: 9500 }, { x: 16000, y: 10000 });
    expect(validateProject(p).ok).toBe(true);
  });
});

describe('add / move / delete', () => {
  it('adds a wall and rejects zero-length walls', () => {
    const b = fresh();
    const n = wallsOf(b, 'S0').length;
    expect(addWall(b, 'S0', { x: 0, y: 3000 }, { x: 0, y: 3100 }, 'assembly.wall.partition-brick-120@1', 2800)).toBeUndefined();
    const id = addWall(b, 'S0', { x: 3000, y: 0 }, { x: 3000, y: 4950 }, 'assembly.wall.partition-brick-120@1', 2800)!;
    expect(wallsOf(b, 'S0')).toHaveLength(n + 1);
    expect(wall(b, id).end).toEqual({ x: 3000, y: 4950 });
  });
  it('adds a window clamped inside the wall and slides it', () => {
    const b = fresh();
    const id = addOpening(b, 'W03', { x: 200, y: 9000 }, 'window')!;
    const o = b.elements.find((e) => e.id === id)!.geometry as { offset: number; width: number };
    expect(o.offset).toBe(9300); // W03 runs from x=10000 to x=0: clamped half width + 100 mm before its end
    moveOpening(b, id, { x: 5000, y: 9100 });
    expect(o.offset).toBe(5000); // W03 runs from (10000, 9000) to (0, 9000)
  });
  it('deleting a wall removes its openings', () => {
    const b = fresh();
    deleteElement(b, 'W01');
    expect(b.elements.some((e) => e.id === 'W01' || e.host === 'W01')).toBe(false);
  });
});

describe('variants', async () => {
  const { duplicateVariant, deleteVariant } = await import('../src/variants.ts');
  it('duplicates the active variant as a child and keeps the project valid', () => {
    const p = validateProject(ARCHETYPES['LT-08']!.build()).project as Project;
    const id = duplicateVariant(p, 'existing', 'Po renovacijos');
    expect(p.activeVariantId).toBe(id);
    expect(p.variants.find((v) => v.id === id)!.parentId).toBe('existing');
    const r = validateProject(p);
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
    // editing the copy leaves the original alone
    p.variants[1]!.buildings[0]!.elements = [];
    expect(p.variants[0]!.buildings[0]!.elements.length).toBeGreaterThan(10);
  });
  it('never deletes the last variant and re-parents children', () => {
    const p = validateProject(ARCHETYPES['LT-08']!.build()).project as Project;
    expect(deleteVariant(p, 'existing')).toBe(false);
    const a = duplicateVariant(p, 'existing', 'A');
    const b = duplicateVariant(p, a, 'B');
    expect(deleteVariant(p, a)).toBe(true);
    expect(p.variants.find((v) => v.id === b)!.parentId).toBeUndefined();
    expect(validateProject(p).ok).toBe(true);
  });
});

describe('storeys', async () => {
  const { setStoreyHeight, setKneeWall } = await import('../src/editing.ts');
  it('raising the ground floor lifts the attic and stretches its walls', () => {
    const b = fresh('LT-08');
    const attic = b.storeys.find((s) => s.id === 'S1')!;
    const before = attic.elevation;
    setStoreyHeight(b, 'S0', 3000);
    expect(attic.elevation).toBe(before + 200);
    expect(wall(b, 'W01').height).toBe(3000);
    expect(b.storeys.find((s) => s.id === 'SB')!.elevation).toBe(-1700); // below stays
  });
  it('knee wall drives the attic eave walls but not the gables', () => {
    const b = fresh('LT-08');
    setKneeWall(b, 'S1', 1400);
    expect(wall(b, 'W11').height).toBe(1400);
    expect(wall(b, 'W12').height).toBe('roof');
  });
  it('LT-07 porch eave stays put when the storey it stands on gets taller', () => {
    const b = fresh('LT-07');
    const porch = b.volumes.find((v) => v.id === 'porch')!;
    const e = porch.roof.eaveElevation!;
    setStoreyHeight(b, 'S0', 3000);
    expect(porch.roof.eaveElevation).toBe(e);
  });
});

describe('review regressions: plan editing', async () => {
  const { grabNode, applyNodeGrab, translateWall } = await import('../src/editing.ts');
  const worldX = (b: Building, openingId: string) => {
    const o = b.elements.find((e) => e.id === openingId)!;
    const w = b.elements.find((e) => e.id === o.host)!.geometry as { start: { x: number; y: number }; end: { x: number; y: number } };
    const len = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
    const t = (o.geometry as { offset: number }).offset / len;
    return { x: w.start.x + (w.end.x - w.start.x) * t, y: w.start.y + (w.end.y - w.start.y) * t };
  };

  it('a dragged node never picks up another wall it passes over', () => {
    const b = fresh();
    const spineEnd = { ...wall(b, 'W0-spine').end };
    const grab = grabNode(b, 'S0', { x: 10000, y: 0 });
    // the drag passes exactly over the spine's end, then goes on
    applyNodeGrab(b, grab, spineEnd);
    const b2 = fresh();
    applyNodeGrab(b2, grabNode(b2, 'S0', { x: 10000, y: 0 }), { x: 10000, y: -200 });
    expect(wall(b2, 'W0-spine').end).toEqual(spineEnd);
    expect(grab.ends.some((e) => e.wallId === 'W0-spine')).toBe(false);
  });

  it('windows on other storeys stay in place when a stacked wall start moves', () => {
    const b = fresh();
    const before = worldX(b, 'O1-1'); // attic gable window on W12, which starts at (10000, 0)
    moveNode(b, 'S0', { x: 10000, y: 0 }, { x: 10000, y: -1000 });
    expect(worldX(b, 'O1-1').y).toBeCloseTo(before.y, 6);
    expect(worldX(b, 'O0-3').y).toBeCloseTo(2700, 6);
  });

  it('dragging a whole wall carries its openings and stretches the neighbours', () => {
    const b = fresh();
    const w0 = worldX(b, 'O0-1');
    const off = (b.elements.find((e) => e.id === 'O0-1')!.geometry as { offset: number }).offset;
    translateWall(b, 'S0', 'W01', 0, -500);
    expect((b.elements.find((e) => e.id === 'O0-1')!.geometry as { offset: number }).offset).toBe(off);
    expect(worldX(b, 'O0-1').y).toBeCloseTo(w0.y - 500, 6);
    expect(wall(b, 'W02').start).toEqual({ x: 10000, y: -500 });
    expect(wall(b, 'W04').end).toEqual({ x: 0, y: -500 });
    // windows on the side walls keep their world position
    expect(worldX(b, 'O0-3').y).toBeCloseTo(2700, 6);
    expect(validateProject({ ...(validateProject(ARCHETYPES['LT-08']!.build()).project as Project) }).ok).toBe(true);
  });
});

describe('review regressions: store view state', async () => {
  const { fixView } = await import('../src/store.ts');
  it('falls back to an existing storey and drops a dangling selection', () => {
    const p = validateProject(ARCHETYPES['LT-08']!.build()).project as Project;
    expect(fixView(p, { storeyId: 'SA', selection: { kind: 'element', id: 'W-99' } })).toEqual({ storeyId: 'S0', selection: null });
    expect(fixView(p, { storeyId: 'S1', selection: { kind: 'roof', volumeId: 'main' } })).toEqual({ storeyId: 'S1', selection: { kind: 'roof', volumeId: 'main' } });
  });
});

describe('facade zones editing', async () => {
  const { addZone, moveZone, deleteZone, updateZone } = await import('../src/editing.ts');
  it('new zones go on top; moving swaps priorities; delete removes', () => {
    const b = fresh('LT-16');
    const before = b.facade.zones.length;
    const id = addZone(b, { kind: 'gable' }, 'wood.larch');
    const z = () => b.facade.zones.find((x) => x.id === id)!;
    expect(z().priority).toBe(Math.max(...b.facade.zones.map((x) => x.priority)));
    const order = () => [...b.facade.zones].sort((x, y) => y.priority - x.priority).map((x) => x.id);
    expect(order()[0]).toBe(id);
    moveZone(b, id, -1);
    expect(order()[1]).toBe(id);
    moveZone(b, id, 1);
    expect(order()[0]).toBe(id);
    updateZone(b, id, (zz) => { zz.finish.props = { ...zz.finish.props, color: 'RAL7016' }; });
    expect(z().finish.props.color).toBe('RAL7016');
    deleteZone(b, id);
    expect(b.facade.zones).toHaveLength(before);
  });
});
