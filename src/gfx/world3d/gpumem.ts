/**
 * Gestión de memoria gráfica (v0.35.1). Puro (sin DOM): contadores de recursos GL,
 * política de calidad de la escena de batalla y escalera de reintentos
 * (calidad pedida → Baja sin AA → modo simple 2D) para que el combate SIEMPRE arranque.
 */
import type { Quality } from './quality';

const KINDS = ['Buffer', 'Texture', 'Framebuffer', 'Renderbuffer', 'Program', 'Shader', 'VertexArray'] as const;
export type GlKind = typeof KINDS[number];

export interface GlTracker {
  /** Recursos vivos por tipo. */
  live(): Record<GlKind, number>;
  created(): number;
  deleted(): number;
  total(): number;
  /** Borra todo lo que siga vivo (cierre de escena). */
  disposeAll(): void;
}

/** Registro global de contextos vivos y recursos (dev: `window.__gpu`). */
export const gpuRegistry = { contexts: 0, trackers: new Set<GlTracker>() };
export function gpuReport(): { contexts: number; resources: number } {
  let resources = 0;
  for (const t of gpuRegistry.trackers) resources += t.total();
  return { contexts: gpuRegistry.contexts, resources };
}

/** Envuelve los métodos create y delete de un contexto para contar y poder liberar todo. */
export function trackGl(gl: unknown): GlTracker {
  const g = gl as Record<string, (...a: unknown[]) => unknown>;
  const set: Record<GlKind, Set<unknown>> = {} as Record<GlKind, Set<unknown>>;
  let created = 0, deleted = 0;
  for (const k of KINDS) {
    set[k] = new Set();
    const mk = g[`create${k}`], del = g[`delete${k}`];
    if (typeof mk !== 'function' || typeof del !== 'function') continue;
    g[`create${k}`] = function (this: unknown, ...a: unknown[]) {
      const o = mk.apply(gl, a);
      if (o) { set[k].add(o); created++; }
      return o;
    };
    g[`delete${k}`] = function (this: unknown, ...a: unknown[]) {
      const o = a[0];
      if (o && set[k].delete(o)) deleted++;
      return del.apply(gl, a);
    };
  }
  const tr: GlTracker = {
    live: () => Object.fromEntries(KINDS.map((k) => [k, set[k].size])) as Record<GlKind, number>,
    created: () => created,
    deleted: () => deleted,
    total: () => KINDS.reduce((n, k) => n + set[k].size, 0),
    disposeAll: () => {
      for (const k of KINDS) {
        const del = g[`delete${k}`];
        if (typeof del !== 'function') continue;
        for (const o of [...set[k]]) del.call(gl, o);
      }
    },
  };
  gpuRegistry.trackers.add(tr);
  return tr;
}

/** Libera un contexto propio: borra recursos, lo pierde y deja de contarlo. */
export function releaseGl(gl: { getExtension(n: string): { loseContext(): void } | null } | null, tr: GlTracker | null): void {
  try { tr?.disposeAll(); } catch { /* contexto ya perdido */ }
  if (tr) gpuRegistry.trackers.delete(tr);
  try { gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* nada */ }
}

/** ¿El contexto notificó falta de memoria o pérdida? (consume los errores pendientes). */
export function glFailed(gl: { getError(): number; OUT_OF_MEMORY: number; CONTEXT_LOST_WEBGL?: number; isContextLost?(): boolean }): boolean {
  if (gl.isContextLost?.()) return true;
  for (let i = 0; i < 8; i++) {
    const e = gl.getError();
    if (e === 0) return false;
    if (e === gl.OUT_OF_MEMORY || e === 0x9242) return true;
  }
  return false;
}

// ------------------------------------------------------------------ escalera de calidad de batalla
export interface StagePlan {
  mode: 'gl' | 'flat';
  quality: Quality;
  antialias: boolean;
  /** Resolución interna máxima (relación de píxeles ya multiplicada por la escala de calidad). */
  pixelRatio: number;
  /** Multiplicador de densidad de partículas. */
  fxMul: number;
}

export interface DeviceHint { dpr: number; memoryGb?: number }

/** Dispositivo con poca memoria: ≤4 GB declarados (navigator.deviceMemory). */
export const isLowMemory = (d: DeviceHint): boolean => d.memoryGb !== undefined && d.memoryGb <= 4;

/** Planes en orden de intento. El primero respeta lo pedido pero con tope de memoria. */
export function stagePlans(quality: Quality, dev: DeviceHint, combatants: number): StagePlan[] {
  const dpr = Math.max(1, Math.min(2, dev.dpr || 1));
  const crowd = combatants >= 7 ? 0.6 : combatants >= 5 ? 0.8 : 1;
  const low = isLowMemory(dev);
  const qScale = quality === 'baja' ? 0.7 : quality === 'media' ? 0.9 : 1;
  const first: StagePlan = {
    mode: 'gl', quality, antialias: quality !== 'baja' && !low && dpr < 2.5,
    pixelRatio: Math.min(dpr, low ? 1.5 : 2) * qScale, fxMul: crowd,
  };
  const plans: StagePlan[] = [first];
  if (!(quality === 'baja' && !first.antialias && first.pixelRatio <= 0.7)) {
    plans.push({ mode: 'gl', quality: 'baja', antialias: false, pixelRatio: 0.7, fxMul: Math.min(crowd, 0.5) });
  }
  plans.push({ mode: 'flat', quality: 'baja', antialias: false, pixelRatio: 1, fxMul: 0.3 });
  return plans;
}

export interface BuildReport<T> { stage: T; plan: StagePlan; attempts: number; errors: string[] }

/**
 * Prueba cada plan hasta que uno crea la escena. El plan `flat` nunca debe fallar;
 * si lo hace, el error se propaga (lo captura el llamador, que no deja el juego bloqueado).
 */
export function buildStage<T>(plans: StagePlan[], make: (p: StagePlan) => T): BuildReport<T> {
  const errors: string[] = [];
  for (let i = 0; i < plans.length; i++) {
    const plan = plans[i]!;
    try {
      return { stage: make(plan), plan, attempts: i + 1, errors };
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
      if (plan.mode === 'flat') throw e;
    }
  }
  throw new Error('sin plan de escena');
}

/** Política del mapa mientras hay batalla: libera y restaura de forma perezosa. */
export interface MapMemory { suspended: boolean; suspend(): void; resume(): void }
export function mapSuspender(free: () => void, restore: () => void): MapMemory {
  const m: MapMemory = {
    suspended: false,
    suspend() { if (m.suspended) return; m.suspended = true; free(); },
    resume() { if (!m.suspended) return; m.suspended = false; restore(); },
  };
  return m;
}
