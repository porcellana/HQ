/** v0.35.3: la pasiva «furia» provocaba recursión infinita (maxHp ↔ petStatsNow) al abrir una batalla con una mascota que la tuviera. */
import { describe, expect, it } from 'vitest';
import { PET_SPECIES } from '@/data/registry';
import { Game } from '@/game/game';
import * as Pets from '@/game/pets/pets';
import { testState } from './helpers';

function fight(species: string[], seed: number): void {
  const st = testState('mago');
  st.player.level = 6;
  const g = new Game(st);
  g.enemies = [];
  g.petControl = seed % 2 ? 'manual' : 'auto';
  g.state.pets.team = species.map((sp) => {
    const pet = Pets.createPet(sp, 8);
    pet.hp = Pets.petStats(pet).hp;
    return pet;
  });
  g.state.player.hp = g.state.player.maxHp = 9999;
  const foes = [];
  for (let k = 0; k < 6; k++) {
    for (let d = 2; d < 9; d++) {
      const e = g.spawnEnemy(k % 2 ? 'cultista' : 'esqueleto', g.playerPos.x + d, g.playerPos.y + (k % 3), 4);
      if (e) { foes.push(e); break; }
    }
  }
  const b = g.beginBattle(foes, seed % 3 === 0 ? { foes: [] } : undefined);
  for (let i = 0; i < 300 && !b.ended; i++) {
    b.step();
    const aw = b.awaiting;
    if (aw) {
      if (aw.kind === 'pet') b.petAct(aw.id, { kind: 'defend' } as never);
      else b.defend();
    }
  }
}

describe('batalla con mascotas con pasivas', () => {
  it('no se desborda la pila con 3 mascotas, 6 enemigos y apertura (muchas semillas)', () => {
    for (let seed = 1; seed <= 12; seed++) expect(() => fight(['destellin', 'brasalon', 'guijarrin'], seed)).not.toThrow();
  });
  it('ninguna especie con pasiva rompe la batalla', () => {
    const withPassive = [...PET_SPECIES.values()].filter((s) => s.passive).map((s) => s.id);
    expect(withPassive.length).toBeGreaterThan(0);
    for (const sp of withPassive) expect(() => fight([sp], 2)).not.toThrow();
  });
});
