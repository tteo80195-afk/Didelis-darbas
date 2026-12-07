import type { DerivedModel } from '@hc/geometry';
import type { Element, RoofSpec } from '@hc/schema';
import { building, findElement, findVolume, useStore } from './store.ts';
import { addZone, deleteElement, setKneeWall, setParam, setStoreyHeight } from './editing.ts';
import { assembliesFor, catalog, label, materialLabel, refId, resolver } from './catalog.ts';
import { ClassProps, ComponentToggle, NumberField, Row, Select } from './Fields.tsx';
import { FacadePanel } from './FacadePanel.tsx';

const ROOF_SHAPES: { id: RoofSpec['shape']; label: string }[] = [
  { id: 'flat', label: 'Plokščias' }, { id: 'mono-pitch', label: 'Vienšlaitis' }, { id: 'gable', label: 'Dvišlaitis' },
  { id: 'hip', label: 'Keturšlaitis' }, { id: 'pyramid', label: 'Piramidinis' }, { id: 'half-hip', label: 'Pusvalminis' },
  { id: 'mansard', label: 'Mansardinis (laužtas)' }, { id: 'gable-kick-eave', label: 'Dvišlaitis su atlenkimu' },
  { id: 'saltbox', label: 'Asimetrinis dvišlaitis' }, { id: 'butterfly', label: 'Drugelio' },
];

const ROOF_LINES: Record<string, string> = {
  'roof-line.eave': 'Karnizas', 'roof-line.ridge': 'Kraigas', 'roof-line.hip': 'Briauna (kampinis kraigas)', 'roof-line.valley': 'Slėnis',
  'roof-line.verge': 'Vėjalentė', 'roof-line.break': 'Šlaito lūžis', 'roof-line.gable-base': 'Frontono pagrindas',
  'accessory.gutter': 'Latakai', 'accessory.downpipe': 'Lietvamzdžiai', 'accessory.fascia': 'Vėjalentės (karnizo lentos)',
  'accessory.railing': 'Turėklai', 'accessory.roof-window': 'Stoglangiai',
};

function H({ children }: { children: string }) {
  return <h2 className="mb-2 mt-1 text-xs font-semibold uppercase tracking-wide text-stone-500">{children}</h2>;
}

function DeleteButton({ id, what }: { id: string; what: string }) {
  const edit = useStore((s) => s.edit);
  const select = useStore((s) => s.select);
  return (
    <button className="mt-3 rounded border border-red-300 px-2 py-1 text-xs text-red-700 hover:bg-red-50"
      onClick={() => { edit((b) => deleteElement(b, id)); select(null); }}>Ištrinti {what}</button>
  );
}

function WallPanel({ el }: { el: Element }) {
  const edit = useStore((s) => s.edit);
  const select = useStore((s) => s.select);
  const g = el.geometry as Extract<Element['geometry'], { type: 'wall' }>;
  const exterior = (resolver.assemblyLayers(el.assembly?.assemblyId ?? '') ?? []).length > 3 || /wall\.(silicate|red|ceramic|timber|aerated|log|basement)/.test(el.assembly?.assemblyId ?? '');
  const options = [...assembliesFor('wall-ext'), ...assembliesFor('wall-int')].map((a) => ({ id: `${a.id}@${a.version}`, label: label(a.label, a.id) }));
  const layers = resolver.assemblyLayers(el.assembly?.assemblyId ?? '') ?? [];
  const set = (fn: (e: Element) => void) => edit((b) => { const e = b.elements.find((x) => x.id === el.id); if (e) fn(e); });
  const len = Math.hypot(g.end.x - g.start.x, g.end.y - g.start.y);
  return (
    <div>
      <H>{`Siena ${el.id}${exterior ? ' (išorinė)' : ''}`}</H>
      <Row title="Konstrukcija">
        <Select value={el.assembly?.assemblyId ?? ''} options={options} onChange={(v) => set((e) => { e.assembly = { assemblyId: v, overrides: [] }; })} />
      </Row>
      <Row title="Aukštis">
        {g.height === 'roof'
          ? <span className="text-sm text-stone-500">iki stogo (frontonas)</span>
          : <NumberField value={g.height} min={300} max={6000} unit="mm" onChange={(v) => set((e) => { (e.geometry as typeof g).height = v; })} />}
      </Row>
      <Row title="Ilgis"><span className="text-sm">{(len / 1000).toFixed(2)} m</span></Row>
      <div className="mt-3 rounded border border-stone-200 bg-white p-2 text-xs">
        <div className="mb-1 font-semibold">Sluoksniai (iš lauko į vidų)</div>
        {layers.map((l, i) => (
          <div key={i} className="flex justify-between gap-2 py-0.5">
            <span>{materialLabel(l.materialId)}{l.isCore ? ' ●' : ''}</span>
            <span className="tabular-nums text-stone-500">{l.thickness} mm</span>
          </div>
        ))}
        <div className="mt-1 flex justify-between border-t border-stone-200 pt-1 font-semibold">
          <span>Iš viso</span><span className="tabular-nums">{layers.reduce((s, l) => s + l.thickness, 0)} mm</span>
        </div>
      </div>
      <button className="mr-2 mt-3 rounded border border-stone-300 px-2 py-1 text-xs hover:bg-stone-100" data-testid="wall-zone"
        onClick={() => { edit((b) => { addZone(b, { kind: 'walls', wallIds: [el.id] }, 'brick.clinker-red'); }); select(null); }}>
        Atskira šios sienos fasado apdaila
      </button>
      <DeleteButton id={el.id} what="sieną (ir jos angas)" />
    </div>
  );
}

