/** Cofres de las mazmorras. El nivel del botín es el del piso. */
import type { LootTableDef } from '../schema';

export default [
  {
    id: 'cofre', rolls: [2, 3], gold: [4, 9], goldChance: 0.9,
    entries: [
      { pool: 'equipo', weight: 30 },
      { pool: 'accesorios', weight: 12 },
      { item: 'pocion_curacion', weight: 15, min: 1, max: 2 },
      { item: 'pocion_curacion_mayor', weight: 6 },
      { item: 'pocion_mana', weight: 10, min: 1, max: 2 },
      { item: 'antidoto', weight: 6 },
      { item: 'elixir_fuerza', weight: 4 },
      { item: 'gema_bruta', weight: 4 },
      { pool: 'consumibles', weight: 8 },
      { pool: 'sets', weight: 3 },
      { item: 'llave_vieja', weight: 1 },
      { item: 'caramelo_experiencia', weight: 3 },
      { item: 'huevo_misterioso', weight: 2 },
      { item: 'runa_vinculo_plata', weight: 3 },
      { item: 'runa_calma', weight: 2 },
      { item: 'runa_vinculo_oro', weight: 1 },
      { item: 'runa_red_luz', weight: 1 },
      { item: 'mochila_viaje', weight: 1.2 }, { item: 'mochila_reforzada', weight: 1 }, { item: 'mochila_explorador', weight: 0.8 }, { item: 'mochila_aventurero', weight: 0.5 }, { item: 'bolsa_runas', weight: 0.8 }, { item: 'bolsa_hierbas', weight: 0.8 }, { item: 'carcaj_bombas', weight: 0.6 }, { item: 'cinturon_pociones', weight: 0.8 }, { item: 'mochila_gremio', weight: 0.2 }, { item: 'bolsa_sin_fondo', weight: 0.05 },
      { nothing: true, weight: 8 },
    ],
  },
] satisfies LootTableDef[];
