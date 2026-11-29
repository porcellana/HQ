/** Utilidades de rejilla para construir los mapas ASCII de las zonas generadas. */
import { TILES, TILE_BY_CHAR } from '@/data/registry';
import { exitSpanFor } from '@/data/worldgen/tamanos';
import type { Point } from '@/engine/pathfinding';
import type { Rng } from '@/engine/rng';
import { EXIT_RE } from '../zone';
import { DELTA, DIR_DIGIT, type Dir } from './plan';

export const tch = (id: string): string => {
  const t = TILES.get(id);
  if (!t) throw new Error(`[mundo] tile desconocido: ${id}`);
  return t.char;
};

const walkCache = new Map<string, boolean>();
export const isWalk = (c: string): boolean => {
  let v = walkCache.get(c);
  if (v === undefined) {
    v = EXIT_RE.test(c) || (TILE_BY_CHAR.get(c)?.walkable ?? false);
    walkCache.set(c, v);
  }
  return v;
};

export class Grid {
  private readonly c: string[];
  constructor(readonly w: number, readonly h: number, fill: string) {
    this.c = new Array<string>(w * h).fill(fill);
  }
  inb(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  get(x: number, y: number): string {
    return this.inb(x, y) ? this.c[y * this.w + x]! : '#';
  }
  set(x: number, y: number, ch: string): void {
    if (this.inb(x, y)) this.c[y * this.w + x] = ch;
  }
  rows(): string[] {
    const out: string[] = [];
    for (let y = 0; y < this.h; y++) out.push(this.c.slice(y * this.w, (y + 1) * this.w).join(''));
    return out;
  }
  k(x: number, y: number): number {
    return y * this.w + x;
  }
  walk(x: number, y: number): boolean {
    return this.inb(x, y) && isWalk(this.c[y * this.w + x]!);
  }
}

/**
 * Casillas de salida de un borde (varias en bordes largos), la casilla interior central y toda la
 * fila interior contigua (para que todas las casillas de la salida enlacen con el camino).
 */
export function exitCells(dir: Dir, w: number, h: number): { cells: Point[]; inner: Point; inners: Point[] } {
  const mx = Math.floor(w / 2);
  const my = Math.floor(h / 2);
  const vertical = dir === 'N' || dir === 'S';
  const span = Math.min(exitSpanFor(vertical ? w : h), (vertical ? w : h) - 4);
  const start = (vertical ? mx : my) - Math.ceil(span / 2);
  const cells: Point[] = [];
  const inners: Point[] = [];
  for (let i = 0; i < span; i++) {
    const t = start + i;
    if (dir === 'N') { cells.push({ x: t, y: 0 }); inners.push({ x: t, y: 1 }); }
    else if (dir === 'S') { cells.push({ x: t, y: h - 1 }); inners.push({ x: t, y: h - 2 }); }
    else if (dir === 'W') { cells.push({ x: 0, y: t }); inners.push({ x: 1, y: t }); }
    else { cells.push({ x: w - 1, y: t }); inners.push({ x: w - 2, y: t }); }
  }
  const inner = dir === 'N' ? { x: mx, y: 1 } : dir === 'S' ? { x: mx, y: h - 2 } : dir === 'W' ? { x: 1, y: my } : { x: w - 2, y: my };
  return { cells, inner, inners };
}

const N4 = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;

/** Casillas transitables alcanzables a pie (4 direcciones) desde `from`; `blocked` = casillas extra no pisables. */
export function reach(g: Grid, from: Point, blocked: ReadonlySet<number> = new Set()): Set<number> {
  const m = reachMask(g, from, blocked);
  const out = new Set<number>();
  for (let i = 0; i < m.length; i++) if (m[i]) out.add(i);
  return out;
}

/** Igual que `reach`, pero como máscara (rápida para zonas enormes). */
export function reachMask(g: Grid, from: Point, blocked: ReadonlySet<number> | null = null): Uint8Array {
  const seen = new Uint8Array(g.w * g.h);
  const stack = new Int32Array(g.w * g.h);
  let sp = 0;
  const s0 = g.k(from.x, from.y);
  seen[s0] = 1;
  stack[sp++] = s0;
  while (sp) {
    const k = stack[--sp]!;
    const x = k % g.w;
    const y = (k - x) / g.w;
    for (const [dx, dy] of N4) {
      const nx = x + dx, ny = y + dy;
      if (!g.inb(nx, ny)) continue;
      const nk = ny * g.w + nx;
      if (seen[nk] || (blocked && blocked.has(nk)) || !g.walk(nx, ny)) continue;
      seen[nk] = 1;
      stack[sp++] = nk;
    }
  }
  return seen;
}

/** Convierte el tile de una casilla del camino: el agua se cruza con puente y las salidas no se tocan. */
function paveCell(g: Grid, x: number, y: number, tile: string): void {
  const c = g.get(x, y);
  if (EXIT_RE.test(c) || x < 1 || y < 1 || x >= g.w - 1 || y >= g.h - 1) return;
  const water = c === tch('agua') || c === tch('agua_cieno');
  g.set(x, y, water ? tch('puente') : tile);
}

/**
 * Abre un camino de `from` a `to` (en L, o BFS rodeando `avoid`), convirtiendo en `tile`
 * lo que no se pueda pisar (el agua se salva con puente). Devuelve las casillas del camino.
 */
export function carve(g: Grid, from: Point, to: Point, avoid: ReadonlySet<number>, tile: string, rng: Rng): Point[] {
  const inside = (x: number, y: number) => x >= 1 && y >= 1 && x < g.w - 1 && y < g.h - 1;
  const lpath = (horizFirst: boolean): Point[] | null => {
    const out: Point[] = [];
    let { x, y } = from;
    const step = (axis: 'x' | 'y') => {
      while ((axis === 'x' ? x : y) !== (axis === 'x' ? to.x : to.y)) {
        if (axis === 'x') x += Math.sign(to.x - x);
        else y += Math.sign(to.y - y);
        out.push({ x, y });
      }
    };
    out.push({ x, y });
    if (horizFirst) { step('x'); step('y'); } else { step('y'); step('x'); }
    return out.every((p) => !avoid.has(g.k(p.x, p.y)) && g.inb(p.x, p.y)) ? out : null;
  };
  let path = lpath(rng.chance(0.5)) ?? lpath(false) ?? lpath(true);
  if (!path) {
    // BFS rodeando lo protegido.
    const prev = new Map<number, number>();
    const q: Point[] = [from];
    let qi = 0;
    prev.set(g.k(from.x, from.y), -1);
    let found = false;
    while (qi < q.length && !found) {
      const p = q[qi++]!;
      for (const d of Object.values(DELTA)) {
        const x = p.x + d.dx;
        const y = p.y + d.dy;
        const k = g.k(x, y);
        if (!inside(x, y) || prev.has(k) || avoid.has(k)) continue;
        prev.set(k, g.k(p.x, p.y));
        if (x === to.x && y === to.y) { found = true; break; }
        q.push({ x, y });
      }
    }
    path = [];
    if (found) {
      for (let k = g.k(to.x, to.y); k !== -1; k = prev.get(k)!) path.unshift({ x: k % g.w, y: Math.floor(k / g.w) });
    }
  }
  for (const p of path) paveCell(g, p.x, p.y, tile);
  return path;
}

/** Montículo binario mínimo para la búsqueda de caminos (claves enteras y prioridad). */
class Heap {
  private k: number[] = [];
  private p: number[] = [];
  get size(): number { return this.k.length; }
  push(key: number, pri: number): void {
    const { k, p } = this;
    let i = k.length;
    k.push(key); p.push(pri);
    while (i > 0) {
      const par = (i - 1) >> 1;
      if (p[par]! <= pri) break;
      k[i] = k[par]!; p[i] = p[par]!;
      i = par;
    }
    k[i] = key; p[i] = pri;
  }
  pop(): number {
    const { k, p } = this;
    const top = k[0]!;
    const lk = k.pop()!, lp = p.pop()!;
    const n = k.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && p[c + 1]! < p[c]!) c++;
        if (p[c]! >= lp) break;
        k[i] = k[c]!; p[i] = p[c]!;
        i = c;
      }
      k[i] = lk; p[i] = lp;
    }
    return top;
  }
}

