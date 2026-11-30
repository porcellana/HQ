/** Resumen puro del atajo de mascotas del mapa (contadores y alertas). Sin DOM. */
import * as Pets from './pets';

export type DockAlert = 'herida' | 'evolucion' | 'pendiente' | null;

export interface DockSummary {
  /** Mascotas en el equipo. */
  team: number;
  /** En pie (pueden combatir). */
  up: number;
  /** Heridas (KO). */
  hurt: number;
  /** Con alguna evolución lista. */
  ready: number;
  /** Con subida de nivel / movimiento nuevo / evolución por decidir. */
  pending: number;
  /** En la granja. */
  stable: number;
  /** Bestiario: especies vistas, vinculadas y total. */
  seen: number;
  caught: number;
  total: number;
  /** Prioridad: herida > evolución > pendiente. */
  alert: DockAlert;
  /** Sin mascotas en el equipo. */
  empty: boolean;
}

/** `ready` decide si una mascota puede evolucionar ya (depende de la partida: hora, lugar…). */
export function petDock(pets: Pets.PetsState | undefined, total: number, ready: (p: Pets.PetInstance) => boolean = () => false): DockSummary {
  const team = pets?.team ?? [];
  const hurt = team.filter((p) => Pets.isKO(p)).length;
  const rd = team.filter((p) => ready(p)).length;
  const pending = team.filter((p) => p.pendingMoves.length > 0 || p.pendingEvolution).length;
  return {
    team: team.length, up: team.length - hurt, hurt, ready: rd, pending, stable: pets?.stable.length ?? 0,
    seen: pets?.seen.length ?? 0, caught: pets?.caught.length ?? 0, total,
    alert: hurt ? 'herida' : rd ? 'evolucion' : pending ? 'pendiente' : null,
    empty: team.length === 0,
  };
}
