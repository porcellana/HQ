/**
 * Registro de diagnóstico (v0.35.2). Puro salvo el almacén inyectado. Anillo de 40 entradas persistido.
 */
export type LogKind = 'fase' | 'etapa' | 'error' | 'gl' | 'batalla' | 'fallback' | 'aviso' | 'info';
export interface LogEntry { t: number; kind: LogKind; msg: string; code?: string }
export interface LogStore { get(k: string): string | null; set(k: string, v: string): void }

export const LOG_KEY = 'ecos.diag.log';
export const LOG_MAX = 40;
const MSG_MAX = 320;

/** Código corto de aviso: GPU-OOM-3 = falta de memoria en el intento 3. */
export type CodeTag = 'OOM' | 'CTX' | 'GLE' | 'WDG' | 'CRS' | 'JSE' | 'SLO';
export const gpuCode = (tag: CodeTag, n = 1): string => `GPU-${tag}-${Math.max(0, Math.round(n))}`;

export class DiagLog {
  private list: LogEntry[] = [];
  constructor(private readonly store: LogStore | null, private readonly now: () => number) {
    try {
      const raw = store?.get(LOG_KEY);
      if (raw) {
        const a = JSON.parse(raw) as LogEntry[];
        if (Array.isArray(a)) this.list = a.filter((e) => e && typeof e.msg === 'string').slice(-LOG_MAX);
      }
    } catch { /* registro dañado: empieza vacío */ }
  }
  push(kind: LogKind, msg: string, code?: string): LogEntry {
    const e: LogEntry = { t: this.now(), kind, msg: msg.length > MSG_MAX ? msg.slice(0, MSG_MAX) + '…' : msg, ...(code ? { code } : {}) };
    this.list.push(e);
    if (this.list.length > LOG_MAX) this.list.splice(0, this.list.length - LOG_MAX);
    try { this.store?.set(LOG_KEY, JSON.stringify(this.list)); } catch { /* sin espacio */ }
    return e;
  }
  entries(): LogEntry[] { return [...this.list]; }
  has(code: string): boolean { return this.list.some((e) => e.code === code); }
}

/** Mensaje y pila cortos de un error. */
export function shortError(e: unknown): string {
  if (e instanceof Error) {
    const stack = (e.stack ?? '').split('\n').slice(1, 4).map((l) => l.trim().replace(/\(?https?:\/\/[^/]+\//, '(')).join(' | ');
    return `${e.message}${stack ? ' @ ' + stack : ''}`;
  }
  return String(e);
}

export interface ReportInfo {
  version: string;
  build: string;
  ua: string;
  memGb?: number;
  cores?: number;
  renderer: string;
  maxTex?: number;
  profile: string;
  safeWhy: string;
  battleMode: string;
  extra?: string[];
}

const pad = (n: number): string => String(n).padStart(2, '0');
export const clockText = (t: number): string => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

export function formatReport(info: ReportInfo, entries: LogEntry[], now: number): string {
  const head = [
    `Ecos del Abismo ${info.version} (${info.build})`,
    `Informe ${new Date(now).toISOString()}`,
    `WebView: ${info.ua}`,
    `Memoria: ${info.memGb ?? '?'} GB · Núcleos: ${info.cores ?? '?'}`,
    `GPU: ${info.renderer || '?'} · MAX_TEXTURE_SIZE: ${info.maxTex ?? '?'}`,
    `Perfil: ${info.profile} · Modo seguro: ${info.safeWhy} · Batalla: ${info.battleMode}`,
    ...(info.extra ?? []),
    '--- últimos eventos ---',
  ];
  const body = entries.slice(-LOG_MAX).map((e) => `${clockText(e.t)} [${e.kind}]${e.code ? ` {${e.code}}` : ''} ${e.msg}`);
  return [...head, ...(body.length ? body : ['(sin eventos)'])].join('\n');
}