export interface OpenOpts {
  /** Tile del camino que se abre. */
  road: string;
  /** Tiles que se pueden talar o allanar (árboles, rocas sueltas, matorrales...). */
  soft: ReadonlySet<string>;
  /** Casillas que no se pueden tocar (edificios, edificios en construcción, etc.). */
  locked?: ReadonlySet<number>;
}

/**
 * Camino más barato desde `from` hasta cualquier casilla `goal(k)`: pisar suelo libre cuesta 1, talar
 * un obstáculo blando 4 y cruzar agua 9 (se convierte en puente). Los muros, edificios y bordes no se cruzan.
 */
export function routeTo(g: Grid, from: Point, goal: (k: number) => boolean, o: OpenOpts): Point[] | null {
  const n = g.w * g.h;
  const dist = new Float32Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const heap = new Heap();
  const s = g.k(from.x, from.y);
  dist[s] = 0;
  heap.push(s, 0);
  const water = new Set([tch('agua'), tch('agua_cieno')]);
  while (heap.size) {
    const k = heap.pop();
    const x = k % g.w, y = (k - x) / g.w;
    const d = dist[k]!;
    if (goal(k)) {
      const out: Point[] = [];
      for (let c = k; c !== -1; c = prev[c]!) out.push({ x: c % g.w, y: Math.floor(c / g.w) });
      return out.reverse();
    }
    for (const [dx, dy] of N4) {
      const nx = x + dx, ny = y + dy;
      if (!g.inb(nx, ny)) continue;
      const nk = ny * g.w + nx;
      let cost: number;
      const c = g.get(nx, ny);
      if (o.locked?.has(nk)) continue;
      if (goal(nk)) cost = 1;
      else if (nx < 1 || ny < 1 || nx >= g.w - 1 || ny >= g.h - 1 || EXIT_RE.test(c)) continue;
      else if (isWalk(c)) cost = 1;
      else if (o.soft.has(c)) cost = 4;
      else if (water.has(c)) cost = 9;
      else continue;
      const nd = d + cost;
      if (nd < dist[nk]!) { dist[nk] = nd; prev[nk] = k; heap.push(nk, nd); }
    }
  }
  return null;
}

