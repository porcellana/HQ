/**
 * INTERFAZ DE MASCOTAS
 *  - Ficha de la mascota (sprite grande, tipo, nivel, estadísticas, movimientos,
 *    línea evolutiva con siluetas y mote editable) + bestiario.
 *  - Órdenes rápidas (al tocar su barra en el HUD o a ella en el mapa).
 *  - Establo: elegir la mascota inicial, dejar/recoger, curar y resumen del
 *    entrenamiento mientras no jugabas.
 *  - Elegir qué movimiento olvidar y pantalla de evolución animada.
 */
import { BIOMES, PET_SPECIES, PET_TYPE_MAP, QUESTS, getItem } from '@/data/registry';
import { zoneName } from '@/game/quests/guide';
import type { PetSpeciesDef, PetType } from '@/data/schema';
import type { Game } from '@/game/game';
import * as Pets from '@/game/pets/pets';
import { petPortrait as petSpriteCanvas } from '@/gfx/world3d/studio';
import { showDialog } from './dialogs';
import { openEvolutionSheet } from './evoSheet';
import { evolutionProgress } from '@/game/pets/evolution';
import { h } from './dom';
import { ICONS, type IconName } from './icons';
import { farmMessage, petCardView, slotViews } from '@/game/pets/cardView';
import './v015.css';
import './v025.css';

const STAT_LABEL: Record<keyof import('@/data/schema').PetStats, string> = { hp: 'PV', atk: 'Ataque', def: 'Defensa', spd: 'Velocidad', mag: 'Magia' };

function typeBadge(sp: PetSpeciesDef): HTMLElement {
  const t = PET_TYPE_MAP.get(sp.type);
  return h('span', { class: 'pet-type', text: `${t?.icon ?? ''} ${t?.name ?? sp.type}`, attrs: { style: `border-color:${t?.color ?? '#888'};color:${t?.color ?? '#fff'}` } });
}

/** Dónde vive o cómo se consigue una especie (para el bestiario y la ficha). */
export function speciesOrigin(sp: PetSpeciesDef): string {
  const parts: string[] = [];
  if (sp.catchable && sp.habitats.length) parts.push(`Vive en: ${sp.habitats.map(habitatName).join(', ')}`);
  if (sp.starter) parts.push('Mascota inicial: pídesela a Tobías en Brumaroja');
  const rewards = [...QUESTS.values()].filter((q) => q.rewards.pet?.species === sp.id).map((q) => `«${q.name}»`);
  if (rewards.length) parts.push(`Recompensa de ${rewards.join(', ')}`);
  for (const { from, evo } of Pets.evolvesFrom(sp.id)) parts.push(`Evoluciona de ${from.name} (${Pets.evolutionCondition(evo, itemName)})`);
  return parts.join(' · ') || 'Origen desconocido';
}

/** Nombre legible de un hábitat (zona, mazmorra, bioma o tipo de lugar). */
function habitatName(id: string): string {
  if (id.startsWith('bioma:')) return BIOMES.get(id.slice(6))?.name ?? id;
  if (id.startsWith('lugar:')) return ({ cueva: 'cuevas', mazmorra: 'mazmorras', ruinas: 'ruinas' } as Record<string, string>)[id.slice(6)] ?? id;
  return zoneName(id);
}

const itemName = (id: string): string => getItem(id)?.name ?? id;

function moveRow(id: string, extra?: HTMLElement | null): HTMLElement {
  const m = Pets.getMove(id);
  if (!m) return h('div', { text: id });
  const t = PET_TYPE_MAP.get(m.type);
  return h('div', { class: 'pet-move' }, [
    h('span', { class: 'ico', text: m.icon }),
    h('div', {}, [
      h('b', { text: m.name }),
      h('small', { class: 'muted', text: ` · ${t?.icon ?? ''} ${t?.name ?? m.type}${m.range > 1 ? ` · alcance ${m.range}` : ''}${m.cooldown ? ` · recarga ${m.cooldown}` : ''}` }),
      h('p', { text: m.description }),
    ]),
    extra ?? null,
  ]);
}

// ------------------------------------------------------------------- ficha
export type PetTab = 'equipo' | 'granja' | 'evoluciones' | 'bestiario';
const TABS: Array<{ id: PetTab; label: string; icon: IconName }> = [
  { id: 'equipo', label: 'Equipo', icon: 'paw' },
  { id: 'granja', label: 'Granja', icon: 'farm' },
  { id: 'evoluciones', label: 'Evolución', icon: 'dna' },
  { id: 'bestiario', label: 'Bestiario', icon: 'book' },
];
const TAB_INTRO: Record<PetTab, string> = {
  equipo: 'Las que estén en pie combaten a la vez. Las heridas no luchan hasta que las cures.',
  granja: 'Aquí descansan y entrenan solas. Cambia equipo y granja cuando quieras.',
  evoluciones: 'Progreso de tus mascotas y árbol de cada especie.',
  bestiario: 'Las criaturas que has visto y vinculado.',
};
const RARITY_NAME: Record<string, string> = { comun: 'Común', raro: 'Rara', epico: 'Épica' };