function OpeningPanel({ el }: { el: Element }) {
  const edit = useStore((s) => s.edit);
  const g = el.geometry as Extract<Element['geometry'], { type: 'opening' }>;
  const set = (fn: (e: Element) => void) => edit((b) => { const e = b.elements.find((x) => x.id === el.id); if (e) fn(e); });
  const geo = (k: 'offset' | 'width' | 'height' | 'sillHeight') => (v: number) => set((e) => { (e.geometry as typeof g)[k] = v; });
  const comp = (name: string) => (k: string, v: unknown) => set((e) => {
    const c = e.components[name];
    if (c) c.props = { ...c.props, [k]: v as never };
  });
  const isDoor = el.kind === 'door' || el.kind === 'garage-door';
  return (
    <div>
      <H>{`${isDoor ? 'Durys' : 'Langas'} ${el.id}`}</H>
      <Row title="Padėtis sienoje"><NumberField value={g.offset} min={0} max={30000} unit="mm" onChange={geo('offset')} /></Row>
      <Row title="Plotis"><NumberField value={g.width} min={300} max={6000} unit="mm" onChange={geo('width')} /></Row>
      <Row title="Aukštis"><NumberField value={g.height} min={300} max={3000} unit="mm" onChange={geo('height')} /></Row>
      {!isDoor && <Row title="Palangės aukštis"><NumberField value={g.sillHeight} min={0} max={2500} unit="mm" onChange={geo('sillHeight')} /></Row>}
      {el.components.frame && (
        <>
          <H>Rėmas</H>
          <ClassProps classRef={el.components.frame.classRef} values={el.components.frame.props} onChange={comp('frame')} />
        </>
      )}
      {el.components.glazing && (
        <>
          <H>Stiklo paketas</H>
          <ClassProps classRef={el.components.glazing.classRef} values={el.components.glazing.props} onChange={comp('glazing')} />
        </>
      )}
      {!isDoor && (
        <>
          <H>Lango komponentai</H>
          {([['layout', 'window.layout@1', 'Išdėstymas (orlaidė viršuje)', { type: 'transom', transomHeight: 400 }], ['grilles', 'window.grilles@1', 'Grotelės (skaidymas)', { type: 'applied', pattern: 'cross' }], ['shading', 'window.shading@1', 'Žaliuzės / ritininės užuolaidos', { type: 'roller.top-box' }], ['hardware', 'window.hardware@1', 'Rankenos', { handleColor: 'white' }]] as const).map(([key, cref, title, init]) => (
            <ComponentToggle key={key} title={title} classRef={cref} value={el.components[key] as never}
              onChange={(v) => set((e) => { if (v) e.components[key] = { ...v, props: { ...init, ...v.props } } as never; else delete e.components[key]; })} />
          ))}
        </>
      )}
      {isDoor && (
        <Row title="Tipas">
          <Select value={el.kind} options={[{ id: 'door', label: 'Durys' }, { id: 'garage-door', label: 'Garažo vartai (sekciniai)' }]} onChange={(v) => set((e) => { e.kind = v as Element['kind']; })} />
        </Row>
      )}
      <H>Fasade</H>
      <ComponentToggle title="Apvadai" classRef="facade.trim@1" value={el.components.trim as never}
        onChange={(v) => set((e) => { if (v) e.components.trim = { ...v, props: { type: 'window-surround.wood-flat', ...v.props } } as never; else delete e.components.trim; })} />
      {!isDoor && (
        <ComponentToggle title="Langinės" classRef="facade.shutter@1" value={el.components.shutters as never}
          onChange={(v) => set((e) => { if (v) e.components.shutters = v as never; else delete e.components.shutters; })} />
      )}
      <DeleteButton id={el.id} what={isDoor ? 'duris' : 'langą'} />
    </div>
  );
}

