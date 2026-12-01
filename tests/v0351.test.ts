import { describe, expect, it } from 'vitest';
import { buildStage, glFailed, gpuRegistry, mapSuspender, releaseGl, stagePlans, trackGl } from '@/gfx/world3d/gpumem';

/** GL falso: devuelve null/OUT_OF_MEMORY tras `limit` recursos. */
class FakeGL {
  OUT_OF_MEMORY = 0x505;
  err = 0;
  n = 0;
  lost = false;
  constructor(private limit = Infinity) {}
  private mk(): object | null {
    if (this.n >= this.limit) { this.err = this.OUT_OF_MEMORY; return null; }
    this.n++;
    return {};
  }
  createBuffer() { return this.mk(); }
  deleteBuffer(_o: unknown) { /* nada */ }
  createTexture() { return this.mk(); }
  deleteTexture(_o: unknown) { /* nada */ }
  createFramebuffer() { return this.mk(); }
  deleteFramebuffer(_o: unknown) { /* nada */ }
  createRenderbuffer() { return this.mk(); }
  deleteRenderbuffer(_o: unknown) { /* nada */ }
  createProgram() { return this.mk(); }
  deleteProgram(_o: unknown) { /* nada */ }
  createShader() { return this.mk(); }
  deleteShader(_o: unknown) { /* nada */ }
  getError() { const e = this.err; this.err = 0; return e; }
  isContextLost() { return this.lost; }
  getExtension(_n: string) { return { loseContext: () => { this.lost = true; } }; }
}

describe('v0.35.1 gestor de memoria gráfica', () => {
  it('cuenta recursos creados/borrados y libera todo', () => {
    const gl = new FakeGL();
    const tr = trackGl(gl);
    const b = gl.createBuffer(), t = gl.createTexture(), f = gl.createFramebuffer();
    expect(tr.total()).toBe(3);
    gl.deleteBuffer(b);
    expect(tr.live().Buffer).toBe(0);
    expect(tr.deleted()).toBe(1);
    expect(t && f).toBeTruthy();
    releaseGl(gl as never, tr);
    expect(tr.total()).toBe(0);
    expect(gl.lost).toBe(true);
  });
  it('20 ciclos abrir/cerrar no dejan recursos vivos', () => {
    const base = gpuRegistry.trackers.size;
    for (let i = 0; i < 20; i++) {
      const gl = new FakeGL();
      const tr = trackGl(gl);
      for (let k = 0; k < 30; k++) gl.createBuffer();
      releaseGl(gl as never, tr);
      expect(tr.total()).toBe(0);
    }
    expect(gpuRegistry.trackers.size).toBe(base);
  });
  it('detecta OUT_OF_MEMORY y contexto perdido', () => {
    const gl = new FakeGL(2);
    gl.createBuffer(); gl.createBuffer();
    expect(gl.createBuffer()).toBeNull();
    expect(glFailed(gl as never)).toBe(true);
    expect(glFailed(gl as never)).toBe(false);
    gl.lost = true;
    expect(glFailed(gl as never)).toBe(true);
  });
  it('la escalera acaba siempre en modo simple y baja la calidad', () => {
    const p = stagePlans('alta', { dpr: 3, memoryGb: 4 }, 8);
    expect(p[0]!.antialias).toBe(false);
    expect(p[0]!.pixelRatio).toBeLessThanOrEqual(1.5);
    expect(p[0]!.fxMul).toBeLessThan(1);
    expect(p[1]).toMatchObject({ mode: 'gl', quality: 'baja', antialias: false });
    expect(p[p.length - 1]!.mode).toBe('flat');
    expect(stagePlans('alta', { dpr: 2, memoryGb: 8 }, 3)[0]!.pixelRatio).toBeLessThanOrEqual(2);
  });
  it('reintenta ante fallos simulados hasta el modo simple', () => {
    const plans = stagePlans('alta', { dpr: 2 }, 4);
    const tried: string[] = [];
    const r = buildStage(plans, (pl) => {
      tried.push(pl.mode + ':' + pl.quality);
      if (pl.mode === 'gl') { const gl = new FakeGL(1); gl.createBuffer(); if (!gl.createBuffer()) throw new Error('OOM'); }
      return pl.mode;
    });
    expect(r.stage).toBe('flat');
    expect(r.attempts).toBe(plans.length);
    expect(r.errors.length).toBe(plans.length - 1);
    const ok = buildStage(plans, (pl) => pl.mode);
    expect(ok.attempts).toBe(1);
  });
  it('si el modo simple falla, el error sube (lo captura la app, sin bloquear)', () => {
    expect(() => buildStage(stagePlans('baja', { dpr: 1 }, 2), () => { throw new Error('x'); })).toThrow('x');
  });
  it('el mapa libera al suspender y restaura una sola vez', () => {
    let freed = 0, restored = 0;
    const m = mapSuspender(() => freed++, () => restored++);
    m.suspend(); m.suspend();
    expect(freed).toBe(1);
    m.resume(); m.resume();
    expect(restored).toBe(1);
    m.resume();
    expect(restored).toBe(1);
  });
});
