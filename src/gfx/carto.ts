/**
 * CARTOGRAFÍA DE ZONA: dibuja el terreno real de una zona como un mapa de fantasía sobre pergamino
 * (relieve sombreado, orillas, caminos con borde, copas redondeadas, picos, tejados, muros de roca)
 * en un lienzo que se reutiliza en el mapa grande y el minimapa. La niebla es una capa aparte
 * (neblina de pergamino en lo no explorado, sepia en lo recordado) que solo se repinta al cambiar.
 */
import type { Zone } from '@/game/world/zone';
import { t3, type T3 } from './world3d/terrain';

export const PARCHMENT = '#e6d4a6';
const PARCH_RGB: [number, number, number] = [230, 212, 166];

const hash = (x: number, y: number, s = 0): number => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const mk = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

let parchCache: HTMLCanvasElement | null = null;
/** Textura de pergamino (256 px, repetible): ruido de papel, manchas y fibras. */
export function parchmentTexture(): HTMLCanvasElement {
  if (parchCache) return parchCache;
  const c = mk(256, 256);
  const x = c.getContext('2d')!;
  x.fillStyle = PARCHMENT;
  x.fillRect(0, 0, 256, 256);
  const img = x.getImageData(0, 0, 256, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const n = (hash(i, j, 3) - 0.5) * 14;
    const k = (j * 256 + i) * 4;
    img.data[k] = Math.max(0, Math.min(255, img.data[k]! + n));
    img.data[k + 1] = Math.max(0, Math.min(255, img.data[k + 1]! + n * 0.95));
    img.data[k + 2] = Math.max(0, Math.min(255, img.data[k + 2]! + n * 0.8));
  }
  x.putImageData(img, 0, 0);
  x.strokeStyle = 'rgba(120,90,40,0.07)';
  for (let i = 0; i < 40; i++) { x.beginPath(); const a = hash(i, 1) * 256, b = hash(i, 2) * 256; x.moveTo(a, b); x.lineTo(a + (hash(i, 3) - 0.5) * 40, b + (hash(i, 4) - 0.5) * 40); x.stroke(); }
  // Fibras largas y manchas de humedad (teselables: se dibujan también envueltas).
  for (let i = 0; i < 26; i++) {
    const bx = hash(i, 11) * 256, by = hash(i, 12) * 256, r = 14 + hash(i, 13) * 34;
    const gr = x.createRadialGradient(bx, by, 0, bx, by, r);
    gr.addColorStop(0, `rgba(150,110,50,${0.035 + hash(i, 14) * 0.04})`); gr.addColorStop(1, 'rgba(150,110,50,0)');
    x.fillStyle = gr;
    for (const [ox, oy] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]] as const) { x.beginPath(); x.arc(bx + ox, by + oy, r, 0, Math.PI * 2); x.fill(); }
  }
  x.strokeStyle = 'rgba(255,248,220,0.10)'; x.lineWidth = 0.6;
  for (let i = 0; i < 30; i++) { const a = hash(i, 21) * 256, b = hash(i, 22) * 256, l = 18 + hash(i, 23) * 40, an = hash(i, 24) * Math.PI; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + Math.cos(an) * l * 0.5, b + Math.sin(an) * l * 0.3, a + Math.cos(an) * l, b + Math.sin(an) * l * 0.6); x.stroke(); }
  parchCache = c;
  return c;
}

const mixRgb = (hex: string, to: [number, number, number], k: number): string => {
  const n = parseInt(hex.slice(1, 7), 16);
  const r = ((n >> 16) & 255) * (1 - k) + to[0] * k, g = ((n >> 8) & 255) * (1 - k) + to[1] * k, b = (n & 255) * (1 - k) + to[2] * k;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
};
const rgbOf = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

const ROAD = new Set(['dirt', 'cobble', 'gravel', 'mud']);
const TREES = new Set(['tree', 'pine', 'snowpine', 'palm', 'dead', 'bush', 'scrub', 'cactus']);
const FURN = new Set(['counter', 'table', 'barrel', 'shelf', 'bed', 'anvil', 'altar']);

export interface CartoStyle { dungeon: boolean; interior: boolean }

export class ZoneCarto {
  readonly T: number;
  readonly w: number;
  readonly h: number;
  readonly base: HTMLCanvasElement;
  readonly style: CartoStyle;
  private fog: HTMLCanvasElement | null = null;
  private fogMask: HTMLCanvasElement | null = null;
  private fogVer = -2;

