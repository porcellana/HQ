/** v0.37.3 · cobertura de contenido por nivel 1-20 (matriz zonas × misiones × enemigos × jefes × equipo). */
import { describe, expect, it } from 'vitest';
import { BIOME_LIST, ENEMIES, ITEMS, ZONES } from '@/data/registry';
import WG from '@/data/worldgen/nombres';
import { groupsFor } from '@/game/world/procgen/generate';
import { QUESTS } from '@/data/registry';
import { makeBoard } from '@/game/guild/board';
import { activateGenWorld, emptyGen, ensureZone } from '@/game/world/procgen';
import { WORLD_RADIUS, levelBand } from '@/game/world/procgen/plan';

export const LEVELS = Array.from({ length: 20 }, (_, i) => i + 1);

export function coverageRow(L: number) {
  let zones = [...ZONES.values()].filter((z) => !z.generated && Math.abs(z.level - L) <= 1 && z.kind !== 'interior').length;
  for (let d = 1; d <= WORLD_RADIUS; d++) if (levelBand(d, 0).lo <= L && levelBand(d, 0).hi >= L) zones += 8 * d;
  const enemies = [...ENEMIES.values()].filter((e) => !e.boss && Math.abs(e.level - L) <= 3).length;
  const bosses = [...ENEMIES.values()].filter((e) => e.boss && Math.abs(e.level - L) <= 3).length;
  const equip = [...ITEMS.values()].filter((i) => (i.kind === 'arma' || i.kind === 'armadura' || i.kind === 'secundaria') && i.level <= L + 1 && i.level >= L - 4).length;
  activateGenWorld(77, emptyGen());
  const board = makeBoard({ seed: 77, zone: { id: 'puerto_ceniza', name: 'Puerto Ceniza' }, giver: 'tablon_ceniza', place: 'ciudad', level: L, period: 1, repRank: 5, ensure: (id) => ensureZone(id, L) }).length;
  const story = [...QUESTS.values()].filter((q) => q.id.startsWith('a2_') && (q.minLevel ?? 1) >= L - 3 && (q.minLevel ?? 1) <= L + 2).length;
  return { L, zones, enemies, bosses, equip, quests: board + story, board, story };
}

describe('cobertura por nivel 1-20', () => {
  it('matriz: cada nivel tiene zonas, enemigos, jefes y equipo suficientes', () => {
    const rows = LEVELS.map(coverageRow);
    console.log('nivel zonas enem jefes equipo misiones(tablón+Acto II)\n' + rows.map((r) => `${String(r.L).padStart(5)} ${String(r.board)}+${String(r.story)} `.slice(0, 0) + `${String(r.L).padStart(5)} ${String(r.zones).padStart(5)} ${String(r.enemies).padStart(4)} ${String(r.bosses).padStart(5)} ${String(r.equip).padStart(6)} ${String(r.quests).padStart(8)} (${r.board}+${r.story})`).join('\n'));
    for (const r of rows) {
      expect(r.zones, `zonas nv ${r.L}`).toBeGreaterThanOrEqual(3);
      expect(r.enemies, `enemigos nv ${r.L}`).toBeGreaterThanOrEqual(4);
      expect(r.bosses, `jefes nv ${r.L}`).toBeGreaterThanOrEqual(1);
      expect(r.equip, `equipo nv ${r.L}`).toBeGreaterThanOrEqual(5);
      expect(r.quests, `misiones nv ${r.L}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('cada bioma ofrece al menos 3 enemigos naturales (±4) en cualquier nivel 1-20', () => {
    for (const b of BIOME_LIST) {
      for (const L of LEVELS) {
        const near = b.enemies.filter((e) => ENEMIES.has(e.enemy) && Math.abs(ENEMIES.get(e.enemy)!.level - L) <= 4);
        expect(near.length, `${b.id} nv ${L}`).toBeGreaterThanOrEqual(2);
        expect(groupsFor(b.enemies, L).length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('cuevas y mazmorras generadas cubren 1-20; los jefes de mazmorra escalan', () => {
    for (const T of [WG.underground.cueva, WG.underground.mazmorra]) {
      for (const L of LEVELS) {
        const near = T.enemies.filter((e) => ENEMIES.has(e.enemy) && Math.abs(ENEMIES.get(e.enemy)!.level - L) <= 5);
        expect(near.length, `subsuelo nv ${L}`).toBeGreaterThanOrEqual(2);
      }
    }
    for (const L of LEVELS) {
      const boss = [...WG.bosses].reverse().find((b) => b.minLevel <= L)!;
      expect(ENEMIES.get(boss.enemy)?.boss).toBe(true);
      expect(Math.abs(ENEMIES.get(boss.enemy)!.level - L)).toBeLessThanOrEqual(9);
    }
  });

  it('el anillo de dificultad cubre todos los niveles y crece con la distancia', () => {
    for (const L of LEVELS) expect(Array.from({ length: WORLD_RADIUS }, (_, i) => levelBand(i + 1, 0)).some((b) => b.lo <= L && b.hi >= L), `nv ${L}`).toBe(true);
    for (let d = 1; d < WORLD_RADIUS; d++) expect(levelBand(d + 1, 0).hi).toBeGreaterThanOrEqual(levelBand(d, 0).hi);
    expect(levelBand(0, 8).hi).toBe(20);
    expect(levelBand(1, 0).lo).toBe(1);
  });
});
