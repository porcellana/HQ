/**
 * FORMAS FINALES ESPECIALES (v0.25). Ritual: nivel 30 + vínculo máximo + Reliquia ancestral + lugar/hora/aliado.
 *   Volcandor  → Ignivor   (ruinas)
 *   Tritonal   → Leviatán  (costa, de noche)
 *   Bosquerón  → Silvarrey (bosque, con un aliado de agua en el equipo)
 * Cada una tiene aura propia y un movimiento firma.
 */
import type { PetSpeciesDef } from '../schema';

export default [
  {
    id: 'ignivor', name: 'Ignivor', type: 'fuego', stage: 3, rarity: 'epico', catchable: false, habitats: [],
    description: 'Volcandor transfigurado: su cuerpo es un volcán dormido y sus alas, dos ríos de lava. Sólo despierta ante ruinas que recuerdan el primer fuego.',
    base: { hp: 66, atk: 21, def: 15, spd: 14, mag: 22 }, growth: { hp: 5.6, atk: 1.35, def: 1.1, spd: 0.9, mag: 1.4 },
    learnset: [{ level: 30, move: 'ignicion_ancestral' }],
    passive: { id: 'furia', name: 'Corazón de magma', description: '+7 ataque y magia con menos de la mitad de PV.', power: 7 },
    look: { shape: 'lagarto', main: '#e8501a', dark: '#4a0a10', accent: '#fff2a0', eye: '#ffffff',
      traits: { element: 'fuego', size: 1.5, build: 'robusto', horns: 'crown', back: 'flames', tail: 'flame', wings: 'large', armor: true, aura: 'embers', seed: 4021 } },
  },
  {
    id: 'leviatan', name: 'Leviatán', type: 'agua', stage: 3, rarity: 'epico', catchable: false, habitats: [],
    description: 'Tritonal convertido en señor de las mareas. Sólo se muestra de noche, en la costa, cuando la luna llama al mar.',
    base: { hp: 72, atk: 16, def: 18, spd: 14, mag: 21 }, growth: { hp: 5.9, atk: 1.1, def: 1.35, spd: 0.9, mag: 1.4 },
    learnset: [{ level: 30, move: 'marea_ancestral' }],
    passive: { id: 'cuidador', name: 'Canto de la marea', description: 'Cura 5 PV a su dueño al empezar su turno.', power: 5 },
    look: { shape: 'nutria', main: '#2f8ae6', dark: '#0a2a70', accent: '#e6ffff', eye: '#a0ffff',
      traits: { element: 'agua', size: 1.5, build: 'esbelto', horns: 'crown', back: 'fins', tail: 'fluke', wings: 'large', armor: false, aura: 'orbs', seed: 5333 } },
  },
  {
    id: 'silvarrey', name: 'Silvarrey', type: 'planta', stage: 3, rarity: 'epico', catchable: false, habitats: [],
    description: 'Bosquerón coronado por un bosque entero. Nace del vínculo con quien comparte el bosque y el agua que lo alimenta.',
    base: { hp: 76, atk: 20, def: 17, spd: 11, mag: 19 }, growth: { hp: 6.1, atk: 1.35, def: 1.25, spd: 0.7, mag: 1.2 },
    learnset: [{ level: 30, move: 'corteza_del_mundo' }],
    passive: { id: 'vigia', name: 'Sombra del rey', description: '+2 CA a su dueño mientras esté en pie.', power: 2 },
    look: { shape: 'brote', main: '#3fb04a', dark: '#0f4a1a', accent: '#ffe070', eye: '#ffffff',
      traits: { element: 'planta', size: 1.5, build: 'robusto', horns: 'antlers', back: 'leaves', tail: 'leaf', wings: 'none', armor: true, aura: 'halo', seed: 6107 } },
  },
] satisfies PetSpeciesDef[];
