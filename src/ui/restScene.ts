/**
 * ESCENA DE DESCANSO (v0.28): campamento 3D alrededor de la hoguera (héroe, compañero y mascotas sentados),
 * el cielo pasa del atardecer a la noche estrellada y al amanecer, chispas que suben, una barrita pequeña y un
 * resultado. Se salta con un toque. Descanso corto = versión breve (sentarse y beber).
 */
import type { HumanLook, Rig } from '@/gfx/world3d/models';
import { CampStage, campEnv, restTimeline, skyClock, skyColors, turnAt, type CampMember, type RestMode } from '@/gfx/world3d/camp3d';
import { PLACE_INFO, type RestReport } from '@/game/rest/rest';
import { h } from './dom';
import './v028.css';

export interface RestSceneOpts {
  mode: RestMode;
  low: boolean;
  hero: HumanLook;
  /** Compañeros y mascotas que se sientan (rigs ya construidos). */
  members: Array<{ rig: Rig; fit: number }>;
  sfx(id: 'rest_fuego' | 'rest_fin'): void;
}

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number }

/** Reproduce la escena y resuelve al terminar (o al tocar). */
export function playRest(parent: HTMLElement, report: RestReport, opts: RestSceneOpts): Promise<void> {
  const root = (parent.closest('#ui') as HTMLElement | null) ?? document.getElementById('ui') ?? parent;
  const tl = restTimeline(report.kind, opts.mode);
  if (tl.total <= 0) return Promise.resolve();
  const indoor = report.place === 'posada' || report.place === 'casa';
  return new Promise((resolve) => {
    const dpr = Math.min(opts.low ? 1 : 1.5, window.devicePixelRatio || 1);
    const W = Math.round(window.innerWidth * dpr), H = Math.round(window.innerHeight * dpr);
    const sky = h('div', { class: 'rest-sky' });
    const stars = h('canvas', { class: 'rest-layer' });
    stars.width = W; stars.height = H;
    const fx = h('canvas', { class: 'rest-layer top' });
    fx.width = W; fx.height = H;
    let stage: CampStage | null = null;
    const ang = [3.7, 4.6, 5.4, 0.6];
    const members: CampMember[] = opts.members.slice(0, 3).map((m, i) => ({ rig: m.rig, ang: ang[i]!, r: 1.8 + (i % 2) * 0.35, sit: i === 0 && !(m.rig.style === 'beast'), fit: m.fit * 1.3, seed: i + 2 }));
    try {
      stage = new CampStage({ w: W, h: H, place: report.place, hero: opts.hero, members, ground: indoor ? '#5a4030' : report.place === 'campo' ? '#3f5a34' : '#46603a' });
    } catch { stage = null; }
    if (stage) stage.canvas.className = 'rest-layer';
    const place = PLACE_INFO[report.place];
    const label = h('div', { class: 'rest-title', text: report.kind === 'long' ? `${place.icon} Descansando…` : '☕ Un respiro…' });
    const bar = h('i');
    const prog = h('div', { class: 'rest-bar' }, [bar]);
    const result = h('div', { class: 'rest-result' });
    const skip = h('div', { class: 'rest-skip', text: 'Toca para continuar' });
    const root2 = h('div', { class: 'rest-back' }, [sky, stars, ...(stage ? [stage.canvas] : []), fx, h('div', { class: 'rest-hud' }, [label, prog, result, skip])]);
    root.append(root2);
    requestAnimationFrame(() => root2.classList.add('in'));

    const sc = stars.getContext('2d')!, fc = fx.getContext('2d')!;
    const rnd = Math.random;
    const starPts = Array.from({ length: 90 }, () => ({ x: rnd() * W, y: rnd() * H * 0.55, r: 0.6 + rnd() * 1.5, ph: rnd() * 6.28 }));
    const sparks: Spark[] = [];
    let t = 0, last = performance.now(), raf = 0, done = false, shown = false;

    const finish = (): void => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      root2.classList.remove('in');
      opts.sfx('rest_fin');
      window.setTimeout(() => { stage?.destroy(); root2.remove(); resolve(); }, 320);
    };
    root2.addEventListener('click', finish);

    const showResult = (): void => {
      shown = true;
      label.textContent = report.kind === 'long' ? '🌅 Un nuevo día' : '✔ Mejor';
      prog.style.opacity = '0';
      result.textContent = report.summary + (report.eventName ? ` · ${report.eventName}` : '');
      result.classList.add('on');
      skip.classList.add('on');
      opts.sfx('rest_fuego');
    };

    const frame = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      const k = Math.min(1, t / tl.total);
      const clock = skyClock(turnAt(report.turnFrom, report.turnTo, k));
      const env = campEnv(clock, indoor);
      const sc2 = skyColors(env);
      sky.style.background = indoor ? 'radial-gradient(ellipse at 50% 70%, #3a2412 0%, #170d06 70%)' : `linear-gradient(${sc2.top}, ${sc2.bottom})`;
      bar.style.width = `${k * 100}%`;
      // Estrellas (sólo al aire libre).
      sc.clearRect(0, 0, W, H);
      if (!indoor && sc2.stars > 0.02) {
        for (const s of starPts) {
          sc.globalAlpha = sc2.stars * (0.55 + 0.45 * Math.sin(t * 2 + s.ph));
          sc.fillStyle = '#fffbe8';
          sc.beginPath(); sc.arc(s.x, s.y, s.r * dpr, 0, 6.283); sc.fill();
        }
        // Estrella fugaz de vez en cuando.
        const sh = (t * 0.45) % 3;
        if (sh < 0.6 && sc2.stars > 0.5) {
          sc.globalAlpha = (1 - sh / 0.6) * 0.9;
          sc.strokeStyle = '#fff'; sc.lineWidth = 1.6 * dpr;
          const x0 = W * 0.2 + sh * W * 0.35, y0 = H * 0.08 + sh * H * 0.12;
          sc.beginPath(); sc.moveTo(x0, y0); sc.lineTo(x0 - 60 * dpr, y0 - 22 * dpr); sc.stroke();
        }
        sc.globalAlpha = 1;
      }
      const sip = report.kind === 'short' ? Math.max(0, Math.sin(t * 2.2)) : 0;
      if (stage) stage.draw(t, env, sip);
      // Chispas de la hoguera.
      const base = stage ? stage.project([0, 0.85, 0]) : [W / 2, H * 0.62, 1] as [number, number, number];
      const rate = opts.low ? 18 : 40;
      for (let i = 0; i < rate * dt && sparks.length < 90; i++) {
        sparks.push({ x: base[0] + (rnd() - 0.5) * 26 * dpr, y: base[1], vx: (rnd() - 0.5) * 24 * dpr, vy: -(40 + rnd() * 90) * dpr, age: 0, life: 0.9 + rnd() * 1.3, size: (1 + rnd() * 2.2) * dpr });
      }
      fc.clearRect(0, 0, W, H);
      fc.globalCompositeOperation = 'lighter';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]!;
        s.age += dt;
        if (s.age >= s.life) { sparks.splice(i, 1); continue; }
        s.x += (s.vx + Math.sin(s.age * 5 + i) * 12 * dpr) * dt; s.y += s.vy * dt; s.vy *= 0.985;
        const a = 1 - s.age / s.life;
        fc.fillStyle = `rgba(255,${Math.round(150 + 90 * a)},${Math.round(40 + 60 * a)},${a * 0.9})`;
        fc.beginPath(); fc.arc(s.x, s.y, s.size * (0.5 + a), 0, 6.283); fc.fill();
      }
      fc.globalCompositeOperation = 'source-over';
      if (!shown && t >= tl.total) showResult();
      if (shown && t >= tl.total + 2.6) return finish();
      raf = requestAnimationFrame(frame);
    };
    opts.sfx('rest_fuego');
    raf = requestAnimationFrame(frame);
  });
}
