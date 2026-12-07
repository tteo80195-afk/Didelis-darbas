import { useMemo, useState } from 'react';
import type { DerivedModel } from '@hc/geometry';
import type { Building } from '@hc/schema';
import { building, useStore } from './store.ts';
import { catalog, enumLabel, enumValueId, getClass, label } from './catalog.ts';
import { addZone, deleteZone, moveZone, updateZone } from './editing.ts';
import { NumberField, Row, Select } from './Fields.tsx';
import { RAL, colorHex } from './colors.ts';

type Zone = Building['facade']['zones'][number];
type Shape = Zone['shape'];

const SHAPES: { id: Shape['kind']; label: string }[] = [
  { id: 'whole', label: 'Visas fasadas' },
  { id: 'storey-band', label: 'Aukšto juosta' },
  { id: 'height-band', label: 'Aukščio juosta (cokolis…)' },
  { id: 'gable', label: 'Frontonai' },
  { id: 'around-openings', label: 'Aplink angas' },
];

function shapeText(s: Shape, b: Building): string {
  switch (s.kind) {
    case 'whole': return 'Visas fasadas';
    case 'storey-band': return `Aukštas: ${b.storeys.find((x) => x.id === s.storeyId)?.name ?? s.storeyId}`;
    case 'height-band': return `Aukštis ${s.from}–${s.to} mm`;
    case 'gable': return 'Frontonai';
    case 'around-openings': return `Aplink angas ±${s.margin} mm`;
    case 'walls': return `Sienos: ${s.wallIds.join(', ')}`;
    case 'volume': return `Tūris ${s.volumeId}`;
    case 'polygon': return `Plotas sienoje ${s.wallId ?? ''}`;
    case 'element-face': return `Elementas ${s.elementId}`;
  }
}

