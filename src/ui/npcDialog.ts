/**
 * DIÁLOGO CON PNJ (hoja inferior)
 * Muestra el texto del nodo actual y sus opciones. Las acciones (tienda,
 * posada, templo, misiones...) se delegan en `handlers`.
 */
import { BACKGROUNDS, CLASSES, COMPANIONS, NPCS } from '@/data/registry';
import type { DialogAction, DialogOption, NpcDef } from '@/data/schema';
import { SKILLS, successChance } from '@/game/rules/skills';
import type { Game } from '@/game/game';
import * as Quests from '@/game/quests/quests';
import { DEFAULT_HERO_COLORS } from '@/gfx/look';
import { heroPortrait } from '@/gfx/world3d/studio';
import { MOOD_ICON, type Mood } from '@/data/worldgen/dialogos';
import { personalityOf } from '@/game/dialog/greeting';
import { h } from './dom';
import './v015.css';

export interface DialogHandlers {
  openShop(shopId: string): void;
  /** Abre el establo de mascotas. */
  openStable(): void;
  /** Tras descansar o sanar (guardar partida, etc.). */
  afterService(): void;
  close(): void;
}

const KIND_TAG: Record<string, string> = { principal: '★ Principal', secundaria: 'Secundaria', repetible: '↻ Encargo' };

