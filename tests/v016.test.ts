import { describe, expect, it } from 'vitest';
import { PET_SPECIES } from '@/data/registry';
import { deriveTraits } from '@/data/petforms';
import { lookOf } from '@/game/pets/pets';
import { beastRig, type Rig } from '@/gfx/world3d/models';
import { battleEnv, battleGrid, BATTLE_H, BATTLE_W } from '@/gfx/world3d/battle3d';
import { separateLabels } from '@/ui/labelLayout';
import type { Biome } from '@/game/battle/biome';
import { envFor, zoneStyle } from '@/gfx/world3d/style';

function sig(r: Rig): string {
  let v = 0, x = 0, y = 0, z = 0;
  for (const p of r.parts) {
    v += p.mesh.length;
    for (let i = 0; i < p.mesh.length; i += 10) { x = Math.max(x, Math.abs(p.mesh[i]! + p.pivot[0])); y = Math.max(y, p.mesh[i + 1]! + p.pivot[1]); z = Math.max(z, Math.abs(p.mesh[i + 2]! + p.pivot[2])); }
  }
  return `${r.parts.length}|${v}|${x.toFixed(2)}|${y.toFixed(2)}|${z.toFixed(2)}`;
}
const rigOf = (id: string, shiny = false): Rig => { const sp = PET_SPECIES.get(id)!; return beastRig(sp.look.shape, lookOf(sp, shiny)); };

/** Líneas evolutivas completas (de la cría a cada forma final). */
function chains(): string[][] {
  const out: string[][] = [];
  const walk = (id: string, acc: string[]): void => {
    const ev = PET_SPECIES.get(id)!.evolutions ?? [];
    if (!ev.length) out.push([...acc, id]);
    for (const e of ev) walk(e.species, [...acc, id]);
  };
  for (const sp of PET_SPECIES.values()) if (sp.stage === 1) walk(sp.id, []);
  return out;
}

describe('formas de mascota distintas', () => {
  it('todas las especies tienen rasgos y mallas distintas entre sí dentro de su forma base', () => {
    const bySig = new Map<string, string>();
    for (const sp of PET_SPECIES.values()) {
      expect(sp.look.traits, sp.id).toBeDefined();
      const s = sig(rigOf(sp.id));
      expect(bySig.get(s), `${sp.id} repite la malla de ${bySig.get(s)}`).toBeUndefined();
      bySig.set(s, sp.id);
    }
  });
  it('en cada cadena las formas producen mallas y tamaños distintos y crece el tamaño', () => {
    const cs = chains();
    expect(cs.length).toBeGreaterThan(10);
    for (const c of cs) {
      const sigs = c.map((id) => sig(rigOf(id)));
      expect(new Set(sigs).size, c.join('>')).toBe(c.length);
      const sizes = c.map((id) => PET_SPECIES.get(id)!.look.traits!.size);
      for (let i = 1; i < sizes.length; i++) expect(sizes[i]!, c.join('>')).toBeGreaterThan(sizes[i - 1]!);
    }
  });
  it('las ramas de una misma evolución difieren en complexión o rasgos', () => {
    for (const sp of PET_SPECIES.values()) {
      const ev = sp.evolutions ?? [];
      for (let i = 0; i < ev.length; i++) for (let j = i + 1; j < ev.length; j++) {
        const a = PET_SPECIES.get(ev[i]!.species)!.look.traits!, b = PET_SPECIES.get(ev[j]!.species)!.look.traits!;
        const diff = a.build !== b.build || a.wings !== b.wings || a.horns !== b.horns || a.armor !== b.armor || a.aura !== b.aura || a.back !== b.back;
        expect(diff, `${ev[i]!.species} vs ${ev[j]!.species}`).toBe(true);
      }
    }
  });
  it('la cría es redonda y sin cuernos grandes; la forma final es imponente', () => {
    for (const sp of PET_SPECIES.values()) {
      const t = sp.look.traits!;
      if (sp.stage === 1) { expect(t.build).toBe('cria'); expect(t.size).toBeLessThan(0.9); expect(t.wings).toBe('none'); }
      if (sp.stage === 3) { expect(t.size).toBeGreaterThan(1.15); expect(t.build).not.toBe('cria'); }
    }
  });
  it('la variante rara cambia la paleta y la malla', () => {
    for (const id of ['chispon', 'volcandor', 'glaciarion']) {
      const sp = PET_SPECIES.get(id)!;
      const lk = lookOf(sp, true);
      expect(lk.main).not.toBe(sp.look.main);
      expect(lk.traits!.shiny).toBe(true);
      expect(sig(rigOf(id, true))).not.toBe(sig(rigOf(id)));
    }
  });
  it('los rasgos son deterministas', () => {
    const sp = PET_SPECIES.get('brasalon')!;
    expect(deriveTraits(sp, 0, 2)).toEqual(deriveTraits(sp, 0, 2));
    expect(deriveTraits(sp, 0, 2)).not.toEqual(deriveTraits(sp, 1, 2));
  });
});

