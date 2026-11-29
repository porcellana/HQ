/**
 * Ceremonia de EVOLUCIÓN (v0.25): escena 3D propia, saltable con un toque.
 *   intro (el mundo se atenúa, la mascota se eleva) → carga (capullo de hélices de luz, anillos de runas,
 *   partículas) → transformación (silueta de luz que crece; la malla cambia en el pico del destello)
 *   → destello radial → revelación (pose de presentación + ficha compacta «antes → después»).
 * La lógica ya está resuelta (`Game.requestEvolution`); aquí sólo se pone en escena.
 */
import { PET_MOVES } from '@/data/registry';
import type { SfxId } from '@/game/game';
import type { EvolveResult, PetInstance } from '@/game/pets/pets';
import * as Pets from '@/game/pets/pets';
import { easeOut } from '@/gfx/world3d/capture3d';
import { EvoStage, evoFrame, evoStyle, evoTimeline, statArrow, type EvoFrame, type EvoMode, type EvoStyle } from '@/gfx/world3d/evo3d';
import { beastRig, type Rig } from '@/gfx/world3d/models';
import { extent } from '@/gfx/world3d/studio';
import type { V3 } from '@/gfx/world3d/capture3d';
import { STAT_KEYS, STAT_NAME } from '@/game/pets/evolution';
import { h } from './dom';
import './evo.css';

export interface EvoOpts {
  mode: EvoMode;
  /** Calidad baja: menos partículas y sin hélice doble. */
  low: boolean;
  sfx(id: SfxId): void;
  vibrate(ms: number): void;
}

interface Mote { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; col: string; grav: number }

let glowSprite: HTMLCanvasElement | null = null;
function sprite(): HTMLCanvasElement {
  if (!glowSprite) {
    glowSprite = document.createElement('canvas');
    glowSprite.width = glowSprite.height = 32;
    const c = glowSprite.getContext('2d')!;
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
  }
  return glowSprite;
}

function fitOf(rig: Rig): number {
  return Math.min(2.2, 1.3 / Math.pow(extent(rig), 0.75));
}

/** Tinte de una partícula: mezcla de la paleta. */
function tint(c: HTMLCanvasElement, color: string, key: Map<string, HTMLCanvasElement>): HTMLCanvasElement {
  let t = key.get(color);
  if (!t) {
    t = document.createElement('canvas');
    t.width = t.height = 32;
    const x = t.getContext('2d')!;
    x.drawImage(c, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, 32, 32);
    key.set(color, t);
  }
  return t;
}

