import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type WheelEvent as RWheelEvent } from 'react';
import type { DerivedBuilding } from '@hc/geometry';
import { building, useStore, type Tool } from './store.ts';
import { assembliesFor, label, materialColor } from './catalog.ts';
import { addOpening, addWall, deleteElement, moveNode, moveOpening, snapPoint, type Pt, type Snap } from './editing.ts';
import { Select } from './Fields.tsx';

const pts = (ps: Pt[]) => ps.map((p) => `${p.x},${p.y}`).join(' ');
type Box = { minX: number; minY: number; w: number; h: number };
type Drag =
  | { kind: 'node'; from: Pt; ignore: string[] }
  | { kind: 'wall-body'; wallId: string; last: Pt }
  | { kind: 'opening'; id: string }
  | { kind: 'pan'; start: Pt; box: Box; client: Pt };

const TOOLS: { id: Tool; label: string; key: string }[] = [
  { id: 'select', label: 'Pasirinkti', key: 'V' },
  { id: 'wall', label: 'Siena', key: 'W' },
  { id: 'window', label: 'Langas', key: 'L' },
  { id: 'door', label: 'Durys', key: 'D' },
];

function fitBox(all: Pt[]): Box {
  if (!all.length) return { minX: -5000, minY: -5000, w: 20000, h: 20000 };
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  const pad = 2000;
  const minX = Math.min(...xs) - pad, maxX = Math.max(...xs) + pad, minY = Math.min(...ys) - pad, maxY = Math.max(...ys) + pad;
  return { minX, minY, w: maxX - minX, h: maxY - minY };
}