/** Icono vectorial en un <span>. */
const ico = (n: IconName): HTMLElement => h('span', { class: 'pv-ico', html: ICONS[n] });
/** Botón con icono + texto corto. */
function pvBtn(icon: IconName, text: string, onClick: () => void, o: { kind?: 'primary' | 'ghost' | 'round'; disabled?: boolean; label?: string } = {}): HTMLButtonElement {
  const b = h('button', { class: `pv-btn${o.kind ? ` ${o.kind}` : ''}`, onClick, disabled: o.disabled, attrs: { type: 'button', ...(o.label ? { 'aria-label': o.label } : {}) } }, [ico(icon), text ? h('span', { text }) : null]);
  return b;
}
const typeColor = (type: PetType): string => PET_TYPE_MAP.get(type)?.color ?? '#8a8';
/** Retrato 3D en marco (degradado por tipo, borde por rareza, brillo si shiny). */
export function frame(p: Pets.PetInstance, size: 'm' | 'l' = 'm'): HTMLElement {
  const sp = Pets.getSpecies(p.species);
  const ko = Pets.isKO(p);
  return h('div', { class: `pv-frame ${size} r-${sp.rarity}${p.shiny ? ' shiny' : ''}${ko ? ' ko' : ''}`, attrs: { style: `--tc:${typeColor(sp.type)}` } }, [
    petSpriteCanvas(Pets.lookOf(sp, p.shiny), sp.stage, 'pv-canvas'),
    ko ? h('span', { class: 'pv-zzz', text: '💤' }) : null,
  ]);
}
const typeChip = (type: PetType): HTMLElement => {
  const t = PET_TYPE_MAP.get(type);
  return h('span', { class: 'pv-chip type', text: `${t?.icon ?? ''} ${t?.name ?? type}`, attrs: { style: `--tc:${t?.color ?? '#888'}` } });
};
/** Barra con etiqueta y número. */
export function pvBar(kind: 'hp' | 'xp' | 'bond' | 'evo', label: string, pct: number, value: string, ko = false): HTMLElement {
  return h('div', { class: `pv-bar ${kind}${ko ? ' ko' : ''}` }, [
    h('span', { class: 'pv-bar-l', text: label }),
    h('div', { class: 'bar' }, [h('i', { attrs: { style: `width:${Math.round(pct)}%` } })]),
    h('span', { class: 'pv-bar-v', text: value }),
  ]);
}
const hearts = (n: number): HTMLElement => h('span', { class: 'pv-hearts', attrs: { 'aria-label': `Vínculo ${n}/3` } }, [0, 1, 2].map((i) => h('span', { class: i < n ? 'on' : '', html: ICONS.heart })));

export function petScreen(game: Game, onClose: () => void, onChanged: () => void, onPetsOnMap?: (v: 'ninguna' | 'una' | 'todas') => void, start?: { tab?: PetTab; uid?: string }): HTMLElement {
  const root = h('div', { class: 'screen pet-screen pv' });
  let tab: PetTab = start?.tab ?? 'equipo';
  let sel: string | null = start?.uid ?? null;
  let note = '';
  const render = () => {
    const pets = game.state.pets;
    const pi = pets.team.find((p) => p.uid === sel) ?? pets.team[0] ?? null;
    sel = pi?.uid ?? null;
    const changed = () => { onChanged(); render(); };
    const say = (n: string) => { note = n; };
    const go = (t: PetTab) => { tab = t; note = ''; render(); };
    const nav = h('nav', { class: 'pv-tabs', attrs: { role: 'tablist' } }, TABS.map((t) => h('button', {
      class: `pv-tab${tab === t.id ? ' on' : ''}`, attrs: { role: 'tab', 'aria-selected': String(tab === t.id), type: 'button' }, onClick: () => go(t.id),
    }, [ico(t.icon), h('span', { text: t.label })])));
    const body: HTMLElement[] = [h('p', { class: 'pv-intro', text: TAB_INTRO[tab] })];
    if (tab === 'bestiario') body.push(bestiary(game));
    else if (tab === 'evoluciones') body.push(evolutionsView(root, game, () => { onChanged(); render(); }));
    else if (tab === 'granja') body.push(farmPanel(game, changed, say));
    else {
      body.push(teamPanel(game, sel, (u) => { sel = u; render(); }, changed, say, () => go('granja'), onPetsOnMap));
      if (pi) body.push(fichaPanel(root, game, pi, changed, say, onChanged, render));
      else body.push(h('p', { class: 'pv-hint', text: pets.starterChosen
        ? 'Recoge una en el establo de Brumaroja o vincula una criatura salvaje con una Runa de vínculo.'
        : 'Visita al cuidador Tobías, junto al corral de Brumaroja: te dejará elegir tu primera mascota.' }));
    }
    if (note) body.splice(1, 0, h('div', { class: 'pv-note', text: note, attrs: { role: 'status' } }));
    root.replaceChildren(
      h('h2', { text: 'Mascotas' }),
      nav,
      h('div', { class: 'pv-body', attrs: { 'data-tab': tab } }, body),
      h('div', { class: 'menu-buttons pv-close' }, [h('button', { class: 'primary', text: 'Cerrar', onClick: onClose })]),
    );
  };
  render();
  return root;
}

/** Contenedor de la interfaz (para los diálogos). */
const uiRoot = (): HTMLElement => document.getElementById('ui') ?? document.body;

const MAP_MODES: Array<{ v: 'ninguna' | 'una' | 'todas'; label: string }> = [{ v: 'ninguna', label: 'Ninguna' }, { v: 'una', label: 'Una' }, { v: 'todas', label: 'Todas' }];