describe('escenario de batalla limpio', () => {
  const biomes: Biome[] = ['pradera', 'bosque', 'montana', 'cueva', 'cripta', 'galerias', 'puerto', 'aldea', 'interior'];
  const PROPS = new Set(['rock', 'crag', 'tree', 'pine', 'bush', 'grave', 'table', 'hearth', 'lamp', 'barrel', 'shelf', 'deadTree', 'cactus', 'snowPine', 'stoneWall', 'caveWall', 'cryptWall', 'woodWall', 'campfire', 'streetLamp']);
  it('la zona de combate no tiene rocas ni objetos y no hay fuegos en ningún sitio', () => {
    for (const b of biomes) for (const theme of [undefined, 'nieve', 'pantano', 'desierto'] as const) {
      const g = battleGrid(b, 5, theme);
      for (let y = 9; y < BATTLE_H; y++) for (let x = 5; x < BATTLE_W - 5; x++) expect(PROPS.has(g.sprite(x, y)), `${b} ${x},${y} ${g.sprite(x, y)}`).toBe(false);
      for (let y = 0; y < BATTLE_H; y++) for (let x = 0; x < BATTLE_W; x++) expect(['campfire', 'hearth', 'lamp', 'streetLamp', 'altar']).not.toContain(g.sprite(x, y));
    }
  });
  it('es determinista por semilla y las cuevas tienen pared al fondo', () => {
    const a = battleGrid('cueva', 3), b = battleGrid('cueva', 3);
    for (let x = 0; x < BATTLE_W; x++) expect(a.sprite(x, 2)).toBe(b.sprite(x, 2));
    expect(a.sprite(10, 2)).toBe('caveWall');
  });
  it('la luz de batalla en cuevas es fría y nunca cae a negro', () => {
    const style = zoneStyle(battleGrid('cueva', 1));
    const e = battleEnv(envFor(style, 0, 0.3, 0.3), true, false);
    expect(e.ambTop[2]).toBeGreaterThan(e.ambTop[0]);
    expect(e.ambTop[0] + e.ambTop[1] + e.ambTop[2]).toBeGreaterThan(1);
  });
});

describe('etiquetas de combate', () => {
  it('no se solapan y quedan dentro de pantalla', () => {
    const boxes = [0, 1, 2, 3].map((i) => ({ id: `e${i}`, x: 100 + i * 8, top: 300 - i * 6, w: 62, h: 21, depth: 300 + i * 10 }));
    const out = separateLabels(boxes);
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i]!, b = out[j]!;
      const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
      const oy = Math.min(a.top + a.h, b.top + b.h) - Math.max(a.top, b.top);
      expect(ox > 0 && oy > 0).toBe(false);
    }
    expect(Math.min(...out.map((o) => o.top))).toBeGreaterThanOrEqual(6);
  });
  it('etiquetas separadas no se mueven', () => {
    const out = separateLabels([{ id: 'a', x: 50, top: 100, w: 60, h: 20, depth: 1 }, { id: 'b', x: 250, top: 120, w: 60, h: 20, depth: 2 }]);
    expect(out.find((o) => o.id === 'a')!.top).toBe(100);
    expect(out.find((o) => o.id === 'b')!.top).toBe(120);
  });
});
