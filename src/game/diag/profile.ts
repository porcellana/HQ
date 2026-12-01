/**
 * Perfil seguro y límites gráficos por dispositivo (v0.35.2). Puro.
 */
import type { Quality } from '@/gfx/world3d/quality';

export interface DeviceEnv {
  dpr: number;
  memGb?: number;
  cores?: number;
  maxTex?: number;
  renderer?: string;
  ua?: string;
}
export type SafeMode = 'auto' | 'si' | 'no';
export type BattleMode = 'auto' | '3d' | 'simple';

/** Motivos por los que el dispositivo se considera de gama baja (vacío = no). */
export function lowEndReasons(env: DeviceEnv): string[] {
  const r: string[] = [];
  if (env.memGb !== undefined && env.memGb <= 4) r.push(`memoria ${env.memGb} GB`);
  if (env.cores !== undefined && env.cores <= 4) r.push(`${env.cores} núcleos`);
  if (env.maxTex !== undefined && env.maxTex < 4096) r.push(`textura máx. ${env.maxTex}`);
  if (env.renderer && /Mali-(4|T[6-8])|Adreno.*\b[2-4]\d\d\b|PowerVR|SGX|Vivante|VideoCore/i.test(env.renderer)) r.push('GPU básica');
  const m = /Chrome\/(\d+)/.exec(env.ua ?? '');
  if (m && Number(m[1]) < 80) r.push(`WebView antiguo (${m[1]})`);
  return r;
}
/** Gama baja = memoria ≤4 GB o GPU/WebView débil (no basta con pocos núcleos solos). */
export function isLowEnd(env: DeviceEnv): boolean {
  const mem = env.memGb !== undefined && env.memGb <= 4;
  const weak = lowEndReasons(env).some((x) => /GPU|WebView|textura/.test(x));
  return mem || weak;
}
/** Dispositivo tan justo que el modo seguro entra solo en «Auto». */
export function isVeryLow(env: DeviceEnv): boolean {
  return (env.memGb !== undefined && env.memGb <= 2) || (env.maxTex !== undefined && env.maxTex < 4096);
}

export interface SafeDecision { safe: boolean; why: 'manual' | 'cierre' | 'dispositivo' | 'no'; reasons: string[] }

/**
 * «No» siempre apaga; «Sí» siempre enciende; «Auto» enciende tras cierres inesperados (marca persistente)
 * o en dispositivos muy justos.
 */
export function decideSafe(mode: SafeMode, sticky: boolean, env: DeviceEnv): SafeDecision {
  if (mode === 'no') return { safe: false, why: 'no', reasons: [] };
  if (mode === 'si') return { safe: true, why: 'manual', reasons: ['elegido en Ajustes'] };
  if (sticky) return { safe: true, why: 'cierre', reasons: ['cierre inesperado anterior'] };
  if (isVeryLow(env)) return { safe: true, why: 'dispositivo', reasons: lowEndReasons(env) };
  return { safe: false, why: 'no', reasons: [] };
}

export interface GfxCaps {
  low: boolean;
  safe: boolean;
  /** Relación de píxeles máxima del mapa y de la batalla. */
  mapDpr: number;
  battleDpr: number;
  msaa: boolean;
  /** Tope de resolución del mapa de sombras (0 = sin sombras). */
  shadowRes: number;
  /** Tope del búfer de siluetas/retratos (px) y escala de texturas auxiliares. */
  portraitPx: number;
  /** Chunks del mapa vivos como máximo. */
  maxChunks: number;
  /** Multiplicador de partículas. */
  fx: number;
}

export function gfxCaps(env: DeviceEnv, safe: boolean): GfxCaps {
  const low = isLowEnd(env);
  return {
    low, safe,
    mapDpr: safe ? 1 : 2,
    battleDpr: safe ? 1 : low ? 1.5 : 2,
    msaa: !safe && !low,
    shadowRes: safe ? 0 : low ? 1024 : 1536,
    portraitPx: safe ? 96 : low ? 128 : 192,
    maxChunks: safe ? 36 : low ? 60 : 110,
    fx: safe ? 0.4 : low ? 0.7 : 1,
  };
}

/** Subconjunto de ajustes que el perfil seguro fuerza (sin tocar lo guardado). */
export interface SafeAdjustable {
  quality: Quality;
  bloom: boolean;
  weather: boolean;
  combatFx: 'completos' | 'reducidos' | 'minimos';
  captureAnim: 'completa' | 'corta' | 'sin';
  evoAnim: 'completa' | 'corta' | 'sin';
  restAnim: 'completa' | 'corta' | 'sin';
  showVision: boolean;
  petsOnMap: 'ninguna' | 'una' | 'todas';
}
export function effectiveSettings<T extends SafeAdjustable>(s: T, safe: boolean): T {
  if (!safe) return s;
  return {
    ...s,
    quality: 'baja', bloom: false, weather: false, combatFx: 'minimos',
    captureAnim: s.captureAnim === 'completa' ? 'corta' : s.captureAnim,
    evoAnim: s.evoAnim === 'completa' ? 'corta' : s.evoAnim,
    restAnim: s.restAnim === 'completa' ? 'corta' : s.restAnim,
    showVision: false, petsOnMap: s.petsOnMap === 'todas' ? 'una' : s.petsOnMap,
  };
}

/** ¿La batalla debe ir en modo simple (2D)? */
export function wantFlat(mode: BattleMode, safe: boolean, env: DeviceEnv, opener: boolean): boolean {
  if (mode === 'simple') return true;
  if (mode === '3d') return false;
  if (safe) return true;
  // Apertura desde el mapa en un dispositivo justo: camino mínimo.
  return opener && isLowEnd(env) && (env.memGb ?? 8) <= 3;
}
