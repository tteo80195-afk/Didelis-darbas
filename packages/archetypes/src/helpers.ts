/**
 * Small builders shared by the archetype generators. They only produce plain project JSON
 * (decisions); nothing here computes geometry.
 */
import type { Element, ProjectInput, Storey } from '@hc/schema';

export type Pt = { x: number; y: number };
export const pt = (x: number, y: number): Pt => ({ x, y });
export const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1)];
/** Outer face of a CCW axis rectangle whose walls have the axis in the middle of a core of `core` mm. */
export const grow = (r: Pt[], d: number): Pt[] => [pt(r[0]!.x - d, r[0]!.y - d), pt(r[1]!.x + d, r[1]!.y - d), pt(r[2]!.x + d, r[2]!.y + d), pt(r[3]!.x - d, r[3]!.y + d)];

/** A facade zone finish from the facade.finish class, optionally with its own pattern and colour. */
export function finish(type: string, opts: { color?: string; pattern?: { id: string; w: number; h: number; joint?: number; jointColor?: string } } = {}) {
  return {
    finishClass: 'facade.finish@1',
    props: { type, ...(opts.color ? { color: opts.color } : {}) },
    ...(opts.pattern ? {
      pattern: {
        patternId: `${opts.pattern.id}@1`, unitSize: { w: opts.pattern.w, h: opts.pattern.h },
        ...(opts.pattern.joint !== undefined ? { joint: { width: opts.pattern.joint, colorRef: { system: 'RGB', code: opts.pattern.jointColor ?? '#2b2622' }, profile: 'facade.joint@1' } } : {}),
      },
    } : {}),
  };
}

/** Roof eave components: gutters and downpipes, fascia board, boxed soffit (any may be omitted). */
export function eaveComponents(o: { gutter?: { type: string; color: string }; fascia?: { color: string; kind?: 'board' | 'metal-clad' }; soffit?: { color: string } }) {
  return {
    ...(o.gutter ? { gutter: { classRef: 'roof.gutter@1', props: { type: o.gutter.type, color: o.gutter.color, size: 125, downpipeDiameter: 90 } } } : {}),
    ...(o.fascia ? { eave: { classRef: 'roof.eave@1', props: { fascia: o.fascia.kind ?? 'board', fasciaColor: o.fascia.color, fasciaHeight: 200 } } } : {}),
    ...(o.soffit ? { detail: { classRef: 'roof.eave.detail@1', props: { type: 'soffit.boards', soffitColor: o.soffit.color } } } : {}),
  };
}

export class ElementList {
  readonly items: Element[] = [];

  wall(id: string, storeyId: string, a: Pt, b: Pt, assembly: string, height: number | 'roof', axisRef: 'core-center' | 'exterior-face' | 'interior-face' | 'center' = 'core-center'): this {
    this.items.push({
      id, kind: 'wall', classRef: 'wall.system@1',
      geometry: { type: 'wall', start: a, end: b, storeyId, height, axisRef, baseOffset: 0 },
      assembly: { assemblyId: assembly },
      components: {},
    } as Element);
    return this;
  }

  /** Four walls along a CCW axis rectangle: 1 = front (first edge), then counter-clockwise. */
  ring(prefix: string, storeyId: string, axis: Pt[], assembly: string, heights: (number | 'roof' | null)[]): this {
    axis.forEach((a, i) => {
      const h = heights[i];
      if (h !== null && h !== undefined) this.wall(`${prefix}${i + 1}`, storeyId, a, axis[(i + 1) % axis.length]!, assembly, h);
    });
    return this;
  }

  window(id: string, host: string, offset: number, width: number, height: number, sill: number, frame: Record<string, string | number> = {}, glazing = 'ig-2'): this {
    this.items.push({
      id, kind: 'window', classRef: 'window@1', host,
      geometry: { type: 'opening', offset, width, height, sillHeight: sill, shape: 'rectangle' },
      components: {
        frame: { classRef: 'window.frame@4', props: { material: 'pvc', colorOutside: 'RAL9016', colorInside: 'RAL9016', ...frame } },
        glazing: { classRef: 'window.glazing@1', props: { type: glazing } },
      },
    } as Element);
    return this;
  }

