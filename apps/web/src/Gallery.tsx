import { useState } from 'react';
import { ARCHETYPES } from '@hc/archetypes';
import { useStore } from './store.ts';
import { NumberField, Row } from './Fields.tsx';

const PARAM_LABELS: Record<string, string> = {
  width: 'Plotis (ašimis)', depth: 'Gylis (ašimis)', pitchDeg: 'Stogo nuolydis', kneeWall: 'Pastogės sienelė',
  groundHeight: '1 aukšto aukštis', wallHeight: 'Sienų aukštis', atticHeight: 'Mansardos aukštis', basementHeight: 'Rūsio aukštis',
  plinth: 'Cokolis', year: 'Statybos metai', porch: 'Prieangis', terrace: 'Terasa',
};
const UNITS: Record<string, string> = { pitchDeg: '°', year: '' };

/** Template gallery (plan 18, G): pick an archetype, adjust its main parameters, create a project. */
export function Gallery({ onClose }: { onClose(): void }) {
  const create = useStore((s) => s.createFromArchetype);
  const [id, setId] = useState<string>('LT-08');
  const entry = ARCHETYPES[id]!;
  const [params, setParams] = useState<Record<string, Record<string, unknown>>>({});
  const values = { ...entry.defaults, ...(params[id] ?? {}) };
  const set = (k: string, v: unknown) => setParams({ ...params, [id]: { ...(params[id] ?? {}), [k]: v } });
  const editable = Object.entries(entry.defaults).filter(([k, v]) => k in PARAM_LABELS && (typeof v === 'number' || typeof v === 'boolean'));

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div className="flex h-[min(90vh,640px)] w-[820px] flex-col rounded-lg bg-white shadow-xl" onClick={(e) => e.stopPropagation()} data-testid="gallery">
        <div className="grid min-h-0 flex-1 grid-cols-[1fr_1fr] gap-4 overflow-y-auto p-4">
          <div>
            <h2 className="mb-2 font-semibold">Archetipai</h2>
            {Object.entries(ARCHETYPES).map(([key, a]) => (
              <button key={key} onClick={() => setId(key)}
                className={`mb-2 block w-full rounded border p-2 text-left text-sm ${key === id ? 'border-stone-800 bg-stone-100' : 'border-stone-300 hover:bg-stone-50'}`}>
                <div className="font-medium">{a.meta.id} · {a.meta.title.lt}</div>
                <div className="text-xs text-stone-500">{a.meta.years[0]}–{a.meta.years[1]} · {a.meta.recognition.slice(0, 3).join(', ')}</div>
              </button>
            ))}
          </div>
          <div>
            <h2 className="mb-2 font-semibold" data-testid="gallery-selected">Parametrai · {entry.meta.id}</h2>
            {editable.map(([k, dflt]) => {
              const range = entry.meta.ranges[k];
              const v = values[k];
              return (
                <Row key={`${id}-${k}`} title={PARAM_LABELS[k]!}>
                  {typeof dflt === 'boolean'
                    ? <input type="checkbox" className="h-4 w-4 justify-self-start" checked={Boolean(v)} onChange={(e) => set(k, e.target.checked)} />
                    : <NumberField value={Number(v)} min={range?.[0] ?? (k === 'year' ? 1800 : 0)} max={range?.[1] ?? (k === 'year' ? 2100 : 30000)} unit={UNITS[k] ?? 'mm'} onChange={(n) => set(k, n)} />}
                </Row>
              );
            })}
          </div>
        </div>
        {/* fixed footer: the buttons never move when the parameter list changes */}
        <div className="flex items-center justify-end gap-2 border-t border-stone-200 p-3">
          <p className="mr-auto text-xs text-stone-500">Esamas projektas bus pakeistas; grąžinti galima mygtuku „Atšaukti“ viršuje.</p>
          <button className="rounded border border-stone-300 px-3 py-1 text-sm" onClick={onClose}>Atšaukti</button>
          <button className="rounded bg-stone-800 px-3 py-1 text-sm text-white" data-testid="create"
            onClick={() => { create(id, params[id]); onClose(); }}>Sukurti projektą</button>
        </div>
      </div>
    </div>
  );
}
