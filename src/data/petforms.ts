/**
 * Rasgos visuales de las mascotas (puro): deduce de la especie (etapa, elemento, rama evolutiva e id)
 * cómo se ve su modelo 3D. Cada etapa cambia de tamaño y proporciones (cría pequeña y redonda → joven
 * → forma final imponente) y cada rama de una evolución recibe rasgos distintos (alas, armadura,
 * cuernos, aura), de modo que dos formas nunca comparten silueta.
 */
import type { PetSpeciesDef, PetTraits, PetType } from './schema';

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return h >>> 0;
}
const pick = <T,>(a: readonly T[], h: number, salt: number): T => a[((h >>> salt) + salt * 7) % a.length]!;

const BACK: Record<PetType, PetTraits['back']> = { fuego: 'flames', agua: 'fins', planta: 'leaves', tierra: 'plates', sombra: 'spikes', luz: 'none', hielo: 'crystals', rayo: 'bolts' };
const TAIL: Record<PetType, PetTraits['tail']> = { fuego: 'flame', agua: 'fluke', planta: 'leaf', tierra: 'club', sombra: 'wisp', luz: 'glow', hielo: 'crystal', rayo: 'bolt' };
const AURA: Record<PetType, PetTraits['aura']> = { fuego: 'embers', agua: 'orbs', planta: 'none', tierra: 'none', sombra: 'wisps', luz: 'halo', hielo: 'orbs', rayo: 'orbs' };

/** Rasgos de una especie. `branch` = posición entre las evoluciones hermanas (0 = primera). */
export function deriveTraits(sp: PetSpeciesDef, branch = 0, siblings = 1): PetTraits {
  const h = hashStr(sp.id);
  const seed = h % 9973;
  const alt = siblings > 1 ? branch % 2 : h & 1;
  if (sp.stage === 1) {
    return { element: sp.type, size: 0.78, build: 'cria', horns: h % 4 === 0 ? 'nubs' : 'none', back: 'none', tail: h % 3 === 0 ? TAIL[sp.type] : 'none', wings: 'none', armor: false, aura: 'none', seed };
  }
  if (sp.stage === 2) {
    const wings: PetTraits['wings'] = alt === 1 || (siblings === 1 && h % 5 === 0) ? 'small' : 'none';
    return {
      element: sp.type, size: 1.0 + (alt === 0 ? 0.06 : 0), build: alt === 0 ? 'robusto' : h % 3 === 0 ? 'normal' : 'esbelto',
      horns: pick(['nubs', 'curved', 'unicorn', 'curved', 'nubs'] as const, h, 3), back: BACK[sp.type] === 'none' ? (alt ? 'none' : 'spikes') : BACK[sp.type],
      tail: TAIL[sp.type], wings, armor: alt === 0 && sp.type !== 'luz' && h % 2 === 0, aura: 'none', seed,
    };
  }
  // Etapa 3: forma final.
  const wings: PetTraits['wings'] = alt === 1 || sp.type === 'luz' || h % 3 === 0 ? 'large' : 'none';
  return {
    element: sp.type, size: 1.22 + (alt === 0 ? 0.08 : 0), build: alt === 0 ? 'robusto' : 'esbelto',
    horns: alt === 0 ? pick(['crown', 'antlers', 'curved'] as const, h, 5) : pick(['unicorn', 'antlers', 'crown'] as const, h, 4),
    back: BACK[sp.type] === 'none' ? 'spikes' : BACK[sp.type], tail: TAIL[sp.type], wings,
    armor: alt === 0 || sp.type === 'tierra', aura: AURA[sp.type], seed,
  };
}

/** Asigna `look.traits` a todas las especies que no los definan (posición de rama según su pariente). */
export function applyPetTraits(species: ReadonlyMap<string, PetSpeciesDef>): void {
  const parent = new Map<string, { branch: number; siblings: number }>();
  for (const sp of species.values()) (sp.evolutions ?? []).forEach((e, i, a) => parent.set(e.species, { branch: i, siblings: a.length }));
  for (const sp of species.values()) {
    if (sp.look.traits) continue;
    const p = parent.get(sp.id);
    sp.look = { ...sp.look, traits: deriveTraits(sp, p?.branch ?? 0, p?.siblings ?? 1) };
  }
}
