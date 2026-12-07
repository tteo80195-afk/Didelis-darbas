import { create } from 'zustand';
import { validateProject, type Building, type Element, type Project, type Volume } from '@hc/schema';
import { ARCHETYPES } from '@hc/archetypes';

export type Tool = 'select' | 'wall' | 'window' | 'door';

export type Selection = { kind: 'element'; id: string } | { kind: 'roof'; volumeId: string } | null;

const STORAGE_KEY = 'hc.project.v1';
const HISTORY = 100;

function fromArchetype(id: string, params?: Record<string, unknown>): Project {
  return validateProject(ARCHETYPES[id]!.build(params)).project as Project;
}

function loadStored(): Project | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return undefined;
    const res = validateProject(JSON.parse(raw));
    return res.ok ? (res.project as Project) : undefined;
  } catch {
    return undefined;
  }
}

interface State {
  project: Project;
  selection: Selection;
  storeyId: string;
  past: Project[];
  future: Project[];
  message: string | undefined;
  showRoof: boolean;
  toggleRoof(): void;
  select(sel: Selection): void;
  setStorey(id: string): void;
  /** Apply an edit to a copy of the project (one undo step; `transient` edits join the current gesture). */
  edit(fn: (b: Building, p: Project) => void, opts?: { transient?: boolean }): void;
  /** Start a drag gesture: the state before it becomes one undo step. */
  beginGesture(): void;
  tool: Tool;
  setTool(t: Tool): void;
  wallAssembly: string;
  setWallAssembly(id: string): void;
  replace(p: Project, message?: string): void;
  undo(): void;
  redo(): void;
  importJson(text: string): void;
  createFromArchetype(id: string, params?: Record<string, unknown>): void;
}

export function building(p: Project): Building {
  const v = p.variants.find((x) => x.id === p.activeVariantId) ?? p.variants[0]!;
  return v.buildings[0]!;
}

export function findElement(p: Project, id: string): Element | undefined {
  return building(p).elements.find((e) => e.id === id);
}

export function findVolume(p: Project, id: string): Volume | undefined {
  return building(p).volumes.find((v) => v.id === id);
}

const initial = loadStored() ?? fromArchetype('LT-08');

export const useStore = create<State>((set, get) => ({
  project: initial,
  selection: null,
  storeyId: building(initial).storeys.find((s) => s.kind === 'ground')?.id ?? building(initial).storeys[0]!.id,
  past: [],
  future: [],
  message: undefined,
  showRoof: true,
  toggleRoof: () => set({ showRoof: !get().showRoof }),
  select: (selection) => set({ selection }),
  setStorey: (storeyId) => set({ storeyId }),
  tool: 'select',
  setTool: (tool) => set({ tool }),
  wallAssembly: 'assembly.wall.partition-brick-120@1',
  setWallAssembly: (wallAssembly) => set({ wallAssembly }),
  beginGesture() {
    set({ past: [...get().past, get().project].slice(-HISTORY), future: [] });
  },
  edit(fn, opts) {
    const cur = get().project;
    const next = structuredClone(cur);
    fn(building(next), next);
    const res = validateProject(next);
    if (!res.ok) {
      set({ message: res.issues.filter((i) => i.severity === 'error').map((i) => `${i.path}: ${i.message}`).join('; ') });
      return;
    }
    if (opts?.transient) set({ project: res.project as Project, message: undefined });
    else set({ project: res.project as Project, past: [...get().past, cur].slice(-HISTORY), future: [], message: undefined });
  },
  replace(p, message) {
    set({ project: p, past: [...get().past, get().project].slice(-HISTORY), future: [], selection: null, message });
  },
  undo() {
    const { past, project, future } = get();
    const prev = past[past.length - 1];
    if (prev) set({ project: prev, past: past.slice(0, -1), future: [project, ...future] });
  },
  redo() {
    const { past, project, future } = get();
    const next = future[0];
    if (next) set({ project: next, past: [...past, project], future: future.slice(1) });
  },
  importJson(text) {
    try {
      const res = validateProject(JSON.parse(text));
      if (!res.ok) {
        set({ message: `Netinkamas projektas: ${res.issues.slice(0, 3).map((i) => `${i.path}: ${i.message}`).join('; ')}` });
        return;
      }
      get().replace(res.project as Project, 'Projektas įkeltas');
      const b = building(res.project as Project);
      set({ storeyId: b.storeys[0]!.id });
    } catch (e) {
      set({ message: `Nepavyko perskaityti JSON: ${(e as Error).message}` });
    }
  },
  createFromArchetype(id, params) {
    const p = fromArchetype(id, params);
    get().replace(p, `Sukurta iš archetipo ${id}`);
    const b = building(p);
    set({ storeyId: b.storeys.find((s) => s.kind === 'ground')?.id ?? b.storeys[0]!.id });
  },
}));

// persist (plan: projects are small JSON documents; localStorage is enough for the prototype)
let timer: ReturnType<typeof setTimeout> | undefined;
useStore.subscribe((s, prev) => {
  if (s.project === prev.project) return;
  clearTimeout(timer);
  timer = setTimeout(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(s.project)), 300);
});

// test / debugging hook (E2E tests read the store state)
if (typeof window !== 'undefined') (window as unknown as { __hcStore?: typeof useStore }).__hcStore = useStore;
