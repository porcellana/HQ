/** Iconos vectoriales (canvas 2D) para los mapas: insignias de la zona y símbolos de lugares del atlas. */
import type { PlaceIcon } from '@/game/world/mapLayout';
export type BadgeKind = 'npc' | 'quest' | 'turnin' | 'shop' | 'chest' | 'chestOpen' | 'ore' | 'exit' | 'exitGoal' | 'danger' | 'pet' | 'goal' | 'trap';

export const BADGE_COLOR: Record<BadgeKind, string> = {
  npc: '#4f8fd8', quest: '#f2c13a', turnin: '#f2c13a', shop: '#3fae7a', chest: '#c8892c', chestOpen: '#8a7a66', ore: '#7a9fc4',
  exit: '#e0b85a', exitGoal: '#7fd66a', danger: '#d84a3c', pet: '#b86fd8', goal: '#7fd66a', trap: '#c8662c',
};

type Ctx = CanvasRenderingContext2D;

function glyph(ctx: Ctx, kind: BadgeKind, r: number): void {
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = Math.max(1, r * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (kind) {
    case 'npc':
      ctx.beginPath(); ctx.arc(0, -r * 0.28, r * 0.24, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-r * 0.46, r * 0.5); ctx.quadraticCurveTo(0, -r * 0.2, r * 0.46, r * 0.5); ctx.closePath(); ctx.fill();
      break;
    case 'quest': case 'turnin': {
      ctx.fillStyle = '#4a2f00';
      ctx.font = `800 ${r * 1.45}px Georgia, serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(kind === 'quest' ? '!' : '?', 0, r * 0.06);
      break;
    }
    case 'shop':
      ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.5); ctx.lineTo(r * 0.2, -r * 0.5); ctx.lineTo(r * 0.5, r * 0.5); ctx.lineTo(-r * 0.5, r * 0.5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#1d6a48'; ctx.beginPath(); ctx.arc(0, r * 0.12, r * 0.15, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'chest': case 'chestOpen':
      ctx.fillRect(-r * 0.52, -r * 0.05, r * 1.04, r * 0.55);
      ctx.beginPath(); ctx.moveTo(-r * 0.52, -r * 0.05); ctx.quadraticCurveTo(0, -r * (kind === 'chest' ? 0.75 : 0.95), r * 0.52, -r * 0.05); ctx.fill();
      ctx.fillStyle = '#6a4210'; ctx.fillRect(-r * 0.09, -r * 0.1, r * 0.18, r * 0.24);
      break;
    case 'ore':
      ctx.beginPath(); ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.45, -r * 0.1); ctx.lineTo(0, r * 0.55); ctx.lineTo(-r * 0.45, -r * 0.1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(40,70,110,0.7)'; ctx.beginPath(); ctx.moveTo(-r * 0.45, -r * 0.1); ctx.lineTo(r * 0.45, -r * 0.1); ctx.moveTo(0, -r * 0.55); ctx.lineTo(0, r * 0.55); ctx.stroke();
      break;
    case 'exit': case 'exitGoal':
      ctx.beginPath(); ctx.moveTo(-r * 0.42, r * 0.5); ctx.lineTo(-r * 0.42, -r * 0.1); ctx.arc(0, -r * 0.1, r * 0.42, Math.PI, 0); ctx.lineTo(r * 0.42, r * 0.5); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.14, r * 0.12); ctx.lineTo(r * 0.14, -r * 0.1); ctx.lineTo(-r * 0.14, -r * 0.32); ctx.stroke();
      break;
    case 'danger':
      ctx.beginPath(); ctx.moveTo(-r * 0.48, -r * 0.48); ctx.lineTo(r * 0.48, r * 0.48); ctx.moveTo(r * 0.48, -r * 0.48); ctx.lineTo(-r * 0.48, r * 0.48); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.2); ctx.lineTo(-r * 0.2, -r * 0.6); ctx.moveTo(r * 0.6, -r * 0.2); ctx.lineTo(r * 0.2, -r * 0.6); ctx.stroke();
      break;
    case 'pet':
      for (const [dx, dy] of [[-0.38, -0.1], [-0.15, -0.42], [0.15, -0.42], [0.38, -0.1]] as const) { ctx.beginPath(); ctx.ellipse(dx * r, dy * r, r * 0.12, r * 0.16, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(0, r * 0.28, r * 0.3, r * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'goal':
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.25 : r * 0.58; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      break;
    case 'trap':
      ctx.beginPath(); ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.55, r * 0.45); ctx.lineTo(-r * 0.55, r * 0.45); ctx.closePath(); ctx.stroke();
      ctx.fillRect(-r * 0.05, -r * 0.2, r * 0.1, r * 0.35);
      break;
  }
}

/** Insignia redonda con símbolo; `pulse` 0..1 añade un halo. */
export function drawBadge(ctx: Ctx, kind: BadgeKind, x: number, y: number, r: number, opts: { dim?: boolean; pulse?: number } = {}): void {
  const col = BADGE_COLOR[kind];
  ctx.save();
  ctx.translate(x, y);
  if (opts.dim) ctx.globalAlpha *= 0.55;
  if (opts.pulse) {
    ctx.strokeStyle = col;
    ctx.globalAlpha *= 0.6 * (1 - opts.pulse);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r * (1.1 + opts.pulse * 0.9), 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = opts.dim ? 0.55 : 1;
  }
  ctx.shadowColor = 'rgba(30,18,6,0.55)'; ctx.shadowBlur = r * 0.5; ctx.shadowOffsetY = r * 0.2;
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#ffffff66'); g.addColorStop(0.35, col); g.addColorStop(1, shadeHex(col, -0.35));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,248,225,0.9)'; ctx.lineWidth = Math.max(1, r * 0.13);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(40,24,8,0.6)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, r + Math.max(1, r * 0.1), 0, Math.PI * 2); ctx.stroke();
  glyph(ctx, kind, r);
  ctx.restore();
}

/** Marcador del jugador: flecha de navegación con aura que late (`ang` = rumbo en radianes; 0 = arriba). */
export function drawPlayerMarker(ctx: Ctx, x: number, y: number, r: number, ang: number, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  const k = (t * 1.4) % 1;
  ctx.strokeStyle = `rgba(255,236,170,${0.7 * (1 - k)})`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, r * (0.8 + k * 1.4), 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.6);
  g.addColorStop(0, 'rgba(255,230,140,0.55)'); g.addColorStop(1, 'rgba(255,230,140,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(ang);
  ctx.shadowColor = 'rgba(30,18,6,0.6)'; ctx.shadowBlur = r * 0.4; ctx.shadowOffsetY = r * 0.15;
  ctx.beginPath(); ctx.moveTo(0, -r * 1.05); ctx.lineTo(r * 0.8, r * 0.8); ctx.lineTo(0, r * 0.4); ctx.lineTo(-r * 0.8, r * 0.8); ctx.closePath();
  ctx.fillStyle = '#f7d86a'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = Math.max(1.2, r * 0.14); ctx.strokeStyle = '#4a3208'; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -r * 1.05); ctx.lineTo(0, r * 0.4); ctx.lineTo(-r * 0.8, r * 0.8); ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
  ctx.restore();
}

/** «Estás aquí»: flecha dorada que flota con halo pulsante; `(x,y)` es la punta (apunta hacia abajo). */
export function drawHereArrow(ctx: Ctx, x: number, y: number, r: number, t: number): void {
  ctx.save();
  const bob = Math.sin(t * 3.2) * r * 0.22;
  const k = (t * 1.1) % 1;
  ctx.translate(x, y);
  ctx.strokeStyle = `rgba(255,226,130,${0.65 * (1 - k)})`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, r * 0.2, r * (0.6 + k * 1.3), r * (0.22 + k * 0.5), 0, 0, Math.PI * 2); ctx.stroke();
  const gl = ctx.createRadialGradient(0, -r, 0, 0, -r, r * 2);
  gl.addColorStop(0, 'rgba(255,226,130,0.5)'); gl.addColorStop(1, 'rgba(255,226,130,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, -r, r * 2, 0, Math.PI * 2); ctx.fill();
  ctx.translate(0, bob);
  ctx.shadowColor = 'rgba(30,18,6,0.6)'; ctx.shadowBlur = r * 0.5; ctx.shadowOffsetY = r * 0.2;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 0.78, -r * 1.05); ctx.lineTo(r * 0.28, -r * 1.05); ctx.lineTo(r * 0.28, -r * 1.9); ctx.lineTo(-r * 0.28, -r * 1.9); ctx.lineTo(-r * 0.28, -r * 1.05); ctx.lineTo(-r * 0.78, -r * 1.05); ctx.closePath();
  const g = ctx.createLinearGradient(0, -r * 1.9, 0, 0);
  g.addColorStop(0, '#fff3b0'); g.addColorStop(1, '#e8a818');
  ctx.fillStyle = g; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1.3, r * 0.15); ctx.strokeStyle = '#4a3208'; ctx.stroke();
  ctx.restore();
}

export type PlaceGlyph = PlaceIcon | 'nucleo' | 'wild';

const INK = '#3a2412';

/** Árbol de tinta con volumen (copa redonda o pino). */
function glyphTree(ctx: Ctx, x: number, y: number, h: number, pine: boolean, col = '#4f9440', dark = '#2f6a32'): void {
  ctx.fillStyle = '#6b4a2a'; ctx.fillRect(x - h * 0.05, y - h * 0.22, h * 0.1, h * 0.24); ctx.strokeRect(x - h * 0.05, y - h * 0.22, h * 0.1, h * 0.24);
  if (pine) {
    for (let i = 0; i < 3; i++) {
      const yy = y - h * 0.16 - i * h * 0.26, ww = h * (0.36 - i * 0.09);
      ctx.fillStyle = i % 2 ? col : dark;
      ctx.beginPath(); ctx.moveTo(x - ww, yy); ctx.lineTo(x, yy - h * 0.42); ctx.lineTo(x + ww, yy); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  } else {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y - h * 0.55, h * 0.36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(210,245,150,0.55)'; ctx.beginPath(); ctx.arc(x - h * 0.12, y - h * 0.67, h * 0.12, 0, Math.PI * 2); ctx.fill();
  }
}

/** Símbolo de lugar para el atlas (tinta sobre pergamino, con relleno de color). `s` = ancho aproximado. */
export function drawPlaceGlyph(ctx: Ctx, kind: PlaceGlyph, x: number, y: number, s: number): void {
  if (kind === 'wild') return;
  ctx.save();
  ctx.translate(x, y);
  // Pedestal: sombra de suelo suave bajo el símbolo.
  const gnd = ctx.createRadialGradient(0, s * 0.3, 0, 0, s * 0.3, s * 0.62);
  gnd.addColorStop(0, 'rgba(60,38,14,0.28)'); gnd.addColorStop(1, 'rgba(60,38,14,0)');
  ctx.fillStyle = gnd; ctx.beginPath(); ctx.ellipse(0, s * 0.3, s * 0.62, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(40,24,8,0.35)'; ctx.shadowBlur = s * 0.12; ctx.shadowOffsetY = s * 0.05;
  const house = (hx: number, hy: number, w: number, roof: string) => {
    ctx.fillStyle = '#efe0bc'; ctx.fillRect(hx - w / 2, hy - w * 0.4, w, w * 0.8); ctx.strokeRect(hx - w / 2, hy - w * 0.4, w, w * 0.8);
    ctx.fillStyle = roof;
    ctx.beginPath(); ctx.moveTo(hx - w * 0.64, hy - w * 0.38); ctx.lineTo(hx, hy - w * 1.05); ctx.lineTo(hx + w * 0.64, hy - w * 0.38); ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  switch (kind) {
    case 'aldea': house(-s * 0.2, 0, s * 0.34, '#b4493d'); house(s * 0.22, s * 0.08, s * 0.28, '#c26a3a'); break;
    case 'pueblo': house(-s * 0.28, s * 0.06, s * 0.28, '#b4493d'); house(s * 0.28, s * 0.06, s * 0.28, '#566a92'); house(0, -s * 0.06, s * 0.34, '#c26a3a'); break;
    case 'nucleo': case 'ciudad': {
      const tw = (tx: number, w: number, hh: number) => {
        ctx.fillStyle = '#e4d3ae'; ctx.fillRect(tx - w / 2, -hh, w, hh + s * 0.25); ctx.strokeRect(tx - w / 2, -hh, w, hh + s * 0.25);
        ctx.fillStyle = '#b4493d'; ctx.beginPath(); ctx.moveTo(tx - w * 0.7, -hh); ctx.lineTo(tx, -hh - w * 1.1); ctx.lineTo(tx + w * 0.7, -hh); ctx.closePath(); ctx.fill(); ctx.stroke();
      };
      ctx.fillStyle = '#d8c79f'; ctx.fillRect(-s * 0.4, -s * 0.12, s * 0.8, s * 0.37); ctx.strokeRect(-s * 0.4, -s * 0.12, s * 0.8, s * 0.37);
      tw(-s * 0.34, s * 0.2, s * 0.36); tw(s * 0.34, s * 0.2, s * 0.36); tw(0, s * 0.24, s * 0.5);
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, s * 0.25, s * 0.1, Math.PI, 0); ctx.fill();
      break;
    }
    case 'cueva':
      ctx.fillStyle = '#8a7a66'; ctx.beginPath(); ctx.moveTo(-s * 0.46, s * 0.3); ctx.quadraticCurveTo(-s * 0.4, -s * 0.5, 0, -s * 0.5); ctx.quadraticCurveTo(s * 0.4, -s * 0.5, s * 0.46, s * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1c130c'; ctx.beginPath(); ctx.moveTo(-s * 0.2, s * 0.3); ctx.quadraticCurveTo(-s * 0.2, -s * 0.2, 0, -s * 0.2); ctx.quadraticCurveTo(s * 0.2, -s * 0.2, s * 0.2, s * 0.3); ctx.closePath(); ctx.fill();
      break;
    case 'mazmorra':
      ctx.fillStyle = '#6e6878'; ctx.fillRect(-s * 0.34, -s * 0.38, s * 0.68, s * 0.7); ctx.strokeRect(-s * 0.34, -s * 0.38, s * 0.68, s * 0.7);
      for (let i = -1; i <= 1; i++) { ctx.fillStyle = '#6e6878'; ctx.fillRect(i * s * 0.24 - s * 0.07, -s * 0.5, s * 0.14, s * 0.14); ctx.strokeRect(i * s * 0.24 - s * 0.07, -s * 0.5, s * 0.14, s * 0.14); }
      ctx.fillStyle = '#1c130c'; ctx.beginPath(); ctx.moveTo(-s * 0.14, s * 0.32); ctx.lineTo(-s * 0.14, -s * 0.02); ctx.arc(0, -s * 0.02, s * 0.14, Math.PI, 0); ctx.lineTo(s * 0.14, s * 0.32); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d84a3c'; ctx.beginPath(); ctx.arc(0, -s * 0.24, s * 0.05, 0, Math.PI * 2); ctx.fill();
      break;
    case 'ruinas':
      ctx.fillStyle = '#cfc3a8';
      for (const [cx, hh] of [[-0.3, 0.5], [0, 0.34], [0.3, 0.6]] as const) { ctx.fillRect(s * cx - s * 0.09, s * 0.3 - s * hh, s * 0.18, s * hh); ctx.strokeRect(s * cx - s * 0.09, s * 0.3 - s * hh, s * 0.18, s * hh); }
      ctx.fillRect(-s * 0.42, s * 0.3, s * 0.84, s * 0.08); ctx.strokeRect(-s * 0.42, s * 0.3, s * 0.84, s * 0.08);
      break;
    case 'campamento':
      ctx.fillStyle = '#c0553a'; ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.3); ctx.lineTo(0, -s * 0.42); ctx.lineTo(s * 0.4, s * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2a1a0e'; ctx.beginPath(); ctx.moveTo(-s * 0.1, s * 0.3); ctx.lineTo(0, -s * 0.02); ctx.lineTo(s * 0.1, s * 0.3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f2a23a'; ctx.beginPath(); ctx.arc(s * 0.5, s * 0.26, s * 0.07, 0, Math.PI * 2); ctx.fill();
      break;
    case 'bosque':
      glyphTree(ctx, -s * 0.3, s * 0.3, s * 0.78, true); glyphTree(ctx, s * 0.3, s * 0.32, s * 0.7, true, '#468a46', '#2c6038'); glyphTree(ctx, 0, s * 0.38, s * 0.9, true, '#4f9a4c', '#2f6e3a');
      break;
    case 'claro':
      ctx.strokeStyle = 'rgba(58,110,40,0.9)'; ctx.lineWidth = Math.max(1, s * 0.05);
      for (const gx of [-0.34, -0.22, 0.2, 0.32]) { ctx.beginPath(); ctx.moveTo(s * gx, s * 0.34); ctx.lineTo(s * (gx - 0.04), s * 0.2); ctx.moveTo(s * gx, s * 0.34); ctx.lineTo(s * (gx + 0.05), s * 0.2); ctx.stroke(); }
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, s * 0.06);
      glyphTree(ctx, 0, s * 0.34, s * 0.95, false);
      ctx.fillStyle = '#f2a8c0'; for (const [fx, fy] of [[-0.3, 0.3], [0.3, 0.26], [0.1, 0.36]] as const) { ctx.beginPath(); ctx.arc(s * fx, s * fy, s * 0.035, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'puerto': {
      ctx.fillStyle = '#e4d3ae'; ctx.fillRect(-s * 0.42, s * 0.12, s * 0.84, s * 0.2); ctx.strokeRect(-s * 0.42, s * 0.12, s * 0.84, s * 0.2);
      // ancla
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.4, s * 0.07);
      ctx.beginPath(); ctx.arc(0, -s * 0.36, s * 0.06, 0, Math.PI * 2); ctx.moveTo(0, -s * 0.3); ctx.lineTo(0, s * 0.2); ctx.moveTo(-s * 0.16, -s * 0.18); ctx.lineTo(s * 0.16, -s * 0.18);
      ctx.moveTo(-s * 0.3, s * 0.02); ctx.quadraticCurveTo(-s * 0.26, s * 0.24, 0, s * 0.22); ctx.quadraticCurveTo(s * 0.26, s * 0.24, s * 0.3, s * 0.02); ctx.stroke();
      // olas
      ctx.strokeStyle = 'rgba(60,110,160,0.9)'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.beginPath();
      for (let i = -1; i <= 1; i++) { ctx.moveTo(s * (i * 0.3 - 0.12), s * 0.4); ctx.quadraticCurveTo(s * (i * 0.3), s * 0.32, s * (i * 0.3 + 0.12), s * 0.4); }
      ctx.stroke();
      break;
    }
    case 'montana':
      for (const [px, py, k, snow] of [[-0.28, 0.3, 0.55, false], [0.3, 0.3, 0.5, false], [0, 0.34, 0.75, true]] as const) {
        const q = s * k;
        ctx.fillStyle = '#a79c88'; ctx.beginPath(); ctx.moveTo(s * px - q, s * py); ctx.lineTo(s * px, s * py - q * 1.45); ctx.lineTo(s * px + q, s * py); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#6f6554'; ctx.beginPath(); ctx.moveTo(s * px, s * py - q * 1.45); ctx.lineTo(s * px + q, s * py); ctx.lineTo(s * px + q * 0.1, s * py); ctx.closePath(); ctx.fill();
        if (snow) { ctx.fillStyle = '#fbf8f0'; ctx.beginPath(); ctx.moveTo(s * px, s * py - q * 1.45); ctx.lineTo(s * px - q * 0.34, s * py - q * 0.92); ctx.lineTo(s * px - q * 0.08, s * py - q); ctx.lineTo(s * px + q * 0.12, s * py - q * 0.88); ctx.lineTo(s * px + q * 0.3, s * py - q * 0.98); ctx.closePath(); ctx.fill(); }
      }
      break;
    case 'pantano':
      ctx.fillStyle = 'rgba(90,140,110,0.85)'; ctx.beginPath(); ctx.ellipse(0, s * 0.2, s * 0.46, s * 0.17, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#3f6a3c'; ctx.lineWidth = Math.max(1.2, s * 0.05);
      for (const rx of [-0.2, 0.02, 0.22]) { ctx.beginPath(); ctx.moveTo(s * rx, s * 0.22); ctx.lineTo(s * (rx - 0.03), -s * 0.2); ctx.stroke(); ctx.fillStyle = '#7a4e2a'; ctx.beginPath(); ctx.ellipse(s * (rx - 0.03), -s * 0.26, s * 0.045, s * 0.1, 0, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'desierto':
      ctx.fillStyle = '#e8b866'; ctx.beginPath(); ctx.moveTo(-s * 0.46, s * 0.3); ctx.quadraticCurveTo(-s * 0.2, -s * 0.05, s * 0.05, s * 0.3); ctx.quadraticCurveTo(s * 0.22, s * 0.08, s * 0.46, s * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5f9a4a'; ctx.lineWidth = Math.max(1, s * 0.05);
      ctx.beginPath(); ctx.roundRect(s * 0.16 - s * 0.05, -s * 0.34, s * 0.1, s * 0.46, s * 0.05); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(s * 0.02, -s * 0.18, s * 0.14, s * 0.07, s * 0.035); ctx.fill(); ctx.stroke();
      break;
    case 'nieve':
      ctx.strokeStyle = '#4a7aa0'; ctx.lineWidth = Math.max(1.2, s * 0.06); ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate((i * Math.PI) / 3); ctx.beginPath(); ctx.moveTo(0, -s * 0.38); ctx.lineTo(0, s * 0.38); ctx.moveTo(-s * 0.08, -s * 0.28); ctx.lineTo(0, -s * 0.38); ctx.lineTo(s * 0.08, -s * 0.28); ctx.stroke(); ctx.restore(); }
      ctx.fillStyle = '#e9f4fb'; ctx.beginPath(); ctx.arc(0, 0, s * 0.07, 0, Math.PI * 2); ctx.fill();
      break;
    case 'costa':
      ctx.fillStyle = '#ecd28c'; ctx.beginPath(); ctx.ellipse(0, s * 0.26, s * 0.46, s * 0.12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = Math.max(1.4, s * 0.06); ctx.beginPath(); ctx.moveTo(-s * 0.04, s * 0.24); ctx.quadraticCurveTo(s * 0.04, -s * 0.1, -s * 0.06, -s * 0.34); ctx.stroke();
      ctx.fillStyle = '#4f9a4c'; ctx.lineWidth = Math.max(1, s * 0.04); ctx.strokeStyle = INK;
      for (const a of [-2.6, -1.9, -1.2, -0.5]) { ctx.beginPath(); ctx.moveTo(-s * 0.06, -s * 0.34); ctx.quadraticCurveTo(-s * 0.06 + Math.cos(a) * s * 0.2, -s * 0.34 + Math.sin(a) * s * 0.2 - s * 0.06, -s * 0.06 + Math.cos(a) * s * 0.34, -s * 0.34 - Math.sin(a) * -s * 0.1); ctx.stroke(); }
      break;
  }
  ctx.restore();
}

/** Santuario / punto de viaje rápido: rombo luminoso con anillo. */
export function drawWaypoint(ctx: Ctx, x: number, y: number, r: number, t: number, active = true): void {
  ctx.save();
  ctx.translate(x, y);
  const k = active ? 0.5 + 0.5 * Math.sin(t * 2.4) : 0.5;
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2);
  g.addColorStop(0, `rgba(160,225,255,${0.35 + 0.25 * k})`); g.addColorStop(1, 'rgba(160,225,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.6, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.6, 0); ctx.closePath();
  ctx.fillStyle = '#d8f4ff'; ctx.fill();
  ctx.strokeStyle = '#2c5f86'; ctx.lineWidth = Math.max(1, r * 0.16); ctx.stroke();
  ctx.restore();
}

export function shadeHex(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