export function npcDialog(game: Game, npc: NpcDef, handlers: DialogHandlers): HTMLElement {
  const back = h('div', { class: 'dialog-back' });
  const sheet = h('div', { class: 'dialog-sheet' });
  back.append(sheet);
  const l = npc.look;
  const portrait = heroPortrait(
    { hair: l.hair ?? DEFAULT_HERO_COLORS.hair, skin: l.skin ?? DEFAULT_HERO_COLORS.skin, cloth: l.cloth, clothDark: l.clothDark, pants: l.pants, ...(l.hat ? { hat: l.hat } : {}), ...(l.overlay ? { overlay: l.overlay } : {}) },
    'dialog-portrait',
    true,
  );
  const close = () => {
    stopTyping();
    back.remove();
    handlers.close();
  };

  const personality = personalityOf(npc.id, npc.title);
  let typer: number | null = null;
  let skipTyping: (() => void) | null = null;
  const stopTyping = () => {
    if (typer !== null) window.clearInterval(typer);
    typer = null;
    skipTyping = null;
  };
  /** Máquina de escribir: se salta tocando el texto. */
  const typeInto = (el: HTMLElement, text: string) => {
    stopTyping();
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || text.length < 3) {
      el.textContent = text;
      return;
    }
    el.textContent = '';
    el.classList.add('dlg-typing');
    let i = 0;
    const step = Math.max(1, Math.ceil(text.length / 110));
    const done = () => {
      stopTyping();
      el.textContent = text;
      el.classList.remove('dlg-typing');
    };
    skipTyping = done;
    typer = window.setInterval(() => {
      i += step;
      if (i >= text.length) return done();
      el.textContent = text.slice(0, i);
    }, 20);
  };
  const header = (text: string, mood: Mood = 'neutral') => {
    const p = h('p', { class: 'dlg-text' });
    const box = h('div', { class: `dialog-head dlg-mood-${mood} dlg-pers-${personality}`, onClick: () => skipTyping?.() }, [
      h('div', { class: 'dlg-face' }, [portrait, h('span', { class: 'dlg-mood', text: MOOD_ICON[mood], attrs: { title: mood } })]),
      h('div', {}, [h('b', { text: npc.name }), npc.title ? h('small', { class: 'muted', text: ` · ${npc.title}` }) : null, p]),
    ]);
    typeInto(p, text);
    return box;
  };
  const inferMood = (text: string, fallback: Mood): Mood => {
    if (/(corre|cuidado|peligro|socorro|monstruo)/i.test(text)) return 'asustado';
    if (/(\.\.\.\s*$|lo siento|por desgracia|perdi|murió|muri[óo])/i.test(text)) return 'triste';
    if (/(¡fuera|largo de|cómo te atreves|insolente)/i.test(text)) return 'enfadado';
    if (/(gracias|enhorabuena|excelente|bien hecho|¡sabía)/i.test(text)) return 'feliz';
    return fallback;
  };
  let greeted = false;

  const visible = (o: DialogOption): boolean => {
    if (o.ifFlag) {
      const neg = o.ifFlag.startsWith('!');
      const has = !!game.state.flags[neg ? o.ifFlag.slice(1) : o.ifFlag];
      if (neg === has) return false;
    }
    if (o.ifQuest) {
      const st = Quests.questStatus(game.state, o.ifQuest.quest);
      const want = o.ifQuest.state;
      if (want === 'activa' ? !(st === 'activa' || st === 'lista') : st !== want) return false;
    }
    if (o.action?.type === 'quests' && Quests.questsForNpc(game.state, npc.id).length === 0) return false;
    const p = game.state.player;
    if (o.ifBackground && !([] as string[]).concat(o.ifBackground).includes(p.background ?? 'aventurero')) return false;
    if (o.ifClass && !([] as string[]).concat(o.ifClass).includes(p.classId)) return false;
    if (o.ifCompanion && game.state.party?.active !== o.ifCompanion) return false;
    if (o.ifAttitude && game.attitude(o.ifAttitude.npc) < o.ifAttitude.min) return false;
    if (o.ifGold !== undefined && p.gold < o.ifGold) return false;
    return true;
  };

  const showNode = (id: string, override?: string, banner?: { ok: boolean; text: string }) => {
    const node = npc.dialog[id] ?? npc.dialog['inicio'];
    if (!node) return close();
    let text = override ?? (Array.isArray(node.text) ? node.text[Math.floor(Math.random() * node.text.length)]! : node.text);
    let mood: Mood = node.mood ?? inferMood(text, 'neutral');
    if (id === 'inicio' && !greeted && !override) {
      greeted = true;
      const g = game.greeting(npc);
      text = `${g.text}\n${text}`;
      if (!node.mood) mood = g.mood;
    }
    // Consecuencias del nodo (oro, objetos, banderas, peleas...)
    const fight = game.applyDialogEffects(node);
    if (node.effects?.length) handlers.afterService();
    const opts = node.options.filter(visible);
    sheet.replaceChildren(
      ...(banner ? [h('div', { class: `check-banner ${banner.ok ? 'ok' : 'ko'}`, text: banner.text })] : []),
      header(text, mood),
      h('div', { class: 'dialog-options' }, fight
        ? [h('button', { class: 'danger', text: '⚔️ ¡A las armas!', onClick: close })]
        : (opts.length ? opts : [{ label: 'Adiós', action: { type: 'end' } } as DialogOption]).map((o) =>
            optionButton(o),
          )),
    );
  };

  const SKILL_ICON: Record<string, string> = { persuasion: '🗣️', intimidacion: '💢', engano: '🎭', perspicacia: '👁️', arcanos: '🔮', atletismo: '💪', sigilo: '🥷', juego_manos: '🤏' };
  /** Botón de opción: icono de la tirada, texto y chips (CD, probabilidad, trasfondo/clase). */
  const optionButton = (o: DialogOption): HTMLElement => {
    const chips: HTMLElement[] = [];
    let cls = '';
    if (o.check) {
      const pct = Math.round(successChance(game.skillBonusOf(o.check.skill), o.check.dc) * 100);
      cls = `check chance-${pct >= 65 ? 'alta' : pct >= 35 ? 'media' : 'baja'}`;
      chips.push(h('span', { class: 'dlg-chip dlg-roll', text: `🎲 ${SKILLS[o.check.skill].name} · CD ${o.check.dc} · ${pct} %` }));
    }
    if (o.ifBackground) {
      const bg = BACKGROUNDS.get(([] as string[]).concat(o.ifBackground).find((b) => b === game.state.player.background) ?? '');
      if (bg) chips.push(h('span', { class: 'dlg-chip', text: `${bg.icon} ${bg.name}` }));
      cls ||= 'special';
    }
    if (o.ifClass) {
      const c = CLASSES.get(game.state.player.classId);
      if (c) chips.push(h('span', { class: 'dlg-chip', text: c.name }));
      cls ||= 'special';
    }
    if (o.ifCompanion) chips.push(h('span', { class: 'dlg-chip', text: COMPANIONS.get(o.ifCompanion)?.name ?? '' }));
    if (o.ifGold) chips.push(h('span', { class: 'dlg-chip', text: `🪙 ${o.ifGold}` }));
    const icon = o.check ? (SKILL_ICON[o.check.skill] ?? '🎲') : o.action?.type === 'shop' ? '🛒' : o.action?.type === 'quests' ? '📜' : o.action?.type === 'inn' ? '🛏️' : o.action?.type === 'temple' ? '⛪' : o.action?.type === 'end' ? '👋' : '💬';
    const hasEmoji = /^\p{Extended_Pictographic}/u.test(optionBase(o).trim());
    return h('button', { class: `dlg-opt ${cls}`, onClick: () => choose(o) }, [
      hasEmoji && !o.check ? null : h('span', { class: 'dlg-ico', text: icon }),
      h('span', { class: 'dlg-lbl' }, [h('span', { text: optionBase(o) }), ...(chips.length ? [h('span', { class: 'dlg-chips' }, chips)] : [])]),
    ]);
  };
  const optionBase = (o: DialogOption): string => {
    const t = optionLabel(o);
    return o.check || o.ifBackground || o.ifClass ? o.label : t;
  };

  const optionLabel = (o: DialogOption): string => {
    if (o.action?.type === 'quests') {
      const list = Quests.questsForNpc(game.state, npc.id);
      if (list.some((q) => q.status === 'lista' && (q.quest.turnIn ?? q.quest.giver) === npc.id)) return '📜 Misiones (¡entregar!)';
      if (list.some((q) => q.status === 'disponible')) return '📜 Misiones (nueva)';
    }
    if (o.action?.type === 'temple') return `${o.label} (${o.action.pricePerLevel * game.state.player.level} oro)`;
    return o.label;
  };

  const choose = (o: DialogOption) => {
    if (o.check) {
      const c = o.check;
      const r = game.dialogCheck(c.skill, c.dc);
      // Esperamos a que termine la animación del dado.
      sheet.querySelectorAll('button').forEach((b) => ((b as HTMLButtonElement).disabled = true));
      window.setTimeout(() => {
        const crit = r.natural === 20;
        const fumble = r.natural === 1;
        const next = crit && c.crit ? c.crit : fumble && c.fumble ? c.fumble : r.success ? c.success : c.failure;
        const what = `${SKILLS[c.skill].name}: ${r.natural} ${r.bonus >= 0 ? '+' : '−'} ${Math.abs(r.bonus)} = ${r.total} vs CD ${c.dc}`;
        showNode(next, undefined, {
          ok: r.success,
          text: `${crit ? '✨ ¡ÉXITO CRÍTICO!' : fumble ? '💀 ¡DESASTRE!' : r.success ? '✔ Éxito' : '✘ Fracaso'} — ${what}`,
        });
      }, 900);
      return;
    }
    if (o.action) return act(o.action);
    if (o.goto) showNode(o.goto);
  };

  const act = (a: DialogAction) => {
    switch (a.type) {
      case 'end':
        return close();
      case 'shop':
        back.remove();
        return handlers.openShop(a.shop);
      case 'inn': {
        const err = game.rest(a.price);
        if (!err) handlers.afterService();
        return showNode('inicio', err ?? '¡Que descanses! Mañana será otro día.');
      }
      case 'temple': {
        const err = game.templeHeal(a.pricePerLevel);
        if (!err) handlers.afterService();
        return showNode('inicio', err ?? 'Que la Llama te acompañe.');
      }
      case 'flag':
        game.state.flags[a.flag] = true;
        return showNode('inicio');
      case 'quests':
        return showQuests();
      case 'stable':
        back.remove();
        return handlers.openStable();
      case 'dismiss':
        game.dismissCompanion();
        handlers.afterService();
        return close();
    }
  };

  const showQuests = (note?: string) => {
    const list = Quests.questsForNpc(game.state, npc.id);
    sheet.replaceChildren(
      header(note ?? (list.length ? '¿Qué te interesa?' : 'Ahora mismo no tengo nada para ti.')),
      h('div', { class: 'quest-list' }, list.map(({ quest: q, status }) => {
        const objectives = q.objectives.map((o, i) => {
          const p = Quests.objectiveProgress(game.state, q, i);
          const done = p.have >= p.need;
          return h('li', { class: done ? 'done' : '', text: `${done ? '✔' : '•'} ${o.label}${p.need > 1 ? ` (${status === 'disponible' ? 0 : p.have}/${p.need})` : ''}` });
        });
        const rw = q.rewards;
        const needEnding = status === 'lista' && (q.turnIn ?? q.giver) === npc.id && !!q.endings?.length;
        const btn = needEnding
          ? h('div', { class: 'dlg-endings' }, [
              h('small', { class: 'muted', text: '¿Cómo quieres cerrar este asunto?' }),
              ...q.endings!.map((e) => h('button', { class: 'primary', text: e.label, onClick: () => {
                const err = game.turnInQuest(q.id, npc.id, e.id);
                handlers.afterService();
                showQuests(err ?? `${q.completeText ?? '¡Gracias!'} ${e.text}`);
              } })),
            ])
          : status === 'disponible'
            ? h('button', { class: 'primary', text: 'Aceptar', onClick: () => { game.acceptQuest(q.id); handlers.afterService(); showQuests('Cuento contigo.'); } })
            : status === 'lista' && (q.turnIn ?? q.giver) === npc.id
              ? h('button', { class: 'primary', text: 'Entregar', onClick: () => {
                  const err = game.turnInQuest(q.id, npc.id);
                  handlers.afterService();
                  showQuests(err ?? q.completeText ?? '¡Gracias!');
                } })
              : h('small', { class: 'muted', text: status === 'lista' ? `Entrégala a ${NPCS.get(q.turnIn ?? q.giver)?.name ?? '?'}` : 'En curso' });
        return h('div', { class: 'quest-card' }, [
          h('div', { class: 'quest-title' }, [h('b', { text: q.name }), h('small', { class: `tag ${q.kind}`, text: KIND_TAG[q.kind] ?? q.kind })]),
          q.chain ? h('small', { class: 'dlg-chain', text: `🔗 ${q.chain.title} · paso ${q.chain.step} de ${q.chain.of}` }) : null,
          h('p', { text: q.description }),
          q.clue && status !== 'disponible' ? h('small', { class: 'dlg-clue', text: `🧭 ${q.clue}` }) : null,
          h('ul', {}, objectives),
          h('small', { class: 'reward', text: `Recompensa: ${rw.xp} XP · ${rw.gold} oro${rw.items?.length ? ' · objetos' : ''}` }),
          btn,
        ]);
      })),
      h('div', { class: 'dialog-options' }, [
        h('button', { text: 'Volver', onClick: () => showNode('inicio') }),
        h('button', { text: 'Adiós', onClick: close }),
      ]),
    );
  };

  showNode('inicio');
  return back;
}
