import { describe, expect, it } from 'vitest';
import { CrashGuard, GUARD_KEY, type SyncStore } from '@/game/diag/phases';
import { decideSafe, effectiveSettings, gfxCaps, isLowEnd, wantFlat, type DeviceEnv } from '@/game/diag/profile';
import { DiagLog, LOG_MAX, formatReport, gpuCode, shortError } from '@/game/diag/log';
import { StageTimer, Watchdog, WorkQueue } from '@/game/diag/budget';
import { DEFAULT_SETTINGS } from '@/game/settings';

const mem = (): SyncStore & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k) };
};

describe('CrashGuard', () => {
  it('primer arranque: sin cierre inesperado', () => {
    const st = mem();
    expect(new CrashGuard(st, () => 1000, '1').boot().crashed).toBe(false);
  });
  it('detecta cierre en fase peligrosa sin marca limpia y guarda etapa', () => {
    const st = mem();
    let t = 1000;
    const a = new CrashGuard(st, () => t, '1');
    a.boot();
    a.enter('iniciando-batalla');
    a.stage('malla 1,0');
    t = 5000;
    const b = new CrashGuard(st, () => t, '1');
    const r = b.boot();
    expect(r.crashed).toBe(true);
    expect(r.phase).toBe('iniciando-batalla');
    expect(r.stage).toBe('malla 1,0');
    expect(r.ageMs).toBe(4000);
    expect(r.crashes).toBe(1);
  });
  it('cierre limpio o en mapa no cuenta', () => {
    const st = mem();
    const a = new CrashGuard(st, () => 1, '1');
    a.boot();
    a.enter('batalla');
    a.cleanExit();
    expect(new CrashGuard(st, () => 2, '1').boot().crashed).toBe(false);
    const c = new CrashGuard(st, () => 3, '1');
    c.boot();
    c.enter('mapa');
    expect(new CrashGuard(st, () => 4, '1').boot().crashed).toBe(false);
  });
  it('volver del segundo plano vuelve a marcar sucio y stable() reinicia la racha', () => {
    const st = mem();
    const a = new CrashGuard(st, () => 1, '1');
    a.boot();
    a.enter('batalla');
    a.cleanExit();
    a.resumed();
    const b = new CrashGuard(st, () => 2, '1');
    expect(b.boot().crashed).toBe(true);
    b.enter('volviendo-al-mapa');
    const c = new CrashGuard(st, () => 3, '1');
    expect(c.boot().crashes).toBe(2);
    c.stable();
    c.enter('mapa');
    expect(new CrashGuard(st, () => 4, '1').boot().crashes).toBe(0);
  });
  it('tolera una marca corrupta', () => {
    const st = mem();
    st.set(GUARD_KEY, '{no json');
    expect(new CrashGuard(st, () => 1, '1').boot().crashed).toBe(false);
  });
});

const env = (o: Partial<DeviceEnv> = {}): DeviceEnv => ({ dpr: 2.75, ...o });
describe('perfil seguro', () => {
  it('Auto: marca persistente o dispositivo muy justo; No/Sí mandan', () => {
    expect(decideSafe('auto', false, env({ memGb: 8 })).safe).toBe(false);
    expect(decideSafe('auto', true, env({ memGb: 8 })).why).toBe('cierre');
    expect(decideSafe('auto', false, env({ memGb: 2 })).why).toBe('dispositivo');
    expect(decideSafe('no', true, env({ memGb: 2 })).safe).toBe(false);
    expect(decideSafe('si', false, env()).safe).toBe(true);
  });
  it('gama baja por memoria, GPU o WebView antiguo', () => {
    expect(isLowEnd(env({ memGb: 4 }))).toBe(true);
    expect(isLowEnd(env({ memGb: 8, renderer: 'ANGLE (ARM, Mali-T720)' }))).toBe(true);
    expect(isLowEnd(env({ memGb: 8, ua: 'Chrome/70.0' }))).toBe(true);
    expect(isLowEnd(env({ memGb: 8, renderer: 'ANGLE (Google, SwiftShader)' }))).toBe(false);
  });
  it('límites por perfil', () => {
    const n = gfxCaps(env({ memGb: 8 }), false);
    const l = gfxCaps(env({ memGb: 4 }), false);
    const s = gfxCaps(env({ memGb: 8 }), true);
    expect([n.battleDpr, l.battleDpr, s.battleDpr]).toEqual([2, 1.5, 1]);
    expect([n.shadowRes, l.shadowRes, s.shadowRes]).toEqual([1536, 1024, 0]);
    expect(l.msaa).toBe(false);
    expect(s.mapDpr).toBe(1);
  });
  it('ajustes efectivos sin tocar los del jugador', () => {
    const base = { ...DEFAULT_SETTINGS, quality: 'alta' as const, bloom: true, weather: true };
    const e = effectiveSettings(base, true);
    expect(e.quality).toBe('baja');
    expect(e.bloom).toBe(false);
    expect(base.quality).toBe('alta');
    expect(effectiveSettings(base, false)).toBe(base);
  });
  it('batalla simple: manual, seguro, o apertura con poca memoria', () => {
    expect(wantFlat('simple', false, env(), false)).toBe(true);
    expect(wantFlat('3d', true, env(), true)).toBe(false);
    expect(wantFlat('auto', true, env(), false)).toBe(true);
    expect(wantFlat('auto', false, env({ memGb: 2 }), true)).toBe(true);
    expect(wantFlat('auto', false, env({ memGb: 8 }), true)).toBe(false);
  });
});

