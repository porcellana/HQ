/** Colocación de etiquetas sin solaparse (pura): de delante hacia atrás, si choca sube lo justo. */
export interface LabelBox { id: string; x: number; top: number; w: number; h: number; /** Profundidad en pantalla (y de los pies): mayor = más cerca. */ depth: number }

export function separateLabels(boxes: LabelBox[], minTop = 6, gap = 2): LabelBox[] {
  const sorted = [...boxes].sort((a, b) => b.depth - a.depth);
  const placed: LabelBox[] = [];
  for (const l of sorted) {
    let moved = true;
    for (let g = 0; g < 10 && moved; g++) {
      moved = false;
      for (const q of placed) {
        const ox = Math.min(l.x + l.w / 2, q.x + q.w / 2) - Math.max(l.x - l.w / 2, q.x - q.w / 2);
        const oy = Math.min(l.top + l.h, q.top + q.h) - Math.max(l.top, q.top);
        if (ox > 0 && oy > -gap + 1) {
          l.top = q.top - l.h - gap;
          moved = true;
        }
      }
    }
    l.top = Math.max(minTop, l.top);
    placed.push(l);
  }
  return sorted;
}

/** Etiquetas que se muestran en versión compacta (solo barra y nivel): todas salvo la destacada si hay más de 6. */
export function compactLabels(ids: string[], focus: string | null, max = 6): Set<string> {
  if (ids.length <= max) return new Set();
  return new Set(ids.filter((i) => i !== focus));
}