function RoofPanel({ volumeId }: { volumeId: string }) {
  const project = useStore((s) => s.project);
  const edit = useStore((s) => s.edit);
  const v = findVolume(project, volumeId);
  if (!v) return null;
  const r = v.roof;
  const set = (fn: (roof: RoofSpec) => void) => edit((b) => { const vol = b.volumes.find((x) => x.id === volumeId); if (vol) fn(vol.roof); });
  return (
    <div>
      <H>Stogas</H>
      <Row title="Forma"><Select value={r.shape} options={ROOF_SHAPES} onChange={(s) => set((x) => { x.shape = s as RoofSpec['shape']; })} /></Row>
      {r.shape !== 'flat' && <Row title="Nuolydis"><NumberField value={r.pitchDeg} min={3} max={75} unit="°" onChange={(p) => set((x) => { x.pitchDeg = p; })} /></Row>}
      <Row title="Karnizo iškyša"><NumberField value={r.eaveOverhang} min={0} max={1500} unit="mm" onChange={(p) => set((x) => { x.eaveOverhang = p; })} /></Row>
      <Row title="Vėjalentės iškyša"><NumberField value={r.vergeOverhang} min={0} max={1500} unit="mm" onChange={(p) => set((x) => { x.vergeOverhang = p; })} /></Row>
      {r.covering && (
        <>
          <H>Danga</H>
          <ClassProps classRef={r.covering.classRef} values={r.covering.props} onChange={(k, val) => set((x) => { if (x.covering) x.covering.props = { ...x.covering.props, [k]: val as never }; })} />
        </>
      )}
      <H>Karnizas ir lietaus nuvedimas</H>
      {([['gutter', 'roof.gutter@1', 'Latakai ir lietvamzdžiai'], ['eave', 'roof.eave@1', 'Vėjalentė (karnizo lenta)'], ['detail', 'roof.eave.detail@1', 'Pakalimas po iškyša']] as const).map(([key, cref, title]) => (
        <ComponentToggle key={key} title={title} classRef={cref} value={r.components[key] as never}
          onChange={(v) => set((x) => { if (v) x.components[key] = v as never; else delete x.components[key]; })} />
      ))}
    </div>
  );
}

const KIND_LT: Record<string, string> = {
  basement: 'rūsys', 'semi-basement': 'cokolinis', ground: '1 aukštas', upper: 'aukštas', 'attic-habitable': 'mansarda', 'attic-cold': 'šalta pastogė',
};

function Storeys() {
  const project = useStore((s) => s.project);
  const edit = useStore((s) => s.edit);
  const b = building(project);
  const storeys = [...b.storeys].sort((x, y) => y.elevation - x.elevation);
  return (
    <div className="mb-2" data-testid="storeys">
      <H>Aukštai</H>
      {storeys.map((s) => (
        <div key={s.id} className="mb-1 rounded border border-stone-200 bg-white px-2 py-1">
          <div className="text-xs text-stone-500">{s.name ?? s.id} · {KIND_LT[s.kind] ?? s.kind} · {s.elevation >= 0 ? '+' : '−'}{Math.abs(s.elevation / 1000).toFixed(2)} m</div>
          <Row title="Aukštis"><NumberField value={s.height} min={1800} max={6000} unit="mm" onChange={(h) => edit((bb) => setStoreyHeight(bb, s.id, h))} /></Row>
          {(s.kind === 'attic-habitable' || s.kind === 'attic-cold') && (
            <Row title="Pastogės sienelė"><NumberField value={s.kneeWall ?? 0} min={0} max={2000} unit="mm" onChange={(k) => edit((bb) => setKneeWall(bb, s.id, k))} /></Row>
          )}
        </div>
      ))}
    </div>
  );
}

