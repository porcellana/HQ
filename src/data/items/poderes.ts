/**
 * v0.15.1 — Armas con efecto al golpear, accesorios de clase, pergaminos de ataque,
 * bombas, runas de combate y pociones nuevas. Todo en datos; el motor sólo lee `onHit` y `use`.
 */
import type { AbilityKey, BonusStat, DamageType, ItemDef, StatusApply, WeaponType } from '../schema';

type OnHit = { dice?: string; type?: DamageType; status?: StatusApply };
const fx = (h: OnHit): string => [h.dice ? `+${h.dice} ${h.type ?? ''}`.trim() : '', h.status ? `${Math.round((h.status.chance ?? 1) * 100)}% ${h.status.id}` : ''].filter(Boolean).join(', ');
const arma = (id: string, name: string, lv: number, value: number, shape: string, color: string, type: WeaponType, dice: string, stat: AbilityKey, dmg: DamageType, cls: string, onHit: OnHit, o: { two?: boolean; crit?: number; range?: number } = {}): ItemDef => ({
  id, name, kind: 'arma', slot: 'arma', level: lv, value, icon: { shape, color },
  weapon: { type, dice, stat, damageType: dmg, range: o.range ?? 1, ...(o.two ? { twoHanded: true } : {}), ...(o.crit ? { critRange: o.crit } : {}), onHit },
  classes: [cls], ...(lv >= 6 ? { reqLevel: lv - 2 } : {}), description: `Al golpear: ${fx(onHit)}.`,
});
const joya = (id: string, name: string, lv: number, value: number, shape: 'anillo' | 'amuleto', color: string, stats: Partial<Record<BonusStat, number>>, cls: string, desc: string): ItemDef => ({
  id, name, kind: 'accesorio', slot: 'accesorio', level: lv, value, icon: { shape, color }, stats, classes: [cls], ...(lv >= 6 ? { reqLevel: lv - 2 } : {}), description: desc,
});
type U = NonNullable<ItemDef['use']>;
const c = (id: string, name: string, lv: number, value: number, shape: string, color: string, use: U, description: string, maxStack = 20): ItemDef => ({
  id, name, kind: 'consumible', level: lv, value, stackable: true, maxStack, plain: true, icon: { shape, color }, use, description,
});

