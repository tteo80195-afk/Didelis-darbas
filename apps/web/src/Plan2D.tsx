import { useMemo } from 'react';
import type { DerivedBuilding } from '@hc/geometry';
import { building, useStore } from './store.ts';
import { materialColor } from './catalog.ts';

const pts = (ps: { x: number; y: number }[]) => ps.map((p) => `${p.x},${p.y}`).join(' ');

export function Plan2D({ derived }: { derived: DerivedBuilding }) {
  const project = useStore((s) => s.project);
  const storeyId = useStore((s) => s.storeyId);
  const setStorey = useStore((s) => s.setStorey);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const b = building(project);
  const storeys = [...b.storeys].sort((x, y) => y.elevation - x.elevation);

  const box = useMemo(() => {
    const all = [...b.volumes.flatMap((v) => v.footprint), ...derived.roofs.flatMap((r) => r.roof.eaveOutline)];
    const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
    const pad = 1500;
    const minX = Math.min(...xs) - pad, maxX = Math.max(...xs) + pad, minY = Math.min(...ys) - pad, maxY = Math.max(...ys) + pad;
    return { minX, minY, w: maxX - minX, h: maxY - minY };
  }, [b.volumes, derived.roofs]);

  const walls = derived.walls.filter((w) => w.storeyId === storeyId);
  const openings = derived.openings.filter((o) => walls.some((w) => w.elementId === o.hostId));
  const isSel = (id: string) => selection?.kind === 'element' && selection.id === id;

  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1 border-b border-stone-300 p-2 text-sm">
        {storeys.map((s) => (
          <button key={s.id} onClick={() => setStorey(s.id)}
            className={`rounded px-2 py-1 ${s.id === storeyId ? 'bg-stone-800 text-white' : 'bg-white hover:bg-stone-100'}`}>
            {s.name ?? s.id}
          </button>
        ))}
      </div>
      <svg className="min-h-0 flex-1 bg-white" viewBox={`${box.minX} ${-box.minY - box.h} ${box.w} ${box.h}`}
        onClick={() => select(null)} data-testid="plan">
        <g transform="scale(1,-1)">
          {derived.roofs.map(({ roof, volumeId }) => (
            <g key={volumeId} onClick={(e) => { e.stopPropagation(); select({ kind: 'roof', volumeId }); }} className="cursor-pointer">
              <polygon points={pts(roof.eaveOutline)} fill={selection?.kind === 'roof' && selection.volumeId === volumeId ? '#fde68a55' : 'transparent'} stroke="#9a8f7d" strokeWidth={25} strokeDasharray="120 80" />
              {roof.lines.filter((l) => l.kind === 'ridge' || l.kind === 'hip' || l.kind === 'valley').map((l, i) => (
                <line key={i} x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} stroke="#9a8f7d" strokeWidth={20} strokeDasharray="60 60" />
              ))}
            </g>
          ))}
          {walls.map((w) => (
            <g key={w.elementId} onClick={(e) => { e.stopPropagation(); select({ kind: 'element', id: w.elementId }); }} className="cursor-pointer">
              {w.pieces.map((p, i) => (
                <polygon key={i} points={pts(p.piece.polygon)} fill={materialColor(p.piece.materialId, p.piece.role).color}
                  stroke={isSel(w.elementId) ? '#d97706' : '#3f3a33'} strokeWidth={isSel(w.elementId) ? 30 : 8} />
              ))}
            </g>
          ))}
          {openings.map((o) => {
            const w = walls.find((x) => x.elementId === o.hostId)!;
            const f = w.frame;
            const at = (u: number, off: number) => ({ x: f.origin.x + f.u.x * u + f.n.x * off, y: f.origin.y + f.u.y * u + f.n.y * off });
            const quad = [at(o.u0, f.extFace), at(o.u1, f.extFace), at(o.u1, f.intFace), at(o.u0, f.intFace)];
            const door = o.kind === 'door';
            return (
              <g key={o.elementId} onClick={(e) => { e.stopPropagation(); select({ kind: 'element', id: o.elementId }); }} className="cursor-pointer">
                <polygon points={pts(quad)} fill={isSel(o.elementId) ? '#fbbf24' : door ? '#fff7ed' : '#dbeafe'} stroke="#1f2937" strokeWidth={12} />
                <line x1={at(o.u0, (f.extFace + f.intFace) / 2).x} y1={at(o.u0, (f.extFace + f.intFace) / 2).y}
                  x2={at(o.u1, (f.extFace + f.intFace) / 2).x} y2={at(o.u1, (f.extFace + f.intFace) / 2).y} stroke="#1f2937" strokeWidth={10} />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
