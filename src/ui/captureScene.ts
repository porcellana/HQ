/**
 * Director de la cinemática de CAPTURA (v0.21.1). La lógica ya está resuelta (`pets/capture.ts`,
 * evento `capture` de la batalla): aquí sólo se pone en escena, en 3D y saltable con un toque.
 *
 *   preparación → lanzamiento (arco con estela) → absorción (la bestia se vuelve luz y entra en la runa)
 *   → caída y sacudidas (1-3, con tic y brillo creciente) → éxito (destello, anillo de runas, confeti,
 *   la runa se abre y sale la mascota + ficha) / fallo (la runa estalla y la bestia se enfada).
 *
 * El director no dibuja: rellena un `CaptureView` (piezas 3D, destellos, luces, cámara) que la escena
 * de batalla vuelca en `Battle3D` cada fotograma.
 */
import { PET_SPECIES } from '@/data/registry';
import { PET_TYPE_MAP } from '@/data/registry';
import type { SfxId } from '@/game/game';
import { captureStyle, captureTimeline, confetti, dropHeight, easeInOut, easeOut, lidMatrix, orbArc, orbMatrix, orbMeshes, pulseGlow, runeRingMesh, runeRingPoint, shakeRoll, shardMesh, spiralMote, tensionLight, type CaptureMode, type CaptureStyle, type PropDraw, type Sprite8, type V3 } from '@/gfx/world3d/capture3d';
import { count, type Fx3D } from '@/gfx/world3d/fx3d';
import { hexRgb } from '@/gfx/world3d/mesh';
import { trs, mul, scaleXYZ, translate, type Mat4 } from '@/gfx/world3d/mat';
import type { AnimState } from '@/gfx/world3d/anim';
import type { Light } from '@/gfx/world3d/terrain';
import type { Rig } from '@/gfx/world3d/models';
import type { UnitDraw } from '@/gfx/world3d/battle3d';
import type { BattleEvent } from '@/game/battle/battle';
import * as Pets from '@/game/pets/pets';
import { stageName } from '@/game/pets/capture';
import { speciesPortrait } from '@/gfx/world3d/studio';
import { h } from './dom';
import './capture.css';

type CaptureEv = Extract<BattleEvent, { t: 'capture' }>;

/** Lo que la escena de batalla dibuja de más durante la cinemática (se reconstruye cada fotograma). */
export interface CaptureView {
  props: PropDraw[];
  sprites: Sprite8[];
  lights: Light[];
  units: UnitDraw[];
  camYaw: number; camDx: number; camDd: number;
  /** Atenuación 0..1 de los combatientes que no participan. */
  dim: number;
  hideLabels: boolean;
}

/** Parte de una unidad de la escena que el director puede manipular. */
export interface FoeRef {
  dissolve: number; alpha: number; dead: boolean; flash: number; shake: number;
  aura?: string | undefined; dissolveCol?: string | undefined;
  /** Posición de los pies en el mundo. */
  wx: number; wz: number;
}

export interface CaptureHost {
  fx: Fx3D;
  root: HTMLElement;
  mode: CaptureMode;
  /** Calidad baja: sin luces dinámicas ni tanto adorno. */
  low: boolean;
  classId: string;
  foe: FoeRef;
  rarity: 'comun' | 'raro' | 'epico';
  tween(s: number, fn: (k: number) => void): Promise<void>;
  sfx(id: SfxId, rate?: number): void;
  vibrate(ms: number): void;
  say(text: string, hold?: number): void;
  shake(mag: number, t: number): void;
  flash(v: number): void;
  /** Punto del cuerpo (mundo) de un combatiente. */
  body(id: string, frac: number): V3;
  anim(id: string, st: AnimState, dur: number): void;
  petRig(species: string, shiny: boolean): Rig;
  /** Mueve la mascota recién vinculada entre equipo y granja; actualiza el resultado de la batalla. */
  sync(): void;
  /** Referencias del juego para la ficha. */
  pets: Pets.PetsState;
  /** El ajuste de calidad de partículas. */
  vibrateOn: boolean;
}

const RES_CHIP = { equipo: 'En tu equipo', granja: 'En la granja de Tobías', lleno: 'Sin sitio' } as const;

