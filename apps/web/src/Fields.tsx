import { useEffect, useState, type ReactNode } from 'react';
import type { PropDef } from './catalog.ts';
import { enumLabel, enumValueId, propLabel, visibleProps, allowedValues, getClass } from './catalog.ts';
import { RAL, colorHex } from './colors.ts';

export function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <label className="grid grid-cols-[8.5rem_1fr] items-center gap-2 py-1 text-sm">
      <span className="text-stone-600">{title}</span>
      {children}
    </label>
  );
}

const input = 'w-full rounded border border-stone-300 bg-white px-2 py-1 text-sm';

/** Numeric input that commits on blur / Enter and clamps to [min, max]. */
export function NumberField({ value, onChange, min, max, step, unit }: { value: number; onChange(v: number): void; min?: number; max?: number; step?: number; unit?: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const v = Number(text.replace(',', '.'));
    if (!Number.isFinite(v)) return setText(String(value));
    const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
    setText(String(c));
    if (c !== value) onChange(c);
  };
  return (
    <span className="flex items-center gap-1">
      <input className={input} inputMode="decimal" value={text} step={step} onChange={(e) => setText(e.target.value)}
        onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
      {unit && <span className="w-8 text-xs text-stone-500">{unit}</span>}
    </span>
  );
}

export function Select({ value, options, onChange }: { value: string; options: { id: string; label: string }[]; onChange(v: string): void }) {
  return (
    <select className={input} value={value} onChange={(e) => onChange(e.target.value)}>
      {!options.some((o) => o.id === value) && <option value={value}>{value}</option>}
      {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}

function PropField({ def, value, values, cls, name, onChange }: { def: PropDef; value: unknown; values: Record<string, unknown>; cls: ReturnType<typeof getClass>; name: string; onChange(v: unknown): void }) {
  switch (def.type) {
    case 'enum': {
      const allowed = cls ? allowedValues(cls, name, values) : def.values.map(enumValueId);
      return <Select value={String(value ?? def.default ?? '')} options={allowed.map((id) => ({ id, label: enumLabel(def, id) }))} onChange={(v) => onChange(typeof def.values[0] === 'number' ? Number(v) : v)} />;
    }
    case 'mm': case 'deg': case 'int': case 'number':
      return <NumberField value={Number(value ?? def.default ?? def.min)} min={def.min} max={def.max} unit={def.type === 'mm' ? 'mm' : def.type === 'deg' ? '°' : def.unit} onChange={onChange} />;
    case 'bool':
      return <input type="checkbox" className="h-4 w-4 justify-self-start" checked={Boolean(value ?? def.default)} onChange={(e) => onChange(e.target.checked)} />;
    case 'color': {
      const v = String(value ?? def.default ?? 'RAL9016');
      return (
        <span className="flex items-center gap-2">
          <span className="h-5 w-5 shrink-0 rounded border border-stone-400" style={{ background: colorHex(v) }} />
          <Select value={v} options={Object.keys(RAL).map((c) => ({ id: `RAL${c}`, label: `RAL ${c}` }))} onChange={onChange} />
        </span>
      );
    }
    default:
      return <input className={input} value={String(value ?? def.default ?? '')} onChange={(e) => onChange(e.target.value)} />;
  }
}

/** Generic editor for a catalog class: the fields come from the class props and its visibility / allowed-value rules (plan 6.6, 17.1). */
export function ClassProps({ classRef, values, onChange, only }: { classRef: string; values: Record<string, unknown>; onChange(k: string, v: unknown): void; only?: string[] }) {
  const cls = getClass(classRef);
  if (!cls) return <p className="text-xs text-red-700">Klasė {classRef} kataloge nerasta</p>;
  const withDefaults: Record<string, unknown> = { ...Object.fromEntries(Object.entries(cls.props).map(([k, p]) => [k, p.default])), ...values };
  return (
    <div>
      {visibleProps(cls, withDefaults).filter(([k]) => !only || only.includes(k)).map(([k, def]) => (
        <Row key={k} title={propLabel(def.label, k)}>
          <PropField def={def} name={k} cls={cls} value={values[k]} values={withDefaults} onChange={(v) => onChange(k, v)} />
        </Row>
      ))}
    </div>
  );
}

/**
 * An optional component of an element (gutters on a roof, shutters on a window…): a switch plus the catalog
 * class editor. Turning it on stores `{ classRef, props: {} }`; the class defaults fill the rest.
 */
export function ComponentToggle({ title, classRef, value, onChange }: {
  title: string;
  classRef: string;
  value: { classRef: string; props: Record<string, unknown>; enabled?: boolean } | undefined;
  onChange(v: { classRef: string; props: Record<string, unknown>; enabled?: boolean } | undefined): void;
}) {
  const on = Boolean(value && value.enabled !== false);
  return (
    <div className="mt-2 rounded border border-stone-200 bg-white px-2 py-1">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked ? { classRef, props: value?.props ?? {} } : undefined)} />
        {title}
      </label>
      {on && value && <ClassProps classRef={value.classRef} values={value.props} onChange={(k, v) => onChange({ ...value, props: { ...value.props, [k]: v } })} />}
    </div>
  );
}
