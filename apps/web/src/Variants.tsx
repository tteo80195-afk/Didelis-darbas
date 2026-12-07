import { useState } from 'react';
import { validateProject, type Project } from '@hc/schema';
import { useStore } from './store.ts';
import { deleteVariant, duplicateVariant, listVersions, removeVersion, saveVersion } from './variants.ts';

const btn = 'rounded border border-stone-300 bg-white px-2 py-1 text-sm hover:bg-stone-100 disabled:opacity-40';

/** Variant switcher + saved versions (plan 1 stage: "projekto saugojimas, versijos, variantai"). */
export function Variants() {
  const project = useStore((s) => s.project);
  const edit = useStore((s) => s.edit);
  const replace = useStore((s) => s.replace);
  const [open, setOpen] = useState(false);
  const [, bump] = useState(0);
  const versions = open ? listVersions(project.id) : [];

  const switchTo = (id: string) => edit((_, p) => { p.activeVariantId = id; });
  return (
    <div className="relative flex items-center gap-1">
      <select className="rounded border border-stone-300 bg-white px-2 py-1 text-sm" value={project.activeVariantId} onChange={(e) => switchTo(e.target.value)} data-testid="variant-select" title="Variantas">
        {project.variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
      </select>
      <button className={btn} onClick={() => setOpen(!open)} data-testid="versions-button">Variantai ir versijos ▾</button>
      {open && (
        <div className="absolute left-0 top-9 z-20 w-96 rounded border border-stone-300 bg-white p-3 text-sm shadow-lg" data-testid="versions-menu">
          <div className="mb-1 font-semibold">Variantai</div>
          {project.variants.map((v) => (
            <div key={v.id} className="flex items-center gap-2 py-0.5">
              <input className="flex-1 rounded border border-stone-200 px-1" defaultValue={v.name}
                onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== v.name) edit((_, p) => { p.variants.find((x) => x.id === v.id)!.name = name; }); }} />
              {v.id === project.activeVariantId ? <span className="text-xs text-stone-500">aktyvus</span> : <button className="text-xs underline" onClick={() => switchTo(v.id)}>rodyti</button>}
              <button className="text-xs text-red-700 disabled:opacity-30" disabled={project.variants.length < 2} onClick={() => edit((_, p) => { deleteVariant(p, v.id); })}>✕</button>
            </div>
          ))}
          <button className={`${btn} mt-1`} data-testid="duplicate-variant"
            onClick={() => edit((_, p) => { duplicateVariant(p, p.activeVariantId, `${p.variants.find((x) => x.id === p.activeVariantId)?.name ?? 'Variantas'} (kopija)`); })}>
            Kopijuoti aktyvų variantą
          </button>
          <div className="mb-1 mt-3 font-semibold">Išsaugotos versijos</div>
          <button className={btn} data-testid="save-version" onClick={() => { saveVersion(project, new Date().toLocaleString('lt-LT')); bump((n) => n + 1); }}>Išsaugoti dabartinę versiją</button>
          <div className="mt-1 max-h-52 overflow-y-auto">
            {versions.length === 0 && <div className="text-xs text-stone-500">Dar nėra išsaugotų versijų.</div>}
            {versions.map((v) => (
              <div key={v.id} className="flex items-center gap-2 border-b border-stone-100 py-1 text-xs">
                <span className="flex-1">{v.name} · {v.project.variants.length} var.</span>
                <button className="underline" onClick={() => { const r = validateProject(v.project); if (r.ok) replace(r.project as Project, `Atkurta versija ${v.name}`); setOpen(false); }}>atkurti</button>
                <button className="text-red-700" onClick={() => { removeVersion(v.id); bump((n) => n + 1); }}>✕</button>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-stone-500">Variantai saugomi projekto JSON; versijos – šios naršyklės atmintyje.</p>
        </div>
      )}
    </div>
  );
}
