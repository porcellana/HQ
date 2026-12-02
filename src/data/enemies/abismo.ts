/**
 * v0.37.1 · Enemigos de nivel 8-20 (el Abismo no duerme): genéricos del Abismo y uno o dos por bioma y tramo.
 * Se escalan al nivel de la zona como el resto; con ellos cada bioma ofrece dónde combatir hasta el nivel 20.
 */
import type { DamageType, EnemyAI, EnemyDef, EnemyFamily, EnemyLook, EnemySpell, StatusApply } from '../schema';

type Atk = [name: string, toHit: number, dice: string, type: DamageType, range?: number, status?: StatusApply];
interface Extra { spells?: EnemySpell[]; resist?: DamageType[]; vulnerable?: DamageType[]; immune?: EnemyDef['immune']; movement?: number; sight?: number; slow?: boolean }

const mk = (
  id: string, name: string, family: EnemyFamily, level: number, hp: string, ac: number, ai: EnemyAI, a: Atk,
  xp: number, description: string, look: EnemyLook, lootTable: string, x: Extra = {},
): EnemyDef => ({
  id, name, family, level, hp, ac, speed: 1, sight: x.sight ?? 8, ai,
  ...(x.movement ? { movement: x.movement } : {}), ...(x.slow ? { slow: true } : {}),
  attack: { name: a[0], toHit: a[1], dice: a[2], damageType: a[3], range: a[4] ?? 1, ...(a[5] ? { applyStatus: a[5] } : {}) },
  ...(x.spells ? { spells: x.spells } : {}), ...(x.resist ? { resist: x.resist } : {}), ...(x.vulnerable ? { vulnerable: x.vulnerable } : {}), ...(x.immune ? { immune: x.immune } : {}),
  xp, description, look, lootTable,
});
const L = (shape: string, main: string, dark: string, accent: string, eye = '#e03030', overlay?: string): EnemyLook => ({ shape, main, dark, accent, eye, ...(overlay ? { overlay } : {}) });
const sp = (id: string, name: string, dice: string, damageType: DamageType, range: number, save: 'DES' | 'CON' | 'SAB', dc: number, cooldown: number, applyStatus?: StatusApply, radius?: number): EnemySpell =>
  ({ id, name, kind: 'damage', dice, damageType, range, save, dc, cooldown, ...(applyStatus ? { applyStatus } : {}), ...(radius ? { radius } : {}) });
const heal = (id: string, name: string, dice: string, cooldown: number): EnemySpell => ({ id, name, kind: 'heal', dice, range: 5, cooldown });