export function Plan2D({ derived }: { derived: DerivedBuilding }) {
  const project = useStore((s) => s.project);
  const storeyId = useStore((s) => s.storeyId);
  const setStorey = useStore((s) => s.setStorey);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const edit = useStore((s) => s.edit);
  const beginGesture = useStore((s) => s.beginGesture);
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  const wallAssembly = useStore((s) => s.wallAssembly);
  const setWallAssembly = useStore((s) => s.setWallAssembly);
  const b = building(project);
  const storey = b.storeys.find((s) => s.id === storeyId) ?? b.storeys[0]!;
  const storeys = [...b.storeys].sort((x, y) => y.elevation - x.elevation);

  // the view box is fitted when the project changes identity, not on every edit (no jumping while dragging)
  const fit = useCallback(() => fitBox([...b.volumes.flatMap((v) => v.footprint), ...derived.roofs.flatMap((r) => r.roof.eaveOutline)]), [b.volumes, derived.roofs]);
  const [box, setBox] = useState<Box>(fit);
  const projectId = project.id;
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => { setBox(fitRef.current()); }, [projectId]);

  const gRef = useRef<SVGGElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [wallStart, setWallStart] = useState<Pt | null>(null);
  const [cursor, setCursor] = useState<Snap | null>(null);

  const toPlan = (e: { clientX: number; clientY: number }): Pt => {
    const g = gRef.current!;
    const m = g.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: p.x, y: p.y };
  };

  const walls = derived.walls.filter((w) => w.storeyId === storeyId);
  const openings = derived.openings.filter((o) => walls.some((w) => w.elementId === o.hostId));
  const selId = selection?.kind === 'element' ? selection.id : undefined;
  const selWall = b.elements.find((e) => e.id === selId && e.geometry.type === 'wall' && e.geometry.storeyId === storeyId);
  const px = box.w / 600; // ~1 screen pixel in mm at the current zoom (approximate, used for stroke widths)

  // keyboard: tools, delete, escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') { setWallStart(null); setTool('select'); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selId) { edit((bb) => deleteElement(bb, selId)); select(null); }
      const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      if (t) { setTool(t.id); setWallStart(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selId, edit, select, setTool]);

  const onWheel = (e: RWheelEvent) => {
    const p = toPlan(e);
    const k = Math.exp(e.deltaY * 0.0015);
    // the inner group flips y, so the view box y range is [-maxY, -minY]
    setBox((bx) => {
      const w = Math.min(200000, Math.max(2000, bx.w * k));
      const h = (bx.h / bx.w) * w;
      return { minX: p.x - ((p.x - bx.minX) * w) / bx.w, minY: p.y - ((p.y - bx.minY) * h) / bx.h, w, h };
    });
  };

  const onDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button === 1 || (e.button === 0 && tool === 'select' && e.target === e.currentTarget)) {
      drag.current = { kind: 'pan', start: toPlan(e), box, client: { x: e.clientX, y: e.clientY } };
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      if (e.button === 0) select(null);
      return;
    }
    if (e.button !== 0) return;
    const p = toPlan(e);
    if (tool === 'wall') {
      const s = snapPoint(b, storeyId, p, { from: wallStart ?? undefined });
      if (!wallStart) { setWallStart(s.p); return; }
      let id: string | undefined;
      edit((bb) => { id = addWall(bb, storeyId, wallStart, s.p, wallAssembly, storey.height); });
      if (id) select({ kind: 'element', id });
      setWallStart(s.p);
    }
  };

  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    const p = toPlan(e);
    const d = drag.current;
    if (tool === 'wall' && !d) setCursor(snapPoint(b, storeyId, p, { from: wallStart ?? undefined }));
    if (!d) return;
    if (d.kind === 'pan') {
      const svg = e.currentTarget.getBoundingClientRect();
      const scale = d.box.w / svg.width;
      setBox({ ...d.box, minX: d.box.minX - (e.clientX - d.client.x) * scale, minY: d.box.minY + (e.clientY - d.client.y) * scale });
    } else if (d.kind === 'node') {
      const s = snapPoint(b, storeyId, p, { ignore: d.ignore });
      if (s.p.x === d.from.x && s.p.y === d.from.y) return;
      const from = d.from;
      edit((bb) => moveNode(bb, storeyId, from, s.p), { transient: true });
      d.from = s.p;
      setCursor(s);
    } else if (d.kind === 'wall-body') {
      const dx = Math.round((p.x - d.last.x) / 50) * 50, dy = Math.round((p.y - d.last.y) / 50) * 50;
      if (!dx && !dy) return;
      const w = b.elements.find((x) => x.id === d.wallId);
      if (!w || w.geometry.type !== 'wall') return;
      const { start, end } = w.geometry;
      edit((bb) => {
        moveNode(bb, storeyId, start, { x: start.x + dx, y: start.y + dy });
        moveNode(bb, storeyId, end, { x: end.x + dx, y: end.y + dy });
      }, { transient: true });
      d.last = { x: d.last.x + dx, y: d.last.y + dy };
    } else if (d.kind === 'opening') {
      edit((bb) => moveOpening(bb, d.id, p), { transient: true });
    }
  };

  const onUp = () => { drag.current = null; if (tool !== 'wall') setCursor(null); };

  const startNodeDrag = (e: RPointerEvent, at: Pt) => {
    e.stopPropagation();
    if (tool !== 'select') return;
    beginGesture();
    const attached = b.elements.filter((x) => x.geometry.type === 'wall' && x.geometry.storeyId === storeyId
      && ((Math.abs(x.geometry.start.x - at.x) < 1 && Math.abs(x.geometry.start.y - at.y) < 1) || (Math.abs(x.geometry.end.x - at.x) < 1 && Math.abs(x.geometry.end.y - at.y) < 1))).map((x) => x.id);
    drag.current = { kind: 'node', from: { ...at }, ignore: attached };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onWallDown = (e: RPointerEvent, wallId: string) => {
    if (tool === 'wall') return; // let the svg handle drawing (snaps onto this wall)
    e.stopPropagation();
    if (tool === 'window' || tool === 'door') {
      let id: string | undefined;
      const kind = tool;
      edit((bb) => { id = addOpening(bb, wallId, toPlan(e), kind); });
      if (id) { select({ kind: 'element', id }); setTool('select'); }
      return;
    }
    if (selId === wallId) {
      beginGesture();
      drag.current = { kind: 'wall-body', wallId, last: toPlan(e) };
      svgRef.current?.setPointerCapture(e.pointerId);
    }
    select({ kind: 'element', id: wallId });
  };

  const onOpeningDown = (e: RPointerEvent, id: string) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    select({ kind: 'element', id });
    beginGesture();
    drag.current = { kind: 'opening', id };
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const wallOptions = useMemo(() => [...assembliesFor('wall-int'), ...assembliesFor('wall-ext')].map((a) => ({ id: `${a.id}@${a.version}`, label: label(a.label, a.id) })), []);
  const sel = selWall?.geometry.type === 'wall' ? selWall.geometry : undefined;
  const preview = tool === 'wall' && wallStart && cursor ? cursor.p : undefined;

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b border-stone-300 p-2 text-sm">
        {storeys.map((s) => (
          <button key={s.id} onClick={() => { setStorey(s.id); setWallStart(null); }}
            className={`rounded px-2 py-1 ${s.id === storeyId ? 'bg-stone-800 text-white' : 'bg-white hover:bg-stone-100'}`}>
            {s.name ?? s.id}
          </button>
        ))}
        <span className="mx-1 h-5 border-l border-stone-300" />
        {TOOLS.map((t) => (
          <button key={t.id} title={`${t.label} (${t.key})`} onClick={() => { setTool(t.id); setWallStart(null); }} data-testid={`tool-${t.id}`}
            className={`rounded px-2 py-1 ${tool === t.id ? 'bg-amber-600 text-white' : 'bg-white hover:bg-stone-100'}`}>{t.label}</button>
        ))}
        <button className="rounded bg-white px-2 py-1 hover:bg-stone-100" title="Rodyti visą planą" onClick={() => setBox(fit())}>⤢</button>
        {tool === 'wall' && <div className="mt-1 w-full"><Select value={wallAssembly} options={wallOptions} onChange={setWallAssembly} /></div>}
      </div>
      <svg ref={svgRef} className={`min-h-0 flex-1 touch-none select-none bg-white ${tool === 'select' ? 'cursor-default' : 'cursor-crosshair'}`}
        viewBox={`${box.minX} ${-box.minY - box.h} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onWheel={onWheel}
        onContextMenu={(e) => { e.preventDefault(); setWallStart(null); }} data-testid="plan">
        <g ref={gRef} transform="scale(1,-1)">
          {derived.roofs.map(({ roof, volumeId }) => (
            <g key={volumeId} pointerEvents={tool === 'select' ? 'visiblePainted' : 'none'}
              onPointerDown={(e) => { if (tool !== 'select') return; e.stopPropagation(); select({ kind: 'roof', volumeId }); }} className="cursor-pointer">
              <polygon points={pts(roof.eaveOutline)} fill={selection?.kind === 'roof' && selection.volumeId === volumeId ? '#fde68a55' : 'transparent'} stroke="#9a8f7d" strokeWidth={1.5 * px} strokeDasharray={`${8 * px} ${5 * px}`} />
              {roof.lines.filter((l) => l.kind === 'ridge' || l.kind === 'hip' || l.kind === 'valley').map((l, i) => (
                <line key={i} x1={l.a.x} y1={l.a.y} x2={l.b.x} y2={l.b.y} stroke="#9a8f7d" strokeWidth={px} strokeDasharray={`${4 * px} ${4 * px}`} />
              ))}
            </g>
          ))}
          {walls.map((w) => (
            <g key={w.elementId} onPointerDown={(e) => onWallDown(e, w.elementId)} className={tool === 'wall' ? '' : 'cursor-pointer'}>
              {w.pieces.map((p, i) => (
                <polygon key={i} points={pts(p.piece.polygon)} fill={materialColor(p.piece.materialId, p.piece.role).color}
                  stroke={selId === w.elementId ? '#d97706' : '#3f3a33'} strokeWidth={selId === w.elementId ? 2 * px : 0.6 * px} />
              ))}
            </g>
          ))}
          {openings.map((o) => {
            const w = walls.find((x) => x.elementId === o.hostId)!;
            const f = w.frame;
            const at = (u: number, off: number) => ({ x: f.origin.x + f.u.x * u + f.n.x * off, y: f.origin.y + f.u.y * u + f.n.y * off });
            const quad = [at(o.u0, f.extFace), at(o.u1, f.extFace), at(o.u1, f.intFace), at(o.u0, f.intFace)];
            const mid = (f.extFace + f.intFace) / 2;
            const door = o.kind === 'door';
            return (
              <g key={o.elementId} onPointerDown={(e) => onOpeningDown(e, o.elementId)} className="cursor-ew-resize">
                <polygon points={pts(quad)} fill={selId === o.elementId ? '#fbbf24' : door ? '#fff7ed' : '#dbeafe'} stroke="#1f2937" strokeWidth={0.8 * px} />
                <line x1={at(o.u0, mid).x} y1={at(o.u0, mid).y} x2={at(o.u1, mid).x} y2={at(o.u1, mid).y} stroke="#1f2937" strokeWidth={0.8 * px} />
              </g>
            );
          })}
          {sel && tool === 'select' && [sel.start, sel.end].map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={6 * px} fill="#fff" stroke="#d97706" strokeWidth={2 * px} className="cursor-move"
              onPointerDown={(e) => startNodeDrag(e, p)} data-testid={`handle-${i}`} />
          ))}
          {wallStart && preview && <line x1={wallStart.x} y1={wallStart.y} x2={preview.x} y2={preview.y} stroke="#d97706" strokeWidth={2 * px} strokeDasharray={`${6 * px} ${4 * px}`} />}
          {tool === 'wall' && cursor && <circle cx={cursor.p.x} cy={cursor.p.y} r={4 * px} fill={cursor.kind === 'endpoint' ? '#16a34a' : cursor.kind === 'wall' ? '#2563eb' : '#d97706'} />}
        </g>
        {/* labels in an unflipped group so the text reads normally */}
        {sel && (
          <text x={(sel.start.x + sel.end.x) / 2} y={-(sel.start.y + sel.end.y) / 2 - 10 * px} fontSize={13 * px} textAnchor="middle" fill="#92400e" stroke="#fff" strokeWidth={3 * px} paintOrder="stroke">
            {(Math.hypot(sel.end.x - sel.start.x, sel.end.y - sel.start.y) / 1000).toFixed(2)} m
          </text>
        )}
        {wallStart && preview && (
          <text x={(wallStart.x + preview.x) / 2} y={-(wallStart.y + preview.y) / 2 - 10 * px} fontSize={13 * px} textAnchor="middle" fill="#92400e" stroke="#fff" strokeWidth={3 * px} paintOrder="stroke">
            {(Math.hypot(preview.x - wallStart.x, preview.y - wallStart.y) / 1000).toFixed(2)} m
          </text>
        )}
      </svg>
      <div className="border-t border-stone-200 px-2 py-1 text-xs text-stone-500">
        {tool === 'select' && 'Tempkite sienos galus, sieną ar angą. Ratukas – mastelis, tempimas tuščioje vietoje – slinkimas. Delete – ištrinti.'}
        {tool === 'wall' && (wallStart ? 'Spustelėkite kitą tašką; Esc arba dešinys pelės mygtukas – baigti.' : 'Spustelėkite sienos pradžią (pritraukiama prie galų ir ašių).')}
        {(tool === 'window' || tool === 'door') && `Spustelėkite sieną, kurioje įdėti ${tool === 'window' ? 'langą' : 'duris'}.`}
      </div>
    </div>
  );
}
