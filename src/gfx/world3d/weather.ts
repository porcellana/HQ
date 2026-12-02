/**
 * Clima visible (v0.32, puro y testeable): qué tiempo hace según el bioma, la zona y el día; cómo
 * altera la luz y la niebla; y el estado de las gotas/copos/relámpagos que dibuja `weatherDraw.ts`.
 * El clima es determinista (zona + día) para que no cambie al abrir la batalla: ahí se hereda.
 */
import { hashString, Rng } from '@/engine/rng';
import { DAY_LENGTH_TURNS } from '../viewconst';
import { mix, type RGB } from './mesh';
import type { ZoneStyle } from './style';

export type Weather = 'despejado' | 'lluvia' | 'tormenta' | 'nieve' | 'niebla' | 'arena';
export const WEATHERS: readonly Weather[] = ['despejado', 'lluvia', 'tormenta', 'nieve', 'niebla', 'arena'];

export interface WeatherLook {
  /** Oscurecimiento de la luz directa 0..1. */
  dark: number;
  /** Multiplicador de la densidad de niebla. */
  fogMul: number;
  /** Mezcla del color de niebla/cielo con el gris del clima. */
  grey: number;
  /** Viento extra (multiplicador). */
  wind: number;
  /** Gotas de lluvia, copos y granos por pantalla a calidad plena. */
  rain: number;
  snow: number;
  sand: number;
  /** Relámpagos por minuto. */
  lightning: number;
  /** Charcos y brillo mojado 0..1. */
  wet: number;
}

const BASE: WeatherLook = { dark: 0, fogMul: 1, grey: 0, wind: 1, rain: 0, snow: 0, sand: 0, lightning: 0, wet: 0 };
const LOOKS: Record<Weather, WeatherLook> = {
  despejado: BASE,
  lluvia: { ...BASE, dark: 0.32, fogMul: 1.5, grey: 0.5, wind: 1.3, rain: 150, wet: 0.7 },
  tormenta: { ...BASE, dark: 0.55, fogMul: 1.9, grey: 0.7, wind: 2.1, rain: 260, lightning: 7, wet: 1 },
  nieve: { ...BASE, dark: 0.12, fogMul: 1.6, grey: 0.4, wind: 0.9, snow: 130 },
  niebla: { ...BASE, dark: 0.1, fogMul: 3.2, grey: 0.55, wind: 0.5 },
  arena: { ...BASE, dark: 0.18, fogMul: 2.3, grey: 0.35, wind: 2.2, sand: 90 },
};
export const weatherLook = (w: Weather): WeatherLook => LOOKS[w];

export const WEATHER_LABEL: Record<Weather, string> = {
  despejado: 'Despejado', lluvia: 'Lluvia', tormenta: 'Tormenta', nieve: 'Nevada', niebla: 'Niebla', arena: 'Tormenta de arena',
};

/** Número de día del juego (el clima cambia cada día, y a media jornada puede aclarar). */
export const dayNumber = (turn: number): number => Math.floor(turn / (DAY_LENGTH_TURNS / 2));

/** Clima de una zona exterior en un momento dado. Interiores y cuevas: siempre despejado. */
export function pickWeather(st: Pick<ZoneStyle, 'enclosed' | 'snowy' | 'particles' | 'lush'>, zoneId: string, turn: number): Weather {
  if (st.enclosed) return 'despejado';
  const r = new Rng(hashString(`${zoneId}|${dayNumber(turn)}`) ^ 0x5eed).next();
  const desert = st.particles === 'polvo';
  const swamp = st.particles === 'esporas';
  if (st.snowy) return r < 0.34 ? 'nieve' : r < 0.44 ? 'niebla' : 'despejado';
  if (desert) return r < 0.14 ? 'arena' : 'despejado';
  if (swamp) return r < 0.3 ? 'niebla' : r < 0.52 ? 'lluvia' : r < 0.58 ? 'tormenta' : 'despejado';
  return r < 0.13 ? 'lluvia' : r < 0.18 ? 'tormenta' : r < 0.26 ? 'niebla' : 'despejado';
}

