import { describe, expect, it } from 'vitest';
import { petDock } from '@/game/pets/dock';
import * as Pets from '@/game/pets/pets';

function mk(n: number): Pets.PetsState {
  const st = Pets.emptyPets();
  const ids = ['lobo', 'zorro', 'gato'];
  void ids;
  return { ...st, team: Array.from({ length: n }, (_, i) => ({ uid: `u${i}`, hp: 5, pendingMoves: [], pendingEvolution: false, species: 'x', level: 1, xp: 0, bond: 0, down: false, moves: [] }) as unknown as Pets.PetInstance) };
}

describe('petDock', () => {
  it('sin mascotas', () => {
    const d = petDock(Pets.emptyPets(), 48);
    expect(d.empty).toBe(true);
    expect(d.alert).toBeNull();
    expect(d.total).toBe(48);
  });
  it('herida tiene prioridad sobre evolución', () => {
    const st = mk(3);
    st.team[1]!.down = true;
    st.team[2]!.hp = 0;
    const d = petDock(st, 10, (p) => p.uid === 'u0');
    expect(d.team).toBe(3);
    expect(d.hurt).toBe(Pets.isKO(st.team[1]!) ? 2 : 1);
    expect(d.up + d.hurt).toBe(3);
    expect(d.ready).toBe(1);
    expect(d.alert).toBe('herida');
  });
  it('evolución y pendiente', () => {
    const st = mk(2);
    expect(petDock(st, 5, (p) => p.uid === 'u1').alert).toBe('evolucion');
    st.team[0]!.pendingMoves = ['x'];
    expect(petDock(st, 5).alert).toBe('pendiente');
    expect(petDock(st, 5).pending).toBe(1);
  });
  it('bestiario y granja', () => {
    const st = mk(1);
    st.seen = ['a', 'b'];
    st.caught = ['a'];
    const d = petDock(st, 48);
    expect([d.seen, d.caught, d.stable]).toEqual([2, 1, 0]);
  });
});
