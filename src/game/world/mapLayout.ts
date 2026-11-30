/**
 * DISEÑO DE MAPAS (lógica pura, sin DOM): encuadre centrado, colocación de rótulos sin solapes,
 * icono por tipo de lugar y nombres de salida coherentes. Lo usan el mapa del mundo y el de la zona.
 */

export interface Rect { x: number; y: number; w: number; h: number }
export interface Bounds { x0: number; y0: number; x1: number; y1: number }

// ------------------------------------------------------------------ encuadre
export interface FitOpts {
  /** Margen proporcional alrededor del contenido (0.08 = 8 % por lado). */
  margin?: number;
  /** Margen mínimo en unidades de pantalla (px). */
  minMarginPx?: number;
  /** Escala mínima/máxima (px por unidad de mundo). */
  minZoom?: number;
  maxZoom?: number;
}
export interface FitResult { cx: number; cy: number; scale: number; /** true si el contenido cabe entero. */ fits: boolean }

/**
 * Encuadra el rectángulo `content` CENTRADO en el visor: el centro del contenido es el centro de la vista
 * y la escala deja caber todo con margen, limitada a [minZoom, maxZoom]. Con un solo punto (contenido
 * degenerado) no se amplía más allá de `maxZoom`.
 */
export function fitBounds(content: Bounds, viewport: { w: number; h: number }, o: FitOpts = {}): FitResult {
  const m = o.margin ?? 0.08, minPx = o.minMarginPx ?? 14;
  const cw = Math.max(1e-6, content.x1 - content.x0), ch = Math.max(1e-6, content.y1 - content.y0);
  const availW = Math.max(1, viewport.w - 2 * minPx), availH = Math.max(1, viewport.h - 2 * minPx);
  const raw = Math.min(availW / (cw * (1 + 2 * m)), availH / (ch * (1 + 2 * m)));
  const lo = o.minZoom ?? 0, hi = o.maxZoom ?? Infinity;
  const scale = Math.max(lo, Math.min(hi, raw));
  return { cx: (content.x0 + content.x1) / 2, cy: (content.y0 + content.y1) / 2, scale, fits: raw >= lo - 1e-9 };
}

/** Rectángulo mínimo que contiene los puntos (con relleno por lado). */
export function boundsOf(pts: readonly { x: number; y: number }[], padX = 0, padY = padX): Bounds {
  if (!pts.length) return { x0: 0, y0: 0, x1: 1, y1: 1 };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x0: x0 - padX, y0: y0 - padY, x1: x1 + padX, y1: y1 + padY };
}

// ------------------------------------------------------------------- iconos
export type PlaceIcon =
  | 'aldea' | 'pueblo' | 'ciudad' | 'puerto' | 'bosque' | 'claro' | 'cueva' | 'mazmorra' | 'ruinas'
  | 'campamento' | 'montana' | 'pantano' | 'desierto' | 'nieve' | 'costa';

/** Icono según el tipo real del lugar y su bioma (los lugares «salvajes» muestran su paisaje). */
export function iconForKind(kind: string, biome = '', name = ''): PlaceIcon {
  switch (kind) {
    case 'aldea': return 'aldea';
    case 'pueblo': return 'pueblo';
    case 'ciudad': return biome === 'costa' || /puerto/i.test(name) ? 'puerto' : 'ciudad';
    case 'cueva': return 'cueva';
    case 'mazmorra': return 'mazmorra';
    case 'ruinas': return 'ruinas';
    case 'campamento': return 'campamento';
    default: break;
  }
  switch (biome) {
    case 'bosque': return 'bosque';
    case 'montana': return 'montana';
    case 'pantano': return 'pantano';
    case 'desierto': return 'desierto';
    case 'nieve': return 'nieve';
    case 'costa': return 'costa';
    default: return 'claro';
  }
}

/** Importancia del lugar para las etiquetas: ciudad > pueblo > aldea > resto. */
export function kindPriority(kind: string): number {
  return kind === 'ciudad' ? 4 : kind === 'pueblo' ? 3 : kind === 'aldea' ? 2.5 : kind === 'mazmorra' || kind === 'nucleo' ? 2 : 1;
}

