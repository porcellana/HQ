/**
 * PROPIEDADES LEGIBLES (lógica pura, sin DOM): convierte habilidades, objetos,
 * órdenes de mascota y estados en una «tarjeta» con su efecto numérico
 * calculado con las estadísticas reales del personaje. La usan la batalla
 * (mantener pulsado), la Mochila, la Ficha y la Tienda.
 *
 * Tonos de los chips: good = beneficio, bad = daño/riesgo, cost = coste/espera, info = neutro.
 */
import type { ItemDef, PetMoveDef, SkillDef, SkillEffect, StatusApply, StatusId } from '@/data/schema';
import { STATUS_INFO } from '../combat/status';
import { derive } from '../rules/derived';
import { abilityModifier, parseDice } from '../rules/dice';
import { proficiencyBonus, formatMod } from '../rules/character';
import { describeBonuses, itemBonuses, itemDef, rarityOf, type ItemInstance } from '../items/items';
import type { PlayerState } from '../state';
import { ordinal, tierOf, usesMax, type ResState } from '../rules/slots';
import { skillMods, talentEffects } from '../talents';
import { DAMAGE_LABEL } from './info';
import type { TargetKind } from './battle';

export type Tone = 'good' | 'bad' | 'cost' | 'info';
export interface Chip { tone: Tone; text: string }

/** Tarjeta de propiedades lista para pintar. */
export interface Card {
  /** Emoji (habilidades, órdenes, estados); los objetos usan `iconDef`. */
  icon: string;
  iconDef?: ItemDef['icon'];
  name: string;
  /** «Habilidad · Magia», «Objeto · Raro»... */
  kind: string;
  /** Color del nombre (rareza). */
  color?: string;
  description: string;
  /** «Un enemigo», «Todos los enemigos», «Un aliado», «Tú». */
  target?: string;
  /** Coste, recarga, usos... */
  chips: Chip[];
  /** Efectos numéricos, uno por línea. */
  lines: Chip[];
  /** Por qué no se puede usar ahora (si aplica). */
  blocked?: string;
}

// ------------------------------------------------------------------ dados
export interface Range { min: number; max: number; avg: number }

/** Mínimo, máximo y media de una expresión de dados más un modificador fijo. */
export function diceRange(expr: string, extra = 0): Range {
  const d = parseDice(expr);
  const min = d.count + d.modifier + extra;
  const max = d.count * d.sides + d.modifier + extra;
  return { min, max, avg: Math.round(((min + max) / 2) * 10) / 10 };
}

/** Suma varios rangos. */
export function sumRanges(...rs: Range[]): Range {
  const min = rs.reduce((a, r) => a + r.min, 0);
  const max = rs.reduce((a, r) => a + r.max, 0);
  return { min, max, avg: Math.round(rs.reduce((a, r) => a + r.avg, 0) * 10) / 10 };
}

const fmtNum = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/** «1d8+3» (los dados y el modificador ya sumados). */
export function diceText(expr: string, extra = 0): string {
  const d = parseDice(expr);
  const m = d.modifier + extra;
  const base = d.count > 0 ? `${d.count}d${d.sides}` : '';
  if (!base) return String(m);
  return m === 0 ? base : `${base}${m > 0 ? '+' : '-'}${Math.abs(m)}`;
}

/** «4–11 · media 7,5». */
export function rangeText(r: Range): string {
  return r.min === r.max ? `${r.min}` : `${r.min}–${r.max} · media ${fmtNum(r.avg)}`;
}

// ---------------------------------------------------------------- categorías
export type SkillCat = 'ataque' | 'magia' | 'apoyo' | 'ultimate';
export const SKILL_CATS: Array<{ id: SkillCat; label: string }> = [
  { id: 'ataque', label: 'Ataque' }, { id: 'magia', label: 'Magia' }, { id: 'apoyo', label: 'Apoyo' }, { id: 'ultimate', label: 'Ultimate' },
];

