/**
 * Evolución de mascotas (v0.25, lógica PURA): requisitos con «te falta», vista previa de cada rama
 * (estadísticas antes/después, movimientos nuevos, cambio de tipo, ventajas y desventajas) y progreso.
 * La interfaz (`ui/evoSheet.ts`) y la ceremonia (`ui/evoScene.ts`) sólo pintan lo que sale de aquí.
 */
import type { PetEvolution, PetMoveDef, PetPassive, PetSpeciesDef, PetStats, PetType } from '@/data/schema';
import { BIOMES, PET_MOVES, PET_SPECIES } from '@/data/registry';
import * as P from './pets';
import type { EvoEnv, PetInstance } from './pets';

/** Objetos de evolución que vende el establo. */
export const EVO_STONES = ['piedra_trueno', 'piedra_escarcha', 'piedra_solar', 'reliquia_ancestral'] as const;

export const STAT_KEYS: ReadonlyArray<keyof PetStats> = ['hp', 'atk', 'def', 'spd', 'mag'];
export const STAT_NAME: Record<keyof PetStats, string> = { hp: 'PV', atk: 'Ataque', def: 'Defensa', spd: 'Velocidad', mag: 'Magia' };

export interface EvoCtx {
  hasItem?: (id: string) => boolean;
  itemName?: (id: string) => string;
  env?: EvoEnv;
}

export interface EvoReq {
  id: 'nivel' | 'vinculo' | 'naturaleza' | 'objeto' | 'hora' | 'bioma' | 'lugar' | 'aliado';
  /** Texto de la condición («Nv 16», «Piedra de trueno»…). */
  label: string;
  /** Cómo vas («Nv 14/16», «✓»). */
  have: string;
  ok: boolean;
  /** Avance 0..1 (para la barra). */
  frac: number;
}

const PLACE_NAME: Record<string, string> = { wild: 'campo', aldea: 'aldea', pueblo: 'pueblo', ciudad: 'ciudad', campamento: 'campamento', ruinas: 'ruinas antiguas', cueva: 'una cueva', mazmorra: 'una mazmorra' };

/** Lista de requisitos de una rama, cada uno con su estado. */
export function evoRequirements(p: PetInstance, e: PetEvolution, ctx: EvoCtx = {}): EvoReq[] {
  const out: EvoReq[] = [];
  const env = ctx.env;
  out.push({ id: 'nivel', label: `Nivel ${e.level}`, have: `Nv ${p.level}/${e.level}`, ok: p.level >= e.level, frac: Math.min(1, p.level / e.level) });
  if (e.minBond) out.push({ id: 'vinculo', label: `Vínculo ${e.minBond}`, have: `Vínculo ${Math.floor(p.bond)}/${e.minBond}`, ok: p.bond >= e.minBond, frac: Math.min(1, p.bond / e.minBond) });
  if (e.natures) {
    const ok = e.natures.includes(p.nature);
    out.push({ id: 'naturaleza', label: `Naturaleza ${e.natures.map((n) => P.getNature(n)?.name ?? n).join(' o ')}`, have: ok ? 'Naturaleza ✓' : `Naturaleza ${P.getNature(p.nature)?.name ?? p.nature} ✗`, ok, frac: ok ? 1 : 0 });
  }
  if (e.item) {
    const name = ctx.itemName?.(e.item) ?? e.item;
    const ok = !!ctx.hasItem?.(e.item);
    out.push({ id: 'objeto', label: name, have: `${name} ${ok ? '✓' : '✗'}`, ok, frac: ok ? 1 : 0 });
  }
  if (e.time) {
    const ok = !!env && env.night !== undefined && (e.time === 'noche') === P.isNightNow(env);
    out.push({ id: 'hora', label: e.time === 'noche' ? 'De noche' : 'De día', have: ok ? 'Hora ✓' : `Hora ✗ (${P.isNightNow(env) ? 'es de noche' : 'es de día'})`, ok, frac: ok ? 1 : 0 });
  }
  if (e.biome) {
    const names = e.biome.map((b) => BIOMES.get(b)?.name ?? b).join(' o ');
    const ok = !!env?.biome && e.biome.includes(env.biome);
    out.push({ id: 'bioma', label: `En ${names}`, have: ok ? 'Bioma ✓' : 'Bioma ✗', ok, frac: ok ? 1 : 0 });
  }
  if (e.place) {
    const names = e.place.map((x) => PLACE_NAME[x] ?? x).join(' o ');
    const ok = !!env?.place && (e.place as string[]).includes(env.place);
    out.push({ id: 'lugar', label: `En ${names}`, have: ok ? 'Lugar ✓' : 'Lugar ✗', ok, frac: ok ? 1 : 0 });
  }
  if (e.ally) {
    const name = e.ally.startsWith('tipo:') ? `una mascota de tipo ${e.ally.slice(5)}` : (P.getSpecies(e.ally).name);
    const ok = P.allyMet(e.ally, env);
    out.push({ id: 'aliado', label: `En el equipo: ${name}`, have: ok ? 'Aliado ✓' : 'Aliado ✗', ok, frac: ok ? 1 : 0 });
  }
  return out;
}

