/** Línea de «vinculable» para la ficha rápida y la ficha ⓘ de batalla (v0.22.1). */
import { RARITY_LABEL, TONE_COLOR, type CaptureInfo } from '@/game/pets/captureInfo';
import { h } from './dom';

export function bondBlock(i: CaptureInfo): HTMLElement {
  if (!i.capturable) {
    return h('div', { class: 'bond bond-no' }, [h('span', { class: 'bond-ico', text: '🔒' }), h('span', {}, [h('b', { text: 'No vinculable' }), ` · ${i.reason}`])]);
  }
  const pct = Math.round(i.chance * 100);
  const bar = h('i', { attrs: { style: `width:${pct}%;background:${TONE_COLOR[i.tone]}` } });
  const rar = i.rarity ? RARITY_LABEL[i.rarity] : '';
  return h('div', { class: `bond bond-yes${i.goodMoment ? ' good' : ''}${i.shiny || i.rarity !== 'comun' ? ' rich' : ''}` }, [
    h('div', { class: 'bond-top' }, [
      h('span', { class: 'bond-ico', text: '🐾' }),
      h('b', { text: 'Vinculable' }),
      h('span', { class: 'bond-sp', text: ` · ${i.shiny ? '✨ ' : ''}${rar} · ${i.speciesName}` }),
      h('span', { class: `bond-chip ${i.collection}`, text: i.collection === 'ya' ? 'Ya la tienes' : '¡Nueva!' }),
    ]),
    h('div', { class: 'bond-barw' }, [h('div', { class: 'bond-bar' }, [bar]), h('em', { text: `${pct}%` })]),
    i.runeName ? h('small', { class: 'bond-rune', text: `⭐ Con ${i.runeName}` }) : null,
    i.parts.length ? h('div', { class: 'bond-parts' }, i.parts.map((x) => h('span', { class: `bond-part ${x.delta >= 0 ? 'pos' : 'neg'}`, text: `${x.label} ${x.delta >= 0 ? '+' : '−'}${Math.round(Math.abs(x.delta) * 100)} %` }))) : null,
    h('small', { class: `bond-tip${i.hopeless ? ' bad' : ''}`, text: i.tip }),
  ]);
}