/** Abre el camino hallado (las casillas no transitables pasan a `road`, el agua a puente). */
export function pave(g: Grid, path: Point[], tile: string, reserved?: Set<number>): void {
  for (const p of path) {
    if (!g.walk(p.x, p.y)) paveCell(g, p.x, p.y, tile);
    reserved?.add(g.k(p.x, p.y));
  }
}

/**
 * Garantiza que todos los `targets` se alcanzan desde `hub`: los que quedan aislados se unen a la
 * zona accesible talando obstáculos blandos o tendiendo puentes. Devuelve cuántos hubo que abrir.
 */
export function ensureConnected(g: Grid, hub: Point, targets: Point[], o: OpenOpts, reserved?: Set<number>): number {
  let opened = 0;
  for (let pass = 0; pass < 8; pass++) {
    const r = reachMask(g, hub);
    const lost = targets.filter((t) => !r[g.k(t.x, t.y)]);
    if (!lost.length) return opened;
    const t = lost[0]!;
    const path = routeTo(g, t, (k) => r[k] === 1, o);
    if (path) { pave(g, path, o.road, reserved); opened++; }
    else {
      // Último recurso (sin ruta blanda): trazado recto ignorando obstáculos duros que no sean salidas.
      const p = carveStraight(g, t, hub, o.road);
      reserved && p.forEach((q) => reserved.add(g.k(q.x, q.y)));
      opened++;
    }
  }
  return opened;
}

/**
 * Abre las bolsas aisladas de suelo pisable (claros cercados por árboles o rocas): cada bolsa se une
 * al resto con el paso más corto si cuesta poco (hasta `maxLen` casillas). Devuelve cuántas se abrieron.
 */
export function openPockets(g: Grid, from: Point, o: OpenOpts, reserved?: Set<number>, maxLen = 10): number {
  const r = reachMask(g, from);
  let opened = 0;
  const seen = new Uint8Array(g.w * g.h);
  for (let y = 1; y < g.h - 1; y++) {
    for (let x = 1; x < g.w - 1; x++) {
      const k = g.k(x, y);
      if (r[k] || seen[k] || !g.walk(x, y)) continue;
      // Componente aislada.
      const comp: number[] = [k];
      seen[k] = 1;
      for (let i = 0; i < comp.length; i++) {
        const c = comp[i]!;
        const cx = c % g.w, cy = (c - cx) / g.w;
        for (const [dx, dy] of N4) {
          const nx = cx + dx, ny = cy + dy, nk = ny * g.w + nx;
          if (!g.inb(nx, ny) || seen[nk] || r[nk] || !g.walk(nx, ny)) continue;
          seen[nk] = 1;
          comp.push(nk);
        }
      }
      const inComp = new Set(comp);
      const path = routeTo(g, { x, y }, (q) => r[q] === 1 && !inComp.has(q), o);
      if (!path || path.length > maxLen) continue;
      pave(g, path, o.road, reserved);
      for (const q of comp) r[q] = 1;
      for (const p of path) r[g.k(p.x, p.y)] = 1;
      opened++;
    }
  }
  return opened;
}

function carveStraight(g: Grid, from: Point, to: Point, tile: string): Point[] {
  const out: Point[] = [];
  let { x, y } = from;
  while (x !== to.x) { x += Math.sign(to.x - x); out.push({ x, y }); }
  while (y !== to.y) { y += Math.sign(to.y - y); out.push({ x, y }); }
  for (const p of out) paveCell(g, p.x, p.y, tile);
  return out;
}

/**
 * ¿Se puede bloquear la casilla (x,y) sin partir el paso? Comprueba el anillo de 8 vecinas: las
 * vecinas ortogonales libres deben quedar unidas por el propio anillo (prueba local rigurosa).
 */
export function canBlock(walk: (x: number, y: number) => boolean, x: number, y: number): boolean {
  // Anillo en sentido horario empezando por N: N, NE, E, SE, S, SW, W, NW
  const ring = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]] as const;
  const free = ring.map(([dx, dy]) => walk(x + dx, y + dy));
  const ortho = [0, 2, 4, 6].filter((i) => free[i]);
  if (!ortho.length) return false; // inaccesible
  if (ortho.length === 1) return true;
  // Todas las ortogonales libres deben estar en una misma racha circular de casillas libres.
  let start = free.findIndex((f) => !f);
  if (start < 0) return true;
  // Rachas circulares libres.
  const runs: number[][] = [];
  let cur: number[] = [];
  for (let i = 1; i <= 8; i++) {
    const idx = (start + i) % 8;
    if (free[idx]) cur.push(idx);
    else if (cur.length) { runs.push(cur); cur = []; }
  }
  if (cur.length) runs.push(cur);
  start = 0;
  return runs.filter((r) => r.some((i) => i % 2 === 0)).length === 1;
}

export const digitFor = (dir: Dir): string => DIR_DIGIT[dir];
