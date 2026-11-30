/** Adornos comunes de los mapas: marco de pergamino, viñeta, rosa de los vientos, escala y etiquetas legibles. */
type Ctx = CanvasRenderingContext2D;

const hsh = (a: number, b: number): number => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Marco ornamental (filetes dobles, esquinas de filigrana, viñeta quemada, manchas de tinta). */
export function drawFrame(ctx: Ctx, w: number, h: number): void {
  // Borde quemado/desgastado: viñeta + manchas irregulares pegadas al borde.
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.8);
  g.addColorStop(0, 'rgba(40,24,8,0)'); g.addColorStop(0.7, 'rgba(40,24,8,0.28)'); g.addColorStop(1, 'rgba(34,18,4,0.62)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.save();
  for (let i = 0; i < 46; i++) {
    const side = i % 4, t = hsh(i, 1), r = 10 + hsh(i, 2) * 26;
    const x = side === 0 ? t * w : side === 1 ? w : side === 2 ? t * w : 0, y = side === 0 ? 0 : side === 1 ? t * h : side === 2 ? h : t * h;
    const bl = ctx.createRadialGradient(x, y, 0, x, y, r);
    bl.addColorStop(0, `rgba(60,34,10,${0.16 + hsh(i, 3) * 0.14})`); bl.addColorStop(1, 'rgba(60,34,10,0)');
    ctx.fillStyle = bl; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Manchas de tinta sueltas (muy sutiles)
  for (let i = 0; i < 5; i++) {
    const x = 24 + hsh(i, 7) * (w - 48), y = 24 + hsh(i, 8) * (h - 48), r = 2 + hsh(i, 9) * 4;
    ctx.fillStyle = 'rgba(40,24,8,0.07)'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.4, r, hsh(i, 5) * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  const m = 6;
  ctx.lineJoin = 'round';
  // Filete exterior grueso + filete dorado + filete fino interior.
  ctx.strokeStyle = 'rgba(52,30,10,0.96)'; ctx.lineWidth = 3.2; ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
  ctx.strokeStyle = 'rgba(230,192,104,0.95)'; ctx.lineWidth = 1.3; ctx.strokeRect(m + 3.6, m + 3.6, w - 2 * m - 7.2, h - 2 * m - 7.2);
  ctx.strokeStyle = 'rgba(52,30,10,0.75)'; ctx.lineWidth = 0.8; ctx.strokeRect(m + 6.6, m + 6.6, w - 2 * m - 13.2, h - 2 * m - 13.2);
  // Rombos en el centro de cada lado
  for (const [x, y] of [[w / 2, m + 3.6], [w / 2, h - m - 3.6], [m + 3.6, h / 2], [w - m - 3.6, h / 2]] as const) {
    ctx.fillStyle = '#c99a3c'; ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Esquinas de filigrana
  for (const [cx, cy, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]] as const) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sx, sy);
    ctx.fillStyle = '#c99a3c'; ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-1, -1); ctx.lineTo(22, -1); ctx.quadraticCurveTo(12, 3, 9, 9); ctx.quadraticCurveTo(3, 12, -1, 22); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fff0b8'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(3, 3); ctx.lineTo(17, 3); ctx.moveTo(3, 3); ctx.lineTo(3, 17); ctx.stroke();
    ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(14, 14, 5, Math.PI, Math.PI * 1.5); ctx.arc(14, 14, 3, Math.PI * 1.5, Math.PI, true); ctx.stroke();
    ctx.fillStyle = '#fff0b8'; ctx.beginPath(); ctx.arc(6.5, 6.5, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

const frameCache = new Map<string, HTMLCanvasElement>();
/** Capa estática (marco + brújula) cacheada por tamaño: se redibuja solo si cambia el visor. */
export function frameLayer(w: number, h: number, dpr: number, compass: { x: number; y: number; r: number } | null): HTMLCanvasElement {
  const key = `${w}x${h}@${dpr}|${compass ? `${compass.x},${compass.y},${compass.r}` : ''}`;
  let c = frameCache.get(key);
  if (c) return c;
  if (frameCache.size > 6) frameCache.clear();
  c = document.createElement('canvas');
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const x = c.getContext('2d')!;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawFrame(x, w, h);
  if (compass) drawCompass(x, compass.x, compass.y, compass.r, 0);
  frameCache.set(key, c);
  return c;
}

/** Rosa de los vientos elegante. `rot` gira el norte (rad, sentido horario). */
export function drawCompass(ctx: Ctx, x: number, y: number, r: number, rot = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(236,220,172,0.82)'; ctx.strokeStyle = 'rgba(58,36,14,0.9)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2); ctx.lineWidth = 0.8; ctx.stroke();
  ctx.lineWidth = 0.7; ctx.beginPath();
  for (let i = 0; i < 32; i++) { const a = (i * Math.PI) / 16, l = i % 4 === 0 ? 0.14 : 0.07; ctx.moveTo(Math.sin(a) * r * 0.86, -Math.cos(a) * r * 0.86); ctx.lineTo(Math.sin(a) * r * (0.86 + l), -Math.cos(a) * r * (0.86 + l)); }
  ctx.stroke();
  ctx.rotate(rot);
  const star = (len: number, wd: number, a: number, light: string, dark: string) => {
    ctx.save(); ctx.rotate(a);
    ctx.fillStyle = light; ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(wd, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(-wd, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(58,36,14,0.9)'; ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(wd, 0); ctx.lineTo(0, 0); ctx.lineTo(-wd, 0); ctx.closePath(); ctx.stroke();
    ctx.restore();
  };
  for (let i = 0; i < 4; i++) star(r * 0.52, r * 0.1, Math.PI / 4 + (i * Math.PI) / 2, '#e8d29a', '#8a6a34');
  for (let i = 0; i < 4; i++) star(i === 0 ? r * 0.95 : r * 0.78, r * 0.15, (i * Math.PI) / 2, i === 0 ? '#e9503a' : '#f4e4b0', i === 0 ? '#9a2a1c' : '#5a4020');
  ctx.fillStyle = '#3a2410'; ctx.beginPath(); ctx.arc(0, 0, r * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(-rot);
  ctx.fillStyle = '#3a2410'; ctx.font = `800 ${Math.max(8, r * 0.34)}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.rotate(rot); ctx.translate(0, -r * 1.3); ctx.rotate(-rot); ctx.fillText('N', 0, 0); ctx.restore();
  ctx.restore();
}

/** Barra de escala con segmentos alternos (`px` de largo, texto) sobre una pequeña cartela legible. */
export function drawScaleBar(ctx: Ctx, x: number, y: number, px: number, text: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.font = '700 11px Georgia, serif';
  const tw = Math.max(px, ctx.measureText(text).width);
  ctx.fillStyle = 'rgba(244,232,196,0.82)'; ctx.strokeStyle = 'rgba(58,36,14,0.55)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.roundRect(-6, -17, tw + 12, 28, 6); ctx.fill(); ctx.stroke();
  const seg = px / 4;
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(58,36,14,0.95)';
  for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#f3e6bd' : '#3a2410'; ctx.fillRect(i * seg, 0, seg, 5); ctx.strokeRect(i * seg, 0, seg, 5); }
  ctx.fillStyle = '#3a2410'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.fillText(text, 0, -3);
  ctx.restore();
}

export interface LabelBox { x: number; y: number; w: number; h: number }
export const LABEL_FONT = (size: number): string => `700 ${size}px Georgia, 'Times New Roman', serif`;
export const LABEL_PAD = { x: 6, y: 3 };

/** Cartela (cinta de pergamino con sombra suave y filete fino) para un rótulo ya colocado. */
export function drawCartouche(ctx: Ctx, p: { x: number; y: number; w: number; h: number; lines: readonly string[] }, opts: { color?: string; size?: number; accent?: string; alpha?: number } = {}): void {
  const size = opts.size ?? 11;
  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  ctx.shadowColor = 'rgba(30,18,6,0.4)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 1.5;
  const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
  g.addColorStop(0, 'rgba(250,240,206,0.95)'); g.addColorStop(1, 'rgba(232,214,166,0.95)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(p.x, p.y, p.w, p.h, Math.min(8, p.h / 2.3)); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = opts.accent ?? 'rgba(58,36,14,0.85)'; ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,250,225,0.7)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.roundRect(p.x + 1.5, p.y + 1.5, p.w - 3, p.h - 3, Math.min(6.5, p.h / 2.5)); ctx.stroke();
  ctx.fillStyle = opts.color ?? '#3a2410'; ctx.font = LABEL_FONT(size); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lh = size + 2;
  const y0 = p.y + p.h / 2 - ((p.lines.length - 1) * lh) / 2;
  p.lines.forEach((l, i) => ctx.fillText(l, p.x + p.w / 2, y0 + i * lh + 0.5));
  ctx.restore();
}

/** Línea de puntos animada (marcha de hormigas) a lo largo de una polilínea. */
export function dottedRoute(ctx: Ctx, pts: readonly { x: number; y: number }[], t: number, color: string, wd = 3): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0]!.x, pts[0]!.y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y);
  ctx.strokeStyle = 'rgba(40,24,8,0.55)'; ctx.lineWidth = wd + 2.5; ctx.setLineDash([0.1, wd * 2.6]); ctx.lineDashOffset = -t * 10; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = wd; ctx.stroke();
  ctx.restore();
}

/** Línea guía fina (tinta) entre un icono y su rótulo. */
export function drawLeader(ctx: Ctx, l: { x0: number; y0: number; x1: number; y1: number }): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(58,36,14,0.7)'; ctx.lineWidth = 1; ctx.setLineDash([2, 2.5]);
  ctx.beginPath(); ctx.moveTo(l.x0, l.y0); ctx.lineTo(l.x1, l.y1); ctx.stroke();
  ctx.setLineDash([]); ctx.fillStyle = 'rgba(58,36,14,0.85)'; ctx.beginPath(); ctx.arc(l.x1, l.y1, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