  door(id: string, host: string, offset: number, width: number, height: number, props: Record<string, string | number> = {}, kind: 'door' | 'garage-door' = 'door'): this {
    this.items.push({
      id, kind, classRef: 'exterior-door@1', host,
      geometry: { type: 'opening', offset, width, height, sillHeight: 0, shape: 'rectangle' },
      components: { leaf: { classRef: 'exterior-door@1', props: { type: 'entrance', ...props } } },
    } as Element);
    return this;
  }

  slab(id: string, storeyId: string, outline: Pt[], assembly: string, topOffset = 0): this {
    this.items.push({
      id, kind: 'slab', classRef: 'slab@1',
      geometry: { type: 'slab', storeyId, outline, holes: [], topOffset },
      assembly: { assemblyId: assembly },
      components: {},
    } as Element);
    return this;
  }

  chimney(id: string, x: number, y: number, type = 'brick.red', size = 520): this {
    this.items.push({
      id, kind: 'chimney', classRef: 'roof.chimney@1',
      geometry: { type: 'generic', params: { x, y } },
      components: { chimney: { classRef: 'roof.chimney@1', props: { type, width: size, depth: size, heightAboveRidge: 600, cap: 'metal-cap' } } },
    } as Element);
    return this;
  }

  /** A roof window centred on a plan point; the model finds the roof face under it. */
  skylight(id: string, x: number, y: number, width = 780, length = 1180, color = 'RAL7016'): this {
    this.items.push({
      id, kind: 'skylight', classRef: 'window@1',
      geometry: { type: 'generic', params: { x, y, width, length } },
      components: { frame: { classRef: 'window.frame@4', props: { material: 'wood', colorOutside: color, colorInside: 'RAL9016' } } },
    } as Element);
    return this;
  }

  /** Add surrounds, shutters or a fanlight (transom) to existing openings. */
  dress(ids: string[], o: { trim?: { type: string; color: string; width?: number }; shutters?: { type: string; color: string }; transom?: number }): this {
    for (const e of this.items) {
      if (!ids.includes(e.id)) continue;
      if (o.transom) e.components.layout = { classRef: 'window.layout@1', props: { type: 'transom', transomHeight: o.transom } } as never;
      if (o.trim) e.components.trim = { classRef: 'facade.trim@1', props: { type: o.trim.type, color: o.trim.color, width: o.trim.width ?? 120 } } as never;
      if (o.shutters) e.components.shutters = { classRef: 'facade.shutter@1', props: { type: o.shutters.type, color: o.shutters.color } } as never;
    }
    return this;
  }

  box(id: string, kind: 'canopy' | 'terrace' | 'porch' | 'balcony', classRef: string, x0: number, y0: number, x1: number, y1: number, zTop: number, thickness: number, material: string): this {
    this.items.push({
      id, kind, classRef,
      geometry: { type: 'generic', params: { x0, y0, x1, y1, zTop, thickness, material } },
      components: {},
    } as Element);
    return this;
  }
}

export interface ProjectShell {
  id: string;
  title: string;
  archetype: string;
  year: number;
  use?: string;
  site: Pt[];
  storeys: Storey[];
  /** Volume inputs (defaults are filled in by validation). */
  volumes: object[];
  elements: Element[];
  /** Facade zones of the building (plan 9.1). */
  zones?: object[];
  condition?: { age: string; maintenance: string; completion: string };
}

export function project(s: ProjectShell): ProjectInput {
  return {
    id: s.id,
    schemaVersion: 1,
    catalogVersion: '2026.12.0',
    region: 'LT',
    units: 'metric',
    codeSet: ['LT-STR'],
    variants: [{
      id: 'existing',
      name: 'Esama būklė',
      site: { boundary: s.site, northAngle: 0, terrain: { kind: 'flat', groundCover: [] }, context: { neighbors: [] } },
      condition: s.condition ?? { age: 'new', maintenance: 'maintained', completion: 'finished' },
      buildings: [{
        id: 'house',
        name: 'Gyvenamasis namas',
        use: s.use ?? 'building.use@1',
        yearBuilt: s.year,
        placement: { origin: pt(0, 0), rotationDeg: 0, baseElevation: 0 },
        storeys: s.storeys,
        volumes: s.volumes,
        elements: s.elements,
        facade: { zones: s.zones ?? [] },
      }],
    }],
    activeVariantId: 'existing',
    meta: { title: s.title, createdAt: '2026-12-07T00:00:00Z', archetype: s.archetype },
  } as unknown as ProjectInput;
}