  constructor(readonly zone: Zone) {
    this.w = zone.width;
    this.h = zone.height;
    // Zonas enormes (ciudades de 200+ casillas): lienzo acotado (~2400 px) para no agotar la memoria.
    this.T = Math.max(8, Math.min(24, Math.floor((this.w * this.h > 22500 ? 2400 : 1500) / Math.max(this.w, this.h))));
    const k = zone.def.kind;
    this.style = { dungeon: k === 'dungeon' || (zone.def.darkness ?? 0) >= 0.5, interior: k === 'interior' };
    this.base = mk(this.w * this.T, this.h * this.T);
    this.paint();
  }

  private d(x: number, y: number): T3 { return t3(this.zone.tileAt(x, y)?.sprite ?? 'grass'); }
  private sp(x: number, y: number): string { return this.zone.tileAt(x, y)?.sprite ?? 'grass'; }
  private is(x: number, y: number, pred: (d: T3, sp: string) => boolean): boolean {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return pred(this.d(x, y), this.sp(x, y));
  }

  /** Color del suelo bajo cada casilla (los muros y tejados toman el de sus vecinas). */
  private groundCol(x: number, y: number): string {
    const d = this.d(x, y);
    if (d.c === 'ground' || d.c === 'deck') return d.col;
    if (d.c === 'water') return d.col;
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= this.w || y + dy >= this.h) continue;
      const e = this.d(x + dx, y + dy);
      if (e.c !== 'ground') continue;
      const c = rgbOf(e.col); r += c[0]; g += c[1]; b += c[2]; n++;
    }
    return n ? `#${((1 << 24) | ((r / n | 0) << 16) | ((g / n | 0) << 8) | (b / n | 0)).toString(16).slice(1)}` : this.style.dungeon ? '#5d5247' : '#7a8f55';
  }

  private paint(): void {
    const { T, w, h, style } = this;
    const ctx = this.base.getContext('2d')!;
    const W = w * T, H = h * T;
    ctx.fillStyle = ctx.createPattern(parchmentTexture(), 'repeat')!;
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1) Color del suelo (1 px por casilla, ampliado con suavizado) mezclado con el pergamino.
    const tint = style.dungeon ? 0.08 : 0.22;
    const ground = mk(w, h);
    const gx = ground.getContext('2d')!;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let col = this.groundCol(x, y);
      if (style.dungeon) col = mixRgb(col, [214, 192, 148], 0.5);
      gx.fillStyle = mixRgb(col.startsWith('#') ? col : '#7a8f55', PARCH_RGB, tint);
      if (!col.startsWith('#')) gx.fillStyle = col;
      gx.fillRect(x, y, 1, 1);
    }
    ctx.globalAlpha = 0.92;
    ctx.drawImage(ground, 0, 0, W, H);
    ctx.globalAlpha = 1;

    this.relief(ctx);
    this.water(ctx);
    this.roads(ctx);
    if (style.dungeon || style.interior) this.rockWalls(ctx); else this.buildings(ctx);
    this.mountains(ctx);
    this.props(ctx);
    this.trees(ctx);

    // Grano de papel y viñeta suave de los bordes del mapa.
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = ctx.createPattern(parchmentTexture(), 'repeat')!;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Relieve sombreado (luz desde arriba a la izquierda) a partir de una altura por clase de casilla. */
  private relief(ctx: CanvasRenderingContext2D): void {
    const { w, h, T } = this;
    let hm = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = this.d(x, y);
      hm[y * w + x] = d.c === 'mount' ? 1.6 : d.c === 'wall' ? (this.style.dungeon ? 1.1 : 0.9) : d.c === 'roof' ? 0.6 : d.c === 'water' ? -0.5 : d.obj && TREES.has(d.obj) ? 0.22 : 0;
    }
    for (let pass = 0; pass < 2; pass++) {
      const o = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy));
          s += hm[yy * w + xx]!; n++;
        }
        o[y * w + x] = s / n;
      }
      hm = o;
    }
    const sh = mk(w, h);
    const sx = sh.getContext('2d')!;
    const img = sx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const g = (xx: number, yy: number) => hm[Math.min(h - 1, Math.max(0, yy)) * w + Math.min(w - 1, Math.max(0, xx))]!;
      const s = ((g(x - 1, y) - g(x + 1, y)) + (g(x, y - 1) - g(x, y + 1))) * (this.style.dungeon || this.style.interior ? 0.2 : 0.9);
      const k = (y * w + x) * 4;
      const a = Math.min(0.5, Math.abs(s));
      const lit = s > 0;
      img.data[k] = lit ? 255 : 40; img.data[k + 1] = lit ? 245 : 28; img.data[k + 2] = lit ? 215 : 20;
      img.data[k + 3] = Math.round(a * (lit ? 150 : 255));
    }
    sx.putImageData(img, 0, 0);
    ctx.drawImage(sh, 0, 0, w * T, h * T);
  }

  /** Agua con orilla clara, degradado de profundidad y rayas de olas. */
  private water(ctx: CanvasRenderingContext2D): void {
    const { w, h, T } = this;
    const isW = (x: number, y: number) => this.is(x, y, (d) => d.c === 'water');
    const blob = (x: number, y: number, grow: number) => {
      const cx = (x + 0.5) * T, cy = (y + 0.5) * T;
      ctx.moveTo(cx + T * (0.62 + grow), cy);
      ctx.arc(cx, cy, T * (0.62 + grow), 0, Math.PI * 2);
      if (isW(x + 1, y)) ctx.rect(cx, cy - T * (0.5 + grow), T, T * (1 + 2 * grow));
      if (isW(x, y + 1)) ctx.rect(cx - T * (0.5 + grow), cy, T * (1 + 2 * grow), T);
    };
    const run = (grow: number, style: () => void) => {
      ctx.beginPath();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isW(x, y)) blob(x, y, grow);
      style();
    };
    let any = false;
    for (let y = 0; y < h && !any; y++) for (let x = 0; x < w; x++) if (isW(x, y)) { any = true; break; }
    if (!any) return;
    run(0.2, () => { ctx.fillStyle = 'rgba(250,240,205,0.85)'; ctx.fill(); });
    run(0.2, () => { ctx.strokeStyle = 'rgba(70,50,25,0.45)'; ctx.lineWidth = 1; ctx.stroke(); });
    run(0.04, () => { ctx.fillStyle = '#6fa9c4'; ctx.fill(); });
    // Profundidad: interior más oscuro.
    ctx.save();
    ctx.beginPath();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isW(x, y)) blob(x, y, 0.04);
    ctx.clip();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!isW(x, y)) continue;
      const deep = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]].every(([dx, dy]) => isW(x + dx!, y + dy!));
      const sw = this.sp(x, y) === 'swampWater';
      const g = ctx.createRadialGradient((x + 0.5) * T, (y + 0.5) * T, 0, (x + 0.5) * T, (y + 0.5) * T, T * 1.1);
      g.addColorStop(0, sw ? 'rgba(52,92,70,0.7)' : deep ? 'rgba(30,88,140,0.55)' : 'rgba(40,110,160,0.28)');
      g.addColorStop(1, 'rgba(40,110,160,0)');
      ctx.fillStyle = g; ctx.fillRect((x - 0.6) * T, (y - 0.6) * T, T * 2.2, T * 2.2);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(240,250,255,0.55)';
    ctx.lineWidth = Math.max(1, T * 0.07);
    ctx.lineCap = 'round';
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!isW(x, y) || hash(x, y, 11) > 0.45) continue;
      const cx = (x + 0.2 + hash(x, y, 12) * 0.6) * T, cy = (y + 0.3 + hash(x, y, 13) * 0.5) * T;
      ctx.beginPath(); ctx.moveTo(cx - T * 0.22, cy); ctx.quadraticCurveTo(cx - T * 0.1, cy - T * 0.12, cx, cy); ctx.quadraticCurveTo(cx + T * 0.1, cy + T * 0.12, cx + T * 0.22, cy); ctx.stroke();
    }
  }

  /** Caminos con borde oscuro y relleno claro; puentes con tablones. */
  private roads(ctx: CanvasRenderingContext2D): void {
    const { w, h, T } = this;
    const outdoor = !this.style.dungeon && !this.style.interior;
    const isR = (x: number, y: number) => this.is(x, y, (d, sp) => ROAD.has(sp) && d.c === 'ground' && !(this.style.dungeon && sp !== 'dirt'));
    const pts: Array<[number, number]> = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isR(x, y)) pts.push([x, y]);
    if (!pts.length) return;
    // En plazas grandes de adoquín (más de 40 % de la zona) no se dibuja camino: sería una mancha.
    if (pts.length > w * h * 0.5) return;
    const stroke = (wd: number, col: string) => {
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = wd * T; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (const [x, y] of pts) {
        const cx = (x + 0.5) * T, cy = (y + 0.5) * T;
        const j = (hash(x, y, 5) - 0.5) * T * 0.14;
        ctx.moveTo(cx + j, cy + j);
        ctx.lineTo(cx + j, cy + j);
        if (isR(x + 1, y)) { ctx.moveTo(cx + j, cy + j); ctx.lineTo(cx + T + j, cy + j); }
        if (isR(x, y + 1)) { ctx.moveTo(cx + j, cy + j); ctx.lineTo(cx + j, cy + T + j); }
      }
      ctx.stroke();
    };
    stroke(outdoor ? 0.7 : 0.62, 'rgba(70,45,20,0.55)');
    stroke(outdoor ? 0.5 : 0.46, '#d9bd84');
    stroke(outdoor ? 0.3 : 0.26, 'rgba(255,238,190,0.45)');
    // Puentes y muelles
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!this.is(x, y, (d) => d.c === 'deck')) continue;
      const horiz = this.is(x - 1, y, (d) => d.c === 'water' || d.c === 'deck') && this.is(x + 1, y, (d) => d.c === 'water' || d.c === 'deck');
      const px = x * T, py = y * T;
      ctx.fillStyle = '#9a7141'; ctx.fillRect(px - 0.5, py + (horiz ? T * 0.14 : -0.5), T + 1, horiz ? T * 0.72 : T + 1);
      if (!horiz) { ctx.fillRect(px + T * 0.14, py - 0.5, T * 0.72, T + 1); ctx.clearRect(0, 0, 0, 0); }
      ctx.strokeStyle = 'rgba(50,30,10,0.7)'; ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); if (horiz) { ctx.moveTo(px + (i * T) / 4, py + T * 0.14); ctx.lineTo(px + (i * T) / 4, py + T * 0.86); } else { ctx.moveTo(px + T * 0.14, py + (i * T) / 4); ctx.lineTo(px + T * 0.86, py + (i * T) / 4); } ctx.stroke(); }
      ctx.strokeStyle = '#3a2410'; ctx.lineWidth = Math.max(1, T * 0.08);
      ctx.beginPath(); if (horiz) { ctx.moveTo(px, py + T * 0.14); ctx.lineTo(px + T, py + T * 0.14); ctx.moveTo(px, py + T * 0.86); ctx.lineTo(px + T, py + T * 0.86); } else { ctx.moveTo(px + T * 0.14, py); ctx.lineTo(px + T * 0.14, py + T); ctx.moveTo(px + T * 0.86, py); ctx.lineTo(px + T * 0.86, py + T); }
      ctx.stroke();
    }
  }

  /** Casas: tejados con cumbrera y sombra, muros de piedra con borde de tinta. */
  private buildings(ctx: CanvasRenderingContext2D): void {
    const { w, h, T } = this;
    const edge = (pred: (d: T3) => boolean, col: string, lw: number) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!this.is(x, y, pred)) continue;
        if (!this.is(x, y - 1, pred)) { ctx.moveTo(x * T, y * T); ctx.lineTo((x + 1) * T, y * T); }
        if (!this.is(x, y + 1, pred)) { ctx.moveTo(x * T, (y + 1) * T); ctx.lineTo((x + 1) * T, (y + 1) * T); }
        if (!this.is(x - 1, y, pred)) { ctx.moveTo(x * T, y * T); ctx.lineTo(x * T, (y + 1) * T); }
        if (!this.is(x + 1, y, pred)) { ctx.moveTo((x + 1) * T, y * T); ctx.lineTo((x + 1) * T, (y + 1) * T); }
      }
      ctx.stroke();
    };
    const isWall = (d: T3) => d.c === 'wall';
    const isRoof = (d: T3) => d.c === 'roof';
    ctx.save();
    ctx.shadowColor = 'rgba(30,18,6,0.5)'; ctx.shadowBlur = T * 0.5; ctx.shadowOffsetX = T * 0.18; ctx.shadowOffsetY = T * 0.22;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = this.d(x, y);
      if (d.c === 'wall') { ctx.fillStyle = mixRgb(d.col, [235, 220, 180], 0.2); ctx.fillRect(x * T, y * T, T, T); }
      else if (d.c === 'roof') {
        ctx.fillStyle = mixRgb(d.col, [235, 215, 170], 0.08);
        ctx.fillRect(x * T, y * T, T, T);
      }
    }
    ctx.restore();
    // Textura de tejas y cumbrera
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = this.d(x, y);
      if (d.c !== 'roof') continue;
      const g = ctx.createLinearGradient(x * T, y * T, (x + 1) * T, (y + 1) * T);
      g.addColorStop(0, 'rgba(255,230,190,0.28)'); g.addColorStop(1, 'rgba(40,10,5,0.28)');
      ctx.fillStyle = g; ctx.fillRect(x * T, y * T, T, T);
      ctx.strokeStyle = 'rgba(40,10,5,0.22)'; ctx.lineWidth = 1;
      for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x * T, y * T + (i * T) / 3); ctx.lineTo((x + 1) * T, y * T + (i * T) / 3); ctx.stroke(); }
    }
    // Cumbrera: línea clara por el centro de cada tramo horizontal de tejado.
    ctx.strokeStyle = 'rgba(255,235,200,0.55)'; ctx.lineWidth = Math.max(1.2, T * 0.09); ctx.lineCap = 'round';
    for (let y = 0; y < h; y++) {
      let x = 0;
      while (x < w) {
        if (!this.is(x, y, isRoof)) { x++; continue; }
        let x2 = x;
        while (this.is(x2 + 1, y, isRoof)) x2++;
        let top = y; while (this.is(x, top - 1, isRoof)) top--;
        let bot = y; while (this.is(x, bot + 1, isRoof)) bot++;
        if (y === Math.floor((top + bot) / 2)) { ctx.beginPath(); ctx.moveTo((x + 0.2) * T, (y + (top === bot ? 0.5 : 0.5)) * T); ctx.lineTo((x2 + 0.8) * T, (y + 0.5) * T); ctx.stroke(); }
        x = x2 + 1;
      }
    }
    edge(isRoof, 'rgba(50,22,12,0.85)', Math.max(1.2, T * 0.1));
    edge(isWall, 'rgba(45,32,22,0.9)', Math.max(1.2, T * 0.1));
  }

  /** Cuevas, mazmorras e interiores: muros de roca oscura con sombra interior y rayado. */
  private rockWalls(ctx: CanvasRenderingContext2D): void {
    const { w, h, T } = this;
    const isWall = (d: T3) => d.c === 'wall' || d.c === 'mount';
    const ink = this.style.interior ? '#4a3626' : '#2a2019';
    ctx.save();
    ctx.shadowColor = 'rgba(15,8,2,0.65)'; ctx.shadowBlur = T * 0.55;
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!this.is(x, y, isWall)) continue;
      const r = T * 0.12;
      ctx.moveTo(x * T - r, y * T - r);
      ctx.rect(x * T - 0.6, y * T - 0.6, T + 1.2, T + 1.2);
    }
    ctx.fill();
    ctx.restore();
    // Rayado diagonal en el borde de roca junto al suelo.
    ctx.strokeStyle = 'rgba(190,160,115,0.22)'; ctx.lineWidth = 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!this.is(x, y, isWall)) continue;
      const open = !this.is(x - 1, y, isWall) || !this.is(x + 1, y, isWall) || !this.is(x, y - 1, isWall) || !this.is(x, y + 1, isWall);
      if (!open) continue;
      for (let i = 0; i < 3; i++) { const a = hash(x, y, 20 + i); ctx.beginPath(); ctx.moveTo((x + a) * T, y * T + T * 0.15); ctx.lineTo((x + a) * T - T * 0.3, y * T + T * 0.85); ctx.stroke(); }
    }
    // Filo claro de la roca hacia el suelo
    ctx.strokeStyle = this.style.interior ? 'rgba(220,190,140,0.55)' : 'rgba(205,180,140,0.5)'; ctx.lineWidth = Math.max(1, T * 0.07); ctx.lineCap = 'round';
    ctx.beginPath();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!this.is(x, y, isWall)) continue;
      if (!this.is(x, y + 1, isWall) && this.is(x, y + 1, () => true)) { ctx.moveTo(x * T, (y + 1) * T); ctx.lineTo((x + 1) * T, (y + 1) * T); }
      if (!this.is(x - 1, y, isWall) && this.is(x - 1, y, () => true)) { ctx.moveTo(x * T, y * T); ctx.lineTo(x * T, (y + 1) * T); }
    }
    ctx.stroke();
  }

  /** Picos de montaña con cara iluminada y cara en sombra. */
  private mountains(ctx: CanvasRenderingContext2D): void {
    if (this.style.dungeon || this.style.interior) return;
    const { w, h, T } = this;
    const snowy = this.zone.def.generated?.biome === 'nieve' || this.zone.def.generated?.biome === 'montana';
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!this.is(x, y, (d) => d.c === 'mount')) continue;
      const cx = (x + 0.5 + (hash(x, y, 31) - 0.5) * 0.2) * T, base = (y + 0.9) * T, hh = T * (1.15 + hash(x, y, 32) * 0.35), hw = T * 0.62;
      const tip = { x: cx + (hash(x, y, 33) - 0.5) * T * 0.12, y: base - hh };
      ctx.save();
      ctx.shadowColor = 'rgba(30,18,6,0.4)'; ctx.shadowBlur = T * 0.3; ctx.shadowOffsetX = T * 0.1; ctx.shadowOffsetY = T * 0.1;
      ctx.fillStyle = '#8c8372';
      ctx.beginPath(); ctx.moveTo(cx - hw, base); ctx.lineTo(tip.x, tip.y); ctx.lineTo(cx + hw, base); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#c9bea4';
      ctx.beginPath(); ctx.moveTo(cx - hw, base); ctx.lineTo(tip.x, tip.y); ctx.lineTo(tip.x + T * 0.05, base); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6a604f';
      ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(cx + hw, base); ctx.lineTo(tip.x + T * 0.05, base); ctx.closePath(); ctx.fill();
      if (snowy || hash(x, y, 34) > 0.6) {
        ctx.fillStyle = '#f8f4ea';
        ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(tip.x - hw * 0.34, tip.y + hh * 0.3); ctx.lineTo(tip.x - hw * 0.1, tip.y + hh * 0.24); ctx.lineTo(tip.x + hw * 0.1, tip.y + hh * 0.34); ctx.lineTo(tip.x + hw * 0.3, tip.y + hh * 0.28); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(40,28,16,0.8)'; ctx.lineWidth = Math.max(1, T * 0.07); ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(cx - hw, base); ctx.lineTo(tip.x, tip.y); ctx.lineTo(cx + hw, base); ctx.stroke();
    }
  }

  /** Objetos pequeños: pozos, vallas, tiendas, tumbas, hogueras, escaleras, mobiliario. */
  private props(ctx: CanvasRenderingContext2D): void {
    const { w, h, T } = this;
    const ink = 'rgba(45,30,16,0.9)';
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = this.d(x, y);
      const sp = this.sp(x, y);
      const o = d.obj;
      if (!o || TREES.has(o)) continue;
      const cx = (x + 0.5) * T, cy = (y + 0.5) * T;
      ctx.lineWidth = Math.max(1, T * 0.07); ctx.strokeStyle = ink; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (o === 'fence') {
        ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = Math.max(1.2, T * 0.1);
        ctx.beginPath();
        ctx.moveTo(x * T, cy); ctx.lineTo((x + 1) * T, cy);
        ctx.stroke();
        ctx.lineWidth = Math.max(1, T * 0.07);
        for (const k of [0.15, 0.85]) { ctx.beginPath(); ctx.moveTo((x + k) * T, cy - T * 0.2); ctx.lineTo((x + k) * T, cy + T * 0.2); ctx.stroke(); }
      } else if (o === 'well') {
        ctx.fillStyle = '#b8b0a0'; ctx.beginPath(); ctx.arc(cx, cy, T * 0.34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2f6f9a'; ctx.beginPath(); ctx.arc(cx, cy, T * 0.2, 0, Math.PI * 2); ctx.fill();
      } else if (o === 'tent') {
        ctx.fillStyle = '#c0553a'; ctx.beginPath(); ctx.moveTo(cx - T * 0.42, cy + T * 0.32); ctx.lineTo(cx, cy - T * 0.42); ctx.lineTo(cx + T * 0.42, cy + T * 0.32); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2a1a0e'; ctx.beginPath(); ctx.moveTo(cx - T * 0.1, cy + T * 0.32); ctx.lineTo(cx, cy - T * 0.02); ctx.lineTo(cx + T * 0.1, cy + T * 0.32); ctx.closePath(); ctx.fill();
      } else if (o === 'campfire' || o === 'hearth') {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, T * 0.6);
        g.addColorStop(0, 'rgba(255,190,80,0.8)'); g.addColorStop(1, 'rgba(255,150,40,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, T * 0.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e0742c'; ctx.beginPath(); ctx.moveTo(cx, cy - T * 0.3); ctx.quadraticCurveTo(cx + T * 0.28, cy, cx, cy + T * 0.22); ctx.quadraticCurveTo(cx - T * 0.28, cy, cx, cy - T * 0.3); ctx.fill();
      } else if (o === 'grave') {
        ctx.fillStyle = '#c8c2b4'; ctx.beginPath(); ctx.moveTo(cx - T * 0.2, cy + T * 0.3); ctx.lineTo(cx - T * 0.2, cy - T * 0.1); ctx.arc(cx, cy - T * 0.1, T * 0.2, Math.PI, 0); ctx.lineTo(cx + T * 0.2, cy + T * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (o === 'stairsDown' || o === 'stairsUp') {
        for (let i = 0; i < 4; i++) { ctx.fillStyle = o === 'stairsDown' ? `rgba(30,22,16,${0.25 + i * 0.18})` : `rgba(255,240,210,${0.25 + i * 0.15})`; ctx.fillRect(x * T + T * 0.1, y * T + T * (0.1 + i * 0.2), T * 0.8, T * 0.18); }
        ctx.strokeRect(x * T + T * 0.1, y * T + T * 0.1, T * 0.8, T * 0.8);
      } else if (o === 'lamp' || o === 'streetlamp') {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, T * 0.55);
        g.addColorStop(0, 'rgba(255,225,130,0.7)'); g.addColorStop(1, 'rgba(255,225,130,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, T * 0.55, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6a4a20'; ctx.beginPath(); ctx.arc(cx, cy, T * 0.1, 0, Math.PI * 2); ctx.fill();
      } else if (o === 'sign') {
        ctx.fillStyle = '#9a7646'; ctx.fillRect(cx - T * 0.22, cy - T * 0.22, T * 0.44, T * 0.26); ctx.strokeRect(cx - T * 0.22, cy - T * 0.22, T * 0.44, T * 0.26);
        ctx.beginPath(); ctx.moveTo(cx, cy + T * 0.04); ctx.lineTo(cx, cy + T * 0.3); ctx.stroke();
      } else if (o === 'doorframe' || o === 'cave') {
        ctx.fillStyle = o === 'cave' ? '#1c130c' : '#7a5230'; ctx.beginPath(); ctx.arc(cx, cy, T * 0.34, Math.PI, 0); ctx.lineTo(cx + T * 0.34, cy + T * 0.36); ctx.lineTo(cx - T * 0.34, cy + T * 0.36); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (FURN.has(o)) {
        ctx.fillStyle = o === 'bed' ? '#a85a5a' : o === 'altar' ? '#c9b98a' : o === 'anvil' ? '#6a707c' : '#8a6238';
        ctx.fillRect(cx - T * 0.34, cy - T * 0.26, T * 0.68, T * 0.52); ctx.strokeRect(cx - T * 0.34, cy - T * 0.26, T * 0.68, T * 0.52);
      } else if (o === 'rock') {
        ctx.fillStyle = '#9a9588'; ctx.beginPath(); ctx.ellipse(cx, cy + T * 0.05, T * 0.3, T * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (o === 'flowers') {
        for (let i = 0; i < 3; i++) { ctx.fillStyle = ['#e87aa0', '#f2e06a', '#fff'][i]!; ctx.beginPath(); ctx.arc(cx + (hash(x, y, 40 + i) - 0.5) * T * 0.7, cy + (hash(x, y, 50 + i) - 0.5) * T * 0.7, T * 0.06, 0, Math.PI * 2); ctx.fill(); }
      }
      void sp;
    }
  }

  /** Copas redondeadas con sombra (bosques en masa), pinos, palmeras, cactus y arbustos. */
  private trees(ctx: CanvasRenderingContext2D): void {
    const { w, h, T } = this;
    const list: Array<{ x: number; y: number; o: string; sp: string }> = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = this.d(x, y).obj;
      if (o && TREES.has(o)) list.push({ x, y, o, sp: this.sp(x, y) });
    }
    // Colchón de follaje bajo los bosques densos.
    ctx.fillStyle = 'rgba(40,78,38,0.32)';
    ctx.beginPath();
    for (const t of list) if (t.o === 'tree' || t.o === 'pine') { const cx = (t.x + 0.5) * T, cy = (t.y + 0.55) * T; ctx.moveTo(cx + T * 0.7, cy); ctx.arc(cx, cy, T * 0.7, 0, Math.PI * 2); }
    ctx.fill();
    for (const t of list) {
      const jx = (hash(t.x, t.y, 61) - 0.5) * T * 0.22, jy = (hash(t.x, t.y, 62) - 0.5) * T * 0.18;
      const cx = (t.x + 0.5) * T + jx, cy = (t.y + 0.55) * T + jy;
      const sz = 0.85 + hash(t.x, t.y, 63) * 0.3;
      ctx.fillStyle = 'rgba(25,20,10,0.33)';
      ctx.beginPath(); ctx.ellipse(cx + T * 0.12, cy + T * 0.2, T * 0.4 * sz, T * 0.2 * sz, 0, 0, Math.PI * 2); ctx.fill();
      if (t.o === 'tree' || t.o === 'bush') {
        const r = T * (t.o === 'bush' ? 0.26 : 0.44) * sz;
        const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.1, cx, cy - r * 0.2, r * 1.05);
        g.addColorStop(0, '#9fcf6a'); g.addColorStop(0.55, '#4f9440'); g.addColorStop(1, '#2a5a30');
        ctx.fillStyle = g; ctx.strokeStyle = 'rgba(20,45,20,0.75)'; ctx.lineWidth = Math.max(1, T * 0.05);
        ctx.beginPath(); ctx.arc(cx, cy - r * 0.2, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (t.o === 'tree') { ctx.fillStyle = 'rgba(190,235,130,0.5)'; ctx.beginPath(); ctx.arc(cx - r * 0.3, cy - r * 0.5, r * 0.3, 0, Math.PI * 2); ctx.fill(); }
      } else if (t.o === 'pine' || t.o === 'snowpine') {
        const sn = t.o === 'snowpine', hh = T * 0.95 * sz, ww = T * 0.46 * sz;
        for (let i = 0; i < 3; i++) {
          const yy = cy + T * 0.25 - i * hh * 0.28;
          const k = 1 - i * 0.26;
          ctx.fillStyle = sn ? (i % 2 ? '#e8f0f8' : '#9bb8cc') : i % 2 ? '#3c7a46' : '#2c6038';
          ctx.strokeStyle = 'rgba(15,40,25,0.8)'; ctx.lineWidth = Math.max(1, T * 0.05);
          ctx.beginPath(); ctx.moveTo(cx - ww * k, yy); ctx.lineTo(cx, yy - hh * 0.5 * k - T * 0.12); ctx.lineTo(cx + ww * k, yy); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      } else if (t.o === 'palm') {
        ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = T * 0.09; ctx.beginPath(); ctx.moveTo(cx, cy + T * 0.2); ctx.quadraticCurveTo(cx + T * 0.1, cy - T * 0.1, cx, cy - T * 0.3); ctx.stroke();
        ctx.strokeStyle = '#3c8a44'; ctx.lineWidth = T * 0.1;
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(cx, cy - T * 0.3); ctx.quadraticCurveTo(cx + Math.cos(a) * T * 0.3, cy - T * 0.5 + Math.sin(a) * T * 0.1, cx + Math.cos(a) * T * 0.46, cy - T * 0.26 + Math.sin(a) * T * 0.2); ctx.stroke(); }
      } else if (t.o === 'cactus') {
        ctx.fillStyle = '#4f9a50'; ctx.strokeStyle = 'rgba(20,50,20,0.8)'; ctx.lineWidth = Math.max(1, T * 0.05);
        ctx.beginPath(); ctx.roundRect(cx - T * 0.08, cy - T * 0.4, T * 0.16, T * 0.7, T * 0.08); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(cx - T * 0.28, cy - T * 0.18, T * 0.14, T * 0.3, T * 0.07); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(cx + T * 0.14, cy - T * 0.26, T * 0.14, T * 0.3, T * 0.07); ctx.fill(); ctx.stroke();
      } else {
        ctx.strokeStyle = '#4a3622'; ctx.lineWidth = Math.max(1.2, T * 0.08); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx, cy + T * 0.25); ctx.lineTo(cx, cy - T * 0.3); ctx.moveTo(cx, cy - T * 0.05); ctx.lineTo(cx - T * 0.22, cy - T * 0.3); ctx.moveTo(cx, cy - T * 0.12); ctx.lineTo(cx + T * 0.2, cy - T * 0.34); ctx.stroke();
      }
    }
  }

  // ------------------------------------------------------------- niebla
  /**
   * Capa de niebla del mismo tamaño que el mapa (o null sin niebla). `is`: explorada; `vis`: visible ahora.
   * Se repinta solo cuando cambia `ver`.
   */
  fogLayer(ver: number, active: boolean, explored: (x: number, y: number) => boolean, visible: (x: number, y: number) => boolean): HTMLCanvasElement | null {
    if (!active) return null;
    if (this.fog && ver === this.fogVer) return this.fog;
    const { w, h, T } = this;
    if (!this.fogMask) this.fogMask = mk(w, h);
    const mx = this.fogMask.getContext('2d')!;
    const img = mx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      const e = explored(x, y), v = visible(x, y);
      if (v) { img.data[k + 3] = 0; continue; }
      if (e) { img.data[k] = 88; img.data[k + 1] = 66; img.data[k + 2] = 38; img.data[k + 3] = 92; continue; }
      img.data[k] = PARCH_RGB[0]; img.data[k + 1] = PARCH_RGB[1]; img.data[k + 2] = PARCH_RGB[2]; img.data[k + 3] = 255;
    }
    mx.putImageData(img, 0, 0);
    if (!this.fog) this.fog = mk(w * T, h * T);
    const fx = this.fog.getContext('2d')!;
    fx.clearRect(0, 0, w * T, h * T);
    fx.imageSmoothingEnabled = true;
    fx.imageSmoothingQuality = 'high';
    fx.drawImage(this.fogMask, 0, 0, w * T, h * T);
    fx.globalCompositeOperation = 'source-atop';
    fx.globalAlpha = 0.85;
    fx.fillStyle = fx.createPattern(parchmentTexture(), 'repeat')!;
    fx.fillRect(0, 0, w * T, h * T);
    fx.globalAlpha = 1;
    fx.globalCompositeOperation = 'source-over';
    this.fogVer = ver;
    return this.fog;
  }
}

const cache = new WeakMap<Zone, ZoneCarto>();
/** Mapa de cartografía de una zona (se construye una vez por zona). */
export function zoneCarto(zone: Zone): ZoneCarto {
  let c = cache.get(zone);
  if (!c) { c = new ZoneCarto(zone); cache.set(zone, c); }
  return c;
}
