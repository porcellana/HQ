/** Dibujo 2D del clima sobre la escena (lluvia en rayas, copos, arena, relámpago, velo). v0.32. */
import { weatherLook, type WeatherFx } from './weather';

export function drawWeather(ctx: CanvasRenderingContext2D, W: number, H: number, fx: WeatherFx): void {
  if (fx.kind === 'despejado' && fx.flash <= 0) return;
  const look = weatherLook(fx.kind);
  const lv = fx.level;
  // Velo gris azulado que apaga la luz.
  if (look.dark > 0) {
    ctx.globalAlpha = look.dark * 0.5 * lv;
    ctx.fillStyle = fx.kind === 'arena' ? '#b08a50' : fx.kind === 'nieve' || fx.kind === 'niebla' ? '#c8d4e2' : '#1c2436';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.globalAlpha = 1;
  const k = Math.min(W, H);
  if (look.rain > 0) {
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, k / 380);
    ctx.strokeStyle = 'rgb(190,210,235)';
    const wind = 0.12 * look.wind * 0.45;
    for (const d of fx.drops) {
      ctx.globalAlpha = d.a * 0.8;
      const x = d.x * W, y = d.y * H;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - d.len * W * wind * 3, y - d.len * H * 1.6);
      ctx.stroke();
    }
  } else if (look.snow > 0) {
    ctx.fillStyle = '#fff';
    for (const d of fx.drops) {
      ctx.globalAlpha = Math.min(1, d.a + 0.35);
      ctx.beginPath();
      ctx.arc(d.x * W, d.y * H, Math.max(1.2, k / 230) * (0.6 + d.a), 0, 6.283);
      ctx.fill();
    }
  } else if (look.sand > 0) {
    ctx.strokeStyle = 'rgb(222,196,140)';
    ctx.lineWidth = Math.max(1, k / 420);
    for (const d of fx.drops) {
      ctx.globalAlpha = d.a * 0.55;
      const x = d.x * W, y = d.y * H;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - W * 0.045, y - H * 0.004);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  if (fx.flash > 0.02) {
    ctx.fillStyle = '#dfe8ff';
    ctx.globalAlpha = Math.min(0.75, fx.flash * 0.75);
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }
}