/** Equipo (hasta PET_TEAM_MAX): tarjetas grandes con retrato, PV, XP y acciones; huecos vacíos punteados. */
function teamPanel(game: Game, sel: string | null, select: (uid: string) => void, changed: () => void, say: (n: string) => void, toFarm: () => void, onPetsOnMap?: (v: 'ninguna' | 'una' | 'todas') => void): HTMLElement {
  const pets = game.state.pets;
  const views = slotViews(pets.team, Pets.PET_TEAM_MAX, pets.stable.length, Pets.STABLE_CAPACITY, game.petsOnMap);
  const cards = views.map((v, i) => {
    const style = `--i:${i}`;
    if (v.kind === 'empty' || !pets.team[i]) {
      return h('div', { class: 'pv-slot empty', attrs: { style } }, [
        h('div', { class: 'pv-empty-ico' }, [ico('plus')]),
        h('div', { class: 'pv-empty-t' }, [h('b', { text: `Hueco ${i + 1} libre` }), h('small', { text: pets.stable.length ? 'Lleva una compañera más a tus aventuras.' : 'Aún no tienes más mascotas en la granja.' })]),
        pets.stable.length ? pvBtn('farm', 'Traer de la granja', toFarm, { kind: 'primary' }) : null,
      ]);
    }
    const p = pets.team[i]!;
    const c = petCardView(p, { onMap: v.onMap, canEvolve: p.pendingEvolution });
    const sp = Pets.getSpecies(p.species);
    return h('div', { class: `pv-slot${p.uid === sel ? ' sel' : ''}${c.ko ? ' ko' : ''}`, attrs: { style: `${style};--tc:${typeColor(sp.type)}` } }, [
      h('button', { class: 'pv-slot-main', attrs: { type: 'button', 'aria-label': `Ver ${c.name}`, 'aria-pressed': String(p.uid === sel) }, onClick: () => select(p.uid) }, [
        frame(p),
        h('span', { class: 'pv-slot-info' }, [
          h('span', { class: 'pv-name-row' }, [h('b', { class: 'pv-name', text: `${c.shiny ? '✨ ' : ''}${c.name}` }), h('span', { class: 'pv-lv', text: `Nv ${c.level}` })]),
          h('span', { class: 'pv-sub' }, [typeChip(c.type), c.species ? h('small', { text: c.species }) : null]),
          pvBar('hp', 'PV', c.hpPct, `${c.hp}/${c.hpMax}`, c.ko),
          pvBar('xp', 'XP', c.xpPct, c.maxed ? 'MAX' : `${Math.round(c.xpPct)}%`),
          h('span', { class: 'pv-tags' }, [
            c.ko ? h('span', { class: 'pv-chip ko', text: '💤 Herida' }) : null,
            c.tags.includes('evoluciona') ? h('span', { class: 'pv-chip evo', text: '🧬 Puede evolucionar' }) : null,
            v.onMap ? h('span', { class: 'pv-chip map', text: '📍 En el mapa' }) : null,
            hearts(c.hearts),
          ]),
        ]),
      ]),
      h('div', { class: 'pv-slot-acts' }, [
        pvBtn('up', '', () => { game.movePetInTeam(p.uid, -1); changed(); }, { kind: 'round', disabled: !v.canUp, label: `Subir a ${c.name} en el equipo` }),
        pvBtn('down', '', () => { game.movePetInTeam(p.uid, 1); changed(); }, { kind: 'round', disabled: !v.canDown, label: `Bajar a ${c.name} en el equipo` }),
        h('span', { class: 'pv-grow' }),
        v.primary ? pvBtn('medkit', v.primary === 'revivir' ? 'Revivir' : 'Curar', () => cureWithItem(game, p, changed, say), { kind: 'primary' }) : null,
        pvBtn('farm', 'A la granja', () => { say(game.depositPet(p.uid) ?? `${c.name} se queda en la granja de Tobías.`); changed(); }, { kind: 'ghost', disabled: !v.canDeposit }),
      ]),
    ]);
  });
  return h('section', { class: 'pv-team' }, [
    h('div', { class: 'pv-head' }, [h('h3', { text: 'Equipo' }), h('span', { class: 'pv-count', text: `${pets.team.length}/${Pets.PET_TEAM_MAX}` })]),
    ...cards,
    h('div', { class: 'pv-onmap' }, [
      h('span', { class: 'pv-onmap-l', text: 'Mascotas que me siguen en el mapa' }),
      h('div', { class: 'pv-seg', attrs: { role: 'radiogroup' } }, MAP_MODES.map((m) => h('button', {
        class: game.petsOnMap === m.v ? 'on' : '', text: m.label, attrs: { type: 'button', role: 'radio', 'aria-checked': String(game.petsOnMap === m.v) },
        onClick: () => { if (onPetsOnMap) onPetsOnMap(m.v); else game.setPetsOnMap(m.v); changed(); },
      }))),
    ]),
  ]);
}

