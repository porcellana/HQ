/**
 * Ajustes del jugador (independientes de la partida). Se guardan en
 * localStorage con su propia versión; los campos nuevos toman el valor
 * por defecto automáticamente.
 */
/** Nivel de un canal de audio. */
export type AudioLevel = 'off' | 'bajo' | 'medio' | 'alto';

export interface Settings {
  /** Mostrar joystick virtual además del toque para mover. */
  joystick: boolean;
  /** Mano dominante: coloca el joystick/botones del lado cómodo. */
  hand: 'derecha' | 'izquierda';
  /** Velocidad de animación de movimiento. */
  moveSpeed: 'lenta' | 'normal' | 'rapida';
  /** Vibración háptica en acciones importantes. */
  vibration: boolean;
  /** Dibujar la cuadrícula del mapa. */
  grid: boolean;
  /** Tamaño de la interfaz. */
  uiScale: 'normal' | 'grande';
  /** Efectos de sonido (generados por código). */
  sound: boolean;
  /** Volumen de los efectos. */
  volume: 'bajo' | 'medio' | 'alto';
  /** Música procedural (v0.12). */
  music: AudioLevel;
  /** Ambiente: viento, agua, pájaros, grillos, goteo, fuego (v0.12). */
  ambient: AudioLevel;
  /** Ciclo de día y noche en exteriores. */
  dayNight: boolean;
  /** Guía de misión: espíritu luminoso y runas hacia el objetivo de la misión seguida. */
  questGuide: boolean;
  /** Velocidad de batalla (v0.7): normal o rápida (animaciones más cortas). */
  battleSpeed: 'normal' | 'rapida';
  /** Efectos de batalla: completos, reducidos (menos partículas) o mínimos (sin sacudidas). */
  combatFx: 'completos' | 'reducidos' | 'minimos';
  /** Zoom del mapa: 0 = por defecto, +1 un nivel más cerca, −1 más lejos (ver engine/zoom.ts). */
  zoomStep: number;
  /** Calidad del 3D (resolución, distancia, decorado, luces). */
  quality: 'baja' | 'media' | 'alta';
  /** Cámara de dos dedos: invertir el sentido del giro. */
  cameraInvert: boolean;
  /** Sensibilidad del giro e inclinación de la cámara. */
  cameraSens: 'baja' | 'media' | 'alta';
  /** Niebla de exploración en el mapa (v0.11.1). */
  fog: boolean;
  /** Resplandor (bloom) a pantalla completa; sólo actúa en calidad alta (v0.13). */
  bloom: boolean;
  /** Contador de fps y estadísticas de dibujo (oculto por defecto, v0.13). */
  showFps: boolean;
  /** Clima visible: lluvia, tormenta, nieve, niebla, arena (v0.32). */
  weather: boolean;
  /** Minimapa orientado con la cámara (v0.17). */
  minimapRot: boolean;
  /** Mascotas del equipo que te siguen por el mapa (en batalla participan todas) (v0.19). */
  petsOnMap: 'ninguna' | 'una' | 'todas';
  /** Cono de visión tenue de los enemigos (v0.20). */
  showVision: boolean;
  /** Animaciones de captura de bestias (v0.21.1). */
  captureAnim: 'completa' | 'corta' | 'sin';
  /** Ceremonia de evolución (v0.25). */
  evoAnim: 'completa' | 'corta' | 'sin';
  /** Escena de descanso en el campamento (v0.28). */
  restAnim: 'completa' | 'corta' | 'sin';
  /** Control de las mascotas del equipo en batalla (v0.22). */
  petControl: 'manual' | 'auto';
  /** Anillo de alcance al lanzar desde el mapa (v0.21). */
  showRange: boolean;
  /** Señalar criaturas vinculables en mapa y batalla (v0.22.1). */
  showBindable: boolean;
  /** Botón de acceso rápido a las mascotas en el mapa (v0.27.1). */
  petDock: boolean;
  /** Modo seguro (v0.35.2): Auto lo activa tras un cierre inesperado o en dispositivos muy justos. */
  safeMode: 'auto' | 'si' | 'no';
  /** Batalla: Auto (según dispositivo y modo seguro), 3D o Simple (2D). */
  battleMode: 'auto' | '3d' | 'simple';
}

export const DEFAULT_SETTINGS: Settings = {
  joystick: true,
  hand: 'derecha',
  moveSpeed: 'normal',
  vibration: true,
  grid: false,
  uiScale: 'normal',
  sound: true,
  volume: 'medio',
  music: 'medio',
  ambient: 'medio',
  dayNight: true,
  questGuide: true,
  battleSpeed: 'normal',
  combatFx: 'completos',
  zoomStep: 0,
  quality: 'media',
  cameraInvert: false,
  cameraSens: 'media',
  fog: true,
  bloom: true,
  showFps: false,
  weather: true,
  minimapRot: false,
  petsOnMap: 'una',
  showVision: false,
  captureAnim: 'completa',
  evoAnim: 'completa',
  restAnim: 'completa',
  petControl: 'manual',
  showRange: true,
  showBindable: true,
  petDock: true,
  safeMode: 'auto',
  battleMode: 'auto',
};

const KEY = 'ecos.settings';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings> & { combatSpeed?: string };
    // v0.7: «Velocidad del combate» (paso/lenta/normal) pasa a «Velocidad de batalla».
    delete parsed.combatSpeed;
    delete (parsed as { graphics?: string }).graphics;
    // v0.18.2: nuevas velocidades de movimiento (antigua lenta→normal, normal/rápida→rápida).
    const ms = parsed as { moveSpeed?: string; moveTiers?: number };
    if (ms.moveTiers !== 2) {
      if (ms.moveSpeed === 'lenta') ms.moveSpeed = 'normal';
      else if (ms.moveSpeed === 'normal' || ms.moveSpeed === 'rapida') ms.moveSpeed = 'rapida';
      ms.moveTiers = 2;
    }
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* sin almacenamiento disponible: se ignoran */
  }
}