export class CaptureDirector {
  private skipped = false;
  private done = false;
  readonly style: CaptureStyle;
  private t = 0;
  // Estado dibujable
  private orb = { vis: false, x: 0, y: 0, z: 0, roll: 0, spin: 0, scale: 1, open: 0, glow: 0, alpha: 1 };
  private pet = { vis: false, x: 0, y: 0, z: 0, scale: 0, rig: null as Rig | null };
  private ring = { k: -1, x: 0, z: 0, color: '#fff', scale: 1 };
  private holdRing = { vis: false, x: 0, z: 0, scale: 0 };
  private cam = { k: 0, yaw: 0, dx: 0, dd: 0 };
  private dimK = 0;
  private threads = { k: -1, from: [0, 0, 0] as V3 };
  private absorb = { k: -1, from: [0, 0, 0] as V3, to: [0, 0, 0] as V3 };
  private shards: Array<{ p: V3; v: V3; rot: number; rv: number; mesh: Float32Array; age: number }> = [];
  private orbit = false;
  private cardEl: HTMLElement | null = null;
  private skipBtn: HTMLElement | null = null;
  private resolveCard: (() => void) | null = null;
  private tapFn: (() => void) | null = null;

  constructor(private readonly host: CaptureHost, private readonly ev: CaptureEv) {
    const sp = PET_SPECIES.get(ev.species);
    this.style = captureStyle(host.classId, sp?.type ?? 'luz', host.rarity, ev.shiny);
  }

  /** Un toque durante la cinemática la salta al resultado. */
  skip(): void {
    this.skipped = true;
  }
  get active(): boolean {
    return !this.done;
  }

  private tw(s: number, fn: (k: number) => void): Promise<void> {
    if (this.skipped) {
      fn(1);
      return Promise.resolve();
    }
    return this.host.tween(s, fn);
  }
  private async wait(s: number): Promise<void> {
    await this.tw(s, () => void 0);
  }
  private density(): number {
    return this.host.fx.density * (this.host.low ? 0.5 : 1);
  }
  private sfx(id: SfxId, rate?: number): void {
    if (!this.skipped) this.host.sfx(id, rate);
  }

