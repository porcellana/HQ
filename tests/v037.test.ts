/** v0.37: invariantes de PV (siempre enteros, muertos fuera del campo) y disposición de batalla. */
import { describe, expect, it } from 'vitest';
import { CLASSES, ENEMIES } from '@/data/registry';
import { Rng } from '@/engine/rng';
import { Game } from '@/game/game';
import { Battle } from '@/game/battle/battle';
import { createEnemy, scaleEnemyDef } from '@/game/combat/entities';
import { recalcPlayer } from '@/game/state';
import { testState } from './helpers';

function check(b: Battle): void {
  for (const c of b.combatants) {
    const hp = b.hp(c);
    expect(Number.isInteger(hp)).toBe(true);
    if (c.dead) expect(hp).toBe(0);
    else expect(hp).toBeGreaterThanOrEqual(1);
  }
  if (!b.ended) for (const f of b.foes()) expect(b.hp(f)).toBeGreaterThan(0);
}

describe('invariantes de PV', () => {
  it('cientos de combates: PV enteros, vivos seleccionables, muertos retirados', () => {
    const classes = [...CLASSES.keys()];
    const ids = [...ENEMIES.keys()].filter((i) => !ENEMIES.get(i)!.boss);
    let n = 0;
    for (let seed = 1; seed <= 240; seed++) {
      const rng = new Rng(seed);
      const st = testState(classes[seed % classes.length]!, seed);
      st.player.level = 1 + (seed % 12);
      recalcPlayer(st.player);
      st.player.hp = st.player.maxHp;
      const g = new Game(st);
      g.enemies = [];
      const k = 1 + (seed % 4);
      const es = Array.from({ length: k }, (_, i) => {
        const def = ENEMIES.get(ids[(seed * 7 + i * 13) % ids.length]!)!;
        const sc = scaleEnemyDef(def, Math.max(1, st.player.level + ((seed % 3) - 1)), true);
        const e = createEnemy(sc.def, g.playerPos.x + 2 + i, g.playerPos.y + 2, rng, sc.hpMul);
        if (seed % 5 === 0) e.hp = e.maxHp * 0.37; // estado heredado inválido
        return e;
      });
      const b = g.beginBattle(es, seed % 4 === 0 ? { foes: es.slice(0, 1).map((e) => e.uid) } : undefined);
      for (let guard = 0; guard < 400 && !b.ended; guard++) {
        b.step();
        check(b);
        if (b.awaiting) {
          const t = b.foes()[0];
          if (!t) break;
          if (guard % 3 === 0) b.defend(); else b.attack(t.id);
        }
      }
      if (b.ended && b.outcome === 'victory') expect(b.combatants.filter((c) => c.side === 'foe' && !c.dead)).toHaveLength(0);
      n++;
    }
    expect(n).toBe(240);
  });
});

import { crowdScale, formation } from '@/game/battle/formation';
import { separateLabels, compactLabels } from '@/ui/labelLayout';

describe('formaciones', () => {
  it('sin solapes para 2 a 10 unidades en pantallas verticales', () => {
    for (const [W, H] of [[360, 520], [393, 560], [412, 600]] as const) {
      for (let np = 1; np <= 5; np++) {
        for (let nf = 1; nf <= 6; nf++) {
          const n = np + nf;
          if (n > 10) continue;
          const r = 0.33 * 100 * crowdScale(n) * (W / 393);
          const party = Array.from({ length: np }, () => ({ r }));
          const foes = Array.from({ length: nf }, (_, i) => ({ r: i === 0 && nf > 2 ? r * 1.25 : r, big: i === 0 && nf > 2 }));
          const f = formation(W, H, party, foes);
          const all = [...f.party.map((p, i) => ({ p, r: party[i]!.r })), ...f.foes.map((p, i) => ({ p, r: foes[i]!.r }))];
          for (let i = 0; i < all.length; i++) {
            expect(all[i]!.p.x).toBeGreaterThanOrEqual(0);
            expect(all[i]!.p.x).toBeLessThanOrEqual(W);
            for (let j = i + 1; j < all.length; j++) {
              const d = Math.hypot(all[i]!.p.x - all[j]!.p.x, all[i]!.p.y - all[j]!.p.y);
              expect(d, `${np}v${nf} en ${W}x${H}`).toBeGreaterThanOrEqual((all[i]!.r + all[j]!.r) * 0.85);
            }
          }
        }
      }
    }
  });
  it('los grandes van detrás (más arriba) y el héroe al frente', () => {
    const f = formation(393, 560, [{ r: 30 }, { r: 30 }], [{ r: 30 }, { r: 30 }, { r: 40, big: true }, { r: 30 }]);
    expect(f.foes[2]!.y).toBeLessThanOrEqual(Math.min(f.foes[0]!.y, f.foes[1]!.y, f.foes[3]!.y) + 1);
    expect(f.party[0]!.x).toBeLessThanOrEqual(f.party[1]!.x);
  });
});

describe('etiquetas', () => {
  it('separateLabels no deja cajas solapadas', () => {
    const boxes = Array.from({ length: 8 }, (_, i) => ({ id: `${i}`, x: 100 + (i % 3) * 30, top: 200 + (i % 2) * 6, w: 70, h: 24, depth: 300 + i * 10 }));
    const out = separateLabels(boxes, 0, 2);
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i]!, b = out[j]!;
      const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
      const oy = Math.min(a.top + a.h, b.top + b.h) - Math.max(a.top, b.top);
      expect(ox > 0 && oy > 0).toBe(false);
    }
  });
  it('compacta con más de 6 etiquetas salvo actor/objetivo', () => {
    expect(compactLabels(['a', 'b', 'c'], null)).toEqual(new Set());
    const s = compactLabels(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 'c');
    expect(s.has('c')).toBe(false);
    expect(s.has('a')).toBe(true);
  });
});

import { captureTimeline } from '@/gfx/world3d/capture3d';
import { readFileSync } from 'node:fs';

describe('captura y resultado', () => {
  it('Completa ≈4,5–5,5 s con 2 sacudidas; Corta más larga que antes; resultado ≥1,5 s', () => {
    const f = captureTimeline(2, 'completa'), c = captureTimeline(2, 'corta');
    expect(f.total).toBeGreaterThanOrEqual(4.5);
    expect(f.total).toBeLessThanOrEqual(5.5);
    expect(c.total).toBeGreaterThanOrEqual(3.2);
    expect(c.total).toBeLessThan(f.total);
    expect(f.result).toBeGreaterThanOrEqual(1.5);
  });
  it('el resultado no se solapa con el panel del grupo: se oculta mientras dura', () => {
    const css = readFileSync('src/ui/v037.css', 'utf8');
    expect(css).toMatch(/\.b-party\.res-hide\s*\{\s*display:\s*none/);
    expect(css).toMatch(/\.b-party\.cap-hide/);
    const src = readFileSync('src/ui/battleScene.ts', 'utf8');
    expect(src).toContain("partyEl.classList.add('cap-hide')");
    expect(src).toContain("partyEl.classList.add('res-hide')");
  });
});