export default [
  // ---------------------------------------------------------------- del Abismo
  mk('acolito_abismo', 'Acólito del Abismo', 'humano', 9, '9d8+9', 14, 'caster', ['Daga ritual', 7, '1d6+3', 'perforante'], 330, 'Cultista que ya oye la voz de abajo.',
    L('humanoide', '#c89a7a', '#2a1230', '#6a1a8a', '#c060ff', 'mago'), 'humano',
    { spells: [sp('rayo_vacio', 'Rayo del vacío', '4d6', 'necrotico', 6, 'CON', 15, 2), heal('cura_oscura', 'Cura oscura', '3d8+3', 4)] }),
  mk('sombra_abismo', 'Sombra del Abismo', 'no-muerto', 11, '10d8+10', 15, 'skirmisher', ['Toque helado', 8, '2d6+4', 'necrotico', 1, { id: 'ralentizado', chance: 0.4, turns: 2 }], 480, 'Una silueta sin dueño; atraviesa el acero.',
    L('murcielago', '#2a1a3a', '#0a0612', '#6a2a8a', '#a040ff'), 'no_muerto',
    { resist: ['cortante', 'perforante', 'contundente'], vulnerable: ['sagrado'], immune: ['veneno', 'sangrado'], movement: 7 }),
  mk('caballero_abismo', 'Caballero del Abismo', 'humano', 13, '13d10+26', 18, 'melee', ['Mandoble negro', 10, '2d10+5', 'cortante', 1, { id: 'sangrado', chance: 0.35, turns: 3 }], 760, 'Armadura vacía... o casi.',
    L('humanoide', '#3a3048', '#120c1a', '#7a2a9a', '#ff4060', 'guerrero'), 'humano', { resist: ['necrotico'] }),
  mk('segador_abismo', 'Segador del Abismo', 'no-muerto', 15, '15d10+30', 17, 'melee', ['Guadaña espectral', 11, '3d8+6', 'necrotico', 1], 1000, 'Cosecha vidas con paciencia infinita.',
    L('esqueleto', '#4a4058', '#14101c', '#8a30c0', '#ff40ff'), 'no_muerto',
    { resist: ['necrotico', 'frio'], vulnerable: ['sagrado'], immune: ['veneno'], spells: [sp('llanto', 'Llanto de los caídos', '4d8', 'necrotico', 5, 'SAB', 17, 3, undefined, 1)] }),
  mk('engendro_abismo', 'Engendro del Abismo', 'bestia', 17, '18d10+36', 16, 'melee', ['Tentáculo', 12, '3d8+7', 'contundente', 2], 1350, 'Carne que no debería existir.',
    L('medusa', '#5a2a6a', '#1a0a24', '#c050e0', '#ffe040'), 'bestia', { resist: ['necrotico'], immune: ['veneno'] }),
  mk('vigia_abismo', 'Vigía del Abismo', 'humano', 18, '16d8+32', 16, 'ranged', ['Saeta umbría', 13, '3d8+6', 'necrotico', 7], 1550, 'Un ojo con arco: nunca parpadea.',
    L('humanoide', '#3a2a4a', '#100818', '#9a40d0', '#ffffff', 'picaro'), 'humano', { sight: 11 }),
  mk('devorador_abismo', 'Devorador del Abismo', 'bestia', 19, '22d12+44', 17, 'melee', ['Mandíbulas', 14, '4d8+8', 'perforante', 1, { id: 'sangrado', chance: 0.5, turns: 4 }], 1900, 'Lo último que vio su presa fue su propia sombra.',
    L('lagarto', '#2a1a38', '#0c0614', '#a030c0', '#ff2020'), 'bestia', { resist: ['necrotico'], slow: true }),

  // -------------------------------------------------------------------- nieve
  mk('huargo_helado', 'Huargo helado', 'bestia', 8, '8d10+16', 14, 'skirmisher', ['Colmillos de escarcha', 8, '2d8+4', 'frio', 1, { id: 'ralentizado', chance: 0.3, turns: 2 }], 260, 'Cabalga las ventiscas en jauría.',
    L('lobo', '#d8e4f8', '#7088b0', '#ffffff', '#40c0ff'), 'bestia', { resist: ['frio'], movement: 7 }),
  mk('gigante_hielo', 'Gigante de hielo', 'orco', 12, '12d12+36', 15, 'melee', ['Garrote helado', 10, '3d8+6', 'contundente'], 650, 'Pisotea el hielo sin que cruja.',
    L('humanoide', '#b8d0f0', '#4a6088', '#e8f4ff', '#40a0ff', 'guerrero'), 'humano', { resist: ['frio'], vulnerable: ['fuego'], slow: true }),
  mk('bruja_escarcha', 'Bruja de escarcha', 'humano', 14, '12d8+12', 14, 'caster', ['Garra gélida', 8, '1d8+3', 'frio'], 880, 'Su aliento cuaja en cristales.',
    L('humanoide', '#a8c0e8', '#2a3a60', '#e0f0ff', '#80e0ff', 'mago'), 'humano',
    { resist: ['frio'], vulnerable: ['fuego'], spells: [sp('tormenta_hielo', 'Tormenta de hielo', '5d6', 'frio', 6, 'CON', 16, 2, { id: 'ralentizado', turns: 2 }, 1)] }),
  mk('wyrm_escarcha', 'Wyrm de escarcha', 'bestia', 17, '20d12+60', 17, 'melee', ['Dentellada polar', 13, '3d10+8', 'frio', 1], 1450, 'Un dragón menor sin alas, de hielo y rabia.',
    L('lagarto', '#9ab8e8', '#304a78', '#e8f4ff', '#ffff60'), 'bestia',
    { resist: ['frio'], vulnerable: ['fuego'], spells: [sp('aliento_polar', 'Aliento polar', '6d6', 'frio', 5, 'CON', 17, 3, { id: 'ralentizado', turns: 2 }, 1)] }),

  // ------------------------------------------------------------------ montaña
  mk('troll_montana', 'Troll de montaña', 'orco', 9, '10d10+30', 14, 'melee', ['Zarpazo', 9, '2d8+5', 'cortante'], 360, 'Se regenera salvo que lo quemes.',
    L('humanoide', '#6a7a58', '#2a3220', '#8a8a5a', '#ffe040', 'guerrero'), 'humano', { vulnerable: ['fuego'], spells: [heal('regenera', 'Regenerar', '2d10+4', 3)] }),
  mk('ogro_cumbres', 'Ogro de las cumbres', 'orco', 11, '11d10+33', 13, 'melee', ['Tronco', 9, '3d8+5', 'contundente'], 520, 'Lanza peñascos antes de bajar.',
    L('humanoide', '#a88a68', '#4a3a28', '#6a4a30', '#e03030', 'guerrero'), 'humano', { slow: true }),
  mk('quimera', 'Quimera', 'bestia', 14, '15d10+30', 16, 'melee', ['Cornada y mordisco', 11, '3d8+6', 'perforante'], 900, 'Tres cabezas, tres malas ideas.',
    L('lobo', '#a86a3a', '#3a2010', '#e8a040', '#ff6020'), 'bestia', { spells: [sp('aliento_fuego', 'Aliento de fuego', '5d6', 'fuego', 4, 'DES', 16, 3, { id: 'quemado', chance: 0.5, turns: 3 }, 1)] }),
  mk('gigante_tormenta', 'Gigante de la tormenta', 'orco', 18, '20d12+60', 17, 'caster', ['Mazo de rayos', 13, '4d8+8', 'rayo'], 1600, 'Su voz es el trueno entre picos.',
    L('humanoide', '#7a90c0', '#2a3458', '#f0f060', '#fff060', 'guerrero'), 'humano',
    { resist: ['rayo'], spells: [sp('rayo_cadena', 'Rayo en cadena', '6d8', 'rayo', 7, 'DES', 18, 2, { id: 'aturdido', chance: 0.3, turns: 1 }, 1)] }),

  // -------------------------------------------------------------------- costa
  mk('corsario_capitan', 'Capitán corsario', 'humano', 9, '9d8+18', 16, 'melee', ['Sable de abordaje', 8, '2d8+4', 'cortante'], 330, 'Manda y pelea; en ese orden.',
    L('humanoide', '#d9a67a', '#1f2f5a', '#c8a040', '#000000', 'guerrero'), 'humano'),
  mk('kraken_menor', 'Kraken menor', 'bestia', 12, '13d10+39', 15, 'melee', ['Tentáculo', 10, '3d6+5', 'contundente', 2], 640, 'Sale del agua; arrastra a quien pisa la orilla.',
    L('arana', '#6a3a5a', '#2a1020', '#c06090', '#ffe040'), 'bestia', { resist: ['frio'] }),
  mk('banshee_marina', 'Banshee del naufragio', 'no-muerto', 14, '11d8+11', 15, 'caster', ['Arañazo espectral', 9, '2d8+4', 'necrotico'], 860, 'Su lamento hunde barcos.',
    L('hada', '#a0c8d8', '#2a4058', '#e0f8ff', '#40ffff'), 'no_muerto',
    { resist: ['necrotico', 'frio'], vulnerable: ['sagrado'], immune: ['veneno'], spells: [sp('lamento', 'Lamento', '5d8', 'necrotico', 6, 'SAB', 17, 3)] }),
  mk('hidra_marina', 'Hidra marina', 'bestia', 17, '19d10+57', 16, 'melee', ['Mordiscos', 13, '3d10+6', 'perforante'], 1400, 'Cortas una cabeza y el mar le da otra.',
    L('serpiente', '#3a6a7a', '#10303a', '#80d0d8', '#ffe040'), 'bestia', { spells: [heal('regenera_cabeza', 'Cabeza nueva', '3d10+6', 4)] }),

  // ----------------------------------------------------------------- desierto
  mk('gusano_arena', 'Gusano de arena', 'bestia', 10, '12d10+36', 14, 'melee', ['Engullir', 9, '3d8+5', 'contundente'], 420, 'Emerge justo bajo tus pies.',
    L('serpiente', '#d8b878', '#7a5a30', '#f0d898', '#c03020'), 'bestia', { slow: true }),
  mk('sacerdote_momia', 'Sacerdote momia', 'no-muerto', 13, '13d8+26', 14, 'caster', ['Vendas malditas', 9, '2d8+4', 'necrotico'], 780, 'Guardián de un faraón que nadie recuerda.',
    L('esqueleto', '#e0d4a0', '#7a6a3a', '#c8a040', '#60ff60'), 'no_muerto',
    { vulnerable: ['fuego', 'sagrado'], immune: ['veneno'], spells: [sp('plaga', 'Plaga de langostas', '4d8', 'necrotico', 5, 'CON', 16, 2, { id: 'veneno', chance: 0.6, turns: 3 }, 1)] }),
  mk('esfinge_ruinas', 'Esfinge de las ruinas', 'bestia', 16, '17d10+51', 17, 'melee', ['Zarpa dorada', 12, '3d10+6', 'cortante'], 1200, 'Hace una pregunta; luego ataca igual.',
    L('lobo', '#d8b058', '#6a4a18', '#fff0a0', '#40c0ff'), 'bestia', { resist: ['necrotico'], spells: [sp('enigma', 'Enigma', '5d8', 'arcano', 6, 'SAB', 17, 3, { id: 'aturdido', chance: 0.3, turns: 1 })] }),
  mk('djinn_tormenta', 'Djinn de la tormenta', 'humano', 19, '18d8+36', 17, 'caster', ['Cimitarra de viento', 13, '3d8+7', 'cortante'], 1750, 'Concede tres deseos; ninguno, a ti.',
    L('humanoide', '#4a7aa8', '#14284a', '#f0e060', '#ffffff', 'mago'), 'humano',
    { resist: ['rayo', 'fuego'], spells: [sp('torbellino', 'Torbellino de arena', '6d8', 'contundente', 6, 'DES', 18, 2, { id: 'aturdido', chance: 0.25, turns: 1 }, 1)] }),

  // ------------------------------------------------------------------ pantano
  mk('hidra_cieno', 'Hidra del cieno', 'bestia', 11, '12d10+36', 14, 'melee', ['Mordiscos', 10, '2d10+5', 'perforante', 1, { id: 'veneno', chance: 0.4, turns: 3 }], 540, 'Emerge del barro con varias bocas.',
    L('serpiente', '#5a7a3a', '#1f3a18', '#a8d070', '#ffe040'), 'bestia', { immune: ['veneno'] }),
  mk('bruja_cienaga', 'Bruja de la ciénaga', 'humano', 13, '11d8+11', 14, 'caster', ['Bastón nudoso', 7, '1d8+3', 'contundente'], 760, 'Cocina ranas y maldiciones.',
    L('humanoide', '#8a9a5a', '#2a3a1a', '#6a2a6a', '#a0ff60', 'mago'), 'humano',
    { spells: [sp('podredumbre', 'Podredumbre', '5d6', 'veneno', 6, 'CON', 16, 2, { id: 'veneno', turns: 4 }), heal('brebaje', 'Brebaje', '3d8+4', 4)] }),
  mk('troll_cieno', 'Troll del cieno', 'orco', 15, '16d12+48', 15, 'melee', ['Zarpazo fangoso', 11, '3d10+6', 'cortante', 1, { id: 'veneno', chance: 0.3, turns: 3 }], 1050, 'Huele a charca y pega a camión.',
    L('humanoide', '#5a6a3a', '#202a14', '#8a8a4a', '#ffe040', 'guerrero'), 'humano', { vulnerable: ['fuego'], spells: [heal('regenera', 'Regenerar', '3d10+5', 3)] }),
  mk('devorador_lodo', 'Devorador de lodo', 'bestia', 18, '22d12+66', 16, 'melee', ['Engullir', 14, '4d8+8', 'contundente'], 1600, 'Una boca con un pantano alrededor.',
    L('armadillo', '#5a4a2a', '#1f1a10', '#8a7a3a', '#ffe040'), 'bestia', { immune: ['veneno'], slow: true }),

  // ------------------------------------------------------------------- bosque
  mk('ent_corrupto', 'Ent corrupto', 'bestia', 10, '12d12+36', 15, 'melee', ['Ramazo', 9, '3d8+5', 'contundente'], 430, 'Un árbol viejo que ha perdido la paciencia.',
    L('brote', '#5a4a2a', '#2a2010', '#4a8a2a', '#ff6020'), 'bestia', { vulnerable: ['fuego'], resist: ['perforante'], slow: true }),
  mk('licantropo', 'Licántropo', 'bestia', 12, '12d10+24', 15, 'skirmisher', ['Mordisco maldito', 10, '3d8+5', 'perforante', 1, { id: 'sangrado', chance: 0.4, turns: 3 }], 620, 'De día es un vecino; de noche, un problema.',
    L('lobo', '#5a4a3a', '#1a1410', '#9a8a6a', '#ffe040'), 'bestia', { movement: 7 }),
  mk('driada_oscura', 'Dríada oscura', 'humano', 15, '14d8+28', 15, 'caster', ['Zarcillo', 9, '2d8+4', 'perforante'], 1000, 'El bosque la obedece, y no con cariño.',
    L('hada', '#3a6a3a', '#10281a', '#c04a8a', '#ff60c0'), 'humano',
    { spells: [sp('zarzas', 'Zarzas', '5d6', 'perforante', 6, 'DES', 17, 2, { id: 'ralentizado', turns: 3 }, 1), heal('savia', 'Savia', '3d8+6', 4)] }),
  mk('guardian_antiguo', 'Guardián antiguo', 'bestia', 18, '22d12+66', 18, 'melee', ['Puño de raíz', 14, '4d8+8', 'contundente'], 1650, 'Lleva mil años en pie y no se va a mover por ti.',
    L('brote', '#4a5a30', '#1a2210', '#a8d050', '#60ff60'), 'bestia', { resist: ['perforante', 'contundente'], vulnerable: ['fuego'], slow: true }),

  // ------------------------------------------------------------------ pradera
  mk('capitan_bandidos', 'Capitán de bandidos', 'humano', 9, '10d8+20', 16, 'melee', ['Espadón', 9, '2d8+5', 'cortante'], 340, 'Dirige una banda con puño de hierro.',
    L('humanoide', '#c89a7a', '#3a2a20', '#8a2a2a', '#000000', 'guerrero'), 'humano'),
  mk('ogro_camino', 'Ogro del camino', 'orco', 11, '11d10+33', 13, 'melee', ['Garrote', 9, '3d8+5', 'contundente'], 520, 'Cobra peaje a golpes.',
    L('humanoide', '#a89a68', '#4a4228', '#6a5a30', '#e03030', 'guerrero'), 'humano', { slow: true }),
  mk('caballero_renegado', 'Caballero renegado', 'humano', 14, '14d10+28', 18, 'melee', ['Lanza de justa', 11, '3d8+6', 'perforante'], 900, 'Perdió su señor y su honor, no su puntería.',
    L('humanoide', '#8a8a98', '#2a2a3a', '#a02a2a', '#000000', 'guerrero'), 'humano'),
  mk('mago_renegado', 'Mago renegado', 'humano', 17, '15d8+30', 15, 'caster', ['Bastón arcano', 9, '1d8+4', 'contundente'], 1350, 'Expulsado de la academia por «exceso de entusiasmo».',
    L('humanoide', '#c0a8d0', '#2a1a4a', '#6a40d0', '#c080ff', 'mago'), 'humano',
    { spells: [sp('bola_fuego', 'Bola de fuego', '8d6', 'fuego', 7, 'DES', 18, 3, { id: 'quemado', chance: 0.4, turns: 3 }, 2), sp('rayo_arcano', 'Rayo arcano', '5d8', 'arcano', 7, 'CON', 18, 1)] }),
] satisfies EnemyDef[];
