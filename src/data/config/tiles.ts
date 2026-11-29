/**
 * Tipos de casilla. Para añadir uno nuevo:
 *  1. Añade una entrada aquí con un `char` libre.
 *  2. Usa un `sprite` existente de src/gfx/tiles.ts o crea uno nuevo allí.
 */
import type { TileDef } from '../schema';

const tiles: TileDef[] = [
  { id: 'hierba', char: ',', name: 'Hierba', walkable: true, blocksSight: false, sprite: 'grass', minimap: '#2f4a2a' },
  { id: 'flores', char: '"', name: 'Flores', walkable: true, blocksSight: false, sprite: 'flowers', minimap: '#3a5530' },
  { id: 'camino', char: '=', name: 'Camino', walkable: true, blocksSight: false, sprite: 'dirt', minimap: '#6b5838' },
  { id: 'adoquin', char: 'p', name: 'Adoquines', walkable: true, blocksSight: false, sprite: 'cobble', minimap: '#5d5a60' },
  { id: 'suelo', char: '.', name: 'Suelo de piedra', walkable: true, blocksSight: false, sprite: 'stoneFloor', minimap: '#3c3843' },
  { id: 'muro', char: '#', name: 'Muro de piedra', walkable: false, blocksSight: true, sprite: 'stoneWall', minimap: '#17151c' },
  { id: 'agua', char: '~', name: 'Agua', walkable: false, blocksSight: false, sprite: 'water', minimap: '#23405e' },
  { id: 'arbol', char: 'T', name: 'Árbol', walkable: false, blocksSight: true, sprite: 'tree', minimap: '#1a2e1a' },
  { id: 'pino', char: 'Y', name: 'Pino oscuro', walkable: false, blocksSight: true, sprite: 'pine', minimap: '#14261a' },
  { id: 'arbusto', char: 'B', name: 'Arbusto', walkable: true, blocksSight: false, sprite: 'bush', minimap: '#26401f' },
  { id: 'roca', char: 'R', name: 'Roca', walkable: false, blocksSight: false, sprite: 'rock', minimap: '#4a4650' },
  { id: 'tejado', char: 'M', name: 'Tejado', walkable: false, blocksSight: true, sprite: 'roof', minimap: '#6e2c2c' },
  { id: 'tejado_azul', char: 'N', name: 'Tejado de pizarra', walkable: false, blocksSight: true, sprite: 'roofSlate', minimap: '#2f3c5a' },
  { id: 'pared', char: 'W', name: 'Pared de madera', walkable: false, blocksSight: true, sprite: 'woodWall', minimap: '#4b3524' },
  { id: 'puerta', char: '+', name: 'Puerta', walkable: true, blocksSight: true, sprite: 'door', minimap: '#a07040' },
  { id: 'valla', char: 'f', name: 'Valla', walkable: false, blocksSight: false, sprite: 'fence', minimap: '#5a4430' },
  { id: 'puente', char: 'b', name: 'Puente', walkable: true, blocksSight: false, sprite: 'bridge', minimap: '#7a5a38' },
  { id: 'pozo', char: 'w', name: 'Pozo', walkable: false, blocksSight: false, sprite: 'well', minimap: '#7a7a88' },
  { id: 'cartel', char: 's', name: 'Cartel', walkable: false, blocksSight: false, sprite: 'sign', minimap: '#8a6a40' },
  { id: 'farol', char: 'l', name: 'Farol', walkable: false, blocksSight: false, sprite: 'lamp', minimap: '#d8b050' },
  { id: 'tumba', char: 't', name: 'Lápida', walkable: false, blocksSight: false, sprite: 'grave', minimap: '#55525e' },
  { id: 'cueva', char: 'C', name: 'Entrada de cueva', walkable: true, blocksSight: false, sprite: 'cave', minimap: '#000000' },
  // --- Interiores (Hito 5) ---
  { id: 'madera', char: ':', name: 'Suelo de madera', walkable: true, blocksSight: false, sprite: 'woodFloor', minimap: '#5c4430' },
  { id: 'alfombra', char: 'r', name: 'Alfombra', walkable: true, blocksSight: false, sprite: 'carpet', minimap: '#6e2c2c' },
  { id: 'mostrador', char: 'K', name: 'Mostrador', walkable: false, blocksSight: false, sprite: 'counter', minimap: '#7d5634' },
  { id: 'mesa', char: 'O', name: 'Mesa', walkable: false, blocksSight: false, sprite: 'table', minimap: '#6a4a2a' },
  { id: 'barril', char: 'X', name: 'Barril', walkable: false, blocksSight: false, sprite: 'barrel', minimap: '#5a3a24' },
  { id: 'estanteria', char: 'E', name: 'Estantería', walkable: false, blocksSight: true, sprite: 'shelf', minimap: '#3a2618' },
  { id: 'altar', char: 'A', name: 'Altar', walkable: false, blocksSight: false, sprite: 'altar', minimap: '#d8b050' },
  { id: 'chimenea', char: 'H', name: 'Chimenea', walkable: false, blocksSight: true, sprite: 'hearth', minimap: '#e0742c' },
  { id: 'cama', char: 'Z', name: 'Cama', walkable: false, blocksSight: false, sprite: 'bed', minimap: '#8a3a3a' },
  { id: 'yunque', char: 'U', name: 'Yunque', walkable: false, blocksSight: false, sprite: 'anvil', minimap: '#5e6470' },
  { id: 'farola', char: 'L', name: 'Farola', walkable: false, blocksSight: false, sprite: 'streetLamp', minimap: '#d8b050' },
  { id: 'muelle', char: 'D', name: 'Muelle', walkable: true, blocksSight: false, sprite: 'dock', minimap: '#7a5a38' },
  // --- Mazmorras (Hito 6). Los mapas generados usan '#'/'.' con `legend`. ---
  { id: 'muro_cueva', char: 'G', name: 'Pared de roca', walkable: false, blocksSight: true, sprite: 'caveWall', minimap: '#1c1712' },
  { id: 'suelo_cueva', char: 'g', name: 'Suelo de la cueva', walkable: true, blocksSight: false, sprite: 'caveFloor', minimap: '#4a3f33' },
  { id: 'muro_seda', char: 'Q', name: 'Pared cubierta de seda', walkable: false, blocksSight: true, sprite: 'silkWall', minimap: '#2a2630' },
  { id: 'suelo_seda', char: 'q', name: 'Suelo pegajoso', walkable: true, blocksSight: false, sprite: 'silkFloor', minimap: '#4a4652' },
  { id: 'muro_cripta', char: 'J', name: 'Muro de la cripta', walkable: false, blocksSight: true, sprite: 'cryptWall', minimap: '#15131c' },
  { id: 'suelo_cripta', char: 'j', name: 'Losas de la cripta', walkable: true, blocksSight: false, sprite: 'cryptFloor', minimap: '#3a3446' },
  { id: 'escalera_bajada', char: 'v', name: 'Escaleras de bajada', walkable: true, blocksSight: false, sprite: 'stairsDown', minimap: '#f2d888' },
  { id: 'escalera_subida', char: 'n', name: 'Escaleras de subida', walkable: true, blocksSight: false, sprite: 'stairsUp', minimap: '#f2d888' },
  // --- Biomas del mundo procedural (v0.8) ---
  { id: 'arena', char: 'a', name: 'Arena', walkable: true, blocksSight: false, sprite: 'sand', minimap: '#b89c5c' },
  { id: 'cactus', char: 'c', name: 'Cactus', walkable: false, blocksSight: false, sprite: 'cactus', minimap: '#2f6a34' },
  { id: 'palmera', char: 'F', name: 'Palmera', walkable: false, blocksSight: true, sprite: 'palm', minimap: '#2f7a3a' },
  { id: 'nieve', char: 'i', name: 'Nieve', walkable: true, blocksSight: false, sprite: 'snow', minimap: '#dce4f0' },
  { id: 'pino_nevado', char: 'P', name: 'Pino nevado', walkable: false, blocksSight: true, sprite: 'snowPine', minimap: '#7aa08a' },
  { id: 'hielo', char: 'h', name: 'Hielo', walkable: true, blocksSight: false, sprite: 'ice', minimap: '#a8d0e8' },
  { id: 'cieno', char: 'm', name: 'Cieno', walkable: true, blocksSight: false, sprite: 'mud', minimap: '#4a4430' },
  { id: 'agua_cieno', char: 'x', name: 'Aguas pantanosas', walkable: false, blocksSight: false, sprite: 'swampWater', minimap: '#2e4a3a' },
  { id: 'arbol_seco', char: 'y', name: 'Árbol seco', walkable: false, blocksSight: false, sprite: 'deadTree', minimap: '#3a2c20' },
  { id: 'grava', char: 'k', name: 'Grava', walkable: true, blocksSight: false, sprite: 'gravel', minimap: '#6a6660' },
  { id: 'pena', char: 'S', name: 'Peña', walkable: false, blocksSight: false, sprite: 'crag', minimap: '#4a4a54' },
  { id: 'tienda_campana', char: 'u', name: 'Tienda de campaña', walkable: false, blocksSight: false, sprite: 'tent', minimap: '#a8442c' },
  { id: 'fogata', char: 'd', name: 'Fogata', walkable: false, blocksSight: false, sprite: 'campfire', minimap: '#e0742c' },
  { id: 'muro_ruina', char: 'e', name: 'Muro en ruinas', walkable: false, blocksSight: true, sprite: 'stoneWall', minimap: '#3a3640' },
  // --- v0.23: decorados bajos que NO bloquean el paso (se ven pero se pisan) ---
  { id: 'guijarros', char: 'o', name: 'Guijarros', walkable: true, blocksSight: false, sprite: 'pebbles', minimap: '#7a766e' },
  { id: 'matorral', char: 'z', name: 'Matorral bajo', walkable: true, blocksSight: false, sprite: 'scrub', minimap: '#2f4a2a' },
  { id: 'tronco', char: 'V', name: 'Tronco caído', walkable: true, blocksSight: false, sprite: 'log', minimap: '#4a3a28' },
];

export default tiles;
