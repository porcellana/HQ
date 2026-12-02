/** v0.37.5 · Datos de encuentros: afijos de élite, minijefes con nombre propio y etiquetas (puros, sin motor). */
import type { DamageType, StatusApply } from '../schema';

export type AffixId = 'furioso' | 'blindado' | 'espectral' | 'venenoso';

export interface AffixDef {
  id: AffixId;
  name: string;
  icon: string;
  /** Multiplicador de vida. */
  hp: number;
  /** Bonos al ataque y al daño (daño = bonus + nivel/2 si `dmgPerLevel`). */
  toHit?: number;
  dmg?: number;
  ac?: number;
  resist?: DamageType[];
  status?: StatusApply;
  description: string;
}

export const AFFIXES: Record<AffixId, AffixDef> = {
  furioso: { id: 'furioso', name: 'Furioso', icon: '🔥', hp: 1.15, toHit: 2, dmg: 3, description: 'Golpea mucho más fuerte.' },
  blindado: { id: 'blindado', name: 'Blindado', icon: '🛡', hp: 1.45, ac: 3, description: 'Mucha armadura y vida.' },
  espectral: { id: 'espectral', name: 'Espectral', icon: '👻', hp: 0.95, resist: ['cortante', 'perforante', 'contundente'], description: 'Resiste las armas físicas: usa magia o fuego.' },
  venenoso: { id: 'venenoso', name: 'Venenoso', icon: '☠', hp: 1.1, status: { id: 'veneno', chance: 0.6, turns: 3 }, description: 'Cada golpe puede envenenar.' },
};
export const AFFIX_IDS = Object.keys(AFFIXES) as AffixId[];

/** Multiplicadores por categoría (vida, XP, botín mejorado). */
export const TIERS = {
  elite: { hp: 1.4, xp: 1.75, ac: 1, toHit: 1, label: 'Élite', icon: '⚠', loot: 'elite' },
  minijefe: { hp: 2.6, xp: 3.2, ac: 2, toHit: 2, label: 'Minijefe', icon: '☠', loot: 'minijefe' },
} as const;
export type Tier = keyof typeof TIERS;

/** Nombres propios de minijefes errantes por familia (cada uno recibe un afijo fijo). */
export const MINIBOSS_NAMES: Record<string, string[]> = {
  bestia: ['Colmillo Gris', 'Garra Rota', 'Madre Sombría', 'Ojo de Ceniza', 'El Rey de la Manada'],
  goblinoide: ['Gruk el Tuerto', 'Snaga Dientes-de-Hierro', 'Pinchoso', 'Mazo Sangriento'],
  'no-muerto': ['Sir Hueso Hueco', 'La Dama Marchita', 'El Cantor de Tumbas', 'Maldito Aldric'],
  'araña': ['Tejedora de Llantos', 'Patas de Hiel', 'Madre Velo'],
  orco: ['Drogg Machaca-Huesos', 'Urzak el Quebrantador', 'Bagu Tres-Cicatrices'],
  humano: ['Ravel el Cuchillo', 'Capitana Escarlata', 'Mano Negra', 'El Barón Caído'],
};

export const KIND_INFO = {
  manada: { label: 'Grupo', icon: '' },
  patrulla: { label: 'Patrulla', icon: '🚩' },
  campamento: { label: 'Campamento', icon: '⛺' },
  guarida: { label: 'Guarida', icon: '🐾' },
  emboscada: { label: 'Emboscada', icon: '❗' },
  horda: { label: 'Horda', icon: '👥' },
  elite: { label: 'Élite', icon: '⚠' },
  minijefe: { label: 'Minijefe errante', icon: '☠' },
  ronda: { label: 'Ronda nocturna', icon: '🌙' },
} as const;
export type EncounterKind = keyof typeof KIND_INFO;
