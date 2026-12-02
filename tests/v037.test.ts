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
