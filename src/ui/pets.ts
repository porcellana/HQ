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
import type { PetSpeciesDef } from '@/data/schema';
import type { Game } from '@/game/game';
import * as Pets from '@/game/pets/pets';
import { petPortrait as petSpriteCanvas } from '@/gfx/world3d/studio';
import { showDialog } from './dialogs';
import { h } from './dom';
import './v015.css';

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
export function petScreen(game: Game, onClose: () => void, onChanged: () => void): HTMLElement {
  const root = h('div', { class: 'screen pet-screen' });
  let tab: 'mascota' | 'bestiario' | 'evoluciones' = 'mascota';
  const render = () => {
    const pets = game.state.pets;
    const pi = pets.active;
    const tabs = h('div', { class: 'tabs' }, [
      h('button', { class: tab === 'mascota' ? 'primary' : '', text: '🐾 Mascota', onClick: () => { tab = 'mascota'; render(); } }),
      h('button', { class: tab === 'bestiario' ? 'primary' : '', text: '📖 Bestiario', onClick: () => { tab = 'bestiario'; render(); } }),
      h('button', { class: tab === 'evoluciones' ? 'primary' : '', text: '🧬 Evoluciones', onClick: () => { tab = 'evoluciones'; render(); } }),
    ]);
    const body: HTMLElement[] = [];
    if (tab === 'bestiario') body.push(bestiary(game));
    else if (tab === 'evoluciones') body.push(evolutionsView(game, () => { onChanged(); render(); }));
    else if (!pi) {
      body.push(h('div', { class: 'panel' }, [
        h('p', { text: 'No llevas ninguna mascota.' }),
        h('p', { class: 'muted', text: pets.starterChosen
          ? 'Recoge una en el establo de Brumaroja o vincula una criatura salvaje con una Runa de vínculo (🔮).'
          : 'Visita al cuidador Tobías, junto al corral de Brumaroja: te dejará elegir tu primera mascota.' }),
      ]));
    } else {
      const sp = Pets.getSpecies(pi.species);
      const st = Pets.petStats(pi);
      const name = h('input', { class: 'pet-nick', attrs: { type: 'text', maxlength: '14', placeholder: sp.name, 'aria-label': 'Mote' } });
      name.value = pi.nickname ?? '';
      name.addEventListener('change', () => {
        pi.nickname = name.value.trim() || undefined;
        onChanged();
      });
      const need = Pets.petXpToNext(pi.level);
      const line = Pets.evolutionLine(pi.species);
      body.push(
        h('div', { class: 'panel pet-head' }, [
          h('div', { class: 'pet-big' }, [petSpriteCanvas(Pets.lookOf(sp, pi.shiny), sp.stage, 'pet-canvas')]),
          h('div', { class: 'pet-headinfo' }, [
            h('b', { class: 'pet-species', text: `${pi.shiny ? '✨ ' : ''}${sp.name}` }),
            typeBadge(sp),
            h('small', { class: 'muted', text: `Nivel ${pi.level} · ${Pets.getNature(pi.nature)?.name ?? ''} · Vínculo ${Math.round(pi.bond)} (${Pets.BOND_TIERS[Pets.bondTier(pi.bond)]!.name})` }),
            h('div', { class: 'bar xp thin' }, [h('i', { attrs: { style: `width:${pi.level >= Pets.PET_MAX_LEVEL ? 100 : (100 * pi.xp) / need}%` } })]),
            h('small', { class: 'muted', text: `PV ${pi.down ? 0 : pi.hp}/${st.hp}${pi.down ? ' (debilitada)' : ''}` }),
            h('label', { class: 'muted' }, ['Mote: ', name]),
          ]),
        ]),
        h('p', { class: 'class-desc', text: sp.description }),
        h('p', { class: 'muted pet-origin', text: `📍 ${speciesOrigin(sp)}` }),
        h('div', { class: 'derived' }, (Object.keys(STAT_LABEL) as Array<keyof typeof STAT_LABEL>).map((k) =>
          h('div', { class: 'derived-item' }, [h('small', { text: STAT_LABEL[k] }), h('b', { text: `${st[k]}` })]))),
        passivePanel(sp, pi, game, onChanged, render),
        h('div', { class: 'panel' }, [h('h3', { text: `Movimientos (${pi.moves.length}/${Pets.MAX_MOVES})` }), ...pi.moves.map((m) => moveRow(m))]),
        h('div', { class: 'panel' }, [
          h('h3', { text: 'Línea evolutiva' }),
          h('div', { class: 'evo-line' }, line.map((s, i) => {
            const known = pets.seen.includes(s.id) || pets.caught.includes(s.id) || s.id === pi.species;
            return h('div', { class: `evo-step${s.id === pi.species ? ' current' : ''}` }, [
              petSpriteCanvas(s.look, s.stage, 'evo-canvas', !known),
              h('small', { text: known ? s.name : '???' }),
              s.evolutions?.[0] && i < line.length - 1 ? h('small', { class: 'muted', text: `Nv ${s.evolutions[0].level} →` }) : null,
            ]);
          })),
          ...branchRows(pi, sp, game, onChanged, render),
        ]),
      );
    }
    root.replaceChildren(
      h('h2', { text: 'Mascotas' }),
      tabs,
      ...body,
      h('div', { class: 'menu-buttons' }, [h('button', { class: 'primary', text: 'Cerrar', onClick: onClose })]),
    );
  };
  render();
  return root;
}