/** Reproduce la ceremonia y resuelve al cerrar la ficha final. */
export function playEvolution(parent: HTMLElement, res: EvolveResult, pet: Pick<PetInstance, 'nickname' | 'level' | 'shiny'>, opts: EvoOpts): Promise<void> {
  const root = (parent.closest('#ui') as HTMLElement | null) ?? document.getElementById('ui') ?? parent;
  return new Promise((resolve) => {
    const to = res.to;
    const name = Pets.petName({ nickname: pet.nickname, species: to.id } as PetInstance);
    const fromName = pet.nickname ?? res.from.name;
    const style: EvoStyle = evoStyle(to.type, to.rarity, res.special, !!pet.shiny);
    const mode: EvoMode = opts.mode;
    const tl = evoTimeline(mode, style.spect);
    const size = Math.min(520, Math.round(Math.min(window.innerWidth, window.innerHeight * 0.62, 460) * Math.min(2, window.devicePixelRatio || 1)));

    let stage: EvoStage | null = null;
    try { stage = new EvoStage(size); } catch { stage = null; }

    const back = h('canvas', { class: 'evo3-layer' });
    const front = h('canvas', { class: 'evo3-layer' });
    for (const c of [back, front]) { c.width = size; c.height = size; }
    const flash = h('div', { class: 'evo3-flash' });
    const cap = h('div', { class: 'evo3-cap', text: `¡${fromName} está evolucionando!` });
    const skip = h('div', { class: 'evo3-skip', text: 'Toca para saltar' });
    if (stage) stage.canvas.className = 'evo3-layer';
    const box = h('div', { class: 'evo3-stage' }, [back, ...(stage ? [stage.canvas] : []), front]);
    const card = h('div', { class: `evo3-card${style.special ? ' special' : style.spect >= 2 ? ' epic' : ''}` });
    const overlay = h('div', { class: 'evo3-back' }, [box, cap, skip, flash, card]);
    root.append(overlay);

    const rigFrom = beastRig(res.from.look.shape, Pets.lookOf(res.from, pet.shiny));
    const rigTo = beastRig(to.look.shape, Pets.lookOf(to, pet.shiny));
    const fitFrom = fitOf(rigFrom), fitTo = fitOf(rigTo);
    const bctx = back.getContext('2d')!;
    const fctx = front.getContext('2d')!;
    const tints = new Map<string, HTMLCanvasElement>();
    const motes: Mote[] = [];
    const rnd = Math.random;
    const maxMotes = (opts.low ? 0.5 : 1) * (mode === 'corta' ? 0.6 : 1) * 160;

    const spawn = (f: EvoFrame, n: number) => {
      for (let i = 0; i < n && motes.length < maxMotes; i++) {
        const a = rnd() * Math.PI * 2;
        const col = style.palette[rnd() < 0.4 ? 0 : 1];
        const base = { age: 0, grav: 0, col, size: 0.07 + rnd() * 0.1 };
        if (style.motion === 'swirl') motes.push({ ...base, x: Math.cos(a) * 1.5, y: 0.1 + rnd() * 0.5, z: Math.sin(a) * 1.5, vx: -Math.sin(a) * 1.3, vy: 0.7, vz: Math.cos(a) * 1.3, life: 1.6 });
        else if (style.motion === 'burst') motes.push({ ...base, x: (rnd() - 0.5) * 0.5, y: 0.9 + rnd() * 0.5, z: (rnd() - 0.5) * 0.5, vx: Math.cos(a) * 2.6, vy: (rnd() - 0.4) * 2.4, vz: Math.sin(a) * 2.6, life: 0.5, size: base.size * 0.7 });
        else if (style.motion === 'drift') motes.push({ ...base, x: Math.cos(a) * (0.5 + rnd()), y: 0.1 + rnd() * 1.6, z: Math.sin(a) * (0.5 + rnd()), vx: (rnd() - 0.5) * 0.3, vy: 0.25 + rnd() * 0.3, vz: (rnd() - 0.5) * 0.3, life: 2.4 });
        else { const r = 0.5 + rnd() * 0.7; motes.push({ ...base, x: Math.cos(a) * r, y: 0.05, z: Math.sin(a) * r, vx: -Math.cos(a) * 0.25, vy: 1.1 + rnd() * 1.4, vz: -Math.sin(a) * 0.25, life: 1.8 }); }
      }
      void f;
    };
    const confettiBurst = () => {
      const n = (opts.low ? 24 : 60) * (1 + (style.spect >= 2 ? 0.6 : 0));
      for (let i = 0; i < n && motes.length < maxMotes + 80; i++) {
        const a = (i / n) * Math.PI * 2 + rnd() * 0.3, sp = 1.4 + rnd() * 2.4;
        motes.push({ x: 0, y: 0.9, z: 0, vx: Math.cos(a) * sp, vy: 1 + rnd() * 2.2, vz: Math.sin(a) * sp * 0.6, age: 0, life: 1.1 + rnd() * 0.8, size: 0.06 + rnd() * 0.09, col: style.palette[i % 3]!, grav: 3.2 });
      }
    };

    // ---- guion de sonidos y vibración (una sola vez cada uno)
    const T1 = tl.intro, T2 = T1 + tl.charge, T3 = T2 + tl.morph;
    const cues: Array<{ at: number; fn: () => void; done: boolean }> = [
      { at: 0, fn: () => opts.sfx('evo_inicio'), done: false },
      { at: T1, fn: () => { opts.sfx('evo_crece'); cap.textContent = `${fromName} brilla con fuerza...`; }, done: false },
      { at: T2 + tl.morph * 0.5, fn: () => { opts.sfx('evo_destello'); opts.vibrate(70); }, done: false },
      { at: T3, fn: () => { opts.sfx(style.spect >= 2 ? 'evo_epico' : 'evo_final'); opts.vibrate(style.special ? 160 : 90); confettiBurst(); cap.textContent = `¡${fromName} ha evolucionado en ${to.name}!`; }, done: false },
    ];

    let t = 0;
    let last = performance.now();
    let skipped = false;
    let raf = 0;
    let revealed = false;
    let closed = false;
    let center: [number, number] = [size / 2, size * 0.5];

    const reveal = () => {
      if (revealed) return;
      revealed = true;
      skip.classList.remove('show');
      const rows = STAT_KEYS.map((k) => {
        const a = statArrow(res.before[k], res.after[k]);
        return h('div', { class: 'evo3-stat' }, [h('small', { text: STAT_NAME[k] }), h('b', { text: `${res.before[k]} → ${res.after[k]}` }), h('i', { class: a.cls, text: a.text })]);
      });
      const chips: HTMLElement[] = [];
      if (res.from.type !== to.type) chips.push(h('span', { class: 'evo3-chip type', text: `Tipo: ${res.from.type} → ${to.type}` }));
      for (const m of res.learned) chips.push(h('span', { class: 'evo3-chip new', text: `🆕 ${PET_MOVES.get(m)?.icon ?? ''} ${PET_MOVES.get(m)?.name ?? m}${Pets.getSpecies(to.id).learnset.at(-1)?.move === m && res.special ? ' (firma)' : ''}` }));
      for (const m of res.pending) chips.push(h('span', { class: 'evo3-chip wait', text: `${PET_MOVES.get(m)?.name ?? m}: elige qué olvidar` }));
      if (to.passive && to.passive.id !== res.from.passive?.id) chips.push(h('span', { class: 'evo3-chip pas', text: `Pasiva: ${to.passive.name}` }));
      if (res.healed > 0) chips.push(h('span', { class: 'evo3-chip heal', text: `💚 +${res.healed} PV` }));
      if (res.bondGain > 0) chips.push(h('span', { class: 'evo3-chip bond', text: `💖 +${res.bondGain} vínculo` }));
      const ok = h('button', { class: 'primary evo3-ok', text: 'Genial', onClick: () => close() });
      card.replaceChildren(
        h('div', { class: 'evo3-name' }, [h('b', { text: `${pet.shiny ? '✨ ' : ''}${name}` }), h('small', { text: `${pet.nickname ? `${to.name} · ` : ''}Nv ${pet.level}${res.special ? ' · Forma especial' : ''}` })]),
        h('div', { class: 'evo3-stats' }, rows),
        h('div', { class: 'evo3-chips' }, chips),
        ok,
      );
      requestAnimationFrame(() => card.classList.add('show'));
    };

    const close = () => {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(raf);
      stage?.destroy();
      overlay.remove();
      resolve();
    };

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (skipped) t = Math.max(t, tl.total + 0.2); else t += dt;
      for (const c of cues) {
        if (!c.done && t >= c.at && !(skipped && c.at < T3)) { c.done = true; c.fn(); }
        else if (!c.done && skipped && c.at < T3) c.done = true;
      }
      const f = evoFrame(tl, t);
      if (f.phase === 'reveal') reveal();
      if (f.phase === 'reveal' && skipped && !cues[3]!.done) cues[3]!.done = true;
      cap.style.opacity = f.phase === 'reveal' && revealed ? '0' : '1';
      overlay.style.setProperty('--evo-dim', `${0.55 + 0.4 * f.dim}`);
      flash.style.opacity = `${Math.min(1, f.flash)}`;
      flash.style.background = `radial-gradient(circle at 50% 38%, #fff 0%, ${style.palette[0]} 35%, rgba(255,255,255,0) 80%)`;
      // 3D
      stage?.draw({ rig: f.showNew ? rigTo : rigFrom, fit: f.showNew ? fitTo : fitFrom, f, style, time: t, cheer: f.phase === 'burst' || f.phase === 'reveal' ? Math.min(1, (t - T3) * 2) * (0.6 + 0.4 * Math.sin(t * 5)) : 0 });
      if (stage) center = [stage.project([0, 0.9 + f.lift, 0])[0], stage.project([0, 0.9 + f.lift, 0])[1]];
      // 2D: fondo (brillo, rayos, disco de suelo)
      bctx.clearRect(0, 0, size, size);
      bctx.globalCompositeOperation = 'lighter';
      const [cx, cy] = center;
      const R = size * (0.32 + 0.3 * f.glow);
      const g = bctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, hexA(style.palette[0], 0.55 * f.glow));
      g.addColorStop(0.45, hexA(style.palette[1], 0.32 * f.glow));
      g.addColorStop(1, hexA(style.palette[2], 0));
      bctx.fillStyle = g;
      bctx.fillRect(0, 0, size, size);
      if (f.rays > 0.02) {
        const n = opts.low ? 8 : 14;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + t * 0.35, w = 0.09 + 0.05 * Math.sin(t * 2 + i);
          bctx.beginPath();
          bctx.moveTo(cx, cy);
          bctx.lineTo(cx + Math.cos(a - w) * size, cy + Math.sin(a - w) * size);
          bctx.lineTo(cx + Math.cos(a + w) * size, cy + Math.sin(a + w) * size);
          bctx.closePath();
          bctx.fillStyle = hexA(style.palette[i % 2]!, 0.14 * f.rays);
          bctx.fill();
        }
      }
      if (stage) {
        const [gx, gy] = stage.project([0, 0.02, 0]);
        const gr = size * 0.3;
        bctx.save();
        bctx.translate(gx, gy);
        bctx.scale(1, 0.32);
        const gg = bctx.createRadialGradient(0, 0, 0, 0, 0, gr);
        gg.addColorStop(0, hexA(style.palette[0], 0.5 * Math.max(f.glow, 0.2)));
        gg.addColorStop(1, hexA(style.palette[1], 0));
        bctx.fillStyle = gg;
        bctx.beginPath();
        bctx.arc(0, 0, gr, 0, Math.PI * 2);
        bctx.fill();
        bctx.restore();
      }
      bctx.globalCompositeOperation = 'source-over';
      // 2D: partículas
      fctx.clearRect(0, 0, size, size);
      fctx.globalCompositeOperation = 'lighter';
      spawn(f, Math.round(f.emit * style.motes * dt * 1.2 + (rnd() < (f.emit * style.motes * dt * 1.2) % 1 ? 1 : 0)));
      const sp = sprite();
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i]!;
        m.age += dt;
        if (m.age >= m.life) { motes.splice(i, 1); continue; }
        if (style.motion === 'swirl' && m.grav === 0) { const r = Math.hypot(m.x, m.z) || 1; m.vx += (-m.x / r) * 1.8 * dt; m.vz += (-m.z / r) * 1.8 * dt; }
        m.vy -= m.grav * dt;
        m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
        if (!stage) continue;
        const [px, py, w] = stage.project([m.x, m.y + f.lift * 0.4, m.z] as V3);
        const k = m.age / m.life;
        const s = (m.size * size * 0.62) / (w * 0.5) * (1 - 0.5 * k);
        fctx.globalAlpha = Math.min(1, (1 - k) * 1.6) * Math.min(1, k * 8);
        fctx.drawImage(tint(sp, m.col, tints), px - s, py - s, s * 2, s * 2);
      }
      fctx.globalAlpha = 1;
      fctx.globalCompositeOperation = 'source-over';
      if (f.phase === 'reveal' && t > T3 + 0.2 + tl.burst * 0 && skipped) skip.classList.remove('show');
    };

    if (mode === 'sin') skipped = true;
    else setTimeout(() => skip.classList.add('show'), 600);
    overlay.addEventListener('pointerdown', (ev) => {
      if (!revealed && (ev.target as HTMLElement).closest('.evo3-card') === null) skipped = true;
    });
    frame();
    // Si la pestaña no pinta fotogramas, no nos quedamos colgados.
    setTimeout(() => { if (!revealed) skipped = true; }, (tl.total + 8) * 1000);
  });
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}
void easeOut;
