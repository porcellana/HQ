/**
 * Mochilas y bolsas a la venta en las tiendas generadas (v0.38), según el tipo de comerciante,
 * el nivel de la ciudad y el tamaño del lugar. Las partidas antiguas reciben el mismo stock al cargar (`ensureBagStock`).
 */
import type { ShopDef, ShopStockEntry } from '@/data/schema';

export type ShopRole = 'general' | 'herrero' | 'alquimia' | 'armero' | 'magia' | 'negro';

export function bagStock(role: ShopRole, level: number, city: boolean): ShopStockEntry[] {
  const e = (item: string, chance: number): ShopStockEntry => ({ item, chance });
  switch (role) {
    case 'general':
      return [
        e('bolsa_tela', 0.9), e('mochila_viaje', level >= 2 ? 0.7 : 0.25), e('cinturon_pociones', 0.55), e('bolsa_hierbas', 0.5),
        e('mochila_reforzada', level >= 4 ? (city ? 0.8 : 0.45) : 0), e('mochila_explorador', level >= 6 ? (city ? 0.5 : 0.15) : 0),
      ];
    case 'armero':
      return [
        e('mochila_reforzada', 0.8), e('mochila_explorador', level >= 6 ? 0.7 : 0.2), e('mochila_aventurero', level >= 9 ? 0.6 : 0), e('mochila_gremio', level >= 12 ? 0.35 : 0),
        e('bolsa_hierbas_grande', level >= 9 ? 0.4 : 0), e('bandolera_bombas_grande', level >= 10 ? 0.4 : 0),
      ];
    case 'alquimia':
      return [e('cinturon_pociones', 0.8), e('cinturon_pociones_grande', level >= 9 ? 0.5 : 0), e('bolsa_runas', 0.5), e('carcaj_bombas', 0.5)];
    case 'magia':
      return [e('bolsa_runas_grande', level >= 10 ? 0.5 : 0), e('mochila_runica', level >= 15 ? 0.3 : 0)];
    case 'negro':
      return [e('mochila_runica', level >= 13 ? 0.4 : 0), e('bolsa_sin_fondo', level >= 14 ? 0.35 : 0)];
    default:
      return [];
  }
}

const ROLE_OF: Record<string, ShopRole> = { shop_general: 'general', shop_herrero: 'herrero', shop_alquimia: 'alquimia', shop_armero: 'armero', shop_magia: 'magia', shop_negro: 'negro' };

/** Añade el stock de mochilas a una tienda generada que no lo tenga (partidas anteriores a v0.38). */
export function ensureBagStock(shop: ShopDef): void {
  if (shop.stock.some((s) => 'item' in s && /^(bolsa_|mochila_|cinturon_|carcaj_)/.test(s.item))) return;
  const role = ROLE_OF[shop.id.split(':').pop() ?? ''];
  if (!role) return;
  shop.stock.push(...bagStock(role, shop.level, shop.level >= 5));
  if (role === 'armero' && shop.buys && !shop.buys.includes('mochila')) shop.buys.push('mochila');
}