/** Ficha de la mascota seleccionada. */
function fichaPanel(root: HTMLElement, game: Game, pi: Pets.PetInstance, changed: () => void, say: (n: string) => void, onChanged: () => void, render: () => void): HTMLElement {
  const pets = game.state.pets;
  const sp = Pets.getSpecies(pi.species);
  const st = Pets.petStats(pi);
  const c = petCardView(pi, { canEvolve: pi.pendingEvolution });
  const line = Pets.evolutionLine(pi.species);
  const prog = evolutionProgress(pi, game.evoCtx(pi));
  const bestFrac = prog.length ? Math.max(...prog.map((x) => x.frac)) : 1;
  const ready = prog.some((x) => x.ready);
  const nick = h('input', { class: 'pv-nick', attrs: { type: 'text', maxlength: '14', placeholder: sp.name, 'aria-label': 'Mote', enterkeyhint: 'done' } });
  nick.value = pi.nickname ?? '';
  const saveNick = () => { const v = nick.value.trim() || undefined; if (v !== pi.nickname) { pi.nickname = v; onChanged(); render(); } };
  nick.addEventListener('change', saveNick);
  nick.addEventListener('keydown', (e) => { if (e.key === 'Enter') nick.blur(); });
  const nature = Pets.getNature(pi.nature)?.name ?? '';
  const cd = h('section', { class: 'pv-ficha', attrs: { style: `--tc:${typeColor(sp.type)}` } }, [
    h('div', { class: 'pv-fhead' }, [
      frame(pi, 'l'),
      h('div', { class: 'pv-fid' }, [
        h('b', { class: 'pv-species', text: `${pi.shiny ? '✨ ' : ''}${sp.name}` }),
        h('label', { class: 'pv-nickbox' }, [ico('pencil'), nick]),
        h('div', { class: 'pv-badges' }, [
          typeChip(sp.type),
          h('span', { class: `pv-chip rar ${sp.rarity}`, text: RARITY_NAME[sp.rarity] ?? sp.rarity }),
          nature ? h('span', { class: 'pv-chip', text: nature }) : null,
          h('span', { class: 'pv-chip', text: `Nv ${pi.level}` }),
        ]),
      ]),
    ]),
    h('div', { class: 'pv-bars' }, [
      pvBar('hp', 'PV', c.hpPct, c.ko ? 'Herida' : `${c.hp}/${c.hpMax}`, c.ko),
      pvBar('xp', 'XP', c.xpPct, c.maxed ? 'Nivel máx.' : `${pi.xp}/${Pets.petXpToNext(pi.level)}`),
      pvBar('bond', 'Vínculo', c.bondPct, c.bondName),
      prog.length ? pvBar('evo', 'Evolución', bestFrac * 100, ready ? '¡Lista!' : `${Math.round(bestFrac * 100)}%`) : null,
    ]),
    h('div', { class: 'pv-stats' }, (Object.keys(STAT_LABEL) as Array<keyof typeof STAT_LABEL>).map((k) =>
      h('div', { class: 'pv-stat' }, [h('small', { text: STAT_LABEL[k] }), h('b', { text: `${st[k]}` })]))),
    h('p', { class: 'pv-desc', text: sp.description }),
    h('p', { class: 'pv-origin', text: `📍 ${speciesOrigin(sp)}` }),
    h('div', { class: 'pv-actions' }, [
      pvBtn('medkit', c.ko ? 'Revivir con objeto' : 'Curar con objeto', () => cureWithItem(game, pi, changed, say), { kind: c.ko ? 'primary' : undefined }),
      game.petHealSkills().length ? pvBtn('star', 'Con habilidad', () => cureWithSkill(game, pi, changed, say)) : null,
      pvBtn('heart', 'Acariciar', () => { say(game.caressPet(pi.uid)); changed(); }),
      pvBtn('pencil', 'Renombrar', () => { nick.focus(); nick.select(); }),
      pvBtn('dna', ready ? 'Evolucionar' : 'Ver ramas', () => openEvolutionSheet(root, game, pi.uid, () => { onChanged(); render(); }), { kind: ready ? 'primary' : undefined, disabled: !prog.length }),
      pvBtn('farm', 'A la granja', () => { say(game.depositPet(pi.uid) ?? `${Pets.petName(pi)} se queda en la granja de Tobías.`); changed(); }, { disabled: pets.stable.length >= Pets.STABLE_CAPACITY }),
    ]),
    h('h4', { class: 'pv-h', text: `Movimientos · ${pi.moves.length}/${Pets.MAX_MOVES}` }),
    h('div', { class: 'pv-moves' }, pi.moves.map((m) => moveCard(m))),
    sp.passive ? h('div', { class: 'pv-passive' }, [h('b', { text: `⚡ ${sp.passive.name}` }), h('small', { text: sp.passive.description })]) : null,
    h('p', { class: 'pv-perk', text: Pets.BOND_TIERS.filter((_, i) => i > 0 && i <= c.bondTier).map((t) => `❤ ${t.name}: ${t.perk}`).join(' · ') || 'Sube el vínculo luchando juntos y acariciándola.' }),
    h('h4', { class: 'pv-h', text: 'Línea evolutiva' }),
    h('div', { class: 'pv-line' }, line.map((s, i) => {
      const known = pets.seen.includes(s.id) || pets.caught.includes(s.id) || s.id === pi.species;
      return h('div', { class: `pv-step${s.id === pi.species ? ' cur' : ''}` }, [
        petSpriteCanvas(s.look, s.stage, 'pv-mini', !known),
        h('small', { text: known ? s.name : '???' }),
        s.evolutions?.[0] && i < line.length - 1 ? h('small', { class: 'muted', text: `Nv ${s.evolutions[0].level} →` }) : null,
      ]);
    })),
  ]);
  return cd;
}