// ------------------------------------------------------------------ nombres
/** Nombre de salida coherente: «Camino a Puerto Ceniza» → «→ Puerto Ceniza». */
export function exitLabel(label: string | undefined, destName?: string): string {
  const base = (destName && destName.trim()) || (label ?? '').trim();
  let s = base.replace(/^(camino a|camino hacia|salida a|hacia|ir a|rumbo a)\s+/i, '').replace(/^(la|el|los|las)\s+/i, '');
  if (!s) s = 'Salida';
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return `→ ${s}`;
}

export interface LabelVariant { lines: string[]; w: number; h: number; /** Versión recortada con «…» (último recurso). */ abbr?: boolean }

/**
 * Variantes de un nombre, de más a menos preferida: una línea, dos líneas equilibradas y una abreviada
 * con «…» que siempre cabe en `maxW`. `measure` mide un texto en px.
 */
export function labelVariants(text: string, measure: (s: string) => number, lineH: number, padX: number, padY: number, maxW: number): LabelVariant[] {
  const out: LabelVariant[] = [];
  const mk = (lines: string[]): LabelVariant => ({ lines, w: Math.max(...lines.map(measure)) + padX * 2, h: lines.length * lineH + padY * 2 });
  const one = mk([text]);
  if (one.w <= maxW) out.push(one);
  const words = text.split(/\s+/);
  if (words.length > 1) {
    let best: string[] | null = null, bw = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      const w = Math.max(measure(a), measure(b));
      if (w < bw) { bw = w; best = [a, b]; }
    }
    if (best) { const v = mk(best); if (v.w <= maxW) out.push(v); }
  }
  // Última salvaguarda (siempre cabe): versión abreviada con «…».
  const target = out.length ? Math.min(maxW, Math.max(70, out[out.length - 1]!.w * 0.7)) : maxW;
  let t = text;
  while (t.length > 1 && measure(`${t}…`) + padX * 2 > target) t = t.slice(0, -1);
  const ab: LabelVariant = { ...mk([`${t.trimEnd()}…`]), abbr: true };
  if (!out.length || (ab.w < out[out.length - 1]!.w - 1 && t.length > 3)) out.push(ab);
  return out;
}

// --------------------------------------------------------------- colocación
export type Dir = 'below' | 'above' | 'right' | 'left' | 'belowRight' | 'belowLeft' | 'aboveRight' | 'aboveLeft';
export const ALL_DIRS: readonly Dir[] = ['below', 'above', 'right', 'left', 'belowRight', 'belowLeft', 'aboveRight', 'aboveLeft'];

export interface LabelItem {
  id: string;
  /** Centro del icono. */
  ax: number; ay: number;
  /** Semitamaño del icono (es un obstáculo para los demás rótulos). */
  iw: number; ih: number;
  prio: number;
  variants: readonly LabelVariant[];
  /** Si no cabe en ningún sitio se coloca igualmente (dentro de los límites) donde menos estorbe. */
  must?: boolean;
  dirs?: readonly Dir[];
  /** Si es false el icono no se dibuja y no actúa como obstáculo (solo texto). */
  noIcon?: boolean;
}
export interface PlacedLabel { id: string; x: number; y: number; w: number; h: number; lines: string[]; dir: Dir; forced: boolean }
export interface PlaceResult { placed: PlacedLabel[]; dropped: string[] }

const overlap = (a: Rect, b: Rect, gap = 0): boolean => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
const overlapArea = (a: Rect, b: Rect): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function candidate(it: LabelItem, v: LabelVariant, dir: Dir, gap: number, b: Bounds): Rect {
  const { ax, ay, iw, ih } = it;
  let x = ax - v.w / 2, y = ay + ih + gap;
  switch (dir) {
    case 'below': break;
    case 'above': y = ay - ih - gap - v.h; break;
    case 'right': x = ax + iw + gap; y = ay - v.h / 2; break;
    case 'left': x = ax - iw - gap - v.w; y = ay - v.h / 2; break;
    case 'belowRight': x = ax + iw * 0.2; y = ay + ih + gap; break;
    case 'belowLeft': x = ax - iw * 0.2 - v.w; y = ay + ih + gap; break;
    case 'aboveRight': x = ax + iw * 0.2; y = ay - ih - gap - v.h; break;
    case 'aboveLeft': x = ax - iw * 0.2 - v.w; y = ay - ih - gap - v.h; break;
  }
  // Desplazar hacia dentro (nunca recortado por el borde).
  x = Math.max(b.x0, Math.min(b.x1 - v.w, x));
  y = Math.max(b.y0, Math.min(b.y1 - v.h, y));
  return { x, y, w: v.w, h: v.h };
}

