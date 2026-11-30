/**
 * RANURAS Y DESCANSOS (v0.28, datos). Cómo lanza cada clase y qué recupera en los descansos.
 *  - `progress`: 'full' = lanzador completo (mago, clérigo, druida, bardo); 'half' = medio (explorador); 'none' = marcial.
 *  - `shortRecovery`: lo que devuelve un descanso corto además de los usos de «descanso corto».
 *    · `arcane`: Recuperación arcana (una vez al día): ranuras por total de niveles ≤ la mitad del nivel de clase.
 *    · `one`: una ranura de nivel ≤ `maxLevel` (clérigo, druida), desde el nivel `from`.
 */
export interface CastingDef {
  progress: 'full' | 'half' | 'none';
  shortRecovery?: { kind: 'arcane' } | { kind: 'one'; maxLevel: number; from: number };
  /** Nombre del rasgo de recuperación (se muestra en la hoja de descanso). */
  recoveryName?: string;
}

export const CASTING: Record<string, CastingDef> = {
  mago: { progress: 'full', shortRecovery: { kind: 'arcane' }, recoveryName: 'Recuperación arcana' },
  clerigo: { progress: 'full', shortRecovery: { kind: 'one', maxLevel: 2, from: 2 }, recoveryName: 'Canalizar la fe' },
  druida: { progress: 'full', shortRecovery: { kind: 'one', maxLevel: 2, from: 2 }, recoveryName: 'Comunión con la naturaleza' },
  bardo: { progress: 'full', shortRecovery: { kind: 'one', maxLevel: 1, from: 5 }, recoveryName: 'Fuente de inspiración' },
  explorador: { progress: 'half' },
  guerrero: { progress: 'none' },
  barbaro: { progress: 'none' },
  picaro: { progress: 'none' },
};

/** Ranuras de un lanzador completo por nivel de clase (1..20): [1.º, 2.º, 3.º, 4.º, 5.º]. */
export const FULL_SLOTS: number[][] = [
  [2], [3], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1],
  [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 3], [4, 3, 3, 3, 1], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2],
];

/** Constantes de descanso. Un día de juego son 600 turnos (ver viewconst). */
export const REST = {
  /** Turnos que pasan en un descanso corto (≈ 1 h) y largo (≈ 8 h). */
  shortTurns: 25,
  longTurns: 200,
  /** Tiempo mínimo entre dos descansos largos (un día de juego). */
  longCooldownTurns: 600,
  /** Enemigos a esta distancia (casillas) o en alerta impiden descansar. */
  hostileRadius: 12,
  /** Posada: oro por nivel de personaje (mínimo `innMin`). */
  innPerLevel: 4,
  innMin: 8,
  /** Probabilidad de evento en un descanso largo. */
  eventChance: { campo: 0.34, campamento: 0.3, casa: 0.12, posada: 0.14 },
  /** Dados de golpe que se recuperan en un descanso largo (fracción del máximo, mín. 1). */
  hitDiceBack: 0.5,
} as const;
