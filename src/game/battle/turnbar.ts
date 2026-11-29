/** Plan del marcador de turnos (puro): ronda actual + separador + unos pocos de la siguiente, sin repetir. */
export interface TurnChip {
  /** Clave estable (id + ronda) para animar el desplazamiento. */
  key: string;
  id: string;
  /** 0 = ronda actual, 1 = siguiente (atenuado). */
  r: 0 | 1;
}

/** Cuántos iconos de la ronda siguiente se asoman. */
export const TURNBAR_NEXT = 2;

export function turnBarPlan(round: number, order: string[], next: string[], maxNext = TURNBAR_NEXT): TurnChip[] {
  const out: TurnChip[] = [];
  const seen = new Set<string>();
  for (const id of order) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ key: `${round}:${id}`, id, r: 0 });
  }
  const seenNext = new Set<string>();
  for (const id of next) {
    if (seenNext.size >= maxNext) break;
    if (seenNext.has(id)) continue;
    seenNext.add(id);
    out.push({ key: `${round + 1}:${id}`, id, r: 1 });
  }
  return out;
}