/** Movimiento como tarjeta con elemento y coste (recarga/alcance). */
function moveCard(id: string): HTMLElement {
  const m = Pets.getMove(id);
  if (!m) return h('div', { class: 'pv-move', text: id });
  const t = PET_TYPE_MAP.get(m.type);
  return h('div', { class: 'pv-move', attrs: { style: `--tc:${t?.color ?? '#888'}` } }, [
    h('span', { class: 'pv-move-ico', text: m.icon }),
    h('div', { class: 'pv-move-t' }, [
      h('b', { text: m.name }),
      h('span', { class: 'pv-move-m' }, [
        h('span', { class: 'pv-chip type', text: `${t?.icon ?? ''} ${t?.name ?? m.type}` }),
        m.range > 1 ? h('span', { class: 'pv-chip', text: `Alcance ${m.range}` }) : null,
        m.cooldown ? h('span', { class: 'pv-chip', text: `Recarga ${m.cooldown}` }) : null,
      ]),
      h('small', { text: m.description }),
    ]),
  ]);
}

function cureWithItem(game: Game, pi: Pets.PetInstance, changed: () => void, say: (n: string) => void): void {
  const items = game.petCureItems(pi);
  const root = uiRoot();
  const name = Pets.petName(pi);
  if (!items.length) {
    say(Pets.isKO(pi) ? 'No tienes objetos para revivirla (Pluma de fénix, Ceniza vital).' : 'No tienes pociones, vendajes ni hierbas.');
    changed();
    return;
  }
  const seen = new Set<string>();
  showDialog(root, `${Pets.isKO(pi) ? 'Revivir' : 'Curar'} a ${name}`, h('p', { class: 'muted', text: `PV ${Pets.isKO(pi) ? 0 : pi.hp}/${Pets.petStats(pi).hp}` }), [
    ...items.filter((x) => !seen.has(x.id) && !!seen.add(x.id)).map((it) => ({
      label: `${getItem(it.id)?.name ?? it.id} ×${game.state.player.inventory.filter((y) => y.id === it.id).reduce((a, y) => a + y.qty, 0)}`,
      kind: 'primary' as const,
      action: () => { say(game.useItemOnPet(it.uid, pi.uid) ?? `${name}: ${Pets.isKO(pi) ? 'herida' : `PV ${pi.hp}/${Pets.petStats(pi).hp}`}.`); changed(); },
    })),
    { label: 'Cancelar' },
  ]);
}

function cureWithSkill(game: Game, pi: Pets.PetInstance, changed: () => void, say: (n: string) => void): void {
  const name = Pets.petName(pi);
  showDialog(uiRoot(), `Curar a ${name} con una habilidad`, h('p', { class: 'muted', text: `Tienes ${game.state.player.mp}/${game.state.player.maxMp} de recurso.` }), [
    ...game.petHealSkills().map((sk) => ({
      label: `${sk.icon} ${sk.name} (${sk.cost})${sk.effects.some((e) => e.type === 'heal' && e.revive !== undefined) ? ' · revive' : ''}`,
      kind: 'primary' as const,
      action: () => { say(game.useSkillOnPet(sk.id, pi.uid) ?? `${name}: PV ${pi.hp}/${Pets.petStats(pi).hp}.`); changed(); },
    })),
    { label: 'Cancelar' },
  ]);
}

/** Granja de Tobías: rejilla de tarjetas compactas (entrenan solas). Cambiar con el equipo desde cualquier sitio. */
function farmPanel(game: Game, changed: () => void, say: (n: string) => void): HTMLElement {
  const pets = game.state.pets;
  const swap = (p: Pets.PetInstance) => {
    if (pets.team.length < Pets.PET_TEAM_MAX) {
      say(game.withdrawPet(p.uid) ?? `${Pets.petName(p)} se une a tu equipo.`);
      changed();
      return;
    }
    showDialog(uiRoot(), `Cambiar a ${Pets.petName(p)}`, 'Tu equipo está completo. ¿A quién dejas en la granja?', [
      ...pets.team.map((t) => ({ label: `${Pets.petName(t)} Nv${t.level}${Pets.isKO(t) ? ' 💤' : ''}`, action: () => { say(game.withdrawPet(p.uid, t.uid) ?? `${Pets.petName(p)} entra al equipo y ${Pets.petName(t)} se queda en la granja.`); changed(); } })),
      { label: 'Cancelar' },
    ]);
  };
  const full = pets.team.length >= Pets.PET_TEAM_MAX;
  return h('section', { class: 'pv-farm' }, [
    h('div', { class: 'pv-keeper' }, [
      h('span', { class: 'pv-keeper-ico', text: '🧑‍🌾' }),
      h('p', { text: farmMessage(pets.team.length, Pets.PET_TEAM_MAX, pets.stable.length, pets.team.some(Pets.isKO)) }),
    ]),
    h('div', { class: 'pv-head' }, [h('h3', { text: 'Granja de Tobías' }), h('span', { class: 'pv-count', text: `${pets.stable.length}/${Pets.STABLE_CAPACITY}` })]),
    pets.stable.length
      ? h('div', { class: 'pv-grid' }, pets.stable.map((p, i) => {
        const c = petCardView(p);
        const sp = Pets.getSpecies(p.species);
        return h('div', { class: `pv-fcard${c.ko ? ' ko' : ''}`, attrs: { style: `--i:${Math.min(i, 12)};--tc:${typeColor(sp.type)}` } }, [
          frame(p),
          h('b', { class: 'pv-name', text: `${c.shiny ? '✨ ' : ''}${c.name}` }),
          h('span', { class: 'pv-sub' }, [typeChip(c.type), h('span', { class: 'pv-lv', text: `Nv ${c.level}` })]),
          pvBar('hp', 'PV', c.hpPct, c.ko ? '💤' : `${c.hp}/${c.hpMax}`, c.ko),
          pvBtn('swap', full ? 'Cambiar por…' : 'Traer al equipo', () => swap(p), { kind: 'primary' }),
        ]);
      }))
      : h('div', { class: 'pv-slot empty' }, [h('div', { class: 'pv-empty-ico' }, [ico('farm')]), h('div', { class: 'pv-empty-t' }, [h('b', { text: 'La granja está vacía' }), h('small', { text: 'Vincula criaturas salvajes con una Runa de vínculo.' })])]),
  ]);
}