/** Facade zones editor (plan 9.1): what covers which part of the exterior walls, in priority order. */
export function FacadePanel({ model }: { model: DerivedModel }) {
  const project = useStore((s) => s.project);
  const edit = useStore((s) => s.edit);
  const b = building(project);
  const finishClass = getClass('facade.finish@1');
  const typeDef = finishClass?.props.type;
  const types = useMemo(() => (typeDef?.type === 'enum' ? typeDef.values.map(enumValueId).map((id) => ({ id, label: enumLabel(typeDef, id) })) : []), [typeDef]);
  const patterns = useMemo(() => [{ id: '', label: '— medžiagos raštas —' }, ...Object.values(catalog.patterns).filter((p) => p.kind === 'brick-bond' || p.kind === 'board' || p.kind === 'stone' || p.kind === 'tile').map((p) => ({ id: p.id, label: label(p.label, p.id) }))], []);
  const [kind, setKind] = useState<Shape['kind']>('whole');
  const areas = new Map<string, number>();
  for (const f of model.buildings[0]?.facade ?? []) areas.set(f.zoneId ?? '', (areas.get(f.zoneId ?? '') ?? 0) + f.areaM2);
  const zones = [...b.facade.zones].sort((x, y) => y.priority - x.priority);

  const newShape = (): Shape | undefined => {
    switch (kind) {
      case 'whole': return { kind: 'whole' };
      case 'storey-band': return { kind: 'storey-band', storeyId: b.storeys.find((s) => s.kind === 'ground')?.id ?? b.storeys[0]!.id };
      case 'height-band': return { kind: 'height-band', from: -1000, to: 600 };
      case 'gable': return { kind: 'gable' };
      case 'around-openings': return { kind: 'around-openings', margin: 150 };
      default: return undefined;
    }
  };

  return (
    <div className="mt-3" data-testid="facade-panel">
      <h2 className="mb-2 mt-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Fasado zonos</h2>
      {zones.length === 0 && <p className="mb-2 text-xs text-stone-500">Zonų nėra – matoma sienų išorinio sluoksnio apdaila. Atskirai sienai zoną sukursite pasirinkę sieną.</p>}
      {zones.map((z, i) => {
        const type = String(z.finish.props.type ?? '');
        const color = typeof z.finish.props.color === 'string' ? z.finish.props.color : '';
        const set = (fn: (zz: Zone) => void) => edit((bb) => updateZone(bb, z.id, fn));
        return (
          <div key={z.id} className="mb-2 rounded border border-stone-200 bg-white p-2" data-testid={`zone-${z.id}`}>
            <div className="mb-1 flex items-center gap-1 text-xs">
              <span className="flex-1 font-medium">{shapeText(z.shape, b)}</span>
              <span className="tabular-nums text-stone-500">{(areas.get(z.id) ?? 0).toFixed(1)} m²</span>
              <button className="px-1 disabled:opacity-30" disabled={i === 0} title="Aukščiau (dengia kitas)" onClick={() => edit((bb) => moveZone(bb, z.id, 1))}>▲</button>
              <button className="px-1 disabled:opacity-30" disabled={i === zones.length - 1} title="Žemiau" onClick={() => edit((bb) => moveZone(bb, z.id, -1))}>▼</button>
              <button className="px-1 text-red-700" title="Ištrinti zoną" onClick={() => edit((bb) => deleteZone(bb, z.id))}>✕</button>
            </div>
            {z.shape.kind === 'height-band' && (
              <div className="grid grid-cols-2 gap-1">
                <NumberField value={z.shape.from} min={-5000} max={30000} unit="mm" onChange={(v) => set((zz) => { if (zz.shape.kind === 'height-band') zz.shape.from = v; })} />
                <NumberField value={z.shape.to} min={-5000} max={30000} unit="mm" onChange={(v) => set((zz) => { if (zz.shape.kind === 'height-band') zz.shape.to = v; })} />
              </div>
            )}
            {z.shape.kind === 'storey-band' && (
              <Select value={z.shape.storeyId} options={b.storeys.map((s) => ({ id: s.id, label: s.name ?? s.id }))} onChange={(v) => set((zz) => { if (zz.shape.kind === 'storey-band') zz.shape.storeyId = v; })} />
            )}
            {z.shape.kind === 'around-openings' && (
              <Row title="Plotis"><NumberField value={z.shape.margin} min={20} max={1000} unit="mm" onChange={(v) => set((zz) => { if (zz.shape.kind === 'around-openings') zz.shape.margin = v; })} /></Row>
            )}
            <Row title="Apdaila"><Select value={type} options={types} onChange={(v) => set((zz) => { zz.finish.props = { ...zz.finish.props, type: v }; })} /></Row>
            <Row title="Spalva">
              <span className="flex items-center gap-2">
                <span className="h-5 w-5 shrink-0 rounded border border-stone-400" style={{ background: color ? colorHex(color) : 'transparent' }} />
                <Select value={color} options={[{ id: '', label: '— medžiagos —' }, ...Object.keys(RAL).map((c) => ({ id: `RAL${c}`, label: `RAL ${c}` }))]}
                  onChange={(v) => set((zz) => { const { color: _drop, ...rest } = zz.finish.props; zz.finish.props = v ? { ...rest, color: v } : rest; })} />
              </span>
            </Row>
            <Row title="Būklė">
              <Select value={String(z.finish.props.condition ?? 'new')} options={[['new', 'Nauja'], ['faded', 'Išblukusi'], ['stained', 'Dėmėta'], ['weathered', 'Nusidėvėjusi'], ['damaged', 'Pažeista']].map(([id, lbl]) => ({ id: id!, label: lbl! }))}
                onChange={(v) => set((zz) => { zz.finish.props = { ...zz.finish.props, condition: v }; })} />
            </Row>
            <Row title="Raštas">
              <Select value={z.finish.pattern ? z.finish.pattern.patternId.replace(/@\d+$/, '') : ''} options={patterns}
                onChange={(v) => set((zz) => {
                  if (!v) { delete zz.finish.pattern; return; }
                  const p = catalog.patterns[v]!;
                  const unit = p.kind === 'board' ? { w: 140, h: 4000 } : p.kind === 'brick-bond' ? { w: 260, h: 77 } : { w: 300, h: 300 };
                  zz.finish.pattern = { patternId: `${v}@${p.version}`, unitSize: unit, joint: { width: p.kind === 'board' ? 6 : 10, colorRef: { system: 'RGB', code: p.kind === 'board' ? '#2b2622' : '#cfc9bd' }, profile: 'facade.joint@1' } };
                })} />
            </Row>
          </div>
        );
      })}
      <div className="flex gap-1">
        <Select value={kind} options={SHAPES} onChange={(v) => setKind(v as Shape['kind'])} />
        <button className="shrink-0 rounded border border-stone-300 bg-white px-2 text-sm hover:bg-stone-100 disabled:opacity-40" data-testid="add-zone"
          title="Pridėti zoną"
          onClick={() => { const sh = newShape(); if (sh) edit((bb) => { addZone(bb, sh, kind === 'height-band' ? 'render.cement' : 'render.silicone'); }); }}>+ Zona</button>
      </div>
    </div>
  );
}
