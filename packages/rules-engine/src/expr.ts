/**
 * A small, safe expression language for catalog rules (plan 17.2).
 * No JavaScript is ever evaluated: catalog YAML only contains strings parsed by this module.
 *
 *   material in [pvc, wood-alu]          bare identifiers inside a list are enum literals
 *   slopeDeg >= 40 and not flatRoof
 *   building.yearBuilt between 1960 and 1992
 *   host.wall.thickness - position.offsetFromExterior + 20   (subtraction needs spaces;
 *                                                             "wood-alu" is one identifier)
 */

export type Value = number | string | boolean | null | Value[];

export type Node =
  | { t: 'num'; v: number; pos: number }
  | { t: 'str'; v: string; pos: number }
  | { t: 'bool'; v: boolean; pos: number }
  | { t: 'null'; pos: number }
  | { t: 'var'; path: string[]; pos: number }
  | { t: 'list'; items: Node[]; pos: number }
  | { t: 'un'; op: '-' | 'not'; arg: Node; pos: number }
  | { t: 'bin'; op: BinOp; l: Node; r: Node; pos: number }
  | { t: 'in'; negate: boolean; l: Node; r: Node; pos: number }
  | { t: 'between'; v: Node; lo: Node; hi: Node; pos: number }
  | { t: 'call'; fn: string; args: Node[]; pos: number };

type BinOp = '+' | '-' | '*' | '/' | '%' | '==' | '!=' | '<' | '<=' | '>' | '>=' | 'and' | 'or';

export class ExprError extends Error {
  readonly pos: number;
  readonly source: string;
  constructor(message: string, pos: number, source: string) {
    super(`${message} at column ${pos + 1}: ${source}`);
    this.pos = pos;
    this.source = source;
  }
}

interface Tok { k: 'num' | 'str' | 'id' | 'op' | 'eof'; v: string; pos: number }

const KEYWORDS = new Set(['and', 'or', 'not', 'in', 'between', 'true', 'false', 'null']);

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^[0-9]*\.?[0-9]+(e[+-]?[0-9]+)?/i.exec(src.slice(i))!;
      out.push({ k: 'num', v: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      let s = '';
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\' && j + 1 < src.length) { s += src[j + 1]; j += 2; continue; }
        s += src[j];
        j++;
      }
      if (j >= src.length) throw new ExprError('Unterminated string', i, src);
      out.push({ k: 'str', v: s, pos: i });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      // identifiers may contain '-' when directly followed by a letter/digit (enum values like "wood-alu", "1-5y" handled as strings)
      const m = /^[A-Za-z_][A-Za-z0-9_]*(?:-[A-Za-z0-9_]+)*/.exec(src.slice(i))!;
      out.push({ k: 'id', v: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(two)) {
      out.push({ k: 'op', v: two === '&&' ? 'and' : two === '||' ? 'or' : two, pos: i });
      i += 2;
      continue;
    }
    if ('+-*/%<>()[],.!'.includes(c)) {
      out.push({ k: 'op', v: c === '!' ? 'not' : c, pos: i });
      i++;
      continue;
    }
    throw new ExprError(`Unexpected character "${c}"`, i, src);
  }
  out.push({ k: 'eof', v: '', pos: src.length });
  return out;
}

export const FUNCTIONS: Record<string, (...a: Value[]) => Value> = {
  min: (...a) => Math.min(...a.map(Number)),
  max: (...a) => Math.max(...a.map(Number)),
  abs: (a) => Math.abs(Number(a)),
  round: (a, d) => { const f = 10 ** Number(d ?? 0); return Math.round(Number(a) * f) / f; },
  floor: (a) => Math.floor(Number(a)),
  ceil: (a) => Math.ceil(Number(a)),
  sqrt: (a) => Math.sqrt(Number(a)),
  tan: (deg) => Math.tan((Number(deg) * Math.PI) / 180),
  atan: (x) => (Math.atan(Number(x)) * 180) / Math.PI,
  len: (a) => (Array.isArray(a) || typeof a === 'string' ? a.length : 0),
  exists: (a) => a !== null && a !== undefined,
  startsWith: (a, b) => typeof a === 'string' && typeof b === 'string' && a.startsWith(b),
  coalesce: (...a) => a.find((x) => x !== null && x !== undefined) ?? null,
};

class Parser {
  private i = 0;
  private readonly toks: Tok[];
  private readonly src: string;
  constructor(toks: Tok[], src: string) {
    this.toks = toks;
    this.src = src;
  }
  private peek(): Tok { return this.toks[this.i]!; }
  private next(): Tok { return this.toks[this.i++]!; }
  private isOp(v: string): boolean { const t = this.peek(); return t.k === 'op' && t.v === v; }
  private isKw(v: string): boolean { const t = this.peek(); return t.k === 'id' && t.v === v; }
  private expectOp(v: string): void {
    const t = this.next();
    if (t.k !== 'op' || t.v !== v) throw new ExprError(`Expected "${v}"`, t.pos, this.src);
  }

