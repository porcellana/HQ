/**
 * Sombras de contacto horneadas en el color del suelo (puro). Sirven para la calidad Media/Baja (sin
 * mapa de sombras): cada árbol, roca y bloque de muro/tejado proyecta una mancha blanda y alargada
 * hacia el lado contrario al sol, más oscura junto a su pie. En Alta se atenúa (ya hay shadow map).
 */

/** Tipo de oclusor de una casilla: 0 nada, 1 árbol, 2 bloque (muro/tejado), 3 roca/objeto bajo. */
export type OccKind = 0 | 1 | 2 | 3;

export class OccGrid {
  readonly cells: Uint8Array;
  constructor(readonly w: number, readonly h: number, get: (x: number, y: number) => OccKind) {
    this.cells = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.cells[y * w + x] = get(x, y);
  }
  at(x: number, y: number): OccKind {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : (this.cells[y * this.w + x] as OccKind);
  }
}

/** Dirección de la luz (de la casilla hacia el sol) en el plano xz, normalizada: tarde, desde el noroeste. */
export const SUN_XZ: [number, number] = [-0.6, -0.8];

/**
 * Oscuridad 0..1 en un punto (px,pz) del suelo. Árboles y rocas: elipse desplazada contra el sol;
 * bloques: marcha hacia el sol y comprueba si hay muro a una distancia menor que su altura.
 */
export function contactShade(g: OccGrid, px: number, pz: number, sun: [number, number] = SUN_XZ): number {
  const tx = Math.floor(px), tz = Math.floor(pz);
  let dark = 0;
  const sx = -sun[0], sz = -sun[1]; // hacia donde cae la sombra
  const px2 = -sz, pz2 = sx; // perpendicular
  for (let dz = -2; dz <= 2; dz++)
    for (let dx = -2; dx <= 2; dx++) {
      const k = g.at(tx + dx, tz + dz);
      if (k !== 1 && k !== 3) continue;
      const cx = tx + dx + 0.5, cz = tz + dz + 0.5;
      const len = k === 1 ? 0.55 : 0.25, rad = k === 1 ? 0.62 : 0.4;
      const ex = cx + sx * len, ez = cz + sz * len;
      const rx = px - ex, rz = pz - ez;
      const a = (rx * sx + rz * sz) / (rad * 1.45), b = (rx * px2 + rz * pz2) / rad;
      const q = a * a + b * b;
      if (q < 1) dark = Math.max(dark, (1 - q) * (k === 1 ? 0.85 : 0.6));
    }
  // Bloques: ¿hay muro entre el punto y el sol dentro de su sombra? (altura ~1.3 casillas)
  let blk = 0;
  for (let i = 1; i <= 4; i++) {
    const d = i * 0.32;
    if (g.at(Math.floor(px - sx * d), Math.floor(pz - sz * d)) === 2) { blk = Math.max(blk, 1 - (i - 1) * 0.22); break; }
  }
  return Math.min(1, Math.max(dark, blk * 0.8));
}
