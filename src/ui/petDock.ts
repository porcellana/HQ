/**
 * Atajo de mascotas del mapa (v0.27.1): botón redondo con insignia y panel rápido «Mis mascotas».
 * Toque corto = panel anclado sobre la barra inferior; toque largo o deslizar = pantalla Mascotas.
 */
import { PET_SPECIES } from '@/data/registry';
import type { Game } from '@/game/game';
import { petDock } from '@/game/pets/dock';
import { petCardView } from '@/game/pets/cardView';
import * as Pets from '@/game/pets/pets';
import { getItem } from '@/data/registry';
import { h } from './dom';
import { ICONS } from './icons';
import { frame, pvBar, type PetTab } from './pets';
import './v0271.css';
import { tapGuard } from './touch';

export interface PetDockActions {
  /** Abre la pantalla completa (pestaña y mascota opcionales). */
  onOpen(tab?: PetTab, uid?: string): void;
  onPetsOnMap(v: 'ninguna' | 'una' | 'todas'): void;
  onHelp(): void;
  say(text: string, kind?: 'info' | 'warn' | 'good'): void;
}

const MAP_NEXT = { ninguna: 'una', una: 'todas', todas: 'ninguna' } as const;
const MAP_LABEL = { ninguna: 'Ninguna', una: '1', todas: 'Todas' } as const;

export class PetDock {
  readonly btn: HTMLButtonElement;
  private readonly badge: HTMLElement;
  private readonly dot: HTMLElement;
  private panel: HTMLElement | null = null;
  private veil: HTMLElement | null = null;
  private sig = '';
  private game: Game | null = null;
  private host: HTMLElement | null = null;

