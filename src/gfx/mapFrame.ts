/** Adornos comunes de los mapas: marco de pergamino, viñeta, rosa de los vientos, escala y etiquetas legibles. */
type Ctx = CanvasRenderingContext2D;

/** Marco ornamental doble con esquinas y viñeta de pergamino quemado. */
export function drawFrame(ctx: Ctx, w: number, h: number): void {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
  g.addColorStop(0, 'rgba(40,24,8,0)'); g.addColorStop(1, 'rgba(40,24,8,0.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const m = 7;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(58,36,14,0.95)'; ctx.lineWidth = 3; ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
  ctx.strokeStyle = 'rgba(226,186,96,0.9)'; ctx.lineWidth = 1.2; ctx.strokeRect(m + 3.5, m + 3.5, w - 2 * m - 7, h - 2 * m - 7);
  for (const [cx, cy, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]] as const) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sx, sy);
    ctx.fillStyle = '#c99a3c'; ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-1, -1); ctx.lineTo(17, -1); ctx.lineTo(8, 4); ctx.lineTo(4, 8); ctx.lineTo(-1, 17); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff0b8'; ctx.beginPath(); ctx.arc(5, 5, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

/** Rosa de los vientos elegante. `rot` gira el norte (rad, sentido horario). */
export function drawCompass(ctx: Ctx, x: number, y: number, r: number, rot = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(236,220,172,0.82)'; ctx.strokeStyle = 'rgba(58,36,14,0.9)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2); ctx.lineWidth = 0.8; ctx.stroke();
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

/** Barra de escala con segmentos alternos (`px` de largo, texto). */
export function drawScaleBar(ctx: Ctx, x: number, y: number, px: number, text: string): void {
  ctx.save();
  ctx.translate(x, y);
  const seg = px / 4;
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(58,36,14,0.95)';
  for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#f3e6bd' : '#3a2410'; ctx.fillRect(i * seg, 0, seg, 5); ctx.strokeRect(i * seg, 0, seg, 5); }
  ctx.fillStyle = '#3a2410'; ctx.font = '700 10px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.shadowColor = 'rgba(245,232,190,0.9)'; ctx.shadowBlur = 3;
  ctx.fillText(text, 0, -2);
  ctx.restore();
}

export interface LabelBox { x: number; y: number; w: number; h: number }

/**
 * Etiqueta con fondo de pergamino que se mantiene dentro de [pad, w-pad] y no pisa a las ya colocadas.
 * Devuelve false (y no dibuja) si no hay sitio.
 */
export function drawLabel(ctx: Ctx, placed: LabelBox[], text: string, ax: number, ay: number, bounds: { w: number; h: number }, opts: { color?: string; size?: number; below?: boolean; force?: boolean } = {}): boolean {
  const size = opts.size ?? 11;
  ctx.font = `700 ${size}px Georgia, serif`;
  const tw = ctx.measureText(text).width + 10, th = size + 6;
  const pad = 12;
  let x = Math.min(bounds.w - pad - tw / 2, Math.max(pad + tw / 2, ax));
  let y = opts.below === false ? ay - th / 2 : ay + th / 2;
  y = Math.min(bounds.h - pad - th / 2, Math.max(pad + th / 2 + 30, y));
  const box = { x: x - tw / 2, y: y - th / 2, w: tw, h: th };
  if (!opts.force && placed.some((p) => box.x < p.x + p.w && box.x + box.w > p.x && box.y < p.y + p.h && box.y + box.h > p.y)) return false;
  placed.push(box);
  ctx.save();
  ctx.fillStyle = 'rgba(244,232,196,0.9)'; ctx.strokeStyle = 'rgba(58,36,14,0.8)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, th / 2.4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = opts.color ?? '#3a2410'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
  x = 0;
  return true;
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