  parse(): Node {
    const n = this.or();
    const t = this.peek();
    if (t.k !== 'eof') throw new ExprError(`Unexpected "${t.v}"`, t.pos, this.src);
    return n;
  }
  private or(): Node {
    let l = this.and();
    while (this.isKw('or') || this.isOp('or')) { const p = this.next().pos; l = { t: 'bin', op: 'or', l, r: this.and(), pos: p }; }
    return l;
  }
  private and(): Node {
    let l = this.not();
    while (this.isKw('and') || this.isOp('and')) { const p = this.next().pos; l = { t: 'bin', op: 'and', l, r: this.not(), pos: p }; }
    return l;
  }
  private not(): Node {
    if (this.isKw('not') || this.isOp('not')) { const p = this.next().pos; return { t: 'un', op: 'not', arg: this.not(), pos: p }; }
    return this.cmp();
  }
  private cmp(): Node {
    const l = this.add();
    const t = this.peek();
    if (t.k === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(t.v)) {
      this.next();
      return { t: 'bin', op: t.v as BinOp, l, r: this.add(), pos: t.pos };
    }
    if (this.isKw('in')) { this.next(); return { t: 'in', negate: false, l, r: this.add(), pos: t.pos }; }
    if (this.isKw('not') && this.toks[this.i + 1]?.v === 'in') {
      this.next(); this.next();
      return { t: 'in', negate: true, l, r: this.add(), pos: t.pos };
    }
    if (this.isKw('between')) {
      this.next();
      const lo = this.add();
      if (!this.isKw('and')) throw new ExprError('Expected "and" in between', this.peek().pos, this.src);
      this.next();
      return { t: 'between', v: l, lo, hi: this.add(), pos: t.pos };
    }
    return l;
  }
  private add(): Node {
    let l = this.mul();
    while (this.isOp('+') || this.isOp('-')) { const t = this.next(); l = { t: 'bin', op: t.v as BinOp, l, r: this.mul(), pos: t.pos }; }
    return l;
  }
  private mul(): Node {
    let l = this.unary();
    while (this.isOp('*') || this.isOp('/') || this.isOp('%')) { const t = this.next(); l = { t: 'bin', op: t.v as BinOp, l, r: this.unary(), pos: t.pos }; }
    return l;
  }
  private unary(): Node {
    if (this.isOp('-')) { const p = this.next().pos; return { t: 'un', op: '-', arg: this.unary(), pos: p }; }
    return this.primary(false);
  }
  private primary(inList: boolean): Node {
    const t = this.next();
    if (t.k === 'num') return { t: 'num', v: Number(t.v), pos: t.pos };
    if (t.k === 'str') return { t: 'str', v: t.v, pos: t.pos };
    if (t.k === 'op' && t.v === '(') { const n = this.or(); this.expectOp(')'); return n; }
    if (t.k === 'op' && t.v === '[') {
      const items: Node[] = [];
      if (!this.isOp(']')) {
        do { items.push(this.listItem()); } while (this.isOp(',') && this.next());
      }
      this.expectOp(']');
      return { t: 'list', items, pos: t.pos };
    }
    if (t.k === 'id') {
      if (t.v === 'true' || t.v === 'false') return { t: 'bool', v: t.v === 'true', pos: t.pos };
      if (t.v === 'null') return { t: 'null', pos: t.pos };
      if (KEYWORDS.has(t.v)) throw new ExprError(`Unexpected keyword "${t.v}"`, t.pos, this.src);
      if (this.isOp('(')) {
        if (!Object.hasOwn(FUNCTIONS, t.v)) throw new ExprError(`Unknown function "${t.v}"`, t.pos, this.src);
        this.next();
        const args: Node[] = [];
        if (!this.isOp(')')) { do { args.push(this.or()); } while (this.isOp(',') && this.next()); }
        this.expectOp(')');
        return { t: 'call', fn: t.v, args, pos: t.pos };
      }
      const path = [t.v];
      while (this.isOp('.')) {
        this.next();
        const p = this.next();
        if (p.k !== 'id') throw new ExprError('Expected property name after "."', p.pos, this.src);
        path.push(p.v);
      }
      if (inList && path.length === 1) return { t: 'str', v: t.v, pos: t.pos };
      return { t: 'var', path, pos: t.pos };
    }
    throw new ExprError(t.k === 'eof' ? 'Unexpected end of expression' : `Unexpected "${t.v}"`, t.pos, this.src);
  }
  /** Inside lists, a bare single identifier is an enum literal: [pvc, wood-alu]. */
  private listItem(): Node {
    const t = this.peek();
    const after = this.toks[this.i + 1];
    if (t.k === 'id' && !KEYWORDS.has(t.v) && after && after.k === 'op' && (after.v === ',' || after.v === ']')) {
      return this.primary(true);
    }
    return this.or();
  }
}

