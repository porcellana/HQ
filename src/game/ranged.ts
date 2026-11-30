/**
 * Lanzar desde el mapa (v0.21, lógica pura): qué habilidades, ataques a distancia y objetos
 * arrojadizos se pueden usar contra un enemigo a tiro, con qué alcance, color de elemento y
 * quién queda como objetivo válido (rango euclídeo + línea de visión).
 */
import type { ClassDef, DamageType, SkillDef } from '@/data/schema';
import { itemDef, type ItemInstance } from './items/items';
import { derive } from './rules/derived';
import { unlockedSkills } from './rules/character';
import type { GameState } from './state';
import { skillMods } from './talents';
import { runesOf } from './pets/runes';
import { tierOf } from './rules/slots';

/** Alcance máximo desde el mapa (casillas). */
export const MAP_RANGE_MAX = 8;
/** Alcance de la runa de vínculo (se lanza con la mano). */
export const BIND_RANGE = 5;
/** Alcance de un objeto arrojadizo. */
export const THROW_RANGE = 5;
/** Alcance del cuerpo a cuerpo (incluye diagonales). */
export const MELEE_REACH = 1.5;

export type Element = 'fuego' | 'hielo' | 'sagrado' | 'rayo' | 'veneno' | 'arcano' | 'neutro' | 'vinculo';

export const ELEMENT_COLOR: Record<Element, string> = {
  fuego: '#ff9a4a', hielo: '#6cc8ff', sagrado: '#ffd96a', rayo: '#b78cff', veneno: '#8fe070', arcano: '#e08cff', neutro: '#b8d4ff', vinculo: '#6ff0d8',
};
export const ELEMENT_NAME: Record<Element, string> = {
  fuego: 'fuego', hielo: 'hielo', sagrado: 'sagrado', rayo: 'rayo', veneno: 'veneno', arcano: 'arcano', neutro: 'neutro', vinculo: 'vínculo',
};

export function elementOf(t: DamageType | undefined): Element {
  switch (t) {
    case 'fuego': return 'fuego';
    case 'frio': return 'hielo';
    case 'rayo': return 'rayo';
    case 'sagrado': return 'sagrado';
    case 'veneno': return 'veneno';
    case 'arcano': case 'necrotico': return 'arcano';
    default: return 'neutro';
  }
}

export interface MapAction {
  kind: 'skill' | 'attack' | 'item';
  /** Habilidad: id; ataque: 'arma'; objeto: uid. */
  id: string;
  name: string;
  icon: string;
  /** Alcance en casillas (euclídeo). */
  reach: number;
  element: Element;
  /** Afecta a varios enemigos. */
  area: boolean;
  /** Nivel de ranura que gasta (0 = básico, de usos o sin coste). */
  cost: number;
  /** Tipo de coste de la habilidad (básica ∞, ranura ◆, usos ×). */
  tier?: 'basic' | 'slot' | 'uses';
  /** Recurso que gasta (sólo habilidades). */
  qty?: number;
  /** Runa de vínculo: sólo sirve contra criaturas vinculables (v0.22.1). */
  bind?: boolean;
}

export interface Opener {
  kind: 'skill' | 'attack' | 'item';
  id: string;
}

/** ¿La habilidad hiere a enemigos (y por tanto se puede lanzar contra uno)? */
export function skillOffensive(sk: SkillDef): boolean {
  return sk.effects.some((e) => e.type === 'attack' || e.type === 'spell');
}

/** Coste en niveles de ranura (0 = básico o con usos). */
export function skillCostOf(_p: GameState['player'], sk: SkillDef): number {
  const t = tierOf(sk);
  return t.kind === 'slot' ? t.level : 0;
}

/** Alcance de una habilidad ofensiva desde el mapa. */
export function skillReach(sk: SkillDef): number {
  return sk.range <= 1 ? MELEE_REACH : Math.min(MAP_RANGE_MAX, sk.range);
}

export function skillElement(p: GameState['player'], sk: SkillDef, weaponType: DamageType): Element {
  const mod = skillMods(p, sk.id).find((m) => m.damageType)?.damageType;
  const sp = sk.effects.find((e) => e.type === 'spell');
  if (sp && sp.type === 'spell') return elementOf(mod ?? sp.damageType);
  return elementOf(weaponType);
}

export function skillIsArea(p: GameState['player'], sk: SkillDef): boolean {
  const extra = skillMods(p, sk.id).reduce((a, m) => a + (m.radiusDelta ?? 0), 0);
  return sk.effects.some((e) => (e.type === 'spell' && (e.radius ?? 0) + extra > 0) || (e.type === 'attack' && !!e.allAdjacent));
}

export function throwable(it: ItemInstance): boolean {
  return !!itemDef(it).use?.damage;
}

