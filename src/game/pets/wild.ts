/**
 * Criaturas salvajes: se convierten en "enemigos" normales (con `pet`) para
 * reutilizar todo el combate. Al debilitarlas se pueden vincular con una Runa.
 */
import { PET_SPECIES } from '@/data/registry';
import type { DamageType, EnemyDef, PetType } from '@/data/schema';
import type { Rng } from '@/engine/rng';
import { getMove, getSpecies, lookOf, nearEvolutionLevel, statsAt } from './pets';

export const PET_DAMAGE_TYPE: Record<PetType, DamageType> = {
  fuego: 'fuego', agua: 'frio', planta: 'veneno', tierra: 'contundente', sombra: 'necrotico', luz: 'sagrado', hielo: 'frio', rayo: 'rayo',
};

/** Ficha de enemigo para una criatura salvaje de cierta especie y nivel. */
export function wildEnemyDef(speciesId: string, level: number, shiny = false): EnemyDef {
  const sp = getSpecies(speciesId);
  const st = statsAt(sp, level);
  const moves = sp.learnset.filter((l) => l.level <= level).map((l) => getMove(l.move)).filter((m) => m?.kind === 'daño');
  const mv = moves[moves.length - 1] ?? getMove('placaje')!;
  const rarityXp = sp.rarity === 'comun' ? 1 : sp.rarity === 'raro' ? 1.5 : 2.2;
  return {
    id: `mascota_${sp.id}`,
    name: `${shiny ? '✨ ' : ''}${sp.name} salvaje`,
    family: 'bestia',
    level,
    hp: `${st.hp}`,
    ac: 10 + Math.floor(st.def / 2),
    speed: st.spd >= 9 ? 2 : 1,
    sight: 5,
    ai: mv.range > 1 ? 'ranged' : 'melee',
    attack: {
      name: mv.name, toHit: 2 + Math.floor(level / 2), dice: mv.dice ?? '1d4', damageType: PET_DAMAGE_TYPE[mv.type], range: mv.range,
      ...(mv.applyStatus ? { applyStatus: mv.applyStatus } : {}),
    },
    xp: Math.round(12 * level * rarityXp),
    description: sp.description,
    look: { shape: 'goblin', ...(({ main, dark, accent }) => ({ main, dark, accent }))(lookOf(sp, shiny)) },
    pet: { species: sp.id, level, ...(shiny ? { shiny: true } : {}) },
  };
}

/**
 * Especies salvajes de una zona o mazmorra (id), de un bioma procedural y/o de un tipo de lugar.
 * Con `level`, las etapas 2 y 3 sólo salen en zonas de nivel 8+ y 16+.
 */
export function wildSpeciesIn(zoneOrDungeonId: string, biome?: string, place?: string, level?: number): string[] {
  return [...PET_SPECIES.values()].filter((s) => s.catchable
    && (level === undefined || level >= (s.stage - 1) * 8)
    && (s.habitats.includes(zoneOrDungeonId) || (!!biome && s.habitats.includes(`bioma:${biome}`)) || (!!place && s.habitats.includes(`lugar:${place}`)))).map((s) => s.id);
}

/** Probabilidad de que una criatura salvaje sea una variante rara. */
export const SHINY_CHANCE = 1 / 40;

/** ¿Es de día? (primera mitad del ciclo; coincide con `dayClock`). */
export function isNight(night: number): boolean {
  return night > 0.5;
}

/**
 * Elige una especie salvaje con pesos: comunes frecuentes, raras y épicas esporádicas;
 * de noche favorece sombra/hielo y de día luz/fuego/planta.
 */
export function pickWildSpecies(ids: string[], rng: Pick<Rng, 'weighted'>, night: number): string {
  const nightly = isNight(night);
  const w = (id: string): number => {
    const sp = getSpecies(id);
    const base = sp.rarity === 'comun' ? 10 : sp.rarity === 'raro' ? 3.5 : 1.2;
    const dark = sp.type === 'sombra' || sp.type === 'hielo';
    const bright = sp.type === 'luz' || sp.type === 'fuego' || sp.type === 'planta';
    return base * (nightly ? (dark ? 2.2 : bright ? 0.6 : 1) : (bright ? 1.5 : dark ? 0.5 : 1));
  };
  return rng.weighted(ids, w);
}

/** Nivel de una criatura salvaje: a veces justo antes de evolucionar (si no se pasa mucho del nivel de la zona). */
export function wildLevel(speciesId: string, zoneLevel: number, roll: number, jitter: number): number {
  const near = nearEvolutionLevel(getSpecies(speciesId));
  if (near !== null && roll < 0.3 && near <= zoneLevel + 6) return Math.max(1, near);
  return Math.max(1, zoneLevel + jitter);
}