  constructor(private readonly act: PetDockActions) {
    this.badge = h('span', { class: 'pd-badge' });
    this.dot = h('span', { class: 'pd-dot' });
    this.btn = h('button', { class: 'zoom-btn pd-btn', attrs: { 'aria-label': 'Mis mascotas', type: 'button' } }, [
      h('span', { class: 'pd-ico', html: ICONS.paw }), this.badge, this.dot,
    ]);
    // Toque corto: panel. Largo (≥450 ms) o deslizar (≥22 px): pantalla completa.
    let down: { x: number; y: number; t: number; id: number } | null = null;
    let timer = 0;
    let fired = false;
    const full = () => { fired = true; this.close(); this.act.onOpen(); };
    this.btn.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
      fired = false;
      this.btn.classList.add('press');
      timer = window.setTimeout(() => { if (down) full(); }, 450);
    });
    this.btn.addEventListener('pointermove', (e) => {
      if (down && !fired && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 22) full();
    });
    const end = () => { down = null; window.clearTimeout(timer); this.btn.classList.remove('press'); };
    this.btn.addEventListener('pointerup', end);
    this.btn.addEventListener('pointercancel', end);
    this.btn.addEventListener('pointerleave', end);
    this.btn.addEventListener('click', () => { if (fired) { fired = false; return; } this.panel ? this.close() : this.open(); });
    this.btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** `host` es la capa del HUD donde se ancla el panel. */
  bind(game: Game, host: HTMLElement): void { this.game = game; this.host = host; }

  get isOpen(): boolean { return !!this.panel; }

  setVisible(on: boolean): void {
    this.btn.style.display = on ? '' : 'none';
    if (!on) this.close();
  }

  /** Insignia y alerta del botón (barato: sólo toca el DOM si cambia). */
  update(game: Game): void {
    const d = petDock(game.state.pets, PET_SPECIES.size, (p) => game.evoReady(p));
    const s = `${d.team}|${d.up}|${d.hurt}|${d.ready}|${d.pending}|${d.alert}`;
    if (s === this.sig) return;
    this.sig = s;
    this.badge.textContent = d.empty ? '' : d.hurt ? `${d.up}/${d.team}` : String(d.team);
    this.badge.style.display = d.empty ? 'none' : '';
    this.badge.classList.toggle('warn', d.hurt > 0);
    this.dot.style.display = d.alert ? '' : 'none';
    this.dot.className = `pd-dot ${d.alert ?? ''}`;
    this.btn.title = d.alert === 'herida' ? 'Hay mascotas heridas' : d.alert === 'evolucion' ? 'Una mascota puede evolucionar' : d.alert === 'pendiente' ? 'Una mascota tiene algo pendiente' : 'Mis mascotas';
    if (this.panel) this.render();
  }

  open(): void {
    if (!this.game || !this.host || this.panel) return;
    this.veil = h('div', { class: 'pd-veil' });
    tapGuard(this.veil, () => this.close());
    this.panel = h('div', { class: 'pd-panel', attrs: { role: 'dialog', 'aria-label': 'Mis mascotas' } });
    this.host.append(this.veil, this.panel);
    this.btn.classList.add('on');
    this.render();
    requestAnimationFrame(() => { this.panel?.classList.add('in'); this.veil?.classList.add('in'); });
  }

  close(): void {
    const p = this.panel, v = this.veil;
    this.panel = null; this.veil = null;
    this.btn.classList.remove('on');
    if (!p) return;
    p.classList.remove('in'); v?.classList.remove('in');
    window.setTimeout(() => { p.remove(); v?.remove(); }, 200);
  }

  private render(): void {
    const game = this.game, panel = this.panel;
    if (!game || !panel) return;
    const d = petDock(game.state.pets, PET_SPECIES.size, (p) => game.evoReady(p));
    const refresh = () => { this.sig = ''; this.update(game); this.render(); };
    const open = (tab?: PetTab, uid?: string) => { this.close(); this.act.onOpen(tab, uid); };
    const mapMode = game.petsOnMap;
    const head = h('div', { class: 'pd-head' }, [
      h('b', { class: 'pd-title', html: `${ICONS.paw}<span>Mis mascotas</span>` }),
      d.empty ? null : h('button', {
        class: 'pd-chip', attrs: { 'aria-label': 'Mascotas que te siguen en el mapa' }, text: `En el mapa: ${MAP_LABEL[mapMode]}`,
        onClick: () => { const v = MAP_NEXT[mapMode]; game.setPetsOnMap(v); this.act.onPetsOnMap(v); refresh(); },
      }),
      h('button', { class: 'pd-x', text: '×', attrs: { 'aria-label': 'Cerrar' }, onClick: () => this.close() }),
    ]);
    let body: HTMLElement;
    if (d.empty) {
      body = h('div', { class: 'pd-empty' }, [
        h('span', { class: 'pd-empty-ico', html: ICONS.paw }),
        h('p', { text: 'Aún no tienes mascotas. Vincula una bestia con una runa.' }),
        h('small', { text: d.stable ? `Tienes ${d.stable} en la granja de Tobías.` : 'Las criaturas que llevan un hilo de luz se pueden vincular.' }),
        h('div', { class: 'pd-row' }, [
          h('button', { class: 'pd-btn2', onClick: () => this.act.onHelp(), html: `${ICONS.book}<span>Cómo vincular</span>` }),
          h('button', { class: 'pd-btn2 pri', onClick: () => open('bestiario'), html: `${ICONS.book}<span>Bestiario ${d.seen}/${d.total}</span>` }),
        ]),
      ]);
    } else {
      const cards = game.petTeam.map((pi) => this.card(game, pi, refresh, open));
      body = h('div', { class: 'pd-cards' }, cards);
    }
    const foot = d.empty ? null : h('div', { class: 'pd-row foot' }, [
      h('button', { class: 'pd-btn2 pri', attrs: { 'aria-label': 'Equipo completo' }, onClick: () => open('equipo'), html: `${ICONS.paw}<span>Equipo</span>` }),
      h('button', { class: 'pd-btn2', onClick: () => open('granja'), html: `${ICONS.farm}<span>Granja${d.stable ? ` ${d.stable}` : ''}</span>` }),
      h('button', { class: 'pd-btn2', onClick: () => open('bestiario'), html: `${ICONS.book}<span>Bestiario ${d.seen}/${d.total}</span>` }),
    ]);
    panel.replaceChildren(head, body, ...(foot ? [foot] : []));
  }

  private card(game: Game, pi: Pets.PetInstance, refresh: () => void, open: (t?: PetTab, uid?: string) => void): HTMLElement {
    const v = petCardView(pi, { canEvolve: game.evoReady(pi), onMap: game.mapPets.some((u) => u.uid === pi.uid) });
    const needsCare = v.ko || v.hp < v.hpMax;
    const pending = pi.pendingMoves.length > 0 || pi.pendingEvolution;
    let action: HTMLElement | null = null;
    if (v.tags.includes('evoluciona')) action = h('button', { class: 'pd-act evo', html: `${ICONS.dna}<span>Evolucionar</span>`, onClick: () => open('evoluciones', pi.uid) });
    else if (v.ko || needsCare) {
      const it = game.petCureItems(pi)[0];
      action = h('button', {
        class: `pd-act ${v.ko ? 'ko' : 'heal'}`, html: `${ICONS.medkit}<span>${v.ko ? 'Revivir' : 'Curar'}</span>`,
        onClick: () => {
          if (!it) { this.act.say(v.ko ? 'No tienes objetos para revivirla.' : 'No tienes pociones ni vendajes.', 'warn'); open('equipo', pi.uid); return; }
          const err = game.useItemOnPet(it.uid, pi.uid);
          this.act.say(err ?? `${getItem(it.id)?.name ?? 'Objeto'}: ${Pets.petName(pi)} ${v.ko ? 'se levanta' : 'se recupera'}.`, err ? 'warn' : 'good');
          refresh();
        },
      });
    } else if (pending) action = h('button', { class: 'pd-act new', html: `${ICONS.star}<span>Novedad</span>`, onClick: () => open('equipo', pi.uid) });
    const sp = Pets.getSpecies(pi.species);
    return h('div', { class: `pd-card${v.ko ? ' ko' : ''}` }, [
      h('button', { class: 'pd-face', attrs: { 'aria-label': `Ficha de ${v.name}` }, onClick: () => open('equipo', pi.uid) }, [
        frame(pi, 'm'),
        pending || v.tags.includes('evoluciona') ? h('span', { class: 'pd-dot in-card' }) : null,
      ]),
      h('b', { class: 'pd-name', text: v.name }),
      h('small', { class: 'pd-sub', text: `Nv ${v.level} · ${sp.name === v.name ? this.stateText(v) : sp.name}` }),
      pvBar('hp', '', v.hpPct, `${v.hp}/${v.hpMax}`, v.ko),
      action ?? h('span', { class: 'pd-ok', text: v.tags.includes('mapa') ? 'En el mapa' : 'En forma' }),
    ]);
  }

  private stateText(v: ReturnType<typeof petCardView>): string { return v.ko ? 'herida' : 'en forma'; }
}
