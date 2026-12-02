/**
 * Formaciones de batalla (v0.37, pura): posición en pantalla de cada combatiente.
 * Grupo a la derecha en arco (el héroe más adelantado, el resto alternando detrás);
 * enemigos a la izquierda por filas (los pequeños delante, los grandes y jefes detrás).
 * Una relajación final garantiza una separación mínima = suma de radios + margen.
 */
export interface Pt { x: number; y: number }
export interface FormUnit { /** Radio en px del cuerpo en pantalla. */ r: number; /** Grande/jefe: va detrás. */ big?: boolean }

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Escala de la cámara según cuánta gente hay (más gente, más lejos). */
export function crowdScale(n: number): number {
  return n <= 2 ? 1 : n <= 3 ? 0.94 : n <= 4 ? 0.88 : n <= 6 ? 0.78 : n <= 8 ? 0.7 : 0.64;
}

/** Huecos del grupo en fracciones (0 = el más adelantado). */
export function partySlots(n: number): Pt[] {
  if (n <= 0) return [];
  if (n === 1) return [{ x: 0.74, y: 0.74 }];
  const raw: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    raw.push({ x: 0.84 - 0.26 * Math.sin(Math.PI * t) + (i % 2) * 0.1, y: 0.48 + 0.44 * t });
  }
  // Delante = el más cercano a los enemigos (x menor); alterna a ambos lados del centro del arco.
  return raw.sort((a, b) => a.x - b.x || Math.abs(a.y - 0.7) - Math.abs(b.y - 0.7));
}

/** Huecos de los enemigos en fracciones; `units` ya ordenadas: primero los más grandes. */
export function foeSlots(units: FormUnit[]): Pt[] {
  const n = units.length;
  if (n === 0) return [];
  if (n === 1) return [{ x: units[0]!.big ? 0.3 : 0.28, y: units[0]!.big ? 0.72 : 0.74 }];
  if (n === 2) return [{ x: 0.2, y: 0.62 }, { x: 0.4, y: 0.82 }];
  const rows = n <= 4 ? 2 : 3;
  const per: number[] = [];
  let left = n;
  // La fila trasera (la primera) lleva menos; las delanteras, el resto.
  for (let k = 0; k < rows; k++) {
    const c = k === 0 ? Math.max(1, Math.floor(n / rows)) : Math.ceil(left / (rows - k));
    per.push(Math.min(c, left));
    left -= per[k]!;
  }
  const out: Pt[] = [];
  per.forEach((c, k) => {
    const y = 0.52 + (0.38 * k) / (rows - 1);
    for (let j = 0; j < c; j++) {
      const span = 0.34;
      const x = c === 1 ? 0.27 : 0.1 + (span * j) / (c - 1) + (k % 2 ? 0.05 : 0);
      out.push({ x, y });
    }
  });
  return out;
}

/** Coloca a todos en píxeles dentro del área W×H con separación mínima entre cuerpos. */
export function formation(W: number, H: number, party: FormUnit[], foes: FormUnit[], margin = 6): { party: Pt[]; foes: Pt[] } {
  const ps = partySlots(party.length).map((p) => ({ x: p.x * W, y: p.y * H }));
  const order = foes.map((_, i) => i).sort((a, b) => Number(!!foes[b]!.big) - Number(!!foes[a]!.big) || foes[b]!.r - foes[a]!.r);
  const fs = foeSlots(order.map((i) => foes[i]!)).map((p) => ({ x: p.x * W, y: p.y * H }));
  const foeOut: Pt[] = new Array(foes.length);
  order.forEach((idx, k) => { foeOut[idx] = fs[k]!; });
  const all = [
    ...ps.map((p, i) => ({ p, r: party[i]!.r, side: 1 })),
    ...foeOut.map((p, i) => ({ p, r: foes[i]!.r, side: -1 })),
  ];
  const yMin = 0.4 * H, yMax = 0.95 * H;
  for (let it = 0; it < 80; it++) {
    let moved = false;
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i]!, b = all[j]!;
        let dx = b.p.x - a.p.x, dy = b.p.y - a.p.y;
        let d = Math.hypot(dx, dy);
        const need = a.r + b.r + margin;
        if (d >= need) continue;
        if (d < 1e-3) { dx = 1; dy = 0; d = 1; }
        const push = (need - d) / 2 + 0.25;
        // Se separan sobre todo en vertical (más sitio) y un poco en horizontal.
        const ux = dx / d, uy = dy / d;
        a.p.x -= ux * push * 0.6; b.p.x += ux * push * 0.6;
        a.p.y -= uy * push * 1.1; b.p.y += uy * push * 1.1;
        moved = true;
      }
    }
    for (const u of all) {
      u.p.x = u.side > 0 ? clamp(u.p.x, 0.5 * W, W - u.r - 4) : clamp(u.p.x, u.r + 4, 0.52 * W);
      u.p.y = clamp(u.p.y, yMin, yMax);
    }
    if (!moved) break;
  }
  return { party: all.slice(0, party.length).map((u) => u.p), foes: all.slice(party.length).map((u) => u.p) };
}