/** Ultimate: coste alto o recarga larga. */
export function skillCategory(s: SkillDef): SkillCat {
  if (s.cost >= 10 || s.cooldown >= 5) return 'ultimate';
  if (s.effects.some((e) => e.type === 'spell')) return 'magia';
  if (s.effects.some((e) => e.type === 'attack')) return 'ataque';
  return 'apoyo';
}

export type ItemCat = 'curar' | 'ofensivo' | 'otros';
export const ITEM_CATS: Array<{ id: ItemCat; label: string }> = [
  { id: 'curar', label: 'Curar' }, { id: 'ofensivo', label: 'Ofensivos' }, { id: 'otros', label: 'Otros' },
];

export function itemCategory(def: ItemDef): ItemCat {
  const u = def.use;
  if (u?.damage) return 'ofensivo';
  if (u?.heal || u?.restore || u?.cleanse) return 'curar';
  return 'otros';
}

/** Filtra por categoría conservando el orden; `null` = todo. */
export function filterByCat<T>(list: T[], catOf: (x: T) => string, cat: string | null): T[] {
  return cat ? list.filter((x) => catOf(x) === cat) : list;
}

/** Categorías que tienen al menos un elemento (para no mostrar pestañas vacías). */
export function usedCats<T, C extends string>(list: T[], catOf: (x: T) => C, all: Array<{ id: C; label: string }>): Array<{ id: C; label: string; n: number }> {
  return all.map((c) => ({ ...c, n: list.filter((x) => catOf(x) === c.id).length })).filter((c) => c.n > 0);
}

// ------------------------------------------------------------------ objetivo
export function targetLabel(k: TargetKind): string {
  return k === 'enemy' ? 'Un enemigo' : k === 'allEnemies' ? 'Todos los enemigos' : k === 'ally' ? 'Un aliado' : 'Solo tú';
}

/** Qué hay que tocar para usar la habilidad (misma regla que la batalla). */
export function skillTargetOf(p: PlayerState, skill: SkillDef): TargetKind {
  const mods = skillMods(p, skill.id);
  const radius = (e: SkillEffect) => (e.type === 'spell' ? (e.radius ?? 0) + mods.reduce((a, m) => a + (m.radiusDelta ?? 0), 0) : 0);
  const fx = skill.effects;
  if (fx.some((e) => (e.type === 'spell' && radius(e) > 0) || (e.type === 'attack' && e.allAdjacent))) return 'allEnemies';
  if (fx.some((e) => e.type === 'heal' || e.type === 'buff' || e.type === 'cleanse')) return 'ally';
  if (fx.some((e) => e.type === 'stealth')) return 'self';
  return 'enemy';
}

// ------------------------------------------------------------------- estados
const STATUS_TEXT: Record<StatusId, string> = {
  veneno: 'Sufre daño cada turno y ataca con desventaja.',
  sangrado: 'Sufre daño cada turno.',
  quemado: 'Sufre daño de fuego cada turno.',
  aturdido: 'Pierde su próximo turno.',
  ralentizado: 'Solo actúa uno de cada dos turnos y tiene -2 a la CA.',
};

export function statusLine(s: StatusApply): Chip {
  const info = STATUS_INFO[s.id];
  const pct = s.chance !== undefined && s.chance < 1 ? `${Math.round(s.chance * 100)} % ` : '';
  return { tone: 'bad', text: `${pct}${info.icon} ${info.name} ${s.turns} ${s.turns === 1 ? 'turno' : 'turnos'}` };
}

export function describeStatus(id: StatusId, turns?: number): Card {
  const info = STATUS_INFO[id];
  const lines: Chip[] = [];
  if (info.dot) {
    const r = diceRange(info.dot);
    lines.push({ tone: 'bad', text: `Daño ${info.dot} por turno (${r.min}–${r.max}, media ${fmtNum(r.avg)})` });
  }
  if (id === 'veneno') lines.push({ tone: 'bad', text: 'Ataques con desventaja' });
  if (id === 'aturdido') lines.push({ tone: 'bad', text: 'Pierde 1 turno' });
  if (id === 'ralentizado') lines.push({ tone: 'bad', text: '-2 CA · actúa cada 2 turnos' });
  return {
    icon: info.icon, name: info.name, kind: 'Estado alterado', description: STATUS_TEXT[id],
    chips: turns !== undefined ? [{ tone: 'cost', text: `⏳ ${turns} ${turns === 1 ? 'turno' : 'turnos'}` }] : [], lines,
  };
}

