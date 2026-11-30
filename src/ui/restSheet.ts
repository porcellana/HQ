/** Hoja inferior «Descansar»: descanso corto (≈1 h) y largo (≈8 h), qué recuperas, cuánto cuesta y por qué no se puede. */
import type { Game } from '@/game/game';
import { PLACE_INFO, MAX_SHORT_RESTS } from '@/game/rest/rest';
import { DAY_LENGTH_TURNS } from '@/gfx/viewconst';
import { h } from './dom';
import { resBar } from './slotBar';
import './v028.css';

/** Hora aproximada del día (el amanecer son las 6:00). */
export function clockText(turn: number): { hhmm: string; part: string } {
  const t = (turn % DAY_LENGTH_TURNS) / DAY_LENGTH_TURNS;
  const hour = (6 + t * 24) % 24;
  const hh = Math.floor(hour), mm = Math.floor((hour - hh) * 60 / 10) * 10;
  const part = hour < 7.5 ? 'Amanece' : hour < 12 ? 'Mañana' : hour < 15 ? 'Mediodía' : hour < 19 ? 'Tarde' : hour < 21 ? 'Anochece' : 'Noche';
  return { hhmm: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, part };
}

export function restScreen(game: Game, onClose: () => void): HTMLElement {
  const root = h('div', { class: 'screen rest-sheet' });
  let dice = 1;
  const render = (): void => {
    const p = game.state.player;
    const info = game.restInfo();
    dice = Math.max(0, Math.min(info.short.hd, info.short.left > 0 ? Math.max(dice, 0) : 0, p.level));
    const clk = clockText(info.clock);
    const place = info.long.place ? PLACE_INFO[info.long.place] : null;
    const pv = h('b', { text: `${p.hp}/${p.maxHp} PV` });
    const header = h('div', { class: 'rs-head' }, [
      h('div', {}, [h('h2', { text: 'Descansar' }), h('div', { class: 'subtitle', text: `${clk.part} · ${clk.hhmm}${place ? ` · ${place.icon} ${place.name}` : ''}` })]),
      h('div', { class: 'rs-pv' }, [pv]),
    ]);
    const bar = resBar(p.res, game.cls, p.level);
    const sp = info.preview;
    // --- corto
    const shortWhy = info.short.why;
    const recov = [
      ...(sp.shortUses.length ? [`Usos: ${sp.shortUses.join(', ')}`] : []),
      ...(sp.slotRecovery ? [`${sp.slotRecovery}: recuperas ranuras`] : []),
    ];
    const heal = `${dice} × ${info.short.heal}`;
    const stepper = h('div', { class: 'rs-step' }, [
      h('span', { text: `Dados de golpe ${info.short.hd}/${info.short.hdMax}` }),
      h('button', { text: '−', onClick: () => { dice = Math.max(0, dice - 1); render(); }, attrs: { 'aria-label': 'Menos dados' } }),
      h('b', { text: String(dice) }),
      h('button', { text: '+', onClick: () => { dice = Math.min(info.short.hd, dice + 1); render(); }, attrs: { 'aria-label': 'Más dados' } }),
    ]);
    const shortBtn = h('button', { class: 'rs-go', text: 'Descansar un rato', onClick: () => { const e = game.shortRestNow(dice); if (e) game.events.emit('message', { text: e, kind: 'warn' }); else onClose(); } });
    shortBtn.disabled = !!shortWhy;
    const shortCard = h('div', { class: `rs-card${shortWhy ? ' off' : ''}` }, [
      h('div', { class: 'rs-title' }, [h('span', { text: '☕' }), h('b', { text: 'Descanso corto' }), h('small', { text: '≈ 1 h' })]),
      h('p', { text: 'Un respiro junto al camino: recuperas habilidades de «descanso corto» y puedes gastar dados de golpe para curarte.' }),
      h('ul', {}, [...recov.map((t) => h('li', { text: t })), h('li', { text: dice > 0 ? `Curas ${heal} (+CON por dado)` : 'Sin dados: sólo recuperas habilidades' }), h('li', { class: 'dim', text: `Descansos cortos hasta dormir: ${info.short.left}/${MAX_SHORT_RESTS}` })]),
      info.short.hd > 0 ? stepper : h('div', { class: 'dim', text: 'No te quedan dados de golpe: duerme para recuperarlos.' }),
      ...(shortWhy ? [h('div', { class: 'rs-why', text: `⊘ ${shortWhy}` })] : []),
      shortBtn,
    ]);
    // --- largo
    const longWhy = info.long.why;
    const cost = info.long.cost > 0 ? `${info.long.cost} 🪙` : 'Gratis';
    const longBtn = h('button', { class: 'rs-go big', text: place ? `${place.icon} Dormir hasta el amanecer` : 'Dormir', onClick: () => { const e = game.longRestNow(); if (e) game.events.emit('message', { text: e, kind: 'warn' }); else onClose(); } });
    longBtn.disabled = !!longWhy;
    const longCard = h('div', { class: `rs-card long${longWhy ? ' off' : ''}` }, [
      h('div', { class: 'rs-title' }, [h('span', { text: '🌙' }), h('b', { text: 'Descanso largo' }), h('small', { text: '≈ 8 h' })]),
      h('p', { text: 'Duermes de verdad: todas las ranuras y usos vuelven, curas tus PV y los de tu compañía. Una vez por día de juego.' }),
      h('ul', {}, [
        h('li', { text: `Coste: ${cost}` }),
        ...(info.long.risk ? [h('li', { text: info.long.risk })] : []),
        h('li', { class: 'dim', text: place && info.long.place !== 'posada' ? 'Puede ocurrir algo durante la noche…' : 'Duermes tranquilo' }),
      ]),
      ...(longWhy ? [h('div', { class: 'rs-why', text: `⊘ ${longWhy}` })] : []),
      longBtn,
    ]);
    root.replaceChildren(header, ...(bar ? [h('div', { class: 'rs-res' }, [bar])] : []), shortCard, longCard, h('div', { class: 'menu-buttons' }, [h('button', { text: 'Cerrar', onClick: onClose })]));
  };
  render();
  return root;
}