function bestiary(game: Game): HTMLElement {
  const pets = game.state.pets;
  const all = [...PET_SPECIES.values()];
  return h('div', { class: 'pv-best' }, [
    h('h3', { text: `Vistas ${pets.seen.length}/${all.length} · vinculadas ${pets.caught.length}` }),
    h('div', { class: 'bestiary' }, all.map((s) => {
      const seen = pets.seen.includes(s.id);
      const caught = pets.caught.includes(s.id);
      const t = PET_TYPE_MAP.get(s.type);
      return h('div', { class: `best-card${caught ? ' caught' : ''}` }, [
        petSpriteCanvas(s.look, s.stage, 'evo-canvas', !seen),
        h('b', { text: seen ? s.name : '???' }),
        h('small', { class: 'muted', text: seen ? `${t?.icon ?? ''} ${t?.name ?? ''}${caught ? ' · ✔' : ''}` : '' }),
        h('small', { class: 'muted best-origin', text: seen ? speciesOrigin(s) : (s.catchable && s.habitats.length ? `Vive en: ${s.habitats.map(habitatName).join(', ')}` : '') }),
      ]);
    })),
  ]);
}

// ------------------------------------------------------------------ órdenes
export function petOrders(root: HTMLElement, game: Game, openSheet: () => void, idx = 0): void {
  const team = game.petTeam;
  const pi = team[Math.min(idx, team.length - 1)];
  if (!pi) {
    showDialog(root, 'Sin mascota', 'No llevas ninguna mascota. Visita al cuidador junto al corral de Brumaroja.', [{ label: 'Vale' }]);
    return;
  }
  const name = Pets.petName(pi);
  const cur = game.petOrders[pi.uid] ?? null;
  const ko = Pets.isKO(pi);
  const buttons = pi.moves.map((id) => {
    const m = Pets.getMove(id);
    return { label: `${m?.icon ?? ''} ${m?.name ?? id}${cur === id ? ' ✔' : ''}`, action: () => game.setPetOrder(id, pi.uid) };
  });
  showDialog(root, `Órdenes para ${name}`, ko ? `${name} está herida y no combate: cúrala o revívela desde Mascotas.` : 'Elige qué hará en su turno de la próxima batalla:', [
    ...(ko ? [] : buttons),
    ...(ko ? [] : [{ label: `🤖 Que decida ${name}${cur === null ? ' ✔' : ''}`, kind: 'primary' as const, action: () => game.setPetOrder(null, pi.uid) }]),
    ...(team.length > 1 ? [{ label: `🐾 Otra mascota (${(idx % team.length) + 1}/${team.length})`, action: () => { setTimeout(() => petOrders(root, game, openSheet, (idx + 1) % team.length), 30); } }] : []),
    { label: '📋 Ver equipo y fichas', action: openSheet },
    { label: 'Cerrar' },
  ]);
}

// --------------------------------------------------- movimiento nuevo / evolución
/** Pregunta qué movimiento olvidar para aprender el nuevo (uno cada vez). */
export function moveChoice(root: HTMLElement, game: Game, done: () => void): void {
  const pi = game.pendingPet();
  const move = pi?.pendingMoves[0];
  if (!pi || !move) return done();
  const m = Pets.getMove(move);
  const name = Pets.petName(pi);
  showDialog(root, `${name} quiere aprender ${m?.name ?? move}`, h('div', {}, [
    moveRow(move),
    h('p', { text: `Ya conoce ${Pets.MAX_MOVES} movimientos. ¿Cuál olvida?` }),
  ]), [
    ...pi.moves.map((old) => ({
      label: `Olvidar ${Pets.getMove(old)?.icon ?? ''} ${Pets.getMove(old)?.name ?? old}`,
      action: () => {
        game.resolvePetMove(move, old, pi.uid);
        setTimeout(() => moveChoice(root, game, done), 50);
      },
    })),
    {
      label: `No aprender ${m?.name ?? move}`,
      kind: 'danger',
      action: () => {
        game.resolvePetMove(move, null, pi.uid);
        setTimeout(() => moveChoice(root, game, done), 50);
      },
    },
  ]);
}