// ------------------------------------------------------------------ habilidades
export interface SkillCtx { cost?: number; cooldownLeft?: number; reason?: string | null; res?: ResState }

function effectLines(p: PlayerState, skill: SkillDef, e: SkillEffect, lines: Chip[]): void {
  const d = derive(p);
  const mods = skillMods(p, skill.id);
  const extraDice = mods.map((m) => m.extraDice).filter((x): x is string => !!x);
  const modStatus = mods.map((m) => m.applyStatus).filter((x): x is StatusApply => !!x);
  switch (e.type) {
    case 'attack': {
      const w = d.weapon;
      const toHit = d.toHit + (e.toHitBonus ?? 0);
      const parts = [diceRange(w.dice, d.damageMod), ...(e.extraDice ? [diceRange(e.extraDice)] : []), ...extraDice.map((x) => diceRange(x))];
      const r = sumRanges(...parts);
      const expr = [diceText(w.dice, d.damageMod), ...(e.extraDice ? [e.extraDice] : []), ...extraDice].join(' + ');
      const hits = e.hits ?? 1;
      lines.push({ tone: 'bad', text: `Daño ${expr} ${DAMAGE_LABEL[w.damageType].toLowerCase()}${hits > 1 ? ` × ${hits} golpes` : ''}` });
      lines.push({ tone: 'info', text: `Rango ${rangeText(hits > 1 ? { min: r.min * hits, max: r.max * hits, avg: r.avg * hits } : r)}` });
      lines.push({ tone: 'info', text: `Ataque ${formatMod(toHit)} · crítico ${Math.min(w.critRange, e.critRange ?? 20)}–20` });
      if (e.allAdjacent) lines.push({ tone: 'info', text: 'Golpea a todos los enemigos' });
      if (e.combo) lines.push({ tone: 'good', text: `Combo: +${e.combo.dice} si sufre ${STATUS_INFO[e.combo.status].name}` });
      if (e.applyStatus) lines.push(statusLine(e.applyStatus));
      break;
    }
    case 'spell': {
      const mod = abilityModifier(d.stats[e.stat]);
      const hits = e.hits ?? 1;
      const power = talentEffects(p, 'spellPower').filter((t) => t.damageType === e.damageType).reduce((a, t) => a + t.amount, 0);
      const flat = (hits > 1 ? 0 : Math.max(0, mod)) + power;
      const r = sumRanges(diceRange(e.dice, flat), ...extraDice.map((x) => diceRange(x)));
      lines.push({ tone: 'bad', text: `Daño ${[diceText(e.dice, flat), ...extraDice].join(' + ')} ${DAMAGE_LABEL[e.damageType].toLowerCase()}${hits > 1 ? ` × ${hits}` : ''}` });
      lines.push({ tone: 'info', text: `Rango ${rangeText(hits > 1 ? { min: r.min * hits, max: r.max * hits, avg: r.avg * hits } : r)}` });
      if (e.save) lines.push({ tone: 'info', text: `CD ${8 + proficiencyBonus(p.level) + mod} salvación ${e.save} (mitad si la superan)` });
      if (e.radius) lines.push({ tone: 'info', text: `Área: radio ${e.radius + mods.reduce((a, m) => a + (m.radiusDelta ?? 0), 0)}` });
      if (e.combo) lines.push({ tone: 'good', text: `Combo: +${e.combo.dice} si sufre ${STATUS_INFO[e.combo.status].name}` });
      if (e.applyStatus) lines.push(statusLine(e.applyStatus));
      break;
    }
    case 'heal': {
      const flat = (e.stat ? abilityModifier(d.stats[e.stat]) : 0) + (e.perLevel ?? 0) * p.level;
      const r = sumRanges(diceRange(e.dice, flat), ...extraDice.map((x) => diceRange(x)));
      const lo = Math.max(1, r.min);
      lines.push({ tone: 'good', text: `Cura ${[diceText(e.dice, flat), ...extraDice].join(' + ')}` });
      lines.push({ tone: 'info', text: `Rango ${rangeText({ ...r, min: lo })}` });
      break;
    }
    case 'buff':
      lines.push({ tone: 'good', text: `${e.amount > 0 ? '+' : ''}${e.amount} ${e.stat === 'ca' ? 'CA' : e.stat} durante ${e.turns} turnos` });
      break;
    case 'stealth':
      lines.push({ tone: 'good', text: `Sigilo ${e.turns} turnos: próximo ataque con ventaja` });
      break;
    case 'cleanse':
      lines.push({ tone: 'good', text: 'Quita los estados alterados' });
      break;
  }
  for (const s of modStatus) if (e.type === 'attack' || e.type === 'spell') lines.push(statusLine(s));
}

