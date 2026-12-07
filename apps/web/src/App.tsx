import { useEffect, useRef, useState } from 'react';
import { useStore } from './store.ts';
import { useDerived } from './derived.ts';
import { Plan2D } from './Plan2D.tsx';
import { View3D } from './View3D.tsx';
import { Panel } from './Panel.tsx';
import { Gallery } from './Gallery.tsx';
import { Variants } from './Variants.tsx';

const btn = 'rounded border border-stone-300 bg-white px-2 py-1 text-sm hover:bg-stone-100 disabled:opacity-40';

export function App() {
  const model = useDerived();
  const { undo, redo, past, future, project, importJson, message, showRoof, toggleRoof } = useStore();
  const [gallery, setGallery] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const b = model.buildings[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      if ((e.key === 'z' && e.shiftKey) || e.key === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${project.id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="grid h-full grid-rows-[auto_1fr]">
      <header className="flex flex-wrap items-center gap-2 border-b border-stone-300 bg-stone-50 px-3 py-2">
        <h1 className="mr-4 font-semibold">Namo konfigūratorius</h1>
        <button className={btn} onClick={undo} disabled={!past.length} title="Ctrl+Z">↶ Atšaukti</button>
        <button className={btn} onClick={redo} disabled={!future.length} title="Ctrl+Shift+Z">↷ Grąžinti</button>
        <button className={btn} onClick={toggleRoof}>{showRoof ? 'Slėpti stogą' : 'Rodyti stogą'}</button>
        <Variants />
        <span className="flex-1" />
        <button className={btn} onClick={() => setGallery(true)}>Naujas iš archetipo…</button>
        <button className={btn} onClick={() => fileRef.current?.click()}>Importuoti JSON</button>
        <button className={btn} onClick={exportJson}>Eksportuoti JSON</button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
          onChange={async (e) => { const f = e.target.files?.[0]; if (f) importJson(await f.text()); e.target.value = ''; }} />
        {message && <span className="w-full text-xs text-stone-600" role="status">{message}</span>}
      </header>
      <main className="grid min-h-0 grid-cols-[minmax(280px,1fr)_2fr_320px]">
        <section className="min-h-0 border-r border-stone-300">{b && <Plan2D derived={b} />}</section>
        <section className="min-h-0">{b && <View3D derived={b} />}</section>
        <aside className="min-h-0 border-l border-stone-300 bg-stone-50">{<Panel model={model} />}</aside>
      </main>
      {gallery && <Gallery onClose={() => setGallery(false)} />}
    </div>
  );
}
