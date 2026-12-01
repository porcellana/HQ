/**
 * Diagnóstico en ejecución (v0.35.2): conecta CrashGuard, DiagLog y el perfil con localStorage,
 * Capacitor (Preferences como espejo) y los errores globales. Un único objeto `diag`.
 */
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { CrashGuard, GUARD_KEY, type BootReport, type Phase, type SyncStore } from './phases';
import { DiagLog, gpuCode, shortError, type LogKind } from './log';
import { decideSafe, gfxCaps, type DeviceEnv, type GfxCaps, type SafeDecision, type SafeMode } from './profile';

const STICKY_KEY = 'ecos.diag.safe';
const lsStore: SyncStore = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignorado */ } },
  remove: (k) => { try { localStorage.removeItem(k); } catch { /* ignorado */ } },
};

export function detectEnv(): DeviceEnv {
  const n = navigator as unknown as { deviceMemory?: number; hardwareConcurrency?: number };
  const env: DeviceEnv = { dpr: window.devicePixelRatio || 1, ua: navigator.userAgent };
  if (n.deviceMemory !== undefined) env.memGb = n.deviceMemory;
  if (n.hardwareConcurrency !== undefined) env.cores = n.hardwareConcurrency;
  return env;
}

/** Datos de la GPU (una sola vez, con un canvas desechable que se libera). */
export function probeGpu(env: DeviceEnv): void {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return;
    env.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    env.renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* sin datos */ }
}

class Diag {
  guard = new CrashGuard(lsStore, () => Date.now(), __APP_VERSION__);
  log = new DiagLog({ get: lsStore.get, set: lsStore.set }, () => Date.now());
  env: DeviceEnv = detectEnv();
  boot: BootReport = { crashed: false, phase: null, stage: '', ageMs: 0, crashes: 0, prevVersion: '' };
  safe: SafeDecision = { safe: false, why: 'no', reasons: [] };
  caps: GfxCaps = gfxCaps(this.env, false);
  /** Aviso pendiente de mostrar tras el cierre inesperado. */
  notice: { text: string; code: string } | null = null;
  private mode: SafeMode = 'auto';

  /** Se llama una vez al arrancar, con el ajuste «Modo seguro». */
  async init(mode: SafeMode): Promise<void> {
    this.mode = mode;
    probeGpu(this.env);
    // Espejo nativo: si el WebView perdió localStorage tras el cierre, se recupera la marca.
    if (Capacitor.isNativePlatform() && !lsStore.get(GUARD_KEY)) {
      try {
        const v = (await Preferences.get({ key: GUARD_KEY })).value;
        if (v) lsStore.set(GUARD_KEY, v);
        const s = (await Preferences.get({ key: STICKY_KEY })).value;
        if (s) lsStore.set(STICKY_KEY, s);
      } catch { /* sin Preferences */ }
    }
    this.boot = this.guard.boot();
    if (this.boot.crashed) {
      const where = this.boot.phase ?? '?';
      const code = gpuCode('CRS', this.boot.crashes);
      this.log.push('error', `Cierre inesperado en «${where}»${this.boot.stage ? ` / ${this.boot.stage}` : ''} (hace ${Math.round(this.boot.ageMs / 1000)} s, racha ${this.boot.crashes})`, code);
      if (mode !== 'no') this.setSticky(`${where}/${this.boot.stage}`);
      const what = /batalla|hechizo/.test(where) ? 'durante la batalla' : where === 'volviendo-al-mapa' ? 'al volver al mapa' : `en «${where}»`;
      this.notice = { text: `La app se cerró ${what}. Activé el modo seguro; puedes cambiarlo en Ajustes → Gráficos. (${code})`, code };
    }
    this.refresh();
    this.log.push('info', `Arranque ${__APP_VERSION__}; modo seguro: ${this.safe.safe ? this.safe.why : 'no'}`);
    window.addEventListener('error', (e) => this.log.push('error', shortError(e.error ?? e.message), gpuCode('JSE')));
    window.addEventListener('unhandledrejection', (e) => this.log.push('error', 'Promesa rechazada: ' + shortError(e.reason), gpuCode('JSE')));
  }

  get sticky(): boolean { return lsStore.get(STICKY_KEY) !== null; }
  setSticky(why: string): void {
    const v = JSON.stringify({ why, t: Date.now() });
    lsStore.set(STICKY_KEY, v);
    if (Capacitor.isNativePlatform()) void Preferences.set({ key: STICKY_KEY, value: v }).catch(() => void 0);
  }
  clearSticky(): void {
    lsStore.remove(STICKY_KEY);
    if (Capacitor.isNativePlatform()) void Preferences.remove({ key: STICKY_KEY }).catch(() => void 0);
  }
  setMode(mode: SafeMode): void {
    this.mode = mode;
    if (mode === 'no') this.clearSticky();
    this.refresh();
  }
  refresh(): void {
    this.safe = decideSafe(this.mode, this.sticky, this.env);
    this.caps = gfxCaps(this.env, this.safe.safe);
  }

  /** Fase de ciclo de vida; se anota antes de entrar (sincrónico y barato). */
  phase(p: Phase, stage = ''): void {
    this.guard.enter(p, stage);
    this.log.push('fase', stage ? `${p}: ${stage}` : p);
    if (Capacitor.isNativePlatform() && (p === 'iniciando-batalla' || p === 'batalla' || p === 'lanzando-hechizo')) this.mirror();
  }
  /** Etapa dentro de la fase actual: se persiste ANTES de ejecutarla. */
  stage(name: string): void {
    this.guard.stage(name);
    this.log.push('etapa', name);
  }
  note(kind: LogKind, msg: string, code?: string): void { this.log.push(kind, msg, code); }
  private mirror(): void {
    const v = lsStore.get(GUARD_KEY);
    if (v) void Preferences.set({ key: GUARD_KEY, value: v }).catch(() => void 0);
  }
  cleanExit(): void { this.guard.cleanExit(); if (Capacitor.isNativePlatform()) this.mirror(); }
  resumed(): void { this.guard.resumed(); }
}

export const diag = new Diag();
