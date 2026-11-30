/** Terreno del atlas del mundo: biomas en acuarela con transiciones suaves, decorado de tinta, caminos y bruma. */
import type { AtlasPlace } from '@/game/world/fastTravel';
import { parchmentTexture } from './carto';

export const CELL = 100;   // unidades de mundo por celda
export const CP = 72;      // píxeles del lienzo de terreno por celda

export const BIOME_COL: Record<string, [string, string]> = {
  pradera: ['#93c25c', '#78ab48'], bosque: ['#4f8f4a', '#3b7440'], montana: ['#aaa08c', '#8a806c'], costa: ['#ecd28c', '#d4ba76'],
  desierto: ['#f0c56a', '#dca856'], pantano: ['#70a06c', '#5a8a5e'], nieve: ['#f6fafc', '#d4e2ec'],
};

const hash = (a: number, b: number, s = 0): number => {
  let h = (a * 374761393 + b * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export interface AtlasLayout { x0: number; y0: number; x1: number; y1: number }

/** Posición (px del lienzo de terreno) del centro de una celda. */
export const cellPx = (lay: AtlasLayout, cx: number, cy: number): { x: number; y: number } => ({ x: (cx - lay.x0 + 0.5) * CP, y: (cy - lay.y0 + 0.5) * CP });

/** Curva del camino entre dos celdas (siempre la misma para el par): puntos en px del lienzo. */
export function roadPoints(lay: AtlasLayout, a: { cx: number; cy: number }, b: { cx: number; cy: number }, n = 10): Array<{ x: number; y: number }> {
  const p = cellPx(lay, a.cx, a.cy), q = cellPx(lay, b.cx, b.cy);
  const key = a.cx < b.cx || (a.cx === b.cx && a.cy < b.cy);
  const lo = key ? a : b, hi = key ? b : a;
  const w = (hash(lo.cx * 31 + hi.cx, lo.cy * 17 + hi.cy, 5) - 0.5) * CP * 0.35;
  const mx = (p.x + q.x) / 2 + (q.y - p.y === 0 ? 0 : w), my = (p.y + q.y) / 2 + (q.x - p.x === 0 ? 0 : w);
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push({ x: u * u * p.x + 2 * u * t * mx + t * t * q.x, y: u * u * p.y + 2 * u * t * my + t * t * q.y });
  }
  return out;
}

function tree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, pine: boolean, snow: boolean): void {
  ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(30,45,20,0.85)';
  if (pine) {
    ctx.fillStyle = snow ? '#f4f8fb' : '#3f7a47';
    ctx.beginPath(); ctx.moveTo(x - s * 0.45, y); ctx.lineTo(x, y - s * 1.3); ctx.lineTo(x + s * 0.45, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = snow ? '#dbe8f0' : '#2c6038';
    ctx.beginPath(); ctx.moveTo(x - s * 0.34, y - s * 0.5); ctx.lineTo(x, y - s * 1.6); ctx.lineTo(x + s * 0.34, y - s * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = '#4f9440';
    ctx.beginPath(); ctx.arc(x, y - s * 0.55, s * 0.55, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(190,235,130,0.55)'; ctx.beginPath(); ctx.arc(x - s * 0.18, y - s * 0.75, s * 0.2, 0, Math.PI * 2); ctx.fill();
  }
}
function peak(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, snow: boolean): void {
  ctx.lineJoin = 'round'; ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(50,36,22,0.9)';
  ctx.fillStyle = '#a79c88'; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x, y - s * 1.5); ctx.lineTo(x + s, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6f6554'; ctx.beginPath(); ctx.moveTo(x, y - s * 1.5); ctx.lineTo(x + s, y); ctx.lineTo(x + s * 0.1, y); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x, y - s * 1.5); ctx.lineTo(x + s, y); ctx.stroke();
  if (snow) { ctx.fillStyle = '#fbf8f0'; ctx.beginPath(); ctx.moveTo(x, y - s * 1.5); ctx.lineTo(x - s * 0.36, y - s * 0.95); ctx.lineTo(x - s * 0.1, y - s * 1.05); ctx.lineTo(x + s * 0.12, y - s * 0.9); ctx.lineTo(x + s * 0.32, y - s * 1.0); ctx.closePath(); ctx.fill(); }
}

function decorate(ctx: CanvasRenderingContext2D, biome: string, cx: number, cy: number, x: number, y: number, keepClear: boolean): void {
  const n = biome === 'montana' ? 5 : biome === 'bosque' ? 9 : biome === 'desierto' ? 4 : biome === 'costa' ? 5 : biome === 'pradera' ? 4 : 7;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    const a = hash(cx, cy, 100 + i) * Math.PI * 2, r = (keepClear ? 0.3 : 0.1) * CP + hash(cx, cy, 200 + i) * CP * (keepClear ? 0.24 : 0.36);
    pts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.9 });
  }
  pts.sort((a, b) => a.y - b.y);
  for (const [i, p] of pts.entries()) {
    const s = CP * (0.075 + hash(cx, cy, 300 + i) * 0.045);
    if (biome === 'bosque') tree(ctx, p.x, p.y, s, hash(cx, cy, 400 + i) > 0.45, false);
    else if (biome === 'pradera') { if (i % 2 === 0) tree(ctx, p.x, p.y, s * 0.9, false, false); else { ctx.fillStyle = 'rgba(50,90,40,0.55)'; ctx.fillRect(p.x - 3, p.y, 6, 0.9); ctx.fillRect(p.x - 1, p.y - 2, 1, 2); } }
    else if (biome === 'nieve') { if (i % 3) tree(ctx, p.x, p.y, s * 0.9, true, true); else { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2); ctx.fill(); } }
    else if (biome === 'montana') peak(ctx, p.x, p.y, s * 1.3, hash(cx, cy, 500 + i) > 0.6);
    else if (biome === 'desierto') {
      ctx.strokeStyle = 'rgba(120,80,30,0.7)'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(p.x - s * 1.3, p.y); ctx.quadraticCurveTo(p.x, p.y - s * 1.1, p.x + s * 1.3, p.y); ctx.stroke();
      if (i === 0) { ctx.fillStyle = '#4f9a50'; ctx.strokeStyle = 'rgba(20,50,20,0.8)'; ctx.beginPath(); ctx.roundRect(p.x - 1.5, p.y - s * 1.2, 3, s * 1.2, 1.5); ctx.fill(); ctx.stroke(); }
    } else if (biome === 'costa') {
      ctx.strokeStyle = 'rgba(40,100,150,0.75)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p.x - s, p.y); ctx.quadraticCurveTo(p.x - s * 0.5, p.y - s * 0.6, p.x, p.y); ctx.quadraticCurveTo(p.x + s * 0.5, p.y + s * 0.6, p.x + s, p.y); ctx.stroke();
    } else if (biome === 'pantano') {
      ctx.strokeStyle = 'rgba(40,70,40,0.85)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 1, p.y - s); ctx.moveTo(p.x + 2, p.y); ctx.lineTo(p.x + 3, p.y - s * 0.8); ctx.stroke();
      ctx.fillStyle = 'rgba(80,140,150,0.55)'; ctx.beginPath(); ctx.ellipse(p.x + 1, p.y + 1.5, s * 1.1, s * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** Dibuja el terreno una sola vez para el conjunto de lugares conocidos. */
export function buildAtlasTerrain(places: readonly AtlasPlace[], roads: ReadonlyArray<[string, string]>, lay: AtlasLayout): HTMLCanvasElement {
  const W = (lay.x1 - lay.x0 + 1) * CP, H = (lay.y1 - lay.y0 + 1) * CP;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = ctx.createPattern(parchmentTexture(), 'repeat')!;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(80,55,25,0.16)'; ctx.fillRect(0, 0, W, H);
  // Retícula de latitud/longitud muy tenue.
  ctx.strokeStyle = 'rgba(90,60,25,0.16)'; ctx.lineWidth = 1; ctx.setLineDash([2, 5]);
  for (let i = 0; i <= lay.x1 - lay.x0 + 1; i++) { ctx.beginPath(); ctx.moveTo(i * CP, 0); ctx.lineTo(i * CP, H); ctx.stroke(); }
  for (let j = 0; j <= lay.y1 - lay.y0 + 1; j++) { ctx.beginPath(); ctx.moveTo(0, j * CP); ctx.lineTo(W, j * CP); ctx.stroke(); }
  ctx.setLineDash([]);
  const known = places.filter((p) => p.discovered);
  // Biomas: manchas de acuarela que se funden entre sí.
  for (const pass of [0, 1]) {
    for (const p of known) {
      const { x, y } = cellPx(lay, p.cx, p.cy);
      const col = BIOME_COL[p.biome] ?? BIOME_COL.pradera!;
      const r = CP * (pass ? 0.7 : 1.08);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col[pass]!); g.addColorStop(0.55, `${col[pass]!}e0`); g.addColorStop(1, `${col[pass]!}00`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Contorno irregular suave de la tierra conocida (tinta).
  ctx.save();
  ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.3;
  ctx.fillStyle = ctx.createPattern(parchmentTexture(), 'repeat')!; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  // Caminos entre zonas conectadas.
  const byId = new Map(places.map((p) => [p.id, p]));
  for (const [a, b] of roads) {
    const pa = byId.get(a), pb = byId.get(b);
    if (!pa || !pb) continue;
    const pts = roadPoints(lay, pa, pb);
    const both = pa.waypoint && pb.waypoint;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0]!.x, pts[0]!.y); for (const q of pts) ctx.lineTo(q.x, q.y);
    ctx.strokeStyle = 'rgba(60,38,16,0.55)'; ctx.lineWidth = both ? 5 : 4; ctx.setLineDash([]); ctx.stroke();
    ctx.strokeStyle = both ? '#ecd9a2' : '#d8bf86'; ctx.lineWidth = both ? 3 : 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(70,45,20,0.55)'; ctx.lineWidth = 0.9; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const p of known) {
    const { x, y } = cellPx(lay, p.cx, p.cy);
    decorate(ctx, p.biome, p.cx, p.cy, x, y, p.place !== 'wild');
  }
  // Bruma de lo inexplorado.
  for (const p of places) {
    if (p.discovered) continue;
    const { x, y } = cellPx(lay, p.cx, p.cy);
    for (let i = 0; i < 9; i++) {
      const bx = x + (hash(p.cx, p.cy, 600 + i) - 0.5) * CP * 0.8, by = y + (hash(p.cx, p.cy, 700 + i) - 0.5) * CP * 0.8, br = CP * (0.22 + hash(p.cx, p.cy, 800 + i) * 0.16);
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      g.addColorStop(0, 'rgba(232,216,176,0.78)'); g.addColorStop(1, 'rgba(232,216,176,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(90,60,25,0.4)'; ctx.lineWidth = 1.2; ctx.setLineDash([2, 4]);
    ctx.beginPath(); ctx.arc(x, y, CP * 0.2, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(90,60,25,0.55)'; ctx.font = `italic 700 ${Math.round(CP * 0.26)}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', x, y + 1);
  }
  // Bordes difuminados: el terreno se funde con el pergamino del visor (sin «caja» visible).
  const F = CP * 0.8;
  ctx.globalCompositeOperation = 'destination-out';
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, F, 0, 0, 0, F, H], [W, 0, W - F, 0, W - F, 0, F, H], [0, 0, 0, F, 0, 0, W, F], [0, H, 0, H - F, 0, H - F, W, F]] as const) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
  }
  ctx.globalCompositeOperation = 'source-over';
  return c;
}
