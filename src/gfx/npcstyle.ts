/** Aspecto de PNJ por oficio y variación determinista por semilla (puro, sin DOM ni gráficos). */
import type { HumanLook } from './world3d/models';

export type Trade = 'herrero' | 'posadera' | 'guardia' | 'mago' | 'mercader' | 'nino' | 'anciano' | 'sacerdotisa' | 'pescador';

const RULES: Array<[RegExp, Trade]> = [
  [/herrer|forj|armer|yunque/i, 'herrero'],
  [/posader|tabern|cantinero|hostal/i, 'posadera'],
  [/guardi|soldad|centinela|vigilante|capit/i, 'guardia'],
  [/mago|maga|arcan|alquimist|hechicer/i, 'mago'],
  [/mercader|comerciant|tendero|vendedor|traficante|buhoner/i, 'mercader'],
  [/ni[ñn]o|ni[ñn]a|chaval|chiquill/i, 'nino'],
  [/anciano|anciana|abuel|viej|sabio|sabia|cronista/i, 'anciano'],
  [/sacerdot|cl[eé]rig|monja|oracul|hermana|acólit|acolit/i, 'sacerdotisa'],
  [/pescador|pescadera|marinero|barquero/i, 'pescador'],
];

/** Oficio deducido del título o el nombre ('' si no hay uno reconocido). */
export function tradeOf(title?: string, name?: string): Trade | undefined {
  const t = `${title ?? ''} ${name ?? ''}`;
  for (const [re, tr] of RULES) if (re.test(t)) return tr;
  return undefined;
}

/** Hash estable de texto a 0..1. */
export function hash01(s: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const HAIRS = ['#3a2418', '#1a1418', '#a8642c', '#d8c070', '#6a3a22', '#8a3a22'];
const SKINS = ['#f0c8a0', '#d9a67a', '#b07850', '#8a5a3a'];

/** Desplaza el tono/luminosidad de un color hex (determinista). */
export function tint(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * (1 + k)))));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export interface NpcLikeLook { overlay?: string | undefined; cloth: string; clothDark: string; pants: string; hat?: string | undefined; skin?: string | undefined; hair?: string | undefined }

/** Aspecto final del PNJ: oficio + variación por semilla (altura, pelo, piel y tono de ropa). */
export function npcHumanLook(look: NpcLikeLook, title: string | undefined, seed: string): HumanLook {
  const tr = tradeOf(title, seed);
  const r1 = hash01(seed, 1), r2 = hash01(seed, 2), r3 = hash01(seed, 3);
  const hair = tr === 'anciano' ? '#d8d4cc' : look.hair ?? HAIRS[Math.floor(r1 * HAIRS.length)]!;
  const skin = look.skin ?? SKINS[Math.floor(r2 * SKINS.length)]!;
  const k = (r3 - 0.5) * 0.18;
  const baseScale = tr === 'anciano' ? 0.94 : 0.95 + hash01(seed, 4) * 0.1;
  const overlay = look.overlay ?? (tr === 'mago' ? 'mago' : tr === 'sacerdotisa' ? 'clerigo' : undefined);
  return {
    skin, hair, cloth: tint(look.cloth, k), clothDark: tint(look.clothDark, k), pants: look.pants,
    ...(look.hat ? { hat: look.hat } : {}), ...(overlay ? { overlay } : {}), ...(tr ? { trade: tr } : {}), scale: baseScale,
  };
}