const GREY: RGB = [0.52, 0.56, 0.62];
const GREY_STORM: RGB = [0.3, 0.33, 0.4];
/** Aplica el clima a un tinte de niebla/cielo. */
export function weatherTint(col: RGB, w: Weather, amount = 1): RGB {
  const l = LOOKS[w];
  return mix(col, w === 'tormenta' ? GREY_STORM : w === 'arena' ? [0.78, 0.64, 0.42] : w === 'nieve' ? [0.82, 0.86, 0.92] : GREY, l.grey * amount);
}

// ---------------------------------------------------------------- estado de partículas 2D
export interface Drop { x: number; y: number; v: number; len: number; a: number }

/** Gotas/copos en coordenadas normalizadas 0..1 (independiente de la resolución). */
export class WeatherFx {
  kind: Weather = 'despejado';
  /** Intensidad que se acerca suavemente a la del clima (transición). */
  level = 0;
  drops: Drop[] = [];
  flash = 0;
  private nextBolt = 4;
  private rng = new Rng(12345);

  set(kind: Weather): void {
    if (kind !== this.kind) {
      this.kind = kind;
      this.drops.length = 0;
      this.level = 0;
    }
  }

  /** Cantidad objetivo de partículas para el clima y la densidad de la calidad (0..1). */
  target(density: number): number {
    const l = LOOKS[this.kind];
    return Math.round((l.rain + l.snow + l.sand) * Math.max(0, density) * this.level);
  }

  update(dt: number, density: number): void {
    // v0.38.1: dt negativo/NaN (reloj que retrocede al reanudar) dejaba `level` < 0 → longitud de array inválida («Invalid array length») y el mapa/batalla se rompían.
    dt = Number.isFinite(dt) ? Math.max(0, Math.min(0.25, dt)) : 0;
    this.level = Math.max(0, Math.min(1, this.level + (1 - this.level) * Math.min(1, dt * 0.8)));
    const n = Math.max(0, Math.min(4000, Math.round(this.target(Number.isFinite(density) ? density : 0)) || 0));
    const r = this.rng;
    const snow = this.kind === 'nieve', sand = this.kind === 'arena';
    while (this.drops.length < n) {
      this.drops.push({ x: r.next() * 1.2 - 0.1, y: -0.05 - r.next() * 0.2, v: snow ? 0.12 + r.next() * 0.1 : sand ? 0.02 : 1.1 + r.next() * 0.5, len: snow ? 0.004 : sand ? 0.012 : 0.03 + r.next() * 0.03, a: 0.25 + r.next() * 0.45 });
    }
    if (this.drops.length > n) this.drops.length = n;
    const wind = LOOKS[this.kind].wind;
    for (const d of this.drops) {
      d.y += d.v * dt;
      d.x += (sand ? 0.55 : snow ? 0.04 * Math.sin(d.y * 9 + d.x * 5) : 0.12) * wind * dt * (sand ? 1 : snow ? 1 : 1.4);
      if (d.y > 1.05 || d.x > 1.15) { d.y = -0.05; d.x = r.next() * 1.1 - 0.15; }
    }
    // Relámpagos.
    this.flash = Math.max(0, this.flash - dt * 2.4);
    const rate = LOOKS[this.kind].lightning;
    if (rate > 0) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.flash = 0.7 + r.next() * 0.3;
        this.nextBolt = (60 / rate) * (0.4 + r.next() * 1.2);
      }
    }
  }
}

/** Estado compartido entre el mapa y la batalla (la batalla hereda el clima del mapa). */
let active: Weather = 'despejado';
export const setActiveWeather = (w: Weather): void => { active = w; };
export const getActiveWeather = (): Weather => active;