  // =================================================================== guion
  async run(): Promise<void> {
    const { host, ev } = this;
    const mode = host.mode;
    const tl = captureTimeline(ev.shakes, mode);
    const sp = PET_SPECIES.get(ev.species);
    const name = sp?.name ?? 'la bestia';
    const color = this.style.palette[1];
    const foeId = ev.to;
    const feet: V3 = [host.foe.wx, 0, host.foe.wz];
    if (mode === 'sin') {
      host.anim('player', 'cast', 0.5);
      await this.tw(0.5, () => void 0);
      this.banner(ev.success);
      if (ev.success) await this.successCard(name);
      else { host.foe.flash = 1; await this.hold(1.6); }
      this.unbanner();
      this.finish();
      return;
    }
    this.skipBtn = h('div', { class: 'cap-skip', text: 'Toca para saltar' });
    host.root.append(this.skipBtn);
    window.setTimeout(() => this.skipBtn?.classList.add('show'), 50);
    // Un toque en cualquier parte salta la animación.
    this.tapFn = () => this.skip();
    host.root.addEventListener('pointerdown', this.tapFn);

    // ---------------------------------------------------------- preparación
    const hand = (): V3 => {
      const b = host.body('player', 0.82);
      return [b[0] - 0.3, b[1] + 0.26, b[2]];
    };
    const beast = (): V3 => host.body(foeId, 0.55);
    const b0 = beast();
    const camDx = (b0[0] - 18) * 0.5, camYaw = -0.14, camDd = -0.05;
    host.anim('player', 'cast', tl.prep + 0.25);
    this.orb.vis = true;
    this.orbit = true;
    this.holdRing.vis = this.style.kind === 'runa';
    this.sfx('cap_lanza', 0.8);
    const tremble = 0.3 + Math.min(0.5, ev.chance * 0.6);
    await this.tw(tl.prep, (k) => {
      const e = easeInOut(k);
      this.cam = { k: e, yaw: camYaw, dx: camDx, dd: camDd };
      this.dimK = e;
      const p = hand();
      this.orb.x = p[0]; this.orb.y = p[1] + Math.sin(this.t * 4) * 0.02; this.orb.z = p[2];
      this.orb.scale = easeOut(k);
      this.orb.spin = this.t * (2.4 + k * 3);
      this.orb.glow = 0.4 + k * 0.5;
      this.holdRing.x = host.body('player', 0)[0];
      this.holdRing.z = host.body('player', 0)[2];
      this.holdRing.scale = easeOut(k) * 0.62;
      host.foe.shake = Math.max(host.foe.shake, tremble * (0.4 + 0.6 * k));
    });

    // ------------------------------------------------------------ lanzamiento
    this.sfx('whoosh');
    this.orbit = false;
    const from = hand();
    host.anim('player', 'attack', tl.throwT + 0.1);
    this.threads.k = 0;
    this.threads.from = from;
    const target = (): V3 => host.body(foeId, 0.6);
    await this.tw(tl.throwT, (k) => {
      const p = orbArc(k, from, target(), 0.9);
      this.orb.x = p[0]; this.orb.y = p[1]; this.orb.z = p[2];
      this.orb.spin = this.t * 14;
      this.orb.roll = k * 5;
      this.threads.k = k;
      host.foe.shake = Math.max(host.foe.shake, tremble);
      this.trail(p, k);
    });
    this.threads.k = -1;
    // Impacto: destello suave y la bestia entra en luz.
    const hit = target();
    this.burst(hit, 14, 0.9);
    this.glowFlash(hit, 1.4, this.style.palette[0], 0.25);
    host.flash(0.45);
    host.shake(2.5, 0.2);
    host.vibrate(20);
    this.sfx('cap_absorbe');
    this.orb.roll = 0;

    // -------------------------------------------------------------- absorción
    host.foe.dissolveCol = color;
    host.foe.flash = 1;
    this.absorb.from = hit;
    this.absorb.k = 0;
    await this.tw(tl.absorb, (k) => {
      const c = target();
      this.absorb.from = c;
      this.absorb.to = [this.orb.x, this.orb.y, this.orb.z];
      this.absorb.k = k;
      host.foe.dissolve = Math.max(0.001, easeInOut(k));
      host.foe.shake = Math.max(host.foe.shake, 0.4 * (1 - k));
      this.orb.glow = 0.9 + k * 0.5;
      this.orb.scale = 1 + 0.18 * Math.sin(k * Math.PI);
      this.orb.spin = this.t * (8 + 10 * k);
      // La runa se desplaza suavemente hacia el centro de la bestia mientras la absorbe.
      this.orb.x += (c[0] - this.orb.x) * 0.06;
      this.orb.y += (c[1] + 0.25 - this.orb.y) * 0.06;
    });
    this.absorb.k = -1;
    host.foe.dissolve = 1;
    host.foe.alpha = 0;
    host.foe.dead = true;
    this.glowFlash([this.orb.x, this.orb.y, this.orb.z], 1.1, color, 0.3);
    this.orb.scale = 1;

    // -------------------------------------------------------------- la caída
    const ground = 0.21;
    const dropFrom: V3 = [this.orb.x, this.orb.y, this.orb.z];
    const restX = feet[0], restZ = feet[2];
    this.sfx('cap_tick', 0.7);
    this.dimK = 1;
    await this.tw(tl.drop, (k) => {
      this.orb.x = dropFrom[0] + (restX - dropFrom[0]) * easeOut(k);
      this.orb.z = dropFrom[2] + (restZ - dropFrom[2]) * easeOut(k);
      this.orb.y = dropHeight(k, dropFrom[1], ground);
      this.orb.spin += 0.15;
      this.orb.roll = (1 - k) * 0.8;
    });
    this.orb.y = ground;
    this.orb.roll = 0;
    this.dust([restX, 0.05, restZ], 8);
    host.shake(1.5, 0.12);
    this.sfx('cap_tick', 0.55);

    // ------------------------------------------------------------- sacudidas
    for (let i = 0; i < ev.shakes; i++) {
      await this.wait(tl.gap);
      this.sfx('cap_tick', 0.9 + i * 0.18);
      host.vibrate(14);
      this.sparkles([this.orb.x, this.orb.y + 0.1, this.orb.z], 6 + i * 3, this.style.light);
      await this.tw(tl.shake, (k) => {
        this.orb.roll = shakeRoll(k, 1 + i * 0.25);
        this.orb.glow = pulseGlow(i, ev.shakes, k) * 1.4;
        this.orb.x = restX + Math.sin(k * 20) * 0.01 * (1 - k);
      });
      this.orb.roll = 0;
    }
    await this.wait(tl.gap * 1.6);

    // ----------------------------------------------------------- el resultado
    const t0 = performance.now();
    this.banner(ev.success);
    if (ev.success) await this.success(name, restX, restZ, tl.result);
    else {
      await this.fail(name, restX, restZ, tl.result);
      // Al saltar, la bestia reaparece al instante: el aviso sigue ≥ 1,5 s.
      await this.hold(Math.max(0, 1.5 - (performance.now() - t0) / 1000));
    }
    this.unbanner();
    this.finish();
  }

