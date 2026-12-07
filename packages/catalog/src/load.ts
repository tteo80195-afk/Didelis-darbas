import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { LineCounter, parseAllDocuments, isMap, isSeq, type Node as YNode, type Document } from 'yaml';

export interface Diagnostic {
  file: string;
  line: number;
  col: number;
  message: string;
  severity: 'error' | 'warning';
}

export function formatDiagnostic(d: Diagnostic): string {
  return `${d.file}:${d.line}:${d.col}: ${d.severity}: ${d.message}`;
}

/** A YAML item with the means to locate any of its sub-paths in the source file. */
export interface SourceItem {
  kind: 'class' | 'material' | 'assembly' | 'pattern' | 'region' | 'rules' | 'rule-tests' | 'archetype';
  file: string;
  data: unknown;
  locate: (path: readonly PropertyKey[]) => { line: number; col: number };
}

function walk(dir: string): string[] {
  let out: string[] = [];
  let entries: string[];
  try { entries = readdirSync(dir).sort(); } catch { return out; }
  for (const e of entries) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out = out.concat(walk(p));
    else if (/\.ya?ml$/.test(e)) out.push(p);
  }
  return out;
}

function nodeAt(root: YNode | null | undefined, path: readonly PropertyKey[]): YNode | null | undefined {
  let cur: YNode | null | undefined = root;
  let last: YNode | null | undefined = root;
  for (const key of path) {
    if (isMap(cur)) {
      const pair = cur.items.find((it) => (it.key as { value?: unknown })?.value === key);
      if (!pair) return last;
      last = (pair.value as YNode) ?? (pair.key as YNode);
      cur = pair.value as YNode;
      if (!cur) return pair.key as YNode;
    } else if (isSeq(cur) && typeof key === 'number') {
      const it = cur.items[key] as YNode | undefined;
      if (!it) return last;
      cur = it;
      last = it;
    } else {
      return last;
    }
  }
  return cur ?? last;
}

function makeLocator(lc: LineCounter, root: YNode | null | undefined) {
  return (path: readonly PropertyKey[]) => {
    const n = nodeAt(root, path);
    const offset = n?.range?.[0] ?? 0;
    const pos = lc.linePos(offset);
    return { line: pos.line, col: pos.col };
  };
}

const LIST_KEYS: Record<string, SourceItem['kind']> = { materials: 'material', assemblies: 'assembly', patterns: 'pattern' };

export interface LoadResult { items: SourceItem[]; diagnostics: Diagnostic[] }

/** Load every YAML file under the catalog root, keeping source positions for diagnostics. */
export function loadCatalogSources(root: string): LoadResult {
  const items: SourceItem[] = [];
  const diagnostics: Diagnostic[] = [];
  const dirs: [string, SourceItem['kind']][] = [
    ['classes', 'class'], ['materials', 'material'], ['assemblies', 'assembly'], ['patterns', 'pattern'],
    ['regions', 'region'], ['rules', 'rules'], ['archetypes', 'archetype'],
  ];
  for (const [dir, kind] of dirs) {
    for (const abs of walk(join(root, dir))) {
      const file = relative(root, abs);
      const lc = new LineCounter();
      let docs: Document.Parsed[];
      const text = readFileSync(abs, 'utf8');
      try {
        docs = parseAllDocuments(text, { lineCounter: lc, prettyErrors: true }) as Document.Parsed[];
      } catch (e) {
        diagnostics.push({ file, line: 1, col: 1, message: (e as Error).message, severity: 'error' });
        continue;
      }
      for (const doc of docs) {
        for (const err of doc.errors) {
          const pos = lc.linePos(err.pos[0]);
          diagnostics.push({ file, line: pos.line, col: pos.col, message: `YAML: ${err.message.split('\n')[0]}`, severity: 'error' });
        }
        if (doc.errors.length) continue;
        const data = doc.toJS({ maxAliasCount: 100 }) as unknown;
        if (data === null || data === undefined) continue;
        let k: SourceItem['kind'] = kind;
        if (kind === 'rules' && file.endsWith('.test.yaml')) k = 'rule-tests';
        const listKey = Object.keys(LIST_KEYS).find((lk) => typeof data === 'object' && data !== null && lk in data && Array.isArray((data as Record<string, unknown>)[lk]));
        if (listKey && (kind === 'material' || kind === 'assembly' || kind === 'pattern')) {
          const arr = (data as Record<string, unknown[]>)[listKey]!;
          const seqNode = nodeAt(doc.contents as YNode, [listKey]);
          arr.forEach((entry, i) => {
            items.push({ kind: LIST_KEYS[listKey]!, file, data: entry, locate: makeLocator(lc, nodeAt(seqNode, [i])) });
          });
        } else {
          items.push({ kind: k, file, data, locate: makeLocator(lc, doc.contents as YNode) });
        }
      }
    }
  }
  return { items, diagnostics };
}