/**
 * Coloca rótulos sin solapes: cada uno junto a su icono (debajo primero; luego arriba, derecha, izquierda…),
 * dentro de `bounds`, sin pisar otros rótulos ni iconos. Se procesa por prioridad; si un rótulo no cabe
 * se prueban sus variantes (2 líneas, abreviado) y, si aun así no, se descarta (salvo `must`).
 */
export function placeLabels(items: readonly LabelItem[], bounds: Bounds, opts: { obstacles?: readonly Rect[]; gap?: number } = {}): PlaceResult {
  const gap = opts.gap ?? 2;
  const icons: Array<{ id: string; r: Rect }> = items.filter((i) => !i.noIcon).map((i) => ({ id: i.id, r: { x: i.ax - i.iw, y: i.ay - i.ih, w: i.iw * 2, h: i.ih * 2 } }));
  const fixed = opts.obstacles ?? [];
  const placed: PlacedLabel[] = [];
  const dropped: string[] = [];
  const order = [...items].sort((a, b) => b.prio - a.prio);
  for (const it of order) {
    const dirs = it.dirs ?? ALL_DIRS;
    const own = icons.find((i) => i.id === it.id)?.r;
    const blocked = (r: Rect): boolean =>
      placed.some((p) => overlap(r, p, 1)) || fixed.some((f) => overlap(r, f)) || icons.some((i) => i.id !== it.id && overlap(r, i.r)) || (!!own && overlap(r, own));
    let done: PlacedLabel | null = null;
    // Primero sin abreviar (una o dos líneas, en cualquier lado); la versión con «…» es el último recurso.
    outer: for (const pass of [0, 1]) {
      for (const d of dirs) {
        for (const v of it.variants) {
          if (!!v.abbr !== (pass === 1)) continue;
          const r = candidate(it, v, d, gap, bounds);
          if (!blocked(r)) { done = { id: it.id, ...r, lines: v.lines, dir: d, forced: false }; break outer; }
        }
      }
    }
    if (!done && it.must && it.variants.length) {
      let best: { r: Rect; v: LabelVariant; d: Dir; s: number } | null = null;
      for (const v of it.variants) for (const d of dirs) {
        const r = candidate(it, v, d, gap, bounds);
        let s = 0;
        for (const p of placed) s += overlapArea(r, p) * 4;
        for (const i of icons) if (i.id !== it.id) s += overlapArea(r, i.r);
        for (const f of fixed) s += overlapArea(r, f);
        if (own) s += overlapArea(r, own) * 0.5;
        if (!best || s < best.s) best = { r, v, d, s };
      }
      if (best) done = { id: it.id, ...best.r, lines: best.v.lines, dir: best.d, forced: true };
    }
    if (done) placed.push(done); else dropped.push(it.id);
  }
  return { placed, dropped };
}

/**
 * Línea guía entre un icono y su rótulo cuando éste no queda pegado a él (para que se vea a qué icono
 * pertenece). Devuelve null si el rótulo ya está junto al icono.
 */
export function leaderOf(it: Pick<LabelItem, 'ax' | 'ay' | 'iw' | 'ih'>, p: Rect): { x0: number; y0: number; x1: number; y1: number } | null {
  const qx = Math.max(p.x, Math.min(p.x + p.w, it.ax)), qy = Math.max(p.y, Math.min(p.y + p.h, it.ay));
  const dx = qx - it.ax, dy = qy - it.ay, d = Math.hypot(dx, dy);
  const rad = Math.min(it.iw, it.ih) * 0.85;
  if (d - rad < 7 || d === 0) return null;
  return { x0: it.ax + (dx / d) * rad, y0: it.ay + (dy / d) * rad, x1: qx, y1: qy };
}