  private bannerEl: HTMLElement | null = null;
  /** Resultado inequívoco en pantalla: «¡Capturado!» o «¡Se ha escapado!» con la probabilidad usada. */
  private banner(ok: boolean): void {
    this.unbanner();
    const pct = `Probabilidad: ${Math.round(this.ev.chance * 100)} %`;
    this.skipBtn?.remove();
    this.skipBtn = null;
    const el = h('div', { class: `cap-result ${ok ? 'ok' : 'ko'}` }, [
      h('b', { text: ok ? '¡Capturado!' : '¡Se ha escapado!' }),
      h('small', { text: ok ? pct : `${pct}${this.ev.chance >= 0.5 ? '' : ' · debilítala más'}` }),
    ]);
    this.bannerEl = el;
    this.host.root.append(el);
    requestAnimationFrame(() => el.classList.add('show'));
  }
  private unbanner(): void {
    const el = this.bannerEl;
    this.bannerEl = null;
    if (!el) return;
    el.classList.remove('show');
    window.setTimeout(() => el.remove(), 250);
  }
  /** Espera en tiempo real (no se acorta al saltar la animación). */
  private hold(s: number): Promise<void> {
    return new Promise((res) => window.setTimeout(res, s * 1000));
  }

  private finish(): void {
    if (this.tapFn) this.host.root.removeEventListener('pointerdown', this.tapFn);
    this.tapFn = null;
    this.skipBtn?.remove();
    this.skipBtn = null;
    this.done = true;
  }

  // ==================================================================== éxito
  private async success(name: string, x: number, z: number, dur: number): Promise<void> {
    const { host, ev, style } = this;
    const rich = style.spect >= 2;
    const pos: V3 = [x, 0.3, z];
    this.sfx(rich ? 'cap_exito_raro' : 'cap_exito');
    host.vibrate(rich ? 60 : 35);
    host.flash(rich ? 0.9 : 0.6);
    host.shake(3, 0.25);
    // Estallido radial, anillo de runas y confeti.
    this.ring = { k: 0, x, z, color: style.shiny ? '#ffe070' : style.palette[1], scale: 1 };
    this.burst(pos, 22 + style.spect * 8, 1.4);
    this.confetti(pos, 20 + style.spect * 14);
    this.glowFlash(pos, 2.2 + style.spect * 0.5, style.light, 0.5);
    if (style.shiny) this.starRain(pos);
    this.sfx('ding', 1.2);
    // La runa se abre; la mascota aparece pequeña y saltarina.
    const rig = host.petRig(ev.species, ev.shiny);
    this.pet.rig = rig;
    this.pet.x = x; this.pet.z = z; this.pet.y = 0.25;
    this.pet.vis = true;
    host.say(`¡${name} se une a ti!`, 2.6);
    await this.tw(dur, (k) => {
      this.ring.k = k;
      this.orb.open = easeOut(Math.min(1, k * 2.2));
      this.orb.glow = 1.8 * (1 - k * 0.4);
      const bounce = Math.abs(Math.sin(k * Math.PI * 2.2)) * (1 - k) * 0.18;
      this.pet.scale = easeOut(Math.min(1, k * 1.6)) * Math.min(0.62, 0.55 / Math.max(0.3, rig.height));
      this.pet.y = 0.25 + k * 0.1 + bounce;
      this.cam.k = 1 - 0.35 * k;
    });
    this.ring.k = -1;
    await this.successCard(name);
    // La runa y la mascota se desvanecen.
    await this.tw(0.35, (k) => {
      this.pet.scale *= 1 - k * 0.3;
      this.orb.scale = 1 - k;
      this.dimK = 1 - k;
      this.cam.k = (1 - 0.35) * (1 - k);
    });
    this.sparkles([x, 0.3, z], 10, style.light);
    this.pet.vis = false;
    this.orb.vis = false;
  }

