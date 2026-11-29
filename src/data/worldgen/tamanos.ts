/**
 * Tamaños de las zonas del mundo procedural (v0.23). Cada zona tiene su ancho×alto propio (no
 * cuadrado) según su tipo de lugar y la semilla: se elige una «clase» por peso y luego un ancho y
 * un alto independientes dentro de su rango. Todo en casillas. El motor no conoce estos números.
 */
export interface SizeClass {
  name: string;
  w: [number, number];
  h: [number, number];
  weight: number;
}

/** Superficie de cada tipo de lugar. */
export const SURFACE: Record<string, SizeClass[]> = {
  aldea: [
    { name: 'caserío', w: [22, 30], h: [20, 28], weight: 3 },
    { name: 'aldea', w: [30, 44], h: [26, 38], weight: 5 },
  ],
  pueblo: [
    { name: 'pueblo', w: [44, 64], h: [38, 56], weight: 5 },
    { name: 'villa grande', w: [64, 90], h: [54, 76], weight: 2 },
  ],
  ciudad: [
    { name: 'ciudad', w: [70, 100], h: [60, 88], weight: 4 },
    { name: 'ciudad grande', w: [100, 150], h: [88, 130], weight: 4 },
    { name: 'metrópolis', w: [150, 220], h: [130, 190], weight: 2 },
  ],
  campamento: [
    { name: 'claro con tiendas', w: [12, 18], h: [12, 16], weight: 4 },
    { name: 'campamento amplio', w: [18, 30], h: [16, 26], weight: 3 },
  ],
  ruinas: [
    { name: 'ruina menor', w: [14, 20], h: [12, 18], weight: 3 },
    { name: 'ruinas', w: [22, 40], h: [20, 34], weight: 4 },
  ],
  cueva: [
    { name: 'boca de cueva', w: [10, 16], h: [8, 14], weight: 4 },
    { name: 'ladera', w: [18, 36], h: [16, 32], weight: 3 },
  ],
  mazmorra: [
    { name: 'entrada', w: [16, 26], h: [14, 24], weight: 3 },
    { name: 'explanada', w: [26, 46], h: [22, 40], weight: 3 },
  ],
  wild: [
    { name: 'claro', w: [10, 22], h: [10, 20], weight: 3 },
    { name: 'paraje', w: [28, 52], h: [24, 46], weight: 5 },
    { name: 'región', w: [52, 90], h: [44, 80], weight: 4 },
    { name: 'comarca', w: [90, 120], h: [76, 104], weight: 1 },
  ],
};

/** Plantas subterráneas (cuevas y mazmorras de la rejilla). */
export const UNDERGROUND: Record<'cueva' | 'mazmorra', SizeClass[]> = {
  cueva: [
    { name: 'gruta', w: [16, 24], h: [14, 22], weight: 3 },
    { name: 'cueva', w: [26, 44], h: [24, 40], weight: 4 },
    { name: 'cavernas', w: [46, 70], h: [40, 62], weight: 2 },
  ],
  mazmorra: [
    { name: 'cripta', w: [22, 34], h: [20, 32], weight: 3 },
    { name: 'mazmorra', w: [36, 56], h: [32, 52], weight: 4 },
    { name: 'complejo', w: [58, 84], h: [50, 76], weight: 2 },
  ],
};

/** Multiplicador por bioma (las montañas y bosques son más extensos; el pantano, algo menos). */
export const BIOME_SCALE: Record<string, number> = { bosque: 1.15, montana: 1.1, pradera: 1.1, desierto: 1.15, pantano: 0.9, costa: 1, nieve: 1.05 };

/** Límites duros (el generador y los tests los respetan). */
export const SIZE_LIMITS = { min: 8, max: 240 };

/** Casillas de ancho de una salida de borde según el largo del borde (2 en las zonas pequeñas). */
export function exitSpanFor(len: number): number {
  return len < 24 ? 2 : len < 56 ? 3 : len < 110 ? 4 : len < 170 ? 6 : 8;
}
