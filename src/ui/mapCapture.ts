/**
 * Capa DOM de la captura sobre el mapa (v0.29.0): barras de cine suaves, «toca para saltar», y el cartel de
 * resultado compacto (mini-ficha al capturar; «¡Se ha escapado! ¡A combatir!» al fallar). La escena 3D la
 * dibuja `Renderer3D.drawMapCap`; la lógica vive en `Game.mapCap`. Un toque salta a la resolución y,
 * pasado 1,5 s de resultado, la cierra.
 */
import { PET_TYPE_MAP, PET_SPECIES } from '@/data/registry';
import type { Game } from '@/game/game';
import * as Pets from '@/game/pets/pets';
import { RARITY_LABEL } from '@/game/pets/captureInfo';
import { stageName } from '@/game/pets/capture';
import { speciesPortrait } from '@/gfx/world3d/studio';
import { h } from './dom';
import './capture.css';
import './v029.css';

export class MapCaptureUi {
  private layer: HTMLElement | null = null;
  private card: HTMLElement | null = null;
  private hint: HTMLElement | null = null;
  private timer = 0;

  constructor(private readonly root: HTMLElement, private readonly game: Game, private readonly vibrate: (ms: number) => void = () => void 0) {
    game.events.on('mapCapStart', () => this.start());
    game.events.on('mapCapResult', () => this.result());
    game.events.on('mapCapEnd', () => this.end());
  }

  private start(): void {
    this.end();
    const hint = h('div', { class: 'mc-skip', text: 'Toca para saltar' });
    this.hint = hint;
    this.layer = h('div', { class: 'mc-layer' }, [h('div', { class: 'mc-bar top' }), h('div', { class: 'mc-bar bottom' }), hint]);
    this.layer.addEventListener('pointerdown', (e) => { e.preventDefault(); this.game.skipMapCap(); });
    this.root.append(this.layer);
    requestAnimationFrame(() => this.layer?.classList.add('on'));
  }

  private result(): void {
    const c = this.game.mapCap;
    if (!c || !this.layer) return;
    this.card?.remove();
    const pct = Math.round(c.plan.chance * 100);
    const ok = c.plan.success;
    const detail = `${c.rune.name} · ${pct} %`;
    if (ok) {
      const sp = PET_SPECIES.get(c.species);
      const tdef = sp ? PET_TYPE_MAP.get(sp.type) : undefined;
      const inst = c.out.pet ? Pets.findPet(this.game.state.pets, c.out.pet.uid) : null;
      const where = c.out.where ?? 'equipo';
      const chip = where === 'equipo' ? 'En tu equipo' : where === 'granja' ? 'En la granja de Tobías' : 'Sin sitio: vuelve a la naturaleza';
      const stars = '★'.repeat(c.rarity === 'epico' ? 3 : c.rarity === 'raro' ? 2 : 1);
      this.card = h('div', { class: `mc-card ok${c.shiny ? ' shiny' : c.rarity !== 'comun' ? ' rare' : ''}` }, [
        sp ? speciesPortrait(sp.id, 'mc-pic') : h('div'),
        h('div', { class: 'mc-info' }, [
          h('b', { class: 'mc-title', text: '¡Capturado!' }),
          h('div', { class: 'mc-name', text: `${c.shiny ? '✨ ' : ''}${inst ? Pets.petName(inst) : c.speciesName} · Nv ${c.level}` }),
          h('div', { class: 'mc-sub' }, [
            h('span', { text: `${RARITY_LABEL[c.rarity]}${tdef ? ` · ${tdef.icon} ${tdef.name}` : ''}${sp ? ` · ${stageName(sp.stage)}` : ''}` }),
            h('span', { class: 'mc-stars', text: stars }),
          ]),
          h('div', { class: 'mc-sub' }, [h('span', { class: 'mc-chip', text: `→ ${chip}` }), h('span', { class: 'mc-small', text: detail })]),
        ]),
      ]);
      this.vibrate(c.rarity === 'comun' ? 40 : 90);
    } else {
      this.card = h('div', { class: 'mc-card ko' }, [
        h('div', { class: 'mc-info center' }, [
          h('b', { class: 'mc-title', text: '¡Se ha escapado!' }),
          h('div', { class: 'mc-name', text: `${c.enemy.def.name} se enfurece: ¡a combatir!` }),
          h('div', { class: 'mc-sub center' }, [h('span', { class: 'mc-small', text: `${c.rune.keep ? 'La red se recoge · ' : 'La runa se rompe · '}${detail}` })]),
        ]),
      ]);
      this.vibrate(60);
    }
    this.layer.append(this.card);
    requestAnimationFrame(() => this.card?.classList.add('show'));
    if (this.hint) this.hint.textContent = '';
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { if (this.hint) this.hint.textContent = 'Toca para continuar'; }, 1500);
  }

  private end(): void {
    window.clearTimeout(this.timer);
    const l = this.layer;
    this.layer = null;
    this.card = null;
    this.hint = null;
    if (l) { l.classList.remove('on'); window.setTimeout(() => l.remove(), 250); }
  }
}