/** Todo lo ofensivo que se puede usar desde el mapa (ataque a distancia, habilidades y arrojadizos). */
export function mapActions(state: GameState, cls: ClassDef): MapAction[] {
  const p = state.player;
  const w = derive(p).weapon;
  const out: MapAction[] = [];
  if (w.range > 1) {
    out.push({ kind: 'attack', id: 'arma', name: w.name, icon: '🏹', reach: Math.min(MAP_RANGE_MAX, w.range), element: elementOf(w.damageType), area: false, cost: 0 });
  }
  for (const sk of unlockedSkills(cls, p.level)) {
    if (!skillOffensive(sk)) continue;
    out.push({ kind: 'skill', id: sk.id, name: sk.name, icon: sk.icon, reach: skillReach(sk), element: skillElement(p, sk, w.damageType), area: skillIsArea(p, sk), cost: skillCostOf(p, sk), tier: tierOf(sk).kind });
  }
  const seen = new Set<string>();
  for (const it of p.inventory) {
    if (!throwable(it) || seen.has(it.id)) continue;
    seen.add(it.id);
    const d = itemDef(it);
    out.push({ kind: 'item', id: it.uid, name: d.name, icon: '💣', reach: THROW_RANGE, element: elementOf(d.use!.damage!.type), area: false, cost: 0, qty: p.inventory.filter((x) => x.id === it.id).reduce((a, x) => a + x.qty, 0) });
  }
  const runes = runesOf(state);
  if (runes.length) {
    // Entrada única «Vincular»: alcance de la mejor runa; la runa concreta se elige al apuntar.
    const top = runes[0]!;
    out.push({ ...bindAction(top.it.uid, top.spec.name, top.spec.reach), qty: runes.reduce((a, r) => a + r.qty, 0), name: 'Vincular', reach: Math.min(MAP_RANGE_MAX, Math.max(...runes.map((r) => r.spec.reach))) });
  }
  return out;
}

/** Acción de lanzar una runa concreta (uid del objeto). */
export function bindAction(uid: string, name: string, reach: number): MapAction {
  return { kind: 'item', id: uid, name, icon: '🐾', reach: Math.min(MAP_RANGE_MAX, reach), element: 'vinculo', area: false, cost: 0, bind: true };
}

/** Alcance con el que se dibuja el anillo cuando no hay nada elegido: arma a distancia o la habilidad que más llega. */
export function defaultPreview(acts: MapAction[]): MapAction | null {
  const atk = acts.find((a) => a.kind === 'attack');
  if (atk) return atk;
  const sk = acts.filter((a) => a.kind === 'skill' && a.reach > MELEE_REACH).sort((a, b) => b.reach - a.reach)[0];
  return sk ?? null;
}

export interface Positioned {
  x: number;
  y: number;
  hp: number;
}

/** Distancia euclídea entre casillas. */
export function reachDist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export type ReachWhy = 'alcance' | 'vista' | 'linea';

export interface ReachEntry<E> {
  e: E;
  dist: number;
  ok: boolean;
  /** Por qué no llega (sólo si !ok). */
  why?: ReachWhy;
  /** Texto corto para la UI («Fuera de alcance (7/6)», «Tras un árbol»…). */
  reason?: string;
}

export interface ReachEnv {
  los: (a: { x: number; y: number }, b: { x: number; y: number }) => boolean;
  visible: (x: number, y: number) => boolean;
  /** Nombre de lo que tapa la vista (opcional): «un árbol». */
  blocker?: (a: { x: number; y: number }, b: { x: number; y: number }) => string | null;
}

/** Evalúa cada enemigo vivo: a tiro o, si no, el motivo exacto. Ordenado por cercanía. */
export function reachReport<E extends Positioned>(origin: { x: number; y: number }, enemies: readonly E[], reach: number, env: ReachEnv): ReachEntry<E>[] {
  return enemies
    .filter((e) => e.hp > 0)
    .map((e): ReachEntry<E> => {
      const d = reachDist(origin.x, origin.y, e.x, e.y);
      if (d > reach + 0.01) return { e, dist: d, ok: false, why: 'alcance', reason: `Fuera de alcance (${Math.ceil(d - 0.01)}/${Math.round(reach)})` };
      if (!env.visible(e.x, e.y)) return { e, dist: d, ok: false, why: 'vista', reason: 'Fuera de tu vista' };
      if (d > MELEE_REACH && !env.los(origin, e)) {
        const b = env.blocker?.(origin, e);
        return { e, dist: d, ok: false, why: 'linea', reason: b ? `Tras ${b}` : 'Sin línea de visión' };
      }
      return { e, dist: d, ok: true };
    })
    .sort((a, b) => a.dist - b.dist);
}

/** Enemigos a tiro: dentro del radio, vistos y con línea de visión (los pegados no la necesitan). */
export function reachTargets<E extends Positioned>(origin: { x: number; y: number }, enemies: readonly E[], reach: number, env: ReachEnv): E[] {
  return reachReport(origin, enemies, reach, env).filter((r) => r.ok).map((r) => r.e);
}

/** Motivo por el que una acción no se puede usar ahora (null = se puede). */
export function actionBlocked(_a: MapAction, resourceOk: boolean, report: readonly ReachEntry<unknown>[], costName = ''): string | null {
  if (!resourceOk) return costName || 'Falta recurso';
  if (report.some((r) => r.ok)) return null;
  if (!report.length) return 'Nadie a tiro';
  const near = report[0]!;
  return near.reason ?? 'Nadie a tiro';
}