/** Ramas evolutivas de la especie actual con sus condiciones (y botón si hace falta una piedra). */
function branchRows(pi: Pets.PetInstance, sp: PetSpeciesDef, game: Game, onChanged: () => void, render: () => void): HTMLElement[] {
  const has = (id: string) => game.state.player.inventory.some((x) => x.id === id);
  return (sp.evolutions ?? []).map((e) => {
    const to = Pets.getSpecies(e.species);
    const ok = Pets.evolutionMet(pi, e, has);
    return h('div', { class: 'pet-branch' }, [
      petSpriteCanvas(to.look, to.stage, 'evo-canvas', !game.state.pets.seen.includes(to.id)),
      h('small', { class: 'muted', text: `→ ${game.state.pets.seen.includes(to.id) ? to.name : '???'}: ${Pets.evolutionCondition(e, itemName)}` }),
      e.item && ok ? h('button', { class: 'primary', text: `Usar ${itemName(e.item)}`, onClick: () => { game.evolvePetWithItem(to.id); onChanged(); render(); } }) : null,
    ]);
  });
}

/** Poder pasivo, bonos de vínculo y caricias. */
function passivePanel(sp: PetSpeciesDef, pi: Pets.PetInstance, game: Game, onChanged: () => void, render: () => void): HTMLElement {
  const tier = Pets.bondTier(pi.bond);
  const note = h('small', { class: 'muted' });
  return h('div', { class: 'panel' }, [
    h('h3', { text: 'Poder y vínculo' }),
    h('p', { class: 'muted', text: sp.passive ? `⚡ ${sp.passive.name}: ${sp.passive.description}` : 'Sin poder pasivo.' }),
    h('p', { class: 'muted', text: Pets.BOND_TIERS.filter((_, i) => i > 0 && i <= tier).map((t) => `❤ ${t.name}: ${t.perk}`).join(' · ') || 'Sube el vínculo luchando juntos y acariciándola.' }),
    h('button', { text: '🤲 Acariciar', onClick: () => { note.textContent = game.caressPet(); onChanged(); render(); } }),
    note,
  ]);
}