const KIND_TITLE: Record<string, string> = { skylight: 'Stoglangis', chimney: 'Kaminas', terrace: 'Terasa', balcony: 'Balkonas', porch: 'Prieangis', canopy: 'Stogelis', slab: 'Perdanga' };

/** Small elements (chimney, terrace, balcony…): their catalog components, a railing switch for platforms. */
function ElementPanel({ el }: { el: Element }) {
  const edit = useStore((s) => s.edit);
  const set = (fn: (e: Element) => void) => edit((b) => { const e = b.elements.find((x) => x.id === el.id); if (e) fn(e); });
  const platform = el.kind === 'terrace' || el.kind === 'balcony' || el.kind === 'porch';
  return (
    <div>
      <H>{`${KIND_TITLE[el.kind] ?? el.kind} ${el.id}`}</H>
      {el.geometry.type === 'generic' && el.kind === 'skylight' && (['width', 'length'] as const).map((k) => (
        <Row key={k} title={k === 'width' ? 'Plotis' : 'Ilgis (šlaitu)'}>
          <NumberField value={Number((el.geometry as { params: Record<string, number> }).params[k] ?? 0)} min={400} max={3000} unit="mm" onChange={(v) => edit((b) => setParam(b, el.id, k, v))} />
        </Row>
      ))}
      {Object.entries(el.components).filter(([k]) => k !== 'railing').map(([k, c]) => (
        <div key={k}><ClassProps classRef={c.classRef} values={c.props} onChange={(p, v) => set((e) => { const cc = e.components[k]; if (cc) cc.props = { ...cc.props, [p]: v as never }; })} /></div>
      ))}
      {platform && (
        <ComponentToggle title="Turėklai" classRef="outdoor-space.railing@1" value={el.components.railing as never}
          onChange={(v) => set((e) => { if (v) e.components.railing = v as never; else delete e.components.railing; })} />
      )}
      {!platform && Object.keys(el.components).length === 0 && <p className="text-sm text-stone-500">Klasė {refId(el.classRef)}.</p>}
      <DeleteButton id={el.id} what="elementą" />
    </div>
  );
}

function Summary({ model }: { model: DerivedModel }) {
  const project = useStore((s) => s.project);
  const b = building(project);
  const roof = model.buildings[0]?.roofs[0]?.roof;
  return (
    <div>
      <H>Namas</H>
      <p className="text-sm">{project.meta.title}</p>
      <p className="mb-2 text-xs text-stone-500">{b.yearBuilt ? `Statytas ${b.yearBuilt} m. · ` : ''}{b.storeys.length} lygiai · katalogas {catalog.version}</p>
      {roof && <p className="text-sm">Stogas: {roof.areaM2.toFixed(1)} m², kraigas {(roof.ridgeZ / 1000).toFixed(2)} m</p>}
      <p className="mt-2 text-xs text-stone-500">Spustelėkite sieną, langą ar stogą plane arba 3D vaizde.</p>
      <Storeys />
      <FacadePanel model={model} />
      <H>Kiekiai (neto)</H>
      <table className="w-full text-xs">
        <tbody>
          {model.quantities.map((q) => (
            <tr key={`${q.materialId}-${q.source}`} className="border-b border-stone-200">
              <td className="py-0.5 pr-2">{ROOF_LINES[q.materialId] ?? materialLabel(q.materialId)}</td>
              <td className="text-stone-500">{q.source}</td>
              <td className="text-right tabular-nums">{q.net.toFixed(2)} {q.unit === 'm3' ? 'm³' : q.unit === 'm2' ? 'm²' : q.unit === 'pcs' ? 'vnt.' : 'm'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Panel({ model }: { model: DerivedModel }) {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  let body;
  if (selection?.kind === 'roof') body = <RoofPanel volumeId={selection.volumeId} />;
  else if (selection?.kind === 'element') {
    const el = findElement(project, selection.id);
    if (el?.kind === 'wall') body = <WallPanel el={el} />;
    else if (el && el.geometry.type === 'opening') body = <OpeningPanel el={el} />;
    else if (el) body = <ElementPanel el={el} />;
  }
  return (
    <div className="h-full overflow-y-auto p-3" data-testid="panel">
      {body ?? <Summary model={model} />}
      {model.warnings.length > 0 && (
        <div className="mt-3 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
          {model.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
        </div>
      )}
    </div>
  );
}