/** Ficha de evolución de la primera mascota con una evolución pendiente (tras subir de nivel). */
export function evolutionScreen(root: HTMLElement, game: Game, done: () => void, _chosen?: string, uid?: string): void {
  const pi = (uid ? Pets.findPet(game.state.pets, uid) : game.petTeam.find((p) => p.pendingEvolution)) ?? null;
  if (!pi?.pendingEvolution) return done();
  if (!game.evoReady(pi)) {
    pi.pendingEvolution = false;
    return done();
  }
  openEvolutionSheet(root, game, pi.uid, done);
}

// ------------------------------------------------------------------- establo
export function stableScreen(game: Game, report: Pets.TrainingReport[], onClose: () => void, onChanged: () => void): HTMLElement {
  const root = h('div', { class: 'screen stable pv' });
  let note = report.length
    ? report.map((r) => `${r.name} ha subido ${r.levels} nivel${r.levels > 1 ? 'es' : ''} mientras no estabas.`).join(' ')
    : '';
  const render = () => {
    const pets = game.state.pets;
    const parts: Array<HTMLElement | null> = [h('h2', { text: 'Establo y granja de Brumaroja' })];
    if (note) parts.push(h('div', { class: 'shop-note', text: note }));
    if (!pets.starterChosen) {
      const starters = [...PET_SPECIES.values()].filter((s) => s.starter);
      parts.push(
        h('p', { class: 'class-desc', text: 'Tobías te enseña tres crías inquietas: «Elige con el corazón. Crecerá contigo, aprenderá a luchar a tu lado y, con el tiempo, cambiará.»' }),
        h('div', { class: 'class-grid' }, starters.map((sp) =>
          h('button', {
            class: 'class-card',
            onClick: () => {
              const err = game.chooseStarter(sp.id);
              note = err ?? `¡${sp.name} se une a ti! Tócala en el mapa o en su barra para darle órdenes.`;
              onChanged();
              render();
            },
          }, [
            petSpriteCanvas(sp.look, sp.stage, 'class-sprite'),
            h('strong', { text: sp.name }),
            typeBadge(sp),
            h('small', { text: sp.description }),
          ]))),
      );
    } else {
      const say = (n: string) => { note = n; };
      const changed = () => { onChanged(); render(); };
      parts.push(h('div', { class: 'panel' }, [
        h('h3', { text: `Tu equipo (${pets.team.length}/${Pets.PET_TEAM_MAX})` }),
        ...(pets.team.length ? pets.team.map((p) => petCard(p, [
          candyButton(game, p, (n) => { say(n); changed(); }),
          h('button', { text: 'A la granja', disabled: pets.stable.length >= Pets.STABLE_CAPACITY, onClick: () => { say(game.depositPet(p.uid) ?? `${Pets.petName(p)} se queda entrenando.`); changed(); } }),
        ])) : [h('p', { class: 'muted', text: 'Nadie. Elige una de la granja.' })]),
        h('button', { text: '💚 Curar a todo el equipo (gratis)', onClick: () => { say(game.careForPets() ?? 'Tobías cura a tus criaturas con hierbas y paciencia.'); changed(); } }),
      ]));
      parts.push(farmPanel(game, changed, say));
      parts.push(h('div', { class: 'panel' }, [
        h('h3', { text: 'Caramelos de experiencia' }),
        h('div', { class: 'pet-branch' }, [
          h('small', { text: `Sube un nivel a una mascota (tienes ${game.state.player.inventory.filter((x) => x.id === 'caramelo_experiencia').reduce((a, x) => a + x.qty, 0)})` }),
          h('button', { text: `Comprar ${getItem('caramelo_experiencia')?.value ?? 0} 🪙`, onClick: () => { note = game.buyStone('caramelo_experiencia') ?? 'Compras un caramelo de experiencia.'; onChanged(); render(); } }),
        ]),
      ]));
      parts.push(h('div', { class: 'panel' }, [
        h('h3', { text: 'Piedras y cuidados' }),
        ...['piedra_trueno', 'piedra_escarcha', 'piedra_solar', 'reliquia_ancestral', 'vendaje_criatura', 'hierba_sanadora', 'ceniza_vital', 'pluma_fenix'].map((id) => {
          const d = getItem(id);
          return d ? h('div', { class: 'pet-branch' }, [
            h('small', { text: `${d.name} (tienes ${game.state.player.inventory.filter((x) => x.id === id).reduce((a, x) => a + x.qty, 0)})` }),
            h('button', { text: `Comprar ${d.value} 🪙`, onClick: () => { note = game.buyStone(id) ?? `Compras ${d.name}.`; onChanged(); render(); } }),
          ]) : null;
        }),
      ]));
    }
    parts.push(h('div', { class: 'menu-buttons' }, [h('button', { class: 'primary', text: 'Salir del establo', onClick: onClose })]));
    root.replaceChildren(...parts.filter((x): x is HTMLElement => !!x));
  };
  render();
  return root;
}