/** Chip de coste: básico ∞, ranura ◆N o usos por descanso. */
function costChip(skill: SkillDef, level: number, res?: ResState): string {
  const t = tierOf(skill);
  if (t.kind === 'basic') return '∞ Básico · gratis, sin límite';
  if (t.kind === 'slot') return `◆${t.level} Ranura de ${ordinal(t.level)} nivel o superior${res ? ` · quedan ${res.slots.slice(t.level - 1).reduce((a, b) => a + b, 0)}` : ''}`;
  return `×${res ? (res.uses[skill.id] ?? 0) : usesMax(skill, level)}/${usesMax(skill, level)} por descanso ${t.rest === 'short' ? 'corto' : 'largo'}`;
}

export function describeSkill(p: PlayerState, skill: SkillDef, ctx: SkillCtx = {}): Card {
  const cat = SKILL_CATS.find((c) => c.id === skillCategory(skill))!.label;
  const lines: Chip[] = [];
  for (const e of skill.effects) effectLines(p, skill, e, lines);
  const chips: Chip[] = [{ tone: 'cost', text: costChip(skill, p.level, ctx.res) }];
  chips.push({ tone: 'cost', text: skill.cooldown > 0 ? `⏳ Recarga ${skill.cooldown}` : 'Sin recarga' });
  if (ctx.cooldownLeft && ctx.cooldownLeft > 0) chips.push({ tone: 'bad', text: `Faltan ${ctx.cooldownLeft} turnos` });
  return {
    icon: skill.icon, name: skill.name, kind: `Habilidad · ${cat}`, description: skill.description,
    target: targetLabel(skillTargetOf(p, skill)), chips, lines, ...(ctx.reason ? { blocked: ctx.reason } : {}),
  };
}

/** El ataque básico con el arma equipada. */
export function describeAttack(p: PlayerState): Card {
  const d = derive(p);
  const w = d.weapon;
  const r = diceRange(w.dice, d.damageMod);
  const lines: Chip[] = [
    { tone: 'bad', text: `Daño ${diceText(w.dice, d.damageMod)} ${DAMAGE_LABEL[w.damageType].toLowerCase()}` },
    { tone: 'info', text: `Rango ${rangeText(r)}` },
    { tone: 'info', text: `Ataque ${formatMod(d.toHit)} · crítico ${w.critRange}–20` },
  ];
  if (w.onHit) lines.push({ tone: 'bad', text: 'Efecto del arma al golpear' });
  return { icon: '⚔️', name: 'Atacar', kind: `Arma · ${w.name}`, description: 'Golpe normal con tu arma.', target: 'Un enemigo', chips: [{ tone: 'info', text: w.range > 1 ? `Alcance ${w.range}` : 'Cuerpo a cuerpo' }], lines };
}