  private async successCard(name: string): Promise<void> {
    const { host, ev } = this;
    const sp = PET_SPECIES.get(ev.species);
    const pets = host.pets;
    const uid = ev.uid;
    const inst = uid ? Pets.findPet(pets, uid) : null;
    const where = ev.where ?? 'equipo';
    const tdef = sp ? PET_TYPE_MAP.get(sp.type) : undefined;
    const rare = this.style.spect >= 2;
    await new Promise<void>((res) => {
      this.resolveCard = res;
      const note = h('div', { class: 'cap-note', text: where === 'lleno' ? 'La granja está llena: vuelve a la naturaleza.' : where === 'granja' ? 'Equipo completo: va a la granja de Tobías.' : 'Ya forma parte de tu equipo.' });
      const place = h('span', { class: 'cap-chip', text: RES_CHIP[where] });
      const title = h('div', { class: 'cap-name', text: inst ? Pets.petName(inst) : name });
      const toggle = h('button', { class: 'cap-btn', text: where === 'equipo' ? 'Enviar a la granja' : 'Poner en el equipo' });
      const rename = h('button', { class: 'cap-btn', text: 'Renombrar' });
      const ok = h('button', { class: 'cap-btn primary', text: 'Continuar' });
      const refresh = (): void => {
        if (!inst) return;
        const inTeam = pets.team.some((p) => p.uid === inst.uid);
        place.textContent = inTeam ? RES_CHIP.equipo : RES_CHIP.granja;
        toggle.textContent = inTeam ? 'Enviar a la granja' : 'Poner en el equipo';
        note.textContent = inTeam ? 'Ya forma parte de tu equipo.' : pets.team.length >= Pets.PET_TEAM_MAX ? 'Equipo completo: está en la granja de Tobías.' : 'Descansa en la granja de Tobías.';
        title.textContent = Pets.petName(inst);
        host.sync();
      };
      toggle.addEventListener('click', () => {
        if (!inst) return;
        const inTeam = pets.team.some((p) => p.uid === inst.uid);
        const err = inTeam ? Pets.depositPet(pets, inst.uid, Date.now()) : Pets.withdrawPet(pets, inst.uid);
        if (err) note.textContent = err;
        else refresh();
      });
      rename.addEventListener('click', () => {
        if (!inst) return;
        const input = h('input', { class: 'cap-input', attrs: { type: 'text', maxlength: '16', placeholder: 'Nuevo nombre', value: inst.nickname ?? '' } });
        const save = h('button', { class: 'cap-btn primary', text: 'Guardar' });
        const row = h('div', { class: 'cap-row' }, [input, save]);
        note.replaceWith(row);
        input.focus();
        const commit = (): void => {
          const v = input.value.trim().slice(0, 16);
          if (v) inst.nickname = v; else delete inst.nickname;
          row.replaceWith(note);
          refresh();
        };
        save.addEventListener('click', commit);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); });
      });
      if (where === 'lleno' || !inst) {
        toggle.setAttribute('disabled', 'true');
        rename.setAttribute('disabled', 'true');
      }
      ok.addEventListener('click', () => {
        card.classList.remove('show');
        window.setTimeout(() => card.remove(), 220);
        this.cardEl = null;
        this.resolveCard = null;
        res();
      });
      const stars = '★'.repeat(sp?.rarity === 'epico' ? 3 : sp?.rarity === 'raro' ? 2 : 1);
      const card = h('div', { class: `cap-card${rare ? ' rare' : ''}${ev.shiny ? ' shiny' : ''}` }, [
        h('div', { class: 'cap-top' }, [
          sp ? speciesPortrait(sp.id, 'cap-pic') : h('div'),
          h('div', { class: 'cap-info' }, [
            title,
            h('div', { class: 'cap-sub' }, [
              h('span', { text: `Nv ${ev.level}` }),
              h('span', { text: sp ? stageName(sp.stage) : '' }),
              h('span', { text: tdef ? `${tdef.icon} ${tdef.name}` : '' }),
              h('span', { class: 'cap-stars', text: ev.shiny ? `✨ ${stars}` : stars }),
            ]),
            place,
          ]),
        ]),
        note,
        h('div', { class: 'cap-row' }, [toggle, rename, ok]),
      ]);
      this.cardEl = card;
      host.root.append(card);
      requestAnimationFrame(() => card.classList.add('show'));
    });
  }

  // ===================================================================== fallo
  private async fail(name: string, x: number, z: number, dur: number): Promise<void> {
    const { host, style } = this;
    // La runa vibra, se agrieta y estalla en pedazos.
    this.sfx('cap_rompe');
    host.vibrate(40);
    await this.tw(0.22 * (dur > 0.6 ? 1 : 0.7), (k) => {
      this.orb.roll = Math.sin(k * 60) * 0.35;
      this.orb.glow = 1.6 + k;
      this.orb.scale = 1 + k * 0.25;
    });
    this.orb.vis = false;
    const p: V3 = [x, 0.25, z];
    for (let i = 0; i < (host.low ? 5 : 9); i++) {
      const a = (i / 9) * Math.PI * 2 + i * 0.7;
      this.shards.push({ p: [x, 0.25, z], v: [Math.cos(a) * (1.2 + (i % 3) * 0.5), 1.8 + (i % 4) * 0.6, Math.sin(a) * 0.9], rot: a, rv: 6 + i, mesh: shardMesh(style, i), age: 0 });
    }
    this.burst(p, 18, 1.1, '#ff9a80');
    this.glowFlash(p, 1.7, '#ffd0b0', 0.3);
    host.flash(0.55);
    host.shake(5, 0.35);
    // La bestia reaparece con un estallido y se enfada (aura roja).
    const f = host.foe;
    f.dead = false;
    f.alpha = 1;
    f.dissolve = 0.999;
    host.anim(this.ev.to, 'attack', 0.8);
    f.aura = '#ff3030';
    f.dissolveCol = '#ff6040';
    await this.tw(Math.max(0.3, dur * 0.5), (k) => {
      f.dissolve = Math.max(0, 1 - easeOut(k));
      f.flash = Math.max(f.flash, (1 - k) * 0.8);
      this.dimK = 1 - k;
      this.cam.k = 1 - k * 0.8;
    });
    f.dissolve = 0;
    this.sparkles(host.body(this.ev.to, 0.5), 10, '#ff5030');
    host.say(`¡${name} está furiosa!`, 1.6);
    host.vibrate(25);
    await this.wait(Math.max(0.35, dur * 0.4));
    f.aura = undefined;
    this.cam.k = 0;
    this.orb.vis = false;
  }

  // =============================================================== partículas
  private fxp(p: V3, o: { v?: V3; life: number; s0: number; s1?: number; a?: number; color: string; gy?: number; drag?: number }): void {
    this.host.fx.spawn({ x: p[0], y: p[1], z: p[2], vx: o.v?.[0] ?? 0, vy: o.v?.[1] ?? 0, vz: o.v?.[2] ?? 0, life: o.life, s0: o.s0, s1: o.s1 ?? 0.02, a: o.a ?? 0.9, color: o.color, gy: o.gy ?? 0, drag: o.drag ?? 0 });
  }
  private pal(i: number): string {
    return this.style.palette[i % 3]!;
  }
  /** Estela del lanzamiento: motas del color del tipo y de la runa. */
  private trail(p: V3, k: number): void {
    const d = this.density();
    const n = count(3, d);
    for (let i = 0; i < n; i++) {
      this.fxp([p[0] + (Math.random() - 0.5) * 0.06, p[1] + (Math.random() - 0.5) * 0.06, p[2]], { v: [(Math.random() - 0.5) * 0.4, (Math.random() - 0.3) * 0.5, (Math.random() - 0.5) * 0.3], life: 0.45 + Math.random() * 0.25, s0: 0.16 + 0.1 * k, s1: 0.02, color: i % 2 ? this.style.light : this.pal(Math.floor(Math.random() * 3)) });
    }
  }
  private burst(p: V3, n: number, power: number, tint?: string): void {
    const k = count(n, this.density());
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2 + Math.random() * 0.3;
      const s = (1 + Math.random() * 1.8) * power;
      this.fxp(p, { v: [Math.cos(a) * s, (Math.random() - 0.3) * s * 0.9, Math.sin(a) * s * 0.5], life: 0.45 + Math.random() * 0.4, s0: 0.14 + Math.random() * 0.1, color: tint && i % 2 ? tint : this.pal(i), drag: 2.4 });
    }
  }
  private glowFlash(p: V3, size: number, color: string, life: number): void {
    this.fxp(p, { life, s0: size * 0.5, s1: size, a: 0.8, color });
    this.fxp(p, { life: life * 1.5, s0: size * 0.3, s1: size * 1.6, a: 0.3, color: '#ffffff' });
  }
  private dust(p: V3, n: number): void {
    for (let i = 0; i < count(n, this.density()); i++) {
      const a = Math.random() * Math.PI * 2;
      this.fxp(p, { v: [Math.cos(a) * 0.9, 0.3 + Math.random() * 0.3, Math.sin(a) * 0.5], life: 0.45, s0: 0.1, s1: 0.32, a: 0.3, color: '#d8cfc0', drag: 3 });
    }
  }
  private sparkles(p: V3, n: number, color: string): void {
    for (let i = 0; i < count(n, this.density()); i++) {
      const a = Math.random() * Math.PI * 2;
      this.fxp(p, { v: [Math.cos(a) * 0.7, 0.6 + Math.random() * 1.1, Math.sin(a) * 0.4], life: 0.5 + Math.random() * 0.4, s0: 0.1, color: i % 2 ? '#ffffff' : color, gy: 0.5, drag: 1 });
    }
  }
  /** Confeti de estrellas de colores. */
  private confetti(p: V3, n: number): void {
    const k = count(n, this.density());
    const cols = this.style.shiny ? ['#fff2a0', '#ffd24a', '#ffffff', '#ffb02a'] : [this.pal(0), this.pal(1), this.style.light, '#ffffff', '#ffd878'];
    for (let i = 0; i < k; i++) {
      const c = confetti(i, k);
      this.fxp(p, { v: [Math.cos(c.a) * c.speed, c.up, Math.sin(c.a) * c.speed * 0.5], life: 1 + c.hue * 0.9, s0: 0.11 + c.hue * 0.06, s1: 0.04, color: cols[Math.floor(c.hue * cols.length) % cols.length]!, gy: 2.4, drag: 0.7 });
    }
  }
  /** Lluvia de destellos dorados (variocolor/brillante). */
  private starRain(p: V3): void {
    for (let i = 0; i < count(26, this.density()); i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.1;
      this.fxp([p[0] + Math.cos(a) * r, p[1] + 1.8 + Math.random() * 0.8, p[2] + Math.sin(a) * r * 0.6], { v: [0, -0.9 - Math.random(), 0], life: 1.2 + Math.random() * 0.6, s0: 0.14, s1: 0.03, color: i % 2 ? '#ffe070' : '#ffffff' });
    }
  }

  // ============================================================== dibujo / fotograma
  /** Rellena la vista del fotograma. `dt` en segundos reales. */
  build(view: CaptureView, dt: number): void {
    this.t += dt;
    const { orb, style } = this;
    const sp = view.sprites, rgb = (c: string): [number, number, number] => hexRgb(c);
    const light = rgb(style.light);
    const pal = style.palette.map(rgb) as Array<[number, number, number]>;
    view.dim = this.dimK;
    view.hideLabels = true;
    view.camYaw = this.cam.yaw * this.cam.k;
    view.camDx = this.cam.dx * this.cam.k;
    view.camDd = this.cam.dd * this.cam.k;

    if (orb.vis) {
      const meshes = orbMeshes(style);
      const base = orbMatrix(orb.x, orb.y, orb.z, orb.roll, orb.spin, orb.scale);
      view.props.push({ mesh: meshes.bottom, m: base }, { mesh: meshes.trim, m: base }, { mesh: meshes.top, m: lidMatrix(base, orb.open) });
      const g = orb.glow * orb.scale;
      // Halo pulsante del color de la rareza y núcleo blanco.
      sp.push([orb.x, orb.y, orb.z, 0.55 + g * 0.55, 0.22 + g * 0.22, light[0], light[1], light[2]]);
      sp.push([orb.x, orb.y, orb.z, 0.2 + g * 0.16, 0.45 + g * 0.2, pal[0]![0], pal[0]![1], pal[0]![2]]);
      if (!this.host.low && g > 0.35) view.lights.push(tensionLight(orb.x, orb.y, orb.z, style.light, Math.min(1.6, g * 0.9)));
      if (this.orbit) this.orbitMotes(sp, [orb.x, orb.y, orb.z], pal);
    }
    if (this.holdRing.vis && this.holdRing.scale > 0.02) {
      const r = this.holdRing;
      view.props.push({ mesh: runeRingMesh(style.palette[1]), m: trs(r.x, 0.02, r.z, this.t * 1.6, r.scale) });
    }
    if (this.threads.k >= 0 && style.kind === 'red') {
      const a = this.threads.from, b: V3 = [orb.x, orb.y, orb.z];
      for (let j = 0; j < 3; j++) for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const w = Math.sin(u * Math.PI) * 0.1 * Math.sin(this.t * 18 + j * 2.1 + u * 7);
        sp.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + w * (j - 1), a[2] + (b[2] - a[2]) * u + w * 0.6, 0.045, 0.7 * (1 - u * 0.4), light[0], light[1], light[2]]);
      }
    }
    if (this.absorb.k >= 0) {
      const n = Math.round((this.host.low ? 26 : 46) * style.absorb.amount * Math.max(0.4, this.host.fx.density));
      for (let i = 0; i < n; i++) {
        const m = spiralMote(this.absorb.k, i, this.absorb.from, this.absorb.to, style.absorb, 0.13);
        if (!m) continue;
        const c = pal[i % 3]!;
        sp.push([m.p[0], m.p[1], m.p[2], m.size, m.alpha, c[0], c[1], c[2]]);
      }
    }
    if (this.ring.k >= 0) {
      const k = this.ring.k, rc = rgb(this.ring.color);
      view.props.push({ mesh: runeRingMesh(this.ring.color), m: mul(translate(this.ring.x, 0.02, this.ring.z), mul(trs(0, 0, 0, this.t * 2.2, 1), scaleXYZ(0.2 + 2.3 * easeOut(k), 1, 0.2 + 1.5 * easeOut(k)))) });
      const N = this.host.low ? 14 : 28;
      for (let i = 0; i < N; i++) {
        const q = runeRingPoint(i, N, k, 2.2 + style.spect * 0.4, 2.4);
        sp.push([this.ring.x + q[0], q[1] + 0.05 + 0.2 * k, this.ring.z + q[2], 0.16, 0.9 * (1 - k), rc[0], rc[1], rc[2]]);
      }
      if (style.spect >= 2) {
        // Segundo anillo, más ancho y dorado: más espectáculo en raras y brillantes.
        view.props.push({ mesh: runeRingMesh('#ffd870'), m: mul(translate(this.ring.x, 0.04, this.ring.z), mul(trs(0, 0, 0, -this.t * 1.7, 1), scaleXYZ(0.1 + 3.2 * easeOut(Math.min(1, k * 1.15)), 1, 0.1 + 2 * easeOut(Math.min(1, k * 1.15))))) });
      }
    }
    if (this.pet.vis && this.pet.rig && this.pet.scale > 0.01) {
      view.units.push({
        rig: this.pet.rig, x: this.pet.x, y: this.pet.y - 0.2, z: this.pet.z, yaw: Math.PI / 2 - 0.5, scale: this.pet.scale,
        anim: { state: 'cheer', k: 0, time: this.t, walkT: this.t, walk: 0, seed: 1 },
        flash: 0, squash: 0, dissolve: 0, shadow: 0.7,
      });
      const h0 = this.pet.y;
      sp.push([this.pet.x, h0 + 0.1, this.pet.z, 0.9 * this.pet.scale + 0.3, 0.14, light[0], light[1], light[2]]);
    }
    // Esquirlas con gravedad.
    if (this.shards.length) {
      for (const s of this.shards) {
        s.age += dt;
        s.v[1] -= 6 * dt;
        s.p[0] += s.v[0] * dt; s.p[1] = Math.max(0.03, s.p[1] + s.v[1] * dt); s.p[2] += s.v[2] * dt;
        if (s.p[1] <= 0.03) { s.v[1] *= -0.3; s.v[0] *= 0.6; s.v[2] *= 0.6; s.rv *= 0.5; }
        s.rot += s.rv * dt;
        if (s.age < 1.6) view.props.push({ mesh: s.mesh, m: mul(translate(s.p[0], s.p[1], s.p[2]), trs(0, 0, 0, s.rot, Math.min(1, (1.6 - s.age) * 2))) });
      }
      this.shards = this.shards.filter((s) => s.age < 1.6);
    }
  }

  /** Motas que orbitan la runa mientras se prepara (forma según la clase). */
  private orbitMotes(sp: Sprite8[], c: V3, pal: Array<[number, number, number]>): void {
    const n = this.style.kind === 'orbe' ? 6 : this.style.kind === 'red' ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const a = this.t * 3 + (i / n) * Math.PI * 2;
      const tilt = this.style.kind === 'red' ? (i % 3) * 1.05 : 0.3;
      const r = 0.34;
      const col = pal[i % 3]!;
      sp.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * Math.sin(tilt + 0.5) * 0.9, c[2] + Math.sin(a) * r * 0.7, 0.08, 0.85, col[0], col[1], col[2]]);
    }
  }

  /** Cierra al instante (salir de la escena durante la cinemática). */
  destroy(): void {
    this.skipped = true;
    if (this.tapFn) this.host.root.removeEventListener('pointerdown', this.tapFn);
    this.tapFn = null;
    this.skipBtn?.remove();
    this.cardEl?.remove();
    this.bannerEl?.remove();
    this.bannerEl = null;
    this.resolveCard?.();
    this.done = true;
  }
}

export type { Mat4 };
