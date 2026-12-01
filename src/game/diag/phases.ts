/**
 * Detector de cierre inesperado (v0.35.2). Puro: almacén síncrono y reloj inyectados.
 * Cada fase (y cada etapa dentro de ella) se anota ANTES de ejecutarse; si al arrancar la marca
 * anterior sigue «sucia» en una fase peligrosa, la sesión previa murió ahí (OOM del WebView, congelación, recarga).
 */
export type Phase =
  | 'arranque' | 'menu' | 'mapa'
  | 'lanzando-hechizo' | 'iniciando-batalla' | 'batalla' | 'cinematica-captura'
  | 'volviendo-al-mapa' | 'descanso' | 'evolucion';

export const DANGEROUS: ReadonlySet<Phase> = new Set<Phase>([
  'lanzando-hechizo', 'iniciando-batalla', 'batalla', 'cinematica-captura', 'volviendo-al-mapa', 'descanso', 'evolucion',
]);

export interface SyncStore { get(k: string): string | null; set(k: string, v: string): void; remove(k: string): void }

export interface PhaseRec {
  phase: Phase;
  /** Última etapa anotada dentro de la fase («mallas», «shaders»…). */
  stage: string;
  t: number;
  clean: boolean;
  v: string;
  /** Cierres inesperados seguidos (se pone a 0 al terminar bien una batalla). */
  crashes: number;
}

export interface BootReport {
  crashed: boolean;
  /** Fase y etapa donde terminó la sesión anterior. */
  phase: Phase | null;
  stage: string;
  /** Milisegundos entre esa marca y este arranque. */
  ageMs: number;
  crashes: number;
  prevVersion: string;
}

export const GUARD_KEY = 'ecos.diag.phase';

export class CrashGuard {
  private rec: PhaseRec;
  constructor(private readonly store: SyncStore, private readonly now: () => number, private readonly version: string) {
    this.rec = { phase: 'arranque', stage: '', t: now(), clean: false, v: version, crashes: 0 };
  }

  private read(): PhaseRec | null {
    try {
      const raw = this.store.get(GUARD_KEY);
      if (!raw) return null;
      const r = JSON.parse(raw) as Partial<PhaseRec>;
      if (typeof r.phase !== 'string' || typeof r.t !== 'number') return null;
      return { phase: r.phase as Phase, stage: String(r.stage ?? ''), t: r.t, clean: !!r.clean, v: String(r.v ?? '?'), crashes: Number(r.crashes ?? 0) || 0 };
    } catch {
      return null;
    }
  }
  private write(): void {
    try { this.store.set(GUARD_KEY, JSON.stringify(this.rec)); } catch { /* sin almacenamiento */ }
  }

  /** Lee la marca anterior, decide si hubo cierre inesperado y abre la sesión nueva. */
  boot(): BootReport {
    const prev = this.read();
    const crashed = !!prev && !prev.clean && DANGEROUS.has(prev.phase);
    const crashes = prev ? (crashed ? prev.crashes + 1 : prev.crashes) : 0;
    this.rec = { phase: 'arranque', stage: '', t: this.now(), clean: false, v: this.version, crashes };
    this.write();
    return {
      crashed, phase: prev?.phase ?? null, stage: prev?.stage ?? '',
      ageMs: prev ? Math.max(0, this.now() - prev.t) : 0, crashes, prevVersion: prev?.v ?? '',
    };
  }

  get phase(): Phase { return this.rec.phase; }
  get stageName(): string { return this.rec.stage; }
  get crashes(): number { return this.rec.crashes; }

  enter(phase: Phase, stage = ''): void {
    this.rec = { ...this.rec, phase, stage, t: this.now(), clean: false };
    this.write();
  }
  /** Anota la etapa ANTES de ejecutarla. */
  stage(stage: string): void {
    this.rec = { ...this.rec, stage, t: this.now(), clean: false };
    this.write();
  }
  /** pagehide / «Guardar y salir» / App en pausa. */
  cleanExit(): void {
    this.rec = { ...this.rec, t: this.now(), clean: true };
    this.write();
  }
  /** Vuelve la app al primer plano: la marca vuelve a ser «sucia». */
  resumed(): void {
    this.rec = { ...this.rec, t: this.now(), clean: false };
    this.write();
  }
  /** Una batalla acabó bien: se olvida la racha de cierres. */
  stable(): void {
    this.rec = { ...this.rec, crashes: 0 };
    this.write();
  }
}