// ------------------------------------------------------------------- objetos
export function describeItem(p: PlayerState, it: ItemInstance): Card {
  const def = itemDef(it);
  const d = derive(p);
  const r = rarityOf(it);
  const lines: Chip[] = [];
  const chips: Chip[] = [];
  const u = def.use;
  let target: string | undefined;
  if (def.weapon) {
    const w = def.weapon;
    const bon = itemBonuses(it);
    const flat = abilityModifier(d.stats[w.stat]) + (bon.daño ?? 0) + r.powerBonus;
    lines.push({ tone: 'bad', text: `Daño ${diceText(w.dice, flat)} ${DAMAGE_LABEL[w.damageType].toLowerCase()}` });
    lines.push({ tone: 'info', text: `Rango ${rangeText(diceRange(w.dice, flat))}` });
    lines.push({ tone: 'info', text: `Usa ${w.stat}${w.range > 1 ? ` · alcance ${w.range}` : ''}${w.twoHanded ? ' · dos manos' : ''}${w.critRange ? ` · crítico ${w.critRange}–20` : ''}` });
    if (w.onHit) {
      const oh = w.onHit;
      if (oh.dice) lines.push({ tone: 'bad', text: `Al golpear: +${oh.dice} ${oh.type ? DAMAGE_LABEL[oh.type].toLowerCase() : ''}`.trim() });
      if (oh.status) lines.push(statusLine(oh.status));
    }
  }
  if (def.armor) lines.push({ tone: 'good', text: `CA +${def.armor.ac + r.powerBonus}${def.armor.maxDex !== undefined ? ` · DES máx. +${def.armor.maxDex}` : ''}` });
  const bon = describeBonuses(itemBonuses(it));
  if (bon) lines.push({ tone: 'good', text: bon });
  if (u?.heal) {
    const rg = diceRange(u.heal);
    lines.push({ tone: 'good', text: `Cura ${u.heal}` }, { tone: 'info', text: `Rango ${rangeText(rg)}` });
    target = 'Un aliado';
  }
  if (u?.restore) {
    lines.push({ tone: 'good', text: `Recupera ${u.restore} de recurso (${rangeText(diceRange(u.restore))})` });
    target = target ?? 'Un aliado';
  }
  if (u?.cleanse) { lines.push({ tone: 'good', text: 'Quita los estados alterados' }); target = target ?? 'Un aliado'; }
  if (u?.buff) { lines.push({ tone: 'good', text: `+${u.buff.amount} ${u.buff.stat === 'ca' ? 'CA' : u.buff.stat} durante ${u.buff.turns} turnos` }); target = target ?? 'Un aliado'; }
  if (u?.damage) {
    lines.push({ tone: 'bad', text: `Daño ${u.damage.dice} ${DAMAGE_LABEL[u.damage.type].toLowerCase()}` }, { tone: 'info', text: `Rango ${rangeText(diceRange(u.damage.dice))}` });
    if (u.damage.status) lines.push(statusLine(u.damage.status));
    target = 'Un enemigo';
  }
  if (u?.bind) { lines.push({ tone: 'good', text: 'Intenta vincular a una criatura salvaje (más fácil con poca vida)' }); target = 'Una criatura salvaje'; }
  if (u?.candy) lines.push({ tone: 'good', text: 'Sube 1 nivel a una mascota' });
  if (u?.egg) lines.push({ tone: 'good', text: 'Eclosiona una mascota' });
  if (u?.outOfCombatOnly) lines.push({ tone: 'info', text: 'Solo fuera de combate' });
  if (u) chips.push({ tone: 'cost', text: 'Consumible' });
  if (it.qty > 1) chips.push({ tone: 'info', text: `×${it.qty}` });
  chips.push({ tone: 'info', text: `Nv ${def.level}` });
  if (def.reqLevel && def.reqLevel > p.level) chips.push({ tone: 'bad', text: `Requiere nv ${def.reqLevel}` });
  if (def.classes && !def.classes.includes(p.classId)) chips.push({ tone: 'bad', text: 'Otra clase' });
  return {
    icon: '', iconDef: def.icon, name: def.name, kind: `${KIND_LABEL[def.kind] ?? def.kind} · ${r.name}`, color: r.color,
    description: def.description ?? '', ...(target ? { target } : {}), chips, lines,
  };
}