function bestiary(game: Game): HTMLElement {
  const pets = game.state.pets;
  const all = [...PET_SPECIES.values()];
  return h('div', { class: 'panel' }, [
    h('h3', { text: `Bestiario · vistas ${pets.seen.length}/${all.length} · vinculadas ${pets.caught.length}` }),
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
export function petOrders(root: HTMLElement, game: Game, openSheet: () => void): void {
  const pi = game.petInstance;
  if (!pi) {
    showDialog(root, 'Sin mascota', 'No llevas ninguna mascota. Visita al cuidador junto al corral de Brumaroja.', [{ label: 'Vale' }]);
    return;
  }
  const name = Pets.petName(pi);
  const buttons = pi.moves.map((id) => {
    const m = Pets.getMove(id);
    return {
      label: `${m?.icon ?? ''} ${m?.name ?? id}${game.petOrder === id ? ' ✔' : ''}`,
      action: () => game.setPetOrder(id),
    };
  });
  showDialog(root, `Órdenes para ${name}`, pi.down ? `${name} está debilitada: se recuperará fuera de combate.` : 'Elige qué hará en su turno de la próxima batalla:', [
    ...buttons,
    { label: `🤖 Que decida ${name}${game.petOrder === null ? ' ✔' : ''}`, kind: 'primary', action: () => game.setPetOrder(null) },
    { label: '📋 Ver ficha de la mascota', action: openSheet },
    { label: 'Cerrar' },
  ]);
}

// --------------------------------------------------- movimiento nuevo / evolución
/** Pregunta qué movimiento olvidar para aprender el nuevo (uno cada vez). */
export function moveChoice(root: HTMLElement, game: Game, done: () => void): void {
  const pi = game.petInstance;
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
        game.resolvePetMove(move, old);
        setTimeout(() => moveChoice(root, game, done), 50);
      },
    })),
    {
      label: `No aprender ${m?.name ?? move}`,
      kind: 'danger',
      action: () => {
        game.resolvePetMove(move, null);
        setTimeout(() => moveChoice(root, game, done), 50);
      },
    },
  ]);
}

/** Pantalla de evolución animada: destellos alternando los dos sprites. */
export function evolutionScreen(root: HTMLElement, game: Game, done: () => void, chosen?: string): void {
  const pi = game.petInstance;
  if (!pi?.pendingEvolution) return done();
  const from = Pets.getSpecies(pi.species);
  const opts = Pets.evolutionOptions(pi);
  if (!opts.length) {
    pi.pendingEvolution = false;
    return done();
  }
  if (opts.length > 1) {
    // Rama elegible: el jugador decide en qué se convierte.
    const back = h('div', { class: 'modal-back evo-back' }, [h('div', { class: 'modal evo-modal' }, [
      h('h3', { text: `¡${Pets.petName(pi)} puede evolucionar!` }),
      h('p', { class: 'muted', text: 'Elige su camino:' }),
      ...opts.map((o) => {
        const t = Pets.getSpecies(o.species);
        return h('button', { class: 'class-card', onClick: () => { back.remove(); evolutionScreen(root, game, done, o.species); } }, [
          petSpriteCanvas(t.look, t.stage, 'class-sprite'), h('strong', { text: t.name }), typeBadge(t), h('small', { text: Pets.evolutionCondition(o, itemName) }),
        ]);
      }),
      h('button', { class: 'danger', text: 'Ahora no', onClick: () => { back.remove(); game.declinePetEvolution(); done(); } }),
    ])]);
    root.append(back);
    return;
  }
  const to = Pets.getSpecies(chosen ?? opts[0]!.species);
  const name = Pets.petName(pi);
  const a = petSpriteCanvas(Pets.lookOf(from, pi.shiny), from.stage, 'pet-canvas');
  const b = petSpriteCanvas(Pets.lookOf(to, pi.shiny), to.stage, 'pet-canvas', true);
  const stage = h('div', { class: 'evo-anim evo3d' }, [a, b]);
  const text = h('p', { class: 'evo-text', text: `¿Qué le pasa a ${name}?` });
  const stop = h('button', { class: 'danger', text: '✋ ¡Detener la evolución!' });
  const back = h('div', { class: 'modal-back evo-back' }, [h('div', { class: 'modal evo-modal' }, [h('h3', { text: '¡Evolución!' }), stage, text, stop])]);
  root.append(back);
  let t = 0;
  let stopped = false;
  b.style.opacity = '0';
  const timer = window.setInterval(() => {
    t++;
    // Parpadeo cada vez más rápido
    const on = Math.floor(t / Math.max(1, 6 - Math.floor(t / 6))) % 2 === 0;
    a.style.opacity = on ? '1' : '0';
    b.style.opacity = on ? '0' : '1';
    if (t === 10) text.textContent = `${name} brilla con fuerza...`;
    if (t >= 36) {
      window.clearInterval(timer);
      if (stopped) return;
      game.evolvePet(to.id);
      const nb = petSpriteCanvas(Pets.lookOf(to, pi.shiny), to.stage, 'pet-canvas');
      stage.replaceChildren(nb);
      stage.classList.add('done');
      text.textContent = `¡${from.name} ha evolucionado en ${to.name}!`;
      stop.className = 'primary';
      stop.textContent = '¡Genial!';
      stop.onclick = () => {
        back.remove();
        done();
      };
    }
  }, 90);
  stop.onclick = () => {
    stopped = true;
    window.clearInterval(timer);
    game.declinePetEvolution();
    back.remove();
    showDialog(root, 'Evolución detenida', `${name} se queda como está. Volverá a intentarlo cuando suba de nivel.`, [{ label: 'Vale', action: () => void done() }]);
  };
}