/** «Te falta: …» (vacío si cumple todo). */
export function evoMissing(p: PetInstance, e: PetEvolution, ctx: EvoCtx = {}): string[] {
  return evoRequirements(p, e, ctx).filter((r) => !r.ok).map((r) => r.label);
}

export function evoReady(p: PetInstance, e: PetEvolution, ctx: EvoCtx = {}): boolean {
  return evoMissing(p, e, ctx).length === 0;
}

/** Ramas listas ahora (con objeto en la mochila y entorno). */
export function readyBranches(p: PetInstance, ctx: EvoCtx = {}): PetEvolution[] {
  return (P.getSpecies(p.species).evolutions ?? []).filter((e) => evoReady(p, e, ctx));
}

export interface EvoPreview {
  branch: PetEvolution;
  from: PetSpeciesDef;
  to: PetSpeciesDef;
  before: PetStats;
  after: PetStats;
  delta: PetStats;
  newMoves: PetMoveDef[];
  /** Movimientos nuevos que ya tendría que aprender al evolucionar (nivel ≤ actual). */
  typeChange: { from: PetType; to: PetType } | null;
  passive: { before: PetPassive | null; after: PetPassive | null } | null;
  reqs: EvoReq[];
  missing: string[];
  ok: boolean;
  special: boolean;
  /** Evolución irreversible (todas lo son; se marca la que gasta objeto o es final/especial). */
  permanent: boolean;
  pros: string[];
  cons: string[];
}

/** Vista previa de una rama: estadísticas antes/después, movimientos, requisitos y qué falta. */
export function previewEvolution(p: PetInstance, branch: PetEvolution | string, ctx: EvoCtx = {}): EvoPreview | null {
  const from = P.getSpecies(p.species);
  const e = typeof branch === 'string' ? (from.evolutions ?? []).find((x) => x.species === branch) : branch;
  if (!e) return null;
  const to = P.getSpecies(e.species);
  const before = P.petStats(p);
  const after = P.petStats({ ...p, species: to.id, bond: Math.min(100, p.bond + P.EVO_BOND_GAIN) });
  const delta = { hp: after.hp - before.hp, atk: after.atk - before.atk, def: after.def - before.def, spd: after.spd - before.spd, mag: after.mag - before.mag };
  const newMoves = to.learnset.filter((l) => l.level <= p.level && !p.moves.includes(l.move)).map((l) => PET_MOVES.get(l.move)).filter((m): m is PetMoveDef => !!m);
  const reqs = evoRequirements(p, e, ctx);
  const missing = reqs.filter((r) => !r.ok).map((r) => r.label);
  const pros: string[] = [];
  const cons: string[] = [];
  if (to.type !== from.type) pros.push(`Cambia a tipo ${to.type}`);
  if (to.passive && to.passive.id !== from.passive?.id) pros.push(`Pasiva: ${to.passive.name}`);
  const best = [...STAT_KEYS].sort((a, b) => delta[b] / Math.max(1, before[b]) - delta[a] / Math.max(1, before[a]));
  const top = best[0]!, low = best[best.length - 1]!;
  pros.push(`Destaca en ${STAT_NAME[top]} (+${delta[top]})`);
  if (delta[low] / Math.max(1, before[low]) < delta[top] / Math.max(1, before[top]) * 0.5) cons.push(`Mejora poco en ${STAT_NAME[low]} (${delta[low] >= 0 ? '+' : ''}${delta[low]})`);
  if (e.item) cons.push('Consume el objeto');
  if (e.special) pros.push('Forma final especial con aura y movimiento firma');
  const permanent = !!e.item || !!e.special || to.stage >= 3;
  if (permanent) cons.push('Permanente: no se puede deshacer');
  return { branch: e, from, to, before, after, delta, newMoves, typeChange: to.type !== from.type ? { from: from.type, to: to.type } : null,
    passive: to.passive?.id !== from.passive?.id || to.passive?.name !== from.passive?.name ? { before: from.passive ?? null, after: to.passive ?? null } : null,
    reqs, missing, ok: missing.length === 0, special: !!e.special, permanent, pros, cons };
}

export interface EvoProgress {
  branch: PetEvolution;
  to: PetSpeciesDef;
  reqs: EvoReq[];
  /** «Nv 18/20 · Vínculo 3/4 · Piedra ✓». */
  text: string;
  /** 0..1 */
  frac: number;
  ready: boolean;
}

/** Progreso hacia cada rama de la especie actual (vacío si no evoluciona). */
export function evolutionProgress(p: PetInstance, ctx: EvoCtx = {}): EvoProgress[] {
  return (P.getSpecies(p.species).evolutions ?? []).map((branch) => {
    const reqs = evoRequirements(p, branch, ctx);
    return {
      branch, to: P.getSpecies(branch.species), reqs, text: reqs.map((r) => r.have).join(' · '),
      frac: reqs.reduce((a, r) => a + r.frac, 0) / Math.max(1, reqs.length), ready: reqs.every((r) => r.ok),
    };
  });
}

/** ¿Es una forma final especial (llegada por ritual)? */
export function isSpecialForm(speciesId: string): boolean {
  for (const s of PET_SPECIES.values()) if (s.evolutions?.some((e) => e.species === speciesId && e.special)) return true;
  return false;
}