function petCard(p: Pets.PetInstance, actions: HTMLElement[]): HTMLElement {
  const sp = Pets.getSpecies(p.species);
  const c = petCardView(p);
  return h('div', { class: `pv-row${c.ko ? ' ko' : ''}`, attrs: { style: `--tc:${typeColor(sp.type)}` } }, [
    frame(p),
    h('div', { class: 'pv-slot-info' }, [
      h('span', { class: 'pv-name-row' }, [h('b', { class: 'pv-name', text: `${c.shiny ? '✨ ' : ''}${c.name}` }), h('span', { class: 'pv-lv', text: `Nv ${c.level}` })]),
      h('span', { class: 'pv-sub' }, [typeChip(c.type), c.species ? h('small', { text: c.species }) : null]),
      pvBar('hp', 'PV', c.hpPct, c.ko ? 'Herida' : `${c.hp}/${c.hpMax}`, c.ko),
    ]),
    h('div', { class: 'pv-row-acts' }, actions),
  ]);
}

// ------------------------------------------------------------- caramelo y evoluciones
function candyButton(game: Game, p: Pets.PetInstance, done: (note: string) => void): HTMLElement {
  const n = game.state.player.inventory.filter((x) => x.id === 'caramelo_experiencia').reduce((a, x) => a + x.qty, 0);
  return h('button', {
    text: `🍬 Caramelo (${n})`,
    disabled: n === 0 || p.level >= Pets.PET_MAX_LEVEL,
    onClick: () => done(game.candyPet(p.uid) ?? `${Pets.petName(p)} sube al nivel ${p.level}.`),
  });
}

/** Pestaña «Evoluciones»: tus mascotas con su progreso y el árbol de cada especie conocida. */
function evolutionsView(root: HTMLElement, game: Game, rerender: () => void): HTMLElement {
  const pets = game.state.pets;
  const owned = [...pets.team, ...pets.stable];
  const known = (id: string) => pets.seen.includes(id) || pets.caught.includes(id) || owned.some((p) => p.species === id);
  const wrap = h('div', { class: 'evo-view pv-evo' });
  const mine = owned.map((p) => ({ p, prog: evolutionProgress(p, game.evoCtx(p)) })).filter((x) => x.prog.length);
  const total = [...PET_SPECIES.values()].filter((s) => Pets.evolvesFrom(s.id).length > 0).length;
  wrap.append(h('div', { class: 'panel' }, [
    h('h3', { text: 'Tus mascotas' }),
    h('small', { class: 'muted', text: `Formas evolucionadas conseguidas: ${(pets.evolved ?? []).length}/${total}` }),
    ...(mine.length ? mine.map(({ p, prog }) => {
      const sp = Pets.getSpecies(p.species);
      const best = [...prog].sort((a, b) => b.frac - a.frac)[0]!;
      const ready = prog.some((x) => x.ready);
      return h('div', { class: `evo-mine${ready || best.frac >= 0.85 ? ' near' : ''}` }, [
        petSpriteCanvas(Pets.lookOf(sp, p.shiny), sp.stage, 'evo-canvas'),
        h('div', { class: 'pet-card-info' }, [
          h('b', { text: `${p.shiny ? '✨ ' : ''}${Pets.petName(p)} → ${prog.map((x) => (known(x.to.id) ? x.to.name : '???')).join(' / ')}` }),
          h('small', { class: 'muted', text: `Nv ${p.level} · ${ready ? '¡Lista para evolucionar!' : best.text}` }),
          h('div', { class: 'bar xp thin' }, [h('i', { attrs: { style: `width:${Math.round(best.frac * 100)}%` } })]),
        ]),
        h('div', { class: 'evo-mine-btns' }, [
          h('button', { class: ready ? 'primary' : '', text: ready ? '🧬 Evolucionar' : 'Ver', onClick: () => openEvolutionSheet(root, game, p.uid, rerender) }),
          candyButton(game, p, () => rerender()),
        ]),
      ]);
    }) : [h('p', { class: 'muted', text: 'Ninguna de tus mascotas puede evolucionar más.' })]),
  ]));
  const roots = [...PET_SPECIES.values()].filter((s) => s.stage === 1 && Pets.evolvesFrom(s.id).length === 0 && (s.evolutions?.length ?? 0) > 0);
  const node = (sp: PetSpeciesDef, via: PetEvolutionLike | null, seen: Set<string>): HTMLElement => {
    const ok = known(sp.id);
    const kids = seen.has(sp.id) ? [] : (sp.evolutions ?? []);
    seen.add(sp.id);
    return h('div', { class: 'evo-node' }, [
      h('div', { class: 'evo-node-head' }, [
        petSpriteCanvas(sp.look, sp.stage, 'evo-canvas', !ok),
        h('div', {}, [
          h('b', { text: ok ? sp.name : '???' }),
          via ? h('small', { class: 'muted', text: ` ← ${Pets.evolutionCondition(via, itemName)}` }) : null,
        ]),
      ]),
      kids.length ? h('div', { class: 'evo-kids' }, kids.map((e) => node(Pets.getSpecies(e.species), e, seen))) : null,
    ]);
  };
  wrap.append(h('div', { class: 'panel' }, [
    h('h3', { text: 'Árbol de cada especie' }),
    h('p', { class: 'muted', text: 'Las especies que aún no has visto aparecen como siluetas. Las condiciones se leen «Nv, vínculo, naturaleza, objeto, hora, bioma, lugar, aliado». ✦ = forma especial.' }),
    ...roots.map((r) => node(r, null, new Set())),
  ]));
  return wrap;
}
type PetEvolutionLike = import('@/data/schema').PetEvolution;