describe('reparto de carga', () => {
  it('respeta el presupuesto pero siempre avanza', () => {
    let t = 0;
    const q = new WorkQueue(() => t);
    const ran: number[] = [];
    for (let i = 0; i < 6; i++) q.add('t' + i, () => { t += 4; ran.push(i); });
    expect(q.pump(5)).toBe(2);
    expect(q.pump(0)).toBe(1);
    expect(q.pending).toBe(3);
    while (!q.done) q.pump(100);
    expect(ran).toEqual([0, 1, 2, 3, 4, 5]);
    expect(q.worst).toBe(4);
  });
  it('una tarea que devuelve false se reintenta en el siguiente pump', () => {
    const q = new WorkQueue(() => 0);
    let n = 0;
    q.add('espera', () => ++n >= 3);
    q.add('fin', () => void 0);
    q.pump(10);
    expect(q.pending).toBe(2);
    q.pump(10);
    expect(q.pending).toBe(2);
    q.pump(10);
    expect(q.done).toBe(true);
  });
  it('StageTimer y Watchdog', () => {
    let t = 100;
    const st = new StageTimer(() => t);
    t = 150; st.mark('a');
    t = 400; st.mark('b');
    expect(st.total).toBe(300);
    expect(st.summary()).toBe('a 50 · b 250 = 300 ms');
    const w = new Watchdog(() => t, 1000);
    w.start();
    t += 999;
    expect(w.expired()).toBe(false);
    t += 2;
    expect(w.expired()).toBe(true);
    expect(w.expired()).toBe(false);
  });
});

describe('registro e informe', () => {
  it('rota a 40 y persiste', () => {
    const st = mem();
    let t = 0;
    const log = new DiagLog(st, () => ++t);
    for (let i = 0; i < 55; i++) log.push('info', 'm' + i);
    expect(log.entries().length).toBe(LOG_MAX);
    expect(log.entries()[0]!.msg).toBe('m15');
    expect(new DiagLog(st, () => 0).entries().length).toBe(LOG_MAX);
  });
  it('códigos y mensajes largos', () => {
    expect(gpuCode('OOM', 3)).toBe('GPU-OOM-3');
    const log = new DiagLog(null, () => 0);
    log.push('error', 'x'.repeat(1000), gpuCode('OOM', 3));
    expect(log.entries()[0]!.msg.length).toBeLessThan(400);
    expect(log.has('GPU-OOM-3')).toBe(true);
    expect(shortError(new Error('boom'))).toContain('boom');
  });
  it('formato del informe', () => {
    const txt = formatReport({ version: '0.35.2', build: '2026-01-01', ua: 'UA', memGb: 4, cores: 8, renderer: 'Mali', maxTex: 4096, profile: 'seguro', safeWhy: 'cierre', battleMode: 'auto' }, [{ t: 0, kind: 'error', msg: 'fallo', code: 'GPU-CRS-1' }], 0);
    expect(txt).toContain('Ecos del Abismo 0.35.2');
    expect(txt).toContain('Memoria: 4 GB');
    expect(txt).toContain('{GPU-CRS-1} fallo');
  });
});