export default [
  // ---- Armas con efecto al golpear (por clase) ----
  arma('espada_flamigera', 'Espada flamígera', 9, 260, 'espada', '#ff7030', 'espada', '1d10', 'FUE', 'cortante', 'guerrero', { dice: '1d6', type: 'fuego', status: { id: 'quemado', chance: 0.3, turns: 3 } }),
  arma('martillo_trueno', 'Martillo del trueno', 14, 700, 'maza', '#a0c0ff', 'maza', '2d6', 'FUE', 'contundente', 'guerrero', { dice: '1d8', type: 'rayo', status: { id: 'aturdido', chance: 0.2, turns: 1 } }, { two: true }),
  arma('hacha_escarcha', 'Hacha de escarcha', 9, 250, 'hacha', '#90d8ff', 'hacha', '1d12', 'FUE', 'cortante', 'barbaro', { dice: '1d6', type: 'frio', status: { id: 'ralentizado', chance: 0.3, turns: 2 } }, { two: true }),
  arma('hacha_desgarradora', 'Hacha desgarradora', 15, 760, 'hacha', '#c02020', 'hacha', '2d8', 'FUE', 'cortante', 'barbaro', { status: { id: 'sangrado', chance: 0.5, turns: 3 }, dice: '1d8', type: 'necrotico' }, { two: true, crit: 19 }),
  arma('daga_viperina', 'Daga viperina', 5, 130, 'daga', '#60d060', 'daga', '1d4', 'DES', 'perforante', 'picaro', { status: { id: 'veneno', chance: 0.4, turns: 3 } }, { crit: 19 }),
  arma('daga_sangrienta', 'Daga sangrienta', 12, 460, 'daga', '#d03040', 'daga', '1d6', 'DES', 'perforante', 'picaro', { dice: '1d4', type: 'necrotico', status: { id: 'sangrado', chance: 0.45, turns: 3 } }, { crit: 18 }),
  arma('baston_ignis', 'Bastón de Ignis', 8, 240, 'baston', '#ff8040', 'baston', '1d8', 'INT', 'fuego', 'mago', { status: { id: 'quemado', chance: 0.4, turns: 3 } }, { two: true }),
  arma('varita_gelida', 'Varita de escarcha', 12, 480, 'varita', '#80d0ff', 'baston', '1d8', 'INT', 'frio', 'mago', { dice: '1d6', type: 'frio', status: { id: 'ralentizado', chance: 0.4, turns: 2 } }, { range: 5 }),
  arma('maza_alba', 'Maza del alba', 8, 235, 'maza', '#fff0a0', 'maza', '1d8', 'SAB', 'sagrado', 'clerigo', { dice: '1d6', type: 'sagrado' }),
  arma('maza_penitente', 'Maza del penitente', 15, 740, 'maza', '#ffe070', 'maza', '1d10', 'SAB', 'sagrado', 'clerigo', { dice: '2d6', type: 'sagrado', status: { id: 'aturdido', chance: 0.15, turns: 1 } }),
  arma('cayado_espinas', 'Cayado de espinas', 9, 250, 'baston', '#50a040', 'baston', '1d8', 'SAB', 'perforante', 'druida', { status: { id: 'veneno', chance: 0.4, turns: 3 } }, { two: true }),
  arma('cayado_alba_verde', 'Cayado del alba verde', 16, 780, 'baston', '#90f090', 'baston', '2d6', 'SAB', 'veneno', 'druida', { dice: '1d6', type: 'veneno', status: { id: 'veneno', chance: 0.35, turns: 4 } }, { two: true }),
  arma('arco_viento', 'Arco del viento', 9, 255, 'arco', '#c0e8ff', 'arco', '1d10', 'DES', 'perforante', 'explorador', { dice: '1d6', type: 'rayo' }, { range: 7, two: true }),
  arma('arco_pesadilla', 'Arco de la pesadilla', 16, 800, 'arco', '#7040a0', 'arco', '2d6', 'DES', 'perforante', 'explorador', { dice: '1d6', type: 'necrotico', status: { id: 'ralentizado', chance: 0.3, turns: 2 } }, { range: 7, two: true, crit: 19 }),
  arma('estoque_discordia', 'Estoque de la discordia', 9, 255, 'espada', '#e080ff', 'espada', '1d8', 'CAR', 'perforante', 'bardo', { dice: '1d6', type: 'arcano', status: { id: 'ralentizado', chance: 0.25, turns: 2 } }),
  arma('florete_aurora', 'Florete de la aurora', 16, 790, 'espada', '#ffd0f0', 'espada', '2d6', 'CAR', 'perforante', 'bardo', { dice: '1d8', type: 'arcano', status: { id: 'aturdido', chance: 0.15, turns: 1 } }, { crit: 19 }),
  // ---- Accesorios de clase ----
  joya('anillo_vigor', 'Anillo del vigor', 6, 150, 'anillo', '#e0a040', { FUE: 1, recurso: 3, pv: 4 }, 'guerrero', 'Más aguante en la refriega.'),
  joya('amuleto_bestia', 'Amuleto de la bestia', 6, 150, 'amuleto', '#b06030', { FUE: 1, daño: 1, pv: 5 }, 'barbaro', 'Late como un corazón salvaje.'),
  joya('anillo_ladron', 'Anillo del ladrón', 6, 150, 'anillo', '#406040', { DES: 1, ataque: 1, recurso: 2 }, 'picaro', 'Dedos ágiles, ojos atentos.'),
  joya('amuleto_grimorio', 'Amuleto del grimorio', 9, 280, 'amuleto', '#6060d0', { INT: 1, recurso: 8 }, 'mago', 'Guarda un destello de maná.'),
  joya('anillo_penitencia', 'Anillo de la penitencia', 9, 280, 'anillo', '#e8d070', { SAB: 1, recurso: 6, pv: 4 }, 'clerigo', 'Cada plegaria cuenta.'),
  joya('amuleto_raiz', 'Amuleto de raíz', 9, 280, 'amuleto', '#60b050', { SAB: 1, CON: 1, recurso: 4 }, 'druida', 'Huele a tierra mojada.'),
  joya('anillo_mirada_aguila', 'Anillo de mirada de águila', 9, 280, 'anillo', '#d0b060', { DES: 1, ataque: 2 }, 'explorador', 'Ves lo que otros no ven.'),
  joya('amuleto_cuerda_oro', 'Amuleto de cuerda de oro', 9, 280, 'amuleto', '#f0c050', { CAR: 1, recurso: 6, ca: 1 }, 'bardo', 'Una nota siempre a punto.'),
  // ---- Pociones y elixires nuevos ----
  c('pocion_regeneracion', 'Poción de regeneración', 4, 70, 'pocion', '#60e0a0', { heal: '3d8', cleanse: true }, 'Cura 3d8 PV y elimina estados.'),
  c('elixir_dragon', 'Elixir del dragón', 14, 420, 'pocion', '#ff6030', { heal: '6d8', buff: { stat: 'daño', amount: 5, turns: 8 } }, 'Cura 6d8 PV y +5 al daño durante 8 turnos.', 20),
  c('elixir_acechador', 'Elixir del acechador', 6, 100, 'pocion', '#6060a0', { buff: { stat: 'ataque', amount: 4, turns: 6 } }, '+4 al ataque durante 6 turnos.', 20),
  c('elixir_mente_clara', 'Elixir de mente clara', 7, 120, 'pocion', '#80a0ff', { restore: '5d6', cleanse: true }, 'Recupera 5d6 de recurso y elimina estados.', 20),
  // ---- Pergaminos de ataque (sólo en batalla) ----
  c('pergamino_bola_fuego', 'Pergamino de bola de fuego', 5, 110, 'pergamino', '#ff6030', { damage: { dice: '4d6', type: 'fuego', status: { id: 'quemado', turns: 3, chance: 0.5 } } }, 'Daña a un enemigo (4d6 fuego) y puede quemarlo.', 20),
  c('pergamino_rayo', 'Pergamino de rayo', 8, 190, 'pergamino', '#f0e060', { damage: { dice: '6d6', type: 'rayo', status: { id: 'aturdido', turns: 1, chance: 0.3 } } }, 'Daña a un enemigo (6d6 rayo) y puede aturdirlo.', 20),
  c('pergamino_luz_sagrada', 'Pergamino de luz sagrada', 7, 150, 'pergamino', '#fff0a0', { damage: { dice: '5d8', type: 'sagrado' } }, 'Daña a un enemigo (5d8 sagrado).', 20),
  c('pergamino_ventisca', 'Pergamino de ventisca', 10, 260, 'pergamino', '#a0e0ff', { damage: { dice: '7d8', type: 'frio', status: { id: 'ralentizado', turns: 3, chance: 0.8 } } }, 'Daña a un enemigo (7d8 frío) y casi siempre lo ralentiza.', 20),
  // ---- Bombas nuevas ----
  c('bomba_sagrada', 'Bomba sagrada', 6, 90, 'bomba', '#fff0b0', { damage: { dice: '4d6', type: 'sagrado' } }, 'Daña a un enemigo (4d6 sagrado): ideal contra no-muertos.', 20),
  c('bomba_humo', 'Bomba de humo espeso', 3, 45, 'bomba', '#a0a0a8', { damage: { dice: '1d6', type: 'contundente', status: { id: 'ralentizado', turns: 3, chance: 0.9 } } }, 'Casi siempre ralentiza al enemigo.', 20),
  c('bomba_napalm', 'Bomba de brea ardiente', 9, 170, 'bomba', '#ff4020', { damage: { dice: '6d6', type: 'fuego', status: { id: 'quemado', turns: 4, chance: 0.9 } } }, 'Daña a un enemigo (6d6 fuego) y lo quema.', 20),
  // ---- Runas de combate ----
  c('runa_filo', 'Runa de filo', 4, 80, 'gema', '#ff9040', { buff: { stat: 'daño', amount: 3, turns: 8 } }, '+3 al daño durante 8 turnos.', 20),
  c('runa_guardia', 'Runa de guardia', 4, 80, 'gema', '#80b0ff', { buff: { stat: 'ca', amount: 3, turns: 8 } }, '+3 a la CA durante 8 turnos.', 20),
  c('runa_acierto', 'Runa de acierto', 4, 80, 'gema', '#80ffb0', { buff: { stat: 'ataque', amount: 3, turns: 8 } }, '+3 al ataque durante 8 turnos.', 20),
  c('runa_dragon', 'Runa del dragón', 13, 380, 'gema', '#ff5030', { buff: { stat: 'daño', amount: 6, turns: 10 } }, '+6 al daño durante 10 turnos.', 20),
] satisfies ItemDef[];