// ------------------------------------------------------------------- establo
export function stableScreen(game: Game, report: Pets.TrainingReport[], onClose: () => void, onChanged: () => void): HTMLElement {
  const root = h('div', { class: 'screen stable' });
  let note = report.length
    ? report.map((r) => `${r.name} ha subido ${r.levels} nivel${r.levels > 1 ? 'es' : ''} mientras no estabas.`).join(' ')
    : '';
  const render = () => {
    const pets = game.state.pets;
    const parts: Array<HTMLElement | null> = [h('h2', { text: 'Establo de Brumaroja' })];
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
      const pi = pets.active;
      parts.push(h('div', { class: 'panel' }, [
        h('h3', { text: 'Te acompaña' }),
        pi ? petCard(pi, [
          candyButton(game, pi, (n) => { note = n; onChanged(); render(); }),
          h('button', { text: 'Dejar en el establo', disabled: pets.stable.length >= Pets.STABLE_CAPACITY, onClick: () => { note = game.depositPet() ?? `${Pets.petName(pi)} se queda entrenando.`; onChanged(); render(); } }),
        ]) : h('p', { class: 'muted', text: 'Nadie. Elige una del establo.' }),
      ]));
      parts.push(h('div', { class: 'panel' }, [
        h('h3', { text: `En el establo (${pets.stable.length}/${Pets.STABLE_CAPACITY})` }),
        h('p', { class: 'muted', text: 'Las mascotas que se quedan siguen entrenando aunque no juegues (hasta tu nivel, con un tope diario).' }),
        ...(pets.stable.length ? pets.stable.map((p) => petCard(p, [
          candyButton(game, p, (n) => { note = n; onChanged(); render(); }),
          h('button', { class: 'primary', text: pi ? 'Cambiar por la actual' : 'Llevar conmigo', onClick: () => { note = game.withdrawPet(p.uid) ?? `${Pets.petName(p)} vuelve a tu lado.`; onChanged(); render(); } }),
        ])) : [h('p', { class: 'muted', text: 'Vacío.' })]),
      ]));
      parts.push(h('div', { class: 'panel' }, [
        h('h3', { text: 'Caramelos de experiencia' }),
        h('div', { class: 'pet-branch' }, [
          h('small', { text: `Sube un nivel a una mascota (tienes ${game.state.player.inventory.filter((x) => x.id === 'caramelo_experiencia').reduce((a, x) => a + x.qty, 0)})` }),
          h('button', { text: `Comprar ${getItem('caramelo_experiencia')?.value ?? 0} 🪙`, onClick: () => { note = game.buyStone('caramelo_experiencia') ?? 'Compras un caramelo de experiencia.'; onChanged(); render(); } }),
        ]),
      ]));
      parts.push(h('div', { class: 'panel' }, [
        h('h3', { text: 'Piedras de evolución' }),
        ...['piedra_trueno', 'piedra_escarcha', 'piedra_solar'].map((id) => {
          const d = getItem(id);
          return d ? h('div', { class: 'pet-branch' }, [
            h('small', { text: `${d.name} (tienes ${game.state.player.inventory.filter((x) => x.id === id).reduce((a, x) => a + x.qty, 0)})` }),
            h('button', { text: `Comprar ${d.value} 🪙`, onClick: () => { note = game.buyStone(id) ?? `Compras ${d.name}.`; onChanged(); render(); } }),
          ]) : null;
        }),
      ]));
      parts.push(h('button', { text: '💚 Curar a todas (gratis)', onClick: () => { game.healPet(); for (const p of pets.stable) { p.down = false; p.hp = Pets.petStats(p).hp; } note = 'Tobías cura a tus criaturas con hierbas y paciencia.'; onChanged(); render(); } }));
    }
    parts.push(h('div', { class: 'menu-buttons' }, [h('button', { class: 'primary', text: 'Salir del establo', onClick: onClose })]));
    root.replaceChildren(...parts.filter((x): x is HTMLElement => !!x));
  };
  render();
  return root;
}

