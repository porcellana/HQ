/** Vista de mapa con zoom y arrastre suaves (inercia, pellizco, rueda) para canvas; coordenadas en unidades de mundo. */
export interface Bounds { x0: number; y0: number; x1: number; y1: number }

export class MapView {
  cx = 0; cy = 0; s = 1;
  private tcx = 0; private tcy = 0; private ts = 1;
  private vel = { x: 0, y: 0 };
  private pointers = new Map<number, { x: number; y: number }>();
  private dragged = false;
  private start = { x: 0, y: 0 };
  private pinch = 0;
  private lastMove = 0;
  /** Se llama con el punto tocado (px de lienzo) si no fue un arrastre. */
  onTap: ((px: number, py: number) => void) | null = null;
  /** Mientras es true la vista no recibe gestos ni se mueve sola (viaje en curso). */
  locked = false;

  constructor(private readonly canvas: HTMLCanvasElement, private bounds: Bounds, private minS: () => number, private maxS: number) {
    const local = (e: { clientX: number; clientY: number }) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.locked) return;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
      const p = local(e);
      this.pointers.set(e.pointerId, p);
      this.vel = { x: 0, y: 0 };
      if (this.pointers.size === 1) { this.dragged = false; this.start = p; }
      else if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; this.pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y); this.dragged = true; }
    });
    canvas.addEventListener('pointermove', (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev || this.locked) return;
      const p = local(e);
      this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (this.pinch > 0) this.zoomBy(d / this.pinch, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2, true);
        this.pinch = d;
        return;
      }
      if (Math.hypot(p.x - this.start.x, p.y - this.start.y) > 8) this.dragged = true;
      if (this.dragged) {
        const dx = (p.x - prev.x) / this.s, dy = (p.y - prev.y) / this.s;
        this.cx -= dx; this.cy -= dy; this.clamp();
        this.tcx = this.cx; this.tcy = this.cy; this.ts = this.s;
        const now = performance.now(); const dt = Math.max(8, now - this.lastMove) / 1000; this.lastMove = now;
        this.vel = { x: -dx / dt, y: -dy / dt };
      }
    });
    canvas.addEventListener('pointerup', (e) => {
      const p = this.pointers.get(e.pointerId);
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = 0;
      if (p && !this.dragged && this.pointers.size === 0 && !this.locked) this.onTap?.(p.x, p.y);
      if (this.dragged && performance.now() - this.lastMove > 90) this.vel = { x: 0, y: 0 };
    });
    canvas.addEventListener('pointercancel', (e) => this.pointers.delete(e.pointerId));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (this.locked) return; const p = local(e); this.zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, p.x, p.y); }, { passive: false });
  }

  get size(): { w: number; h: number } { return { w: this.canvas.clientWidth || 360, h: this.canvas.clientHeight || 500 }; }

  setBounds(b: Bounds): void { this.bounds = b; }

  private clamp(): void {
    const { x0, y0, x1, y1 } = this.bounds;
    this.cx = Math.max(x0, Math.min(x1, this.cx));
    this.cy = Math.max(y0, Math.min(y1, this.cy));
  }

  toWorld(px: number, py: number): { x: number; y: number } { const { w, h } = this.size; return { x: (px - w / 2) / this.s + this.cx, y: (py - h / 2) / this.s + this.cy }; }
  toScreen(x: number, y: number): { x: number; y: number } { const { w, h } = this.size; return { x: (x - this.cx) * this.s + w / 2, y: (y - this.cy) * this.s + h / 2 }; }

  /** Salto inmediato (sin animación). */
  jump(cx: number, cy: number, s: number): void { this.cx = this.tcx = cx; this.cy = this.tcy = cy; this.s = this.ts = s; this.clamp(); this.tcx = this.cx; this.tcy = this.cy; }
  /** Animado hacia un centro y escala. */
  goTo(cx: number, cy: number, s?: number): void { this.tcx = cx; this.tcy = cy; if (s) this.ts = Math.max(this.minS(), Math.min(this.maxS, s)); this.vel = { x: 0, y: 0 }; const b = { cx: this.tcx, cy: this.tcy }; this.tcx = Math.max(this.bounds.x0, Math.min(this.bounds.x1, b.cx)); this.tcy = Math.max(this.bounds.y0, Math.min(this.bounds.y1, b.cy)); }
  get scaleTarget(): number { return this.ts; }

  zoomBy(f: number, px?: number, py?: number, instant = false): void {
    const { w, h } = this.size;
    const ax = px ?? w / 2, ay = py ?? h / 2;
    const base = instant ? { cx: this.cx, cy: this.cy, s: this.s } : { cx: this.tcx, cy: this.tcy, s: this.ts };
    const ns = Math.max(this.minS(), Math.min(this.maxS, base.s * f));
    const wx = (ax - w / 2) / base.s + base.cx, wy = (ay - h / 2) / base.s + base.cy;
    const ncx = wx - (ax - w / 2) / ns, ncy = wy - (ay - h / 2) / ns;
    if (instant) { this.s = ns; this.cx = ncx; this.cy = ncy; this.clamp(); this.tcx = this.cx; this.tcy = this.cy; this.ts = ns; }
    else { this.ts = ns; this.tcx = ncx; this.tcy = ncy; }
  }

  update(dt: number): void {
    if (this.pointers.size === 0) {
      if (!this.locked && Math.abs(this.vel.x) + Math.abs(this.vel.y) > 0.05) {
        this.tcx += this.vel.x * dt; this.tcy += this.vel.y * dt;
        const f = Math.exp(-dt * 4.5); this.vel = { x: this.vel.x * f, y: this.vel.y * f };
      }
      const k = 1 - Math.exp(-dt * (this.locked ? 5 : 12));
      this.cx += (this.tcx - this.cx) * k; this.cy += (this.tcy - this.cy) * k; this.s += (this.ts - this.s) * k;
    }
  }
}
