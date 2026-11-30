/** Barra de ranuras (◆◇ por nivel) y de usos: compacta, para el HUD, el menú de batalla y la hoja de descanso. */
import type { ClassDef } from '@/data/schema';
import { fullRes, ordinal, slotsMax, usesMax, usesSkills, type ResState } from '@/game/rules/slots';
import { h } from './dom';
import './v028.css';

/** Ranuras por nivel: «1 ◆◆◇◇  2 ◆◇…». Sólo los niveles que la clase tiene. */
export function slotBar(res: ResState | undefined, cls: ClassDef, level: number, opt: { compact?: boolean } = {}): HTMLElement | null {
  const max = slotsMax(cls.id, level);
  const r = res ?? fullRes(cls, level);
  const rows: HTMLElement[] = [];
  max.forEach((m, i) => {
    if (m <= 0) return;
    const cur = Math.max(0, Math.min(m, r.slots[i] ?? 0));
    const pips: HTMLElement[] = [];
    for (let k = 0; k < m; k++) pips.push(h('i', { class: k < cur ? 'on' : '', attrs: { 'aria-hidden': 'true' } }));
    rows.push(h('span', { class: `sl-row${cur === 0 ? ' dry' : ''}`, attrs: { title: `${ordinal(i + 1)} nivel: ${cur}/${m}` } }, [h('b', { text: String(i + 1) }), h('span', { class: 'sl-pips' }, pips)]));
  });
  if (!rows.length) return null;
  return h('div', { class: `sl-bar${opt.compact ? ' compact' : ''}`, attrs: { 'aria-label': 'Ranuras de hechizo' } }, rows);
}

/** Usos de habilidades marciales: «Furia ●●○». */
export function usesBar(res: ResState | undefined, cls: ClassDef, level: number): HTMLElement | null {
  const r = res ?? fullRes(cls, level);
  const items = usesSkills(cls, level).map((sk) => {
    const m = usesMax(sk, level), cur = Math.max(0, Math.min(m, r.uses[sk.id] ?? 0));
    const pips: HTMLElement[] = [];
    for (let k = 0; k < m; k++) pips.push(h('i', { class: k < cur ? 'on' : '' }));
    return h('span', { class: `us-row${cur === 0 ? ' dry' : ''}`, attrs: { title: `${sk.name}: ${cur}/${m}` } }, [h('span', { class: 'us-ico', text: sk.icon }), h('span', { class: 'sl-pips' }, pips)]);
  });
  return items.length ? h('div', { class: 'sl-bar us', attrs: { 'aria-label': 'Usos de habilidades' } }, items) : null;
}

/** Barra adecuada a la clase: ranuras si lanza, usos si es marcial. */
export function resBar(res: ResState | undefined, cls: ClassDef, level: number, opt: { compact?: boolean } = {}): HTMLElement | null {
  return slotBar(res, cls, level, opt) ?? usesBar(res, cls, level);
}
