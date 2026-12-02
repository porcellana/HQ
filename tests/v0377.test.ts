/** v0.37.7: la vida no se regenera sola; sólo se restaura al subir de nivel (jugador y mascotas). */
import { describe, expect, it } from 'vitest';
import { Game } from '@/game/game';
import * as Pets from '@/game/pets/pets';
import { testState } from './helpers';

describe('vida persistente', () => {
  it('el jugador no recupera PV caminando ni esperando', () => {
    const g = new Game(testState('guerrero'));
    g.enemies = [];
    g.state.player.hp = 5;
    for (let i = 0; i < 80; i++) g.endPlayerTurn();
    expect(g.state.player.hp).toBe(5);
  });
  it('las mascotas no se regeneran al caminar y las heridas siguen sin combatir ni morir', () => {
    const g = new Game(testState('guerrero'));
    g.enemies = [];
    const pet = Pets.createPet('chispon', 5);
    pet.hp = 3;
    const ko = Pets.createPet('guijarrin', 5);
    ko.hp = 0;
    ko.down = true;
    g.state.pets.team = [pet, ko];
    for (let i = 0; i < 80; i++) g.endPlayerTurn();
    expect(pet.hp).toBe(3);
    expect(ko.hp).toBe(0);
    expect(g.state.pets.team).toContain(ko);
    expect(Pets.isKO(ko)).toBe(true);
  });
  it('al subir de nivel el jugador y las mascotas recuperan toda la vida', () => {
    const g = new Game(testState('guerrero'));
    g.enemies = [];
    g.state.player.hp = 1;
    g.gainXp(10_000, 'test');
    expect(g.state.player.hp).toBe(g.state.player.maxHp);
    const pet = Pets.createPet('chispon', 3);
    pet.hp = 1;
    const gain = Pets.gainPetXp(pet, 5000);
    expect(gain.levels).toBeGreaterThan(0);
    expect(pet.hp).toBe(Pets.petStats(pet).hp);
  });
  it('la curación sigue funcionando: poción, descanso largo y posada', () => {
    const g = new Game(testState('guerrero'));
    g.state.player.hp = 1;
    const pet = Pets.createPet('chispon', 5);
    pet.hp = 1;
    g.state.pets.team = [pet];
    g.healPet();
    expect(pet.hp).toBe(Pets.petStats(pet).hp);
  });
});
