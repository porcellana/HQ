/**
 * TARJETA DE PROPIEDADES: mantener pulsado (~350 ms) sobre una habilidad, objeto,
 * orden, estado... muestra una tarjeta flotante con su efecto numérico; al soltar
 * se cierra sin ejecutar nada. Los textos salen de `game/battle/describe.ts`.
 */
import { itemIconElement } from '@/gfx/items';
import type { Card, Chip } from '@/game/battle/describe';
import { loadSettings } from '@/game/settings';
import './v017.css';
import { buzz, h } from './dom';
import { HoldGuard, installTouchGuards, lastScroll } from './touch';

export const HOLD_MS = 350;

let cardEl: HTMLElement | null = null;

const chip = (c: Chip) => h('span', { class: `pc-chip ${c.tone}`, text: c.text });

/** Construye la tarjeta (sin colocarla). */
export function renderCard(c: Card): HTMLElement {
  const ico = c.iconDef ? itemIconElement(c.iconDef, 'pc-ico item-icon') : h('span', { class: 'pc-ico', text: c.icon });
  return h('div', { class: 'pc', attrs: { role: 'tooltip' } }, [
    h('div', { class: 'pc-head' }, [
      ico,
      h('div', { class: 'pc-title' }, [
        h('b', { text: c.name, ...(c.color ? { attrs: { style: `color:${c.color}` } } : {}) }),
        h('small', { text: c.kind }),
      ]),
    ]),
    c.description ? h('p', { class: 'pc-desc', text: c.description }) : null,
    c.chips.length || c.target ? h('div', { class: 'pc-chips' }, [c.target ? chip({ tone: 'info', text: `🎯 ${c.target}` }) : null, ...c.chips.map(chip)].filter((x): x is HTMLElement => !!x)) : null,
    c.lines.length ? h('div', { class: 'pc-lines' }, c.lines.map((l) => h('div', { class: `pc-line ${l.tone}`, text: l.text }))) : null,
    c.blocked ? h('div', { class: 'pc-block', text: `⛔ ${c.blocked}` }) : null,
  ]);
}

export function hideCard(): void {
  cardEl?.remove();
  cardEl = null;
}

/** Muestra la tarjeta cerca de `anchor` (encima si cabe; si no, debajo). */
export function showCard(c: Card, anchor: DOMRect): void {
  hideCard();
  const el = renderCard(c);
  document.body.append(el);
  cardEl = el;
  const vw = window.innerWidth, vh = window.innerHeight;
  const w = Math.min(300, vw - 16);
  el.style.width = `${w}px`;
  const r = el.getBoundingClientRect();
  const left = Math.max(8, Math.min(vw - w - 8, anchor.left + anchor.width / 2 - w / 2));
  let top = anchor.top - r.height - 8;
  if (top < 8 + 40) top = Math.min(vh - r.height - 8, anchor.bottom + 8);
  el.style.left = `${left}px`;
  el.style.top = `${Math.max(8, top)}px`;
  requestAnimationFrame(() => el.classList.add('on'));
}

export interface HoldOpts {
  /** En lugar de la tarjeta estándar (p. ej. la ficha de un combatiente). */
  onHold?: () => void;
  ms?: number;
}

/**
 * Pulsación larga con retroalimentación (vibración + destello). Si se activa, el
 * `click` posterior se ignora. Un movimiento de más de 10 px (scroll) la cancela.
 */
export function attachHold(el: HTMLElement, get: () => Card | null, opts: HoldOpts = {}): void {
  installTouchGuards();
  let timer = 0;
  let fired = false;
  const guard = new HoldGuard();
  const cancel = () => {
    guard.cancel();
    window.clearTimeout(timer);
    el.classList.remove('pc-holding');
  };
  const end = () => {
    cancel();
    if (!fired) return;
    hideCard();
    // El click que sigue al soltar no debe ejecutar la acción.
    const eat = (e: Event) => { e.stopImmediatePropagation(); e.preventDefault(); };
    el.addEventListener('click', eat, { capture: true, once: true });
    window.setTimeout(() => el.removeEventListener('click', eat, { capture: true }), 400);
    fired = false;
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    fired = false;
    guard.start(e.clientX, e.clientY, performance.now());
    el.classList.add('pc-holding');
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      // Si el dedo se movió o la lista se desplazó, es un scroll: nada de tarjeta.
      if (!guard.canFire(lastScroll())) return cancel();
      const c = opts.onHold ? null : get();
      if (!opts.onHold && !c) return cancel();
      fired = true;
      el.classList.remove('pc-holding');
      buzz(loadSettings().vibration, 14);
      if (opts.onHold) opts.onHold();
      else showCard(c!, el.getBoundingClientRect());
    }, opts.ms ?? HOLD_MS);
  }, { passive: true });
  el.addEventListener('pointermove', (e) => {
    if (!fired && guard.move(e.clientX, e.clientY)) cancel();
  }, { passive: true });
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', () => { if (!fired) cancel(); });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.classList.add('pc-hold');
}