function petCard(p: Pets.PetInstance, actions: HTMLElement[]): HTMLElement {
  const sp = Pets.getSpecies(p.species);
  const st = Pets.petStats(p);
  return h('div', { class: 'pet-card' }, [
    petSpriteCanvas(Pets.lookOf(sp, p.shiny), sp.stage, 'evo-canvas'),
    h('div', { class: 'pet-card-info' }, [
      h('b', { text: `${p.shiny ? '✨ ' : ''}${Pets.petName(p)}${p.nickname ? ` (${sp.name})` : ''}` }),
      h('small', { class: 'muted', text: `Nv ${p.level} · PV ${p.down ? 0 : p.hp}/${st.hp} · ${p.moves.length} movimientos` }),
      typeBadge(sp),
    ]),
    h('div', { class: 'pet-card-actions' }, actions),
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

/** ¿Cuánto falta para la próxima evolución de una mascota? (null = no evoluciona o ya cumple). */
function evoProgress(p: Pets.PetInstance): { levels: number; to: PetSpeciesDef } | null {
  const sp = Pets.getSpecies(p.species);
  const next = (sp.evolutions ?? []).filter((e) => !e.item).sort((a, b) => a.level - b.level)[0];
  if (!next) return null;
  return { levels: Math.max(0, next.level - p.level), to: Pets.getSpecies(next.species) };
}

/** Pestaña «Evoluciones»: tus mascotas cerca de evolucionar y el árbol de cada especie conocida. */
function evolutionsView(game: Game, rerender: () => void): HTMLElement {
  const pets = game.state.pets;
  const owned = [...(pets.active ? [pets.active] : []), ...pets.stable];
  const known = (id: string) => pets.seen.includes(id) || pets.caught.includes(id) || owned.some((p) => p.species === id);
  const wrap = h('div', { class: 'evo-view' });
  const mine = owned.map((p) => ({ p, prog: evoProgress(p) })).filter((x) => x.prog);
  wrap.append(h('div', { class: 'panel' }, [
    h('h3', { text: 'Tus mascotas' }),
    ...(mine.length ? mine.map(({ p, prog }) => {
      const sp = Pets.getSpecies(p.species);
      const txt = prog!.levels === 0 ? '¡Lista para evolucionar!' : prog!.levels === 1 ? 'A 1 nivel de evolucionar' : `Faltan ${prog!.levels} niveles`;
      return h('div', { class: `evo-mine${prog!.levels <= 1 ? ' near' : ''}` }, [
        petSpriteCanvas(Pets.lookOf(sp, p.shiny), sp.stage, 'evo-canvas'),
        h('div', { class: 'pet-card-info' }, [
          h('b', { text: `${p.shiny ? '✨ ' : ''}${Pets.petName(p)} → ${known(prog!.to.id) ? prog!.to.name : '???'}` }),
          h('small', { class: 'muted', text: `Nv ${p.level} · ${txt}` }),
        ]),
        candyButton(game, p, () => rerender()),
      ]);
    }) : [h('p', { class: 'muted', text: 'Ninguna de tus mascotas tiene una evolución pendiente.' })]),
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
    h('p', { class: 'muted', text: 'Las especies que aún no has visto aparecen como siluetas. Las condiciones se leen «Nv, vínculo, naturaleza, objeto».' }),
    ...roots.map((r) => node(r, null, new Set())),
  ]));
  return wrap;
}
type PetEvolutionLike = import('@/data/schema').PetEvolution;
