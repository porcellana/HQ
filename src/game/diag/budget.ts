/**
 * Reparto de trabajo por presupuesto (v0.35.2). Puro: sin DOM, el reloj se inyecta.
 * `WorkQueue` ejecuta tareas cortas hasta agotar los ms del fotograma; `StageTimer` mide etapas;
 * `Watchdog` avisa cuando un arranque tarda demasiado.
 */
export type Clock = () => number;

/** `run` devuelve false si aún no puede avanzar (p. ej. shader compilándose): se reintenta en el siguiente pump. */
export interface Task { label: string; run(): void | boolean }

export class WorkQueue {
  private q: Task[] = [];
  /** Etiqueta de la última tarea ejecutada y su duración (diagnóstico). */
  last: { label: string; ms: number } | null = null;
  /** Tarea más lenta vista (ms). */
  worst = 0;
  constructor(private readonly now: Clock) {}
  add(label: string, run: () => void | boolean): this {
    this.q.push({ label, run });
    return this;
  }
  /** Añade al principio (pasos que dependen del actual). */
  addNext(label: string, run: () => void | boolean): this {
    this.q.unshift({ label, run });
    return this;
  }
  get pending(): number {
    return this.q.length;
  }
  get done(): boolean {
    return this.q.length === 0;
  }
  /**
   * Ejecuta tareas mientras quede presupuesto. Siempre ejecuta al menos una (si no, nunca avanzaría).
   * Devuelve cuántas ha ejecutado.
   */
  pump(budgetMs: number): number {
    const t0 = this.now();
    let n = 0;
    while (this.q.length) {
      const t = this.q.shift()!;
      const s = this.now();
      const ok = t.run();
      const ms = this.now() - s;
      this.last = { label: t.label, ms };
      if (ms > this.worst) this.worst = ms;
      if (ok === false) { this.q.unshift(t); break; }
      n++;
      if (this.now() - t0 >= budgetMs) break;
    }
    return n;
  }
  clear(): void {
    this.q = [];
  }
}

export interface StageMark { name: string; ms: number }

/** Mide etapas consecutivas: `mark('mallas')` guarda el tiempo desde la marca anterior. */
export class StageTimer {
  private t0: number;
  private prev: number;
  readonly marks: StageMark[] = [];
  constructor(private readonly now: Clock) {
    this.t0 = this.prev = now();
  }
  mark(name: string): number {
    const t = this.now();
    const ms = Math.round((t - this.prev) * 10) / 10;
    this.prev = t;
    this.marks.push({ name, ms });
    return ms;
  }
  get total(): number {
    return Math.round((this.prev - this.t0) * 10) / 10;
  }
  elapsed(): number {
    return this.now() - this.t0;
  }
  summary(): string {
    return this.marks.map((m) => `${m.name} ${Math.round(m.ms)}`).join(' · ') + ` = ${Math.round(this.total)} ms`;
  }
}

/** Perro guardián de arranque: expira cuando pasa `limitMs` desde `start`. Dispara una sola vez. */
export class Watchdog {
  private t0 = -1;
  private fired = false;
  constructor(private readonly now: Clock, readonly limitMs: number) {}
  start(): void {
    this.t0 = this.now();
    this.fired = false;
  }
  stop(): void {
    this.t0 = -1;
  }
  get running(): boolean {
    return this.t0 >= 0;
  }
  /** true la primera vez que se supera el límite. */
  expired(): boolean {
    if (this.t0 < 0 || this.fired) return false;
    if (this.now() - this.t0 < this.limitMs) return false;
    this.fired = true;
    return true;
  }
}
