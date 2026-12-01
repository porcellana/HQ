/**
 * Minimapa redondo con marco: ventana del mapa cartográfico alrededor del jugador, con niebla integrada,
 * puntos de interés y flecha hacia el objetivo de la misión. Opcionalmente gira con la cámara.
 */
import type { Game } from '@/game/game';
import { parchmentTexture, zoneCarto } from '@/gfx/carto';
import { npcMarker } from '@/game/quests/quests';

export const MINI_SIZE = 104;
const RADIUS_TILES = 11;

export class Minimap {
  readonly el: HTMLCanvasElement;
  /** Gira el mapa con la cámara (la cámara mira siempre hacia arriba). */
  rotate = false;
  /** Giro actual de la cámara (rad). */
  yaw = 0;
  /** Al tocar el minimapa se abre el mapa grande. */
  onTapTile: ((x: number, y: number) => void) | null = null;
  private t = 0;
  private game: Game | null = null;
  private goalT = 0;
  private goal: { x: number; y: number } | null = null;

  constructor() {
    this.el = document.createElement('canvas');
    this.el.className = 'minimap';
    this.el.addEventListener('click', () => {
      const g = this.game;
      if (g && this.onTapTile) this.onTapTile(g.playerPos.x, g.playerPos.y);
    });
  }

  draw(game: Game, dt: number): void {
    this.game = game;
    this.t += dt;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const px = Math.round(MINI_SIZE * dpr);
    if (this.el.width !== px) { this.el.width = px; this.el.height = px; }
    const ctx = this.el.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const S = MINI_SIZE, C = S / 2;
    const zone = game.zone;
    const carto = zoneCarto(zone);
    const k = C / RADIUS_TILES;            // px por casilla
    const T = carto.T;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(C, C, C - 1, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = ctx.createPattern(parchmentTexture(), 'repeat')!; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(50,30,10,0.45)'; ctx.fillRect(0, 0, S, S);
    ctx.translate(C, C);
    const rot = this.rotate ? this.yaw : 0;
    ctx.rotate(rot);
    const cx = game.view.rx + 0.5, cy = game.view.ry + 0.5;
    ctx.imageSmoothingEnabled = true;
    ctx.scale(k / T, k / T);
    ctx.drawImage(carto.base, -cx * T, -cy * T);
    const fog = carto.fogLayer(game.fogVersion, game.fogActive, (x, y) => game.isExplored(x, y), (x, y) => game.isVisible(x, y));
    if (fog) ctx.drawImage(fog, -cx * T, -cy * T);
    ctx.scale(T / k, T / k);
    const at = (x: number, y: number) => ({ x: (x + 0.5 - cx) * k, y: (y + 0.5 - cy) * k });
    const dot = (x: number, y: number, r: number, col: string) => {
      const p = at(x, y);
      if (Math.hypot(p.x, p.y) > C + 4) return;
      ctx.fillStyle = col; ctx.strokeStyle = 'rgba(30,18,6,0.9)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    };
    for (const e of zone.exits) if (game.isExplored(e.x, e.y)) dot(e.x, e.y, 3.2, '#f2c84a');
    for (const n of game.npcs) {
      if (!game.isExplored(n.x, n.y)) continue;
      const m = npcMarker(game.state, n.id);
      dot(n.x, n.y, m ? 3.8 : 3, m ? '#ffd23a' : '#5a98e0');
    }
    for (const f of game.featureSprites()) if (game.isExplored(f.x, f.y) && f.sprite.startsWith('chest') && f.sprite !== 'chestOpen') dot(f.x, f.y, 2.6, '#d89a30');
    for (const e of game.huntInfo().seen) if (game.isExplored(e.x, e.y)) dot(e.x, e.y, 2.4, '#e8b04a'); // objetivos de misión ya vistos (v0.35)
    for (const e of game.enemies) if (e.alerted && game.isVisible(e.x, e.y)) dot(e.x, e.y, 3, '#e04a3a');
    // Objetivo de la misión: punto verde que late, o flecha en el borde si queda fuera.
    this.goalT -= dt;
    if (this.goalT <= 0) { this.goalT = 0.3; this.goal = game.questGoal?.point ?? null; }
    if (this.goal) {
      const p = at(this.goal.x, this.goal.y);
      const d = Math.hypot(p.x, p.y);
      const lim = C - 7;
      if (d <= lim) {
        ctx.strokeStyle = '#8be06a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 4.5 + 1.5 * Math.sin(this.t * 5), 0, Math.PI * 2); ctx.stroke();
      } else {
        const a = Math.atan2(p.y, p.x);
        ctx.save(); ctx.translate(Math.cos(a) * lim, Math.sin(a) * lim); ctx.rotate(a);
        ctx.fillStyle = '#8be06a'; ctx.strokeStyle = 'rgba(20,40,10,0.9)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -5); ctx.lineTo(-2, 0); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }
    // Jugador: punta de flecha (hacia arriba con cámara girando; con norte fijo, hacia donde mira la cámara).
    ctx.save();
    ctx.rotate(-rot);
    const hd = this.rotate ? 0 : -this.yaw;
    ctx.rotate(hd);
    const pulse = (this.t * 1.2) % 1;
    ctx.strokeStyle = `rgba(255,236,170,${0.6 * (1 - pulse)})`; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 4 + pulse * 7, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f7d86a'; ctx.strokeStyle = '#3a2408'; ctx.lineWidth = 1.4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(5, 5); ctx.lineTo(0, 2.4); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
    // Anillo interior, viñeta y norte.
    ctx.save();
    const g = ctx.createRadialGradient(C, C, C * 0.62, C, C, C);
    g.addColorStop(0, 'rgba(20,12,4,0)'); g.addColorStop(1, 'rgba(20,12,4,0.5)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C, C, C - 1, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,160,0.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(C, C, C - 1.5, 0, Math.PI * 2); ctx.stroke();
    const na = -rot * 0 + (this.rotate ? this.yaw : 0);   // dirección del norte en pantalla (rotación del mapa)
    const nx = C + Math.sin(na) * (C - 9), ny = C - Math.cos(na) * (C - 9);
    ctx.fillStyle = '#e9503a'; ctx.beginPath(); ctx.arc(nx, ny, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff0c0'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '800 9px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', nx, ny + 0.5);
    ctx.restore();
  }
}