const cache = new Map<string, Node>();

export function parseExpr(src: string): Node {
  let n = cache.get(src);
  if (!n) {
    n = new Parser(tokenize(src), src).parse();
    if (cache.size > 5000) cache.clear();
    cache.set(src, n);
  }
  return n;
}

export type Scope = Record<string, unknown>;

function lookup(scope: Scope, path: string[]): Value {
  let cur: unknown = scope;
  for (const key of path) {
    if (cur === null || typeof cur !== 'object') return null;
    // Only own data properties: never reach prototypes (constructor, __proto__, ...).
    if (!Object.prototype.hasOwnProperty.call(cur, key)) return null;
    cur = (cur as Record<string, unknown>)[key];
    if (typeof cur === 'function') return null;
  }
  if (cur === undefined) return null;
  if (typeof cur === 'object' && cur !== null && !Array.isArray(cur)) {
    // Objects are compared by their `id` / `code` / `classRef` when present (e.g. a ComponentValue).
    const o = cur as Record<string, unknown>;
    const key = o.classRef ?? o.id ?? o.code ?? o.materialId;
    return typeof key === 'string' ? key.replace(/@\d+$/, '') : null;
  }
  return cur as Value;
}

function eq(a: Value, b: Value): boolean {
  if (typeof a === 'string' && typeof b === 'string') return a.replace(/@\d+$/, '') === b.replace(/@\d+$/, '');
  return a === b;
}

function num(v: Value, n: Node, src: string): number {
  if (typeof v === 'number') return v;
  if (v === null) return NaN;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const x = Number(v);
  if (Number.isNaN(x)) throw new ExprError(`Expected a number, got "${String(v)}"`, n.pos, src);
  return x;
}

export function evaluate(src: string | Node, scope: Scope): Value {
  const node = typeof src === 'string' ? parseExpr(src) : src;
  const text = typeof src === 'string' ? src : '';
  const ev = (n: Node): Value => {
    switch (n.t) {
      case 'num': return n.v;
      case 'str': return n.v;
      case 'bool': return n.v;
      case 'null': return null;
      case 'var': return lookup(scope, n.path);
      case 'list': return n.items.map(ev);
      case 'un': return n.op === 'not' ? !truthy(ev(n.arg)) : -num(ev(n.arg), n, text);
      case 'call': return FUNCTIONS[n.fn]!(...n.args.map(ev));
      case 'in': {
        const l = ev(n.l);
        const r = ev(n.r);
        const hit = Array.isArray(r) ? r.some((x) => eq(l, x)) : typeof r === 'string' && typeof l === 'string' ? r.includes(l) : false;
        return n.negate ? !hit : hit;
      }
      case 'between': {
        const v = ev(n.v);
        if (v === null) return false;
        const x = num(v, n, text);
        return x >= num(ev(n.lo), n, text) && x <= num(ev(n.hi), n, text);
      }
      case 'bin': {
        if (n.op === 'and') return truthy(ev(n.l)) && truthy(ev(n.r));
        if (n.op === 'or') return truthy(ev(n.l)) || truthy(ev(n.r));
        const l = ev(n.l);
        const r = ev(n.r);
        switch (n.op) {
          case '==': return eq(l, r);
          case '!=': return !eq(l, r);
        }
        if (l === null || r === null) return n.op === '+' || n.op === '-' || n.op === '*' || n.op === '/' || n.op === '%' ? null : false;
        if (n.op === '+' && (typeof l === 'string' || typeof r === 'string')) return String(l) + String(r);
        const a = num(l, n.l, text);
        const b = num(r, n.r, text);
        switch (n.op) {
          case '+': return a + b;
          case '-': return a - b;
          case '*': return a * b;
          case '/': return b === 0 ? null : a / b;
          case '%': return b === 0 ? null : a % b;
          case '<': return a < b;
          case '<=': return a <= b;
          case '>': return a > b;
          case '>=': return a >= b;
        }
      }
    }
    return null;
  };
  return ev(node);
}

export function truthy(v: Value): boolean {
  if (Array.isArray(v)) return v.length > 0;
  return v !== null && v !== false && v !== 0 && v !== '';
}

/** Variable paths an expression reads (for dependency/cycle analysis). */
export function freeVariables(src: string | Node): string[] {
  const node = typeof src === 'string' ? parseExpr(src) : src;
  const out = new Set<string>();
  const walk = (n: Node): void => {
    switch (n.t) {
      case 'var': out.add(n.path.join('.')); break;
      case 'list': n.items.forEach(walk); break;
      case 'un': walk(n.arg); break;
      case 'bin': case 'in': walk(n.l); walk(n.r); break;
      case 'between': walk(n.v); walk(n.lo); walk(n.hi); break;
      case 'call': n.args.forEach(walk); break;
    }
  };
  walk(node);
  return [...out];
}