const KIND_LABEL: Record<string, string> = {
  arma: 'Arma', armadura: 'Armadura', secundaria: 'Mano secundaria', herramienta: 'Herramienta', accesorio: 'Accesorio', consumible: 'Consumible', material: 'Material',
};

// ------------------------------------------------------------------- mascotas
export function describePetMove(m: PetMoveDef, st: { atk: number; mag: number }): Card {
  const lines: Chip[] = [];
  const stat = st[m.stat ?? 'atk'];
  const flat = Math.floor(stat / 3);
  if (m.kind === 'daño') {
    const r = diceRange(m.dice ?? '1d4', flat);
    const hits = m.hits ?? 1;
    lines.push({ tone: 'bad', text: `Daño ${diceText(m.dice ?? '1d4', flat)}${hits > 1 ? ` × ${hits} golpes` : ''} (según eficacia de tipo)` });
    lines.push({ tone: 'info', text: `Rango ${rangeText(hits > 1 ? { min: r.min * hits, max: r.max * hits, avg: r.avg * hits } : r)}` });
    lines.push({ tone: 'info', text: `Acierto ${Math.round((m.accuracy ?? 0.9) * 100)} %` });
    if (m.radius) lines.push({ tone: 'info', text: 'Golpea a todos los enemigos' });
    if (m.drain) lines.push({ tone: 'good', text: `Cura ${Math.round(m.drain * 100)} % del daño` });
  }
  if (m.kind === 'curar') {
    const flatH = Math.floor(st.mag / 3);
    lines.push({ tone: 'good', text: `Cura ${diceText(m.heal ?? '1d6', flatH)} ${m.self ? 'a la mascota' : 'al aliado elegido'}` }, { tone: 'info', text: `Rango ${rangeText(diceRange(m.heal ?? '1d6', flatH))}` });
    if (m.cleanse) lines.push({ tone: 'good', text: 'Quita los estados alterados del aliado' });
  }
  if (m.shield) lines.push({ tone: 'good', text: `+${m.shield.amount} CA ${m.shield.turns} turnos` });
  if (m.teamBuff) lines.push({ tone: 'good', text: `Equipo: +${m.teamBuff.amount} ${m.teamBuff.stat} ${m.teamBuff.turns} turnos` });
  if (m.buff) lines.push({ tone: 'good', text: `Mascota: +${m.buff.amount} ${String(m.buff.stat)} ${m.buff.turns} turnos` });
  if (m.applyStatus) lines.push(statusLine(m.applyStatus));
  return {
    icon: m.icon, name: m.name, kind: `Movimiento · ${m.kind}`, description: m.description, target: m.kind === 'daño' ? (m.radius ? 'Todos los enemigos' : 'Un enemigo') : m.kind === 'mejora' && !m.teamBuff ? 'La mascota' : m.self ? 'La mascota' : 'Un aliado',
    chips: [{ tone: 'cost', text: m.cooldown > 0 ? `⏳ Recarga ${m.cooldown}` : 'Sin recarga' }, { tone: 'info', text: m.range > 1 ? `Alcance ${m.range}` : 'Cuerpo a cuerpo' }], lines,
  };
}

// --------------------------------------------------------------------- huida
/** Probabilidad (0..1) de escapar: d20 + DES + competencia ≥ 10 + nivel del enemigo más fuerte. */
export function fleeChance(dexScore: number, level: number, foeMaxLevel: number, boss: boolean): number {
  if (boss) return 0;
  const need = 10 + foeMaxLevel - (abilityModifier(dexScore) + proficiencyBonus(level));
  // 1 siempre falla, 20 siempre acierta.
  let ok = 0;
  for (let n = 1; n <= 20; n++) if (n === 20 || (n !== 1 && n >= need)) ok++;
  return ok / 20;
}
