/**
 * ESCENA DE BATALLA 3D: diorama del bioma (suelo, árboles, rocas, muros, antorchas, cielo, niebla y
 * luz según la hora) con los combatientes como modelos 3D animados (grupo a la derecha, enemigos a
 * la izquierda), sombras blandas, auras de estado, proyectiles y partículas luminosas. La cámara
 * es cinematográfica pero suave (respira y sigue ligeramente al que actúa), sin zoom brusco.
 */
import type { Biome } from '@/game/battle/biome';
import { buildChunk, CHUNK, Geo, type ChunkData, type Grid3D, type Light } from './terrain';
import { hash2, hexRgb, MeshBuilder, STRIDE } from './mesh';
import { emissive, staticModel, torus, type Rig } from './models';
import { rigMatrices, rigPose, type AnimInput } from './anim';
import { envFor, zoneStyle, type Env } from './style';
import { getActiveWeather, weatherLook, weatherTint } from './weather';
import { ident, invert, lookAt, mul, perspective, project, scaleXYZ, trs, unprojectRay, type Mat4 } from './mat';
import { BLOB_FS, BLOB_VS, MAX_LIGHTS, SKY_FS, SKY_VS, WORLD_FS, WORLD_VS } from './shaders';
import { finishProg, initWorldSamplers, progReady, SpriteBatch, startProg, type Prog } from './glutil';
import { StageTimer, WorkQueue } from '@/game/diag/budget';
import type { QualityCfg } from './quality';
import { flicker, type DayClock } from './daycycle';
import { blobMatrix } from './shadow';
import { TIER_AURA, tierMote } from '../battleFx';
import { backdropMesh, floorDetailMesh } from './backdrop';
import { glFailed, gpuRegistry, releaseGl, trackGl, type GlTracker, type StagePlan } from './gpumem';

export const BATTLE_W = 36;
export const BATTLE_H = 22;

/** Variante del suelo según el bioma del mundo procedural (nieve, desierto, pantano...). */
export type BattleTheme = 'nieve' | 'desierto' | 'pantano' | 'costa';

/**
 * Cuadrícula del escenario de un bioma (pura y determinista por semilla). La zona de combate
 * (x 5..W-5, y >= 9) es suelo liso: el decorado vive sólo al fondo y a los lados, lejos de la cámara.
 */
export function battleGrid(biome: Biome, seed: number, theme?: BattleTheme): Grid3D {
  const W = BATTLE_W, H = BATTLE_H;
  const cells: string[] = new Array<string>(W * H);
  const floor: Record<Biome, string> = {
    pradera: 'grass', bosque: 'grass', montana: 'gravel', cueva: 'caveFloor', cripta: 'cryptFloor',
    galerias: 'stoneFloor', puerto: 'dock', aldea: 'dirt', interior: 'woodFloor',
  };
  let f = floor[biome];
  if (theme === 'nieve' && (biome === 'pradera' || biome === 'bosque' || biome === 'montana')) f = 'snow';
  else if (theme === 'desierto' && (biome === 'pradera' || biome === 'montana')) f = 'sand';
  else if (theme === 'pantano' && (biome === 'bosque' || biome === 'pradera')) f = 'mud';
  const r = (x: number, y: number, s = 0): number => hash2(x, y, seed * 17 + s);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cells[y * W + x] = f;
  const set = (x: number, y: number, s: string): void => {
    if (x >= 0 && y >= 0 && x < W && y < H) cells[y * W + x] = s;
  };
  const clear = (x: number, y: number): boolean => y >= 8 && x >= 5 && x < W - 5;
  const tree = theme === 'nieve' ? 'snowPine' : theme === 'desierto' ? 'cactus' : theme === 'pantano' ? 'deadTree' : null;
  switch (biome) {
    case 'pradera':
    case 'bosque': {
      const dens = biome === 'bosque' ? 0.5 : 0.22;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (clear(x, y) || y >= 8 && x >= 4 && x < W - 4) continue;
        if (r(x, y, 2) < dens) set(x, y, tree ?? (biome === 'bosque' ? (r(x, y, 3) < 0.5 ? 'pine' : 'tree') : r(x, y, 3) < 0.6 ? 'tree' : 'bush'));
      }
      break;
    }
    case 'montana':
      for (let y = 0; y < 7; y++) for (let x = 0; x < W; x++) if (y < 5 || r(x, y, 2) < 0.5) set(x, y, 'crag');
      for (let y = 7; y < H; y++) for (let x = 0; x < W; x++) if ((x < 4 || x >= W - 4) && r(x, y, 3) < 0.35) set(x, y, 'crag');
      break;
    case 'cueva':
    case 'galerias':
    case 'cripta': {
      const w = biome === 'cueva' ? 'caveWall' : biome === 'cripta' ? 'cryptWall' : 'stoneWall';
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (y < 7 || x < 4 || x >= W - 4) set(x, y, w);
        else if (biome === 'cripta' && y >= 8 && (x < 6 || x >= W - 6) && !clear(x, y) && r(x, y, 7) < 0.2) set(x, y, 'grave');
      }
      break;
    }
    case 'puerto':
      for (let y = 0; y < 7; y++) for (let x = 0; x < W; x++) set(x, y, 'water');
      break;
    case 'aldea':
      for (let y = 0; y < 8; y++) for (let x = 0; x < W; x++) {
        if (y < 3) set(x, y, 'roof');
        else if (y === 3 || y === 4) set(x, y, x % 7 === 3 ? 'door' : 'woodWall');
        else set(x, y, r(x, y, 2) < 0.25 ? 'cobble' : 'dirt');
      }
      for (let x = 0; x < W; x += 7) set(x + 5, 5, 'barrel');
      break;
    case 'interior':
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (y < 6 || x < 4 || x >= W - 4) set(x, y, 'woodWall');
      }
      for (let x = 6; x < W - 6; x += 5) set(x, 6, 'shelf');
      break;
  }
  return {
    width: W, height: H, kind: biome === 'pradera' || biome === 'bosque' || biome === 'montana' ? 'town' : biome === 'aldea' || biome === 'puerto' ? 'town' : 'interior',
    seed, sprite: (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? f : cells[y * W + x]!),
  };
}

/** Datos de un combatiente para dibujarlo en un fotograma. */
export interface UnitDraw {
  rig: Rig;
  /** Posición de los pies en el mundo y giro. */
  x: number; y: number; z: number; yaw: number; scale: number;
  anim: AnimInput;
  /** Destello blanco/rojo 0..1, deformación (aplastar/estirar), desintegración 0..1. */
  flash: number; squash: number; dissolve: number;
  /** Opacidad de la sombra y color del aura bajo los pies (estado), anillo de objetivo/turno. */
  shadow: number; aura?: string | undefined; ring?: string | undefined;
  /** Color de la desintegración. */
  dissolveCol?: string;
  /** Atenuación 0..1 (cinemática de captura: el resto de combatientes se oscurece). */
  dim?: number;
  /** Rango del enemigo: 1 élite, 2 jefe (aura con motas). */
  tier?: 0 | 1 | 2;
}
export interface Projectile { x: number; y: number; z: number; kind: 'orb' | 'arrow'; color: string; size: number; yaw?: number; pitch?: number }
export interface Frame {
  units: UnitDraw[]; shakeX: number; shakeY: number; focusX: number; sprites: Array<[number, number, number, number, number, number, number, number]>; projectiles: Projectile[];
  /** Cinemática de captura (v0.21.1): piezas sueltas, luces dinámicas y giro/desplazamiento/empuje de cámara. */
  props?: Array<{ mesh: Float32Array; m: Float32Array }>; lights?: Light[]; /** Oscurece el escenario (no los combatientes) 0..1. */ sceneDim?: number; camYaw?: number; camDx?: number; camDd?: number;
}

const FOV = 0.62;
const PITCH = 0.4;
/** Centro de la acción en el mundo (casillas del diorama). */
export const STAGE_CENTER: [number, number, number] = [18, 0.45, 14.2];

/** Altura en píxeles de un héroe (1,08 unidades) según el tamaño de la escena. Pura. */
export function heroPixels(w: number, h: number): number {
  return Math.max(70, Math.min(140, Math.min(w * 0.22, h * 0.27)));
}

/** Distancia de cámara para que 1 unidad mida `ppu` píxeles en el centro de la escena. Pura. */
export function cameraDistance(h: number, ppu: number): number {
  return h / 2 / (Math.tan(FOV / 2) * ppu);
}

/** Instancias que dan fuego o luz amarilla: nunca aparecen en el escenario de batalla. */
const NO_FIRE = new Set(['torch', 'brazier', 'campfire', 'lamp', 'streetlamp', 'hearth', 'altar']);

/** Luz de batalla legible: clave clara, relleno fresco, niebla suave y sin oscuridad total en cuevas. */
export function battleEnv(e: Env, cave: boolean, cozy: boolean): Env {
  const mixc = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  if (cave) {
    return {
      ...e,
      sunCol: [0.62, 0.7, 0.92], ambTop: [0.55, 0.58, 0.7], ambBottom: [0.24, 0.24, 0.3],
      fog: mixc(e.fog, [0.1, 0.12, 0.2], 0.6), fogDensity: 0.045, shadowStrength: 0.5,
      sunDir: [-0.35, 0.82, 0.45],
    };
  }
  if (cozy) return { ...e, ambTop: mixc(e.ambTop, [0.78, 0.72, 0.68], 0.5), ambBottom: mixc(e.ambBottom, [0.4, 0.34, 0.3], 0.5), fogDensity: Math.min(e.fogDensity, 0.03) };
  return { ...e, ambTop: mixc(e.ambTop, [0.7, 0.78, 0.9], 0.25), fogDensity: Math.min(e.fogDensity, 0.04) };
}

const ringCache = new Map<string, Float32Array>();
function ringMesh(col: string): Float32Array {
  let a = ringCache.get(col);
  if (!a) {
    const m = new MeshBuilder();
    const c = hexRgb(col);
    torus(m, 0, 0.04, 0, 0.55, 0.022, c, 28);
    torus(m, 0, 0.04, 0, 0.42, 0.01, c, 24);
    emissive(m, 0);
    a = m.toArray();
    ringCache.set(col, a);
  }
  return a;
}
function arrowMesh(): Float32Array {
  const m = new MeshBuilder();
  m.limb(0, 0, -0.34, 0, 0, 0.3, 0.012, 0.012, hexRgb('#e8e0c8'), { seg: 5 });
  m.limb(0, 0, 0.28, 0, 0, 0.44, 0.04, 0.004, hexRgb('#cfd4e0'), { seg: 6 });
  m.ball(0.0, 0.0, -0.34, 0.03, 0.03, 0.05, hexRgb('#c04040'), { seg: 6, ring: 4 });
  return m.toArray();
}

const WORLD_UNIFORMS = ['uVP', 'uModel', 'uTime', 'uWind', 'uCam', 'uFogCol', 'uFogDen', 'uFogOff', 'uSunDir', 'uSunCol', 'uAmbTop', 'uAmbBot', 'uFlash', 'uDis', 'uDisY', 'uDisCol', 'uWin', 'uSh', 'uShVP', 'uShP', 'uVis', 'uVisP', 'uL', 'uLC', 'uNL'];
const SKY_UNIFORMS = ['uInv', 'uEye', 'uTop', 'uHor', 'uFog', 'uSunDir', 'uSunCol', 'uTime', 'uStars', 'uFlat', 'uMoon', 'uWarm', 'uBias'];

export class Battle3D {
  readonly canvas: HTMLCanvasElement;
  private gl!: WebGL2RenderingContext;
  private tracker: GlTracker | null = null;
  /** Modo simple (v0.35.1): sin WebGL; fondo degradado y siluetas en 2D con la misma cámara y la misma API. */
  readonly flatMode: boolean;
  private flatCtx: CanvasRenderingContext2D | null = null;
  private world!: Prog;
  private blob!: Prog;
  private sky!: Prog;
  private spr!: SpriteBatch;
  private meshes: Array<{ buf: WebGLBuffer; n: number }> = [];
  private insts: Array<{ model: { buf: WebGLBuffer; n: number }; inst: WebGLBuffer; count: number }> = [];
  private lights: Light[] = [];
  private env!: Env;
  private t = 0;
  private statics = new Map<string, { buf: WebGLBuffer; n: number }>();
  private bufs = new WeakMap<Float32Array, WebGLBuffer>();
  private blobBuf!: { buf: WebGLBuffer; n: number };
  private windy = 1;
  private blobM = new Float32Array(16);
  private flat = false;
  /** Medidas actuales (px CSS) y cámara. */
  w = 1;
  h = 1;
  ppu = 100;
  private dist = 8;
  private centerY = 0.6;
  private vp: Mat4 = ident();
  private inv: Mat4 | null = null;
  private eye: [number, number, number] = [18, 3, 22];
  private baseInv: Mat4 | null = null;
  private lost = false;
  onLost: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement, biome: Biome, seed: number, night: number, q: QualityCfg, clock?: DayClock, theme?: BattleTheme, plan?: StagePlan) {
    this.canvas = canvas;
    this.flatMode = plan?.mode === 'flat';
    if (this.flatMode) {
      this.flatCtx = canvas.getContext('2d');
      const grid0 = battleGrid(biome, seed, theme);
      const style0 = { ...zoneStyle(grid0), cozy: biome === 'interior' };
      const cave0 = biome === 'cueva' || biome === 'cripta' || biome === 'galerias';
      this.env = battleEnv(envFor(style0, night, cave0 ? 0.3 : biome === 'interior' ? 0.1 : 0, 0.35, clock), cave0, biome === 'interior');
      return;
    }
    const gl = canvas.getContext('webgl2', { antialias: plan?.antialias ?? true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 no disponible');
    this.gl = gl;
    this.tracker = trackGl(gl);
    gpuRegistry.contexts++;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.onLost?.();
    });
    try {
      this.queueBuild(gl, biome, seed, night, q, clock, theme);
    } catch (e) {
      this.destroy();
      throw e;
    }
  }

  /** Escalonado (v0.35.2): la escena se construye en tareas cortas repartidas en fotogramas. */
  private work = new WorkQueue(() => performance.now());
  readonly timer = new StageTimer(() => performance.now());
  /** Etiqueta de la tarea en curso (para el registro previo a ejecutarla). */
  onStep: ((label: string) => void) | null = null;
  /** Error ocurrido al construir (lo recoge la escena para degradar). */
  buildError: unknown = null;
  private warming = false;
  get ready(): boolean { return (this.work.done || this.warming) && !this.buildError; }
  get worstStepMs(): number { return this.work.worst; }
  /** Avanza la construcción con presupuesto de ms por fotograma. true cuando está lista. */
  pump(budgetMs: number): boolean {
    if (this.work.done || this.freed || this.lost) return this.ready;
    try {
      this.work.pump(budgetMs);
      if (this.work.done) {
        if (glFailed(this.gl)) throw new Error('memoria gráfica insuficiente (OUT_OF_MEMORY)');
        this.timer.mark('listo');
      }
    } catch (e) {
      this.buildError = e;
      this.work.clear();
    }
    return this.ready;
  }
  /** Sube a la GPU las mallas de los modelos en tareas cortas (una por modelo), antes del primer fotograma. */
  queueRigs(rigs: Array<{ parts: Array<{ mesh: Float32Array }> }>): void {
    if (this.flatMode || this.freed) return;
    for (const rig of rigs) {
      this.work.add('modelo', () => { this.onStep?.('modelo'); for (const p of rig.parts) this.bufFor(p.mesh); this.timer.mark('modelo'); });
    }
  }
  /** Construye todo de una vez (pruebas y reintentos que necesitan la escena ya). */
  buildNow(): void {
    while (!this.work.done && !this.buildError) this.pump(1e9);
    if (this.buildError) throw this.buildError;
  }

  private queueBuild(gl: WebGL2RenderingContext, biome: Biome, seed: number, night: number, q: QualityCfg, clock?: DayClock, theme?: BattleTheme): void {
    const T = (label: string, fn: () => void | boolean): void => {
      this.work.add(label, () => { this.onStep?.(label); const r = fn(); if (r !== false) this.timer.mark(label); return r; });
    };
    // 1. Shaders: se lanzan juntos y se esperan sin bloquear.
    T('shaders-inicio', () => {
      this.world = startProg(gl, WORLD_VS, WORLD_FS, WORLD_UNIFORMS);
      this.blob = startProg(gl, BLOB_VS, BLOB_FS, ['uVP', 'uModel', 'uAlpha']);
      this.sky = startProg(gl, SKY_VS, SKY_FS, SKY_UNIFORMS);
    });
    T('shaders-espera', () => progReady(gl, this.world) && progReady(gl, this.blob) && progReady(gl, this.sky));
    T('shaders-enlace', () => {
      finishProg(gl, this.world); finishProg(gl, this.blob); finishProg(gl, this.sky);
      initWorldSamplers(gl, this.world);
      this.spr = new SpriteBatch(gl, 900);
    });
    T('escena', () => this.buildScene(gl, biome, seed, night, q, clock, theme));
  }

  private buildScene(gl: WebGL2RenderingContext, biome: Biome, seed: number, night: number, q: QualityCfg, clock?: DayClock, theme?: BattleTheme): void {
    const T = (label: string, fn: () => void): void => {
      this.work.add(label, () => { this.onStep?.(label); fn(); this.timer.mark(label); });
    };
    gl.enable(gl.DEPTH_TEST);
    gl.vertexAttribDivisor(4, 1);
    gl.vertexAttribDivisor(5, 1);
    const grid = battleGrid(biome, seed, theme);
    const geo = new Geo(grid, true);
    const style = { ...zoneStyle(grid), cozy: biome === 'interior' };
    const cave = biome === 'cueva' || biome === 'cripta' || biome === 'galerias';
    this.env = battleEnv(envFor(style, night, cave ? 0.3 : biome === 'interior' ? 0.1 : 0, 0.35, clock), cave, biome === 'interior');
    const wk = style.enclosed ? 'despejado' : getActiveWeather();
    if (wk !== 'despejado') {
      const wl = weatherLook(wk), e = this.env;
      e.fog = weatherTint(e.fog, wk); e.skyTop = weatherTint(e.skyTop, wk); e.skyHorizon = weatherTint(e.skyHorizon, wk);
      e.fogDensity *= wl.fogMul * 0.8;
      const sk = 1 - wl.dark * 0.6;
      e.sunCol = [e.sunCol[0] * sk, e.sunCol[1] * sk, e.sunCol[2] * sk];
    }
    this.windy = style.wind;
    this.flat = style.enclosed;
    const nc = Math.ceil(BATTLE_W / CHUNK), nz = Math.ceil(BATTLE_H / CHUNK);
    for (let cz = 0; cz < nz; cz++) for (let cx = 0; cx < nc; cx++) T(`malla ${cx},${cz}`, () => this.addChunk(buildChunk(geo, cx, cz, { density: q.density, battle: true })));
    T('luces', () => this.addStageLights(cave, biome, night));
    // Fondo lejano (montañas, colinas, bosques, velas) y detalles pequeños del suelo.
    T('fondo', () => {
      const bd = backdropMesh({ biome, theme, seed, night, fog: [this.env.fog[0], this.env.fog[1], this.env.fog[2]], density: q.density });
      if (bd.length) this.meshes.push(this.up(bd));
    });
    T('suelo-detalle', () => {
      if (biome !== 'interior' && biome !== 'aldea' && biome !== 'puerto') this.meshes.push(this.up(floorDetailMesh(biome, theme, seed, q.density, BATTLE_W, BATTLE_H)));
    });
    T('sombra-disco', () => {
      const d: number[] = [];
      const N = 18;
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * 6.283, a1 = ((i + 1) / N) * 6.283;
        for (const [x, z, a] of [[0, 0, 0.62], [Math.cos(a1), Math.sin(a1), 0], [Math.cos(a0), Math.sin(a0), 0]] as const) d.push(x, 0.03, z, 0, 1, 0, 0, 0, 0, a);
      }
      this.blobBuf = this.up(new Float32Array(d));
    });
    // Primer dibujo en vacío dentro de una tarea propia: obliga al controlador a terminar la compilación perezosa aquí y no en el primer fotograma.
    T('calentar', () => {
      this.warming = true;
      try {
        this.draw(0, { units: [], shakeX: 0, shakeY: 0, focusX: 0, sprites: [[STAGE_CENTER[0], 1, STAGE_CENTER[2], 0.5, 0.2, 1, 1, 1]], projectiles: [] });
        this.gl.finish();
      } finally { this.warming = false; }
    });
  }

  private up(data: Float32Array): { buf: WebGLBuffer; n: number } {
    const gl = this.gl;
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buf, n: data.length / STRIDE };
  }
  private bufFor(a: Float32Array): WebGLBuffer {
    let b = this.bufs.get(a);
    if (!b) {
      const gl = this.gl;
      b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
      this.bufs.set(a, b);
    }
    return b;
  }
  private addChunk(d: ChunkData): void {
    const gl = this.gl;
    if (d.terrain.length) this.meshes.push(this.up(d.terrain));
    for (const [id, arr] of d.inst) {
      if (NO_FIRE.has(id)) continue;
      const m = staticModel(id);
      if (!m) continue;
      let model = this.statics.get(id);
      if (!model) this.statics.set(id, (model = this.up(m)));
      const inst = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      this.insts.push({ model, inst, count: arr.length / 8 });
    }
    // Sin luces puntuales de fuego ni lámparas: sólo cristales pequeños y fríos.
    for (const l of d.lights) if (l.k === 'crystal') this.lights.push({ ...l, rad: Math.min(l.rad, 2.6), r: l.r * 0.7, g: l.g * 0.7, b: l.b * 0.7 });
  }

  /** Iluminación cinematográfica propia: luz clave (sol/luna), relleno ambiental y contraluz frío a ambos lados. */
  private addStageLights(cave: boolean, biome: Biome, night: number): void {
    const k = cave ? 0.5 : biome === 'interior' ? 0.28 : 0.16 + night * 0.25;
    const rim: [number, number, number] = cave ? [0.45, 0.6, 1] : biome === 'interior' ? [1, 0.85, 0.7] : night > 0.4 ? [0.5, 0.6, 1] : [0.8, 0.9, 1];
    const [sx, , sz] = STAGE_CENTER;
    for (const dx of [-4.5, 4.5]) this.lights.unshift({ x: sx + dx, y: 2.2, z: sz - 4.5, r: rim[0] * k, g: rim[1] * k, b: rim[2] * k, rad: 11 });
    // Relleno suave desde la cámara, sin color.
    this.lights.unshift({ x: sx, y: 3.4, z: sz + 5, r: 0.12, g: 0.12, b: 0.13, rad: 12 });
    // Cristales pequeños al fondo de las cuevas.
    if (cave) {
      for (let i = 0; i < 9; i++) {
        const x = 7 + ((i * 37 + 11) % 23), z = 7.2 - (i % 3) * 0.5;
        const hue = i % 3;
        const tint: [number, number, number] = hue === 0 ? [0.7, 0.95, 1] : hue === 1 ? [1.05, 0.65, 1.1] : [0.65, 1, 0.8];
        this.addExtra('crystal', x + 0.5, Math.max(0, 0), z, i * 1.7, 0.55 + (i % 4) * 0.12, tint);
        if (i % 3 === 0) this.lights.push({ x: x + 0.5, y: 0.5, z, r: 0.22 * tint[0], g: 0.5 * tint[1], b: 0.7 * tint[2], rad: 3.4, k: 'crystal' });
      }
    }
  }

  private addExtra(id: string, x: number, y: number, z: number, rot: number, sc: number, c: [number, number, number]): void {
    const m = staticModel(id);
    if (!m) return;
    const gl = this.gl;
    let model = this.statics.get(id);
    if (!model) this.statics.set(id, (model = this.up(m)));
    const inst = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([x, y, z, rot, sc, c[0], c[1], c[2]]), gl.STATIC_DRAW);
    this.insts.push({ model, inst, count: 1 });
  }

  /** Ajusta el tamaño (px CSS) y la resolución interna; recalcula cámara base. */
  /** Escala de la cámara según el nº de combatientes (1 = normal): más gente, más lejos. */
  setCrowd(k: number): void {
    if (Math.abs(k - this.crowdK) < 1e-3) return;
    this.crowdK = k;
    if (this.lastSize) this.resize(...this.lastSize);
  }
  private crowdK = 1;
  private lastSize: [number, number, number, number] | null = null;

  resize(w: number, h: number, scale: number, usableH = h): void {
    this.lastSize = [w, h, scale, usableH];
    this.w = Math.max(2, w);
    this.h = Math.max(2, h);
    const cw = Math.max(2, Math.round(w * scale)), ch = Math.max(2, Math.round(h * scale));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    this.ppu = (heroPixels(w, usableH) / 1.08) * this.crowdK;
    this.dist = cameraDistance(h, this.ppu);
    this.centerY = (0.6 * usableH) / h;
    const cam = this.camera(0, 0, 0);
    this.baseInv = invert(cam.vp);
    this.vp = cam.vp;
    this.inv = this.baseInv;
    this.eye = cam.eye;
  }

  /** Cámara: giro leve, desplazamiento lateral y empuje mínimo; el centro de la acción queda en el 60 % de la altura. */
  private camera(yaw: number, dx: number, dd: number): { vp: Mat4; eye: [number, number, number] } {
    const d = this.dist * (1 + dd);
    const tgt: [number, number, number] = [STAGE_CENTER[0] + dx, STAGE_CENTER[1], STAGE_CENTER[2]];
    const eye: [number, number, number] = [tgt[0] + Math.sin(yaw) * Math.cos(PITCH) * d, tgt[1] + Math.sin(PITCH) * d, tgt[2] + Math.cos(yaw) * Math.cos(PITCH) * d];
    const aspect = this.w / this.h;
    const shift = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1 - 2 * this.centerY, 0, 1]);
    return { vp: mul(mul(shift, perspective(FOV, aspect, 0.3, 90)), lookAt(eye, tgt)), eye };
  }

  /** Punto del suelo (x,z) bajo un píxel de la cámara base (para colocar las formaciones). */
  groundAt(sx: number, sy: number): [number, number] {
    const inv = this.baseInv;
    if (!inv) return [STAGE_CENTER[0], STAGE_CENTER[2]];
    const r = unprojectRay(inv, (sx / this.w) * 2 - 1, 1 - (sy / this.h) * 2);
    const t = -r.o[1] / (r.d[1] || -1e-6);
    return [r.o[0] + r.d[0] * t, r.o[2] + r.d[2] * t];
  }

  /** Posición en píxeles CSS de un punto del mundo con la cámara actual. */
  project(x: number, y: number, z: number): { x: number; y: number } {
    const p = project(this.vp, x, y, z);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (1 - (p.y * 0.5 + 0.5)) * this.h };
  }
  /** Píxeles por unidad de mundo en vertical (para convertir alturas). */
  get pixelsPerUnit(): number {
    return this.ppu;
  }
  /** Píxeles por unidad a lo largo de la profundidad (escorzo del suelo). */
  get depthPixels(): number {
    return this.ppu * Math.sin(PITCH);
  }

  private attr(buf: WebGLBuffer): void {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    for (const [i, size, off] of [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]] as const) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 40, off);
    }
  }
  private noInst(): void {
    const gl = this.gl;
    gl.disableVertexAttribArray(4);
    gl.disableVertexAttribArray(5);
    gl.vertexAttrib4f(4, 0, 0, 0, 0);
    gl.vertexAttrib4f(5, 1, 1, 1, 1);
  }

  draw(dt: number, f: Frame): void {
    if (this.flatMode) { this.drawFlat(dt, f); return; }
    if (this.lost || this.freed) return;
    const gl = this.gl;
    if (!this.ready) {
      // Aún construyéndose: fondo liso (la escena muestra su fundido encima).
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0.05, 0.05, 0.08, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      return;
    }
    this.t += dt;
    const { env } = this;
    const dk = 1 - 0.5 * Math.min(1, f.sceneDim ?? 0);
    const W = this.canvas.width, H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    gl.clearColor(env.fog[0], env.fog[1], env.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Cámara cinematográfica suave: respira, sigue un poco al que actúa y tiembla en los impactos.
    const cam = this.camera(Math.sin(this.t * 0.21) * 0.045 + f.shakeX * 0.0006 + (f.camYaw ?? 0), f.focusX * 0.5 + Math.sin(this.t * 0.17) * 0.12 + (f.camDx ?? 0), Math.sin(this.t * 0.13) * 0.012 + f.shakeY * 0.0004 + (f.camDd ?? 0));
    this.vp = cam.vp;
    this.eye = cam.eye;
    this.inv = invert(cam.vp);
    const vp = this.vp, eye = this.eye;
    // Cielo.
    if (this.inv) {
      const S = this.sky;
      gl.useProgram(S.p);
      for (let i = 0; i < 6; i++) gl.disableVertexAttribArray(i);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.uniformMatrix4fv(S.u.uInv!, false, this.inv);
      gl.uniform3fv(S.u.uEye!, eye);
      gl.uniform3f(S.u.uTop!, env.skyTop[0] * dk, env.skyTop[1] * dk, env.skyTop[2] * dk);
      gl.uniform3f(S.u.uHor!, (env.skyHorizon[0] * 0.5 + env.fog[0] * 0.5) * dk, (env.skyHorizon[1] * 0.5 + env.fog[1] * 0.5) * dk, (env.skyHorizon[2] * 0.5 + env.fog[2] * 0.5) * dk);
      gl.uniform3f(S.u.uFog!, env.fog[0] * dk, env.fog[1] * dk, env.fog[2] * dk);
      gl.uniform3fv(S.u.uSunDir!, env.sunDir);
      gl.uniform3fv(S.u.uSunCol!, env.sunCol);
      gl.uniform1f(S.u.uTime!, this.t);
      gl.uniform1f(S.u.uStars!, env.stars);
      gl.uniform1f(S.u.uFlat!, this.flat ? 1 : 0);
      // La luna se coloca delante de la cámara para que se vea sobre el escenario.
      gl.uniform1f(S.u.uBias!, 0.42);
      gl.uniform4f(S.u.uMoon!, 0.1, 0.34, -0.95, env.moonAmt);
      gl.uniform4f(S.u.uWarm!, 1, 0.52, 0.3, this.flat ? 0 : env.warm * 0.85);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
    }
    const P = this.world;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP!, false, vp);
    gl.uniformMatrix4fv(P.u.uModel!, false, ident());
    gl.uniform1f(P.u.uTime!, this.t);
    gl.uniform1f(P.u.uWind!, this.windy);
    gl.uniform3fv(P.u.uCam!, eye);
    gl.uniform3f(P.u.uFogCol!, env.fog[0] * dk, env.fog[1] * dk, env.fog[2] * dk);
    gl.uniform1f(P.u.uFogDen!, Math.max(0.03, env.fogDensity * 0.7));
    gl.uniform1f(P.u.uFogOff!, this.dist * 0.9);
    gl.uniform3fv(P.u.uSunDir!, env.sunDir);
    gl.uniform3f(P.u.uSunCol!, env.sunCol[0] * dk, env.sunCol[1] * dk, env.sunCol[2] * dk);
    gl.uniform3f(P.u.uAmbTop!, env.ambTop[0] * dk, env.ambTop[1] * dk, env.ambTop[2] * dk);
    gl.uniform3f(P.u.uAmbBot!, env.ambBottom[0] * dk, env.ambBottom[1] * dk, env.ambBottom[2] * dk);
    gl.uniform4f(P.u.uFlash!, 0, 0, 0, 0);
    gl.uniform1f(P.u.uDis!, 0);
    gl.uniform1f(P.u.uWin!, env.windows);
    const allLights = f.lights?.length ? [...f.lights, ...this.lights] : this.lights;
    const nl = Math.min(allLights.length, MAX_LIGHTS);
    const lp = new Float32Array(MAX_LIGHTS * 4), lc = new Float32Array(MAX_LIGHTS * 3);
    const k = 1;
    for (let i = 0; i < nl; i++) {
      const l = allLights[i]!;
      const fl = l.k === 'fire' ? flicker(this.t, l.x * 7.1 + l.z * 3.3) : l.k === 'window' ? env.windows * 1.1 : 1;
      lp.set([l.x, l.y, l.z, l.rad * (l.k === 'fire' ? 0.92 + (fl - 1) * 0.5 : 1 + 0.04 * Math.sin(this.t * 9 + i))], i * 4);
      lc.set([l.r * k * fl, l.g * k * fl, l.b * k * fl], i * 3);
    }
    gl.uniform4fv(P.u.uL!, lp);
    gl.uniform3fv(P.u.uLC!, lc);
    gl.uniform1i(P.u.uNL!, nl);
    this.noInst();
    for (const m of this.meshes) {
      this.attr(m.buf);
      gl.drawArrays(gl.TRIANGLES, 0, m.n);
    }
    for (const i of this.insts) {
      this.attr(i.model.buf);
      gl.bindBuffer(gl.ARRAY_BUFFER, i.inst);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, 16);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, i.model.n, i.count);
    }
    this.noInst();
    // Sombras blandas.
    const B = this.blob;
    gl.useProgram(B.p);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniformMatrix4fv(B.u.uVP!, false, vp);
    this.attr(this.blobBuf.buf);
    this.noInst();
    for (const u of f.units) {
      if (u.shadow <= 0.01) continue;
      const r = u.rig.shadow * u.scale * 1.6;
      blobMatrix(u.x, 0.0, u.z, r, u.rig.height * u.scale * 0.6, env.sunDir, this.blobM);
      gl.uniformMatrix4fv(B.u.uModel!, false, this.blobM);
      gl.uniform1f(B.u.uAlpha!, 0.6 * u.shadow * Math.max(0.35, env.shadowStrength));
      gl.drawArrays(gl.TRIANGLES, 0, this.blobBuf.n);
      // Sombra de contacto: núcleo más pequeño y oscuro bajo los pies.
      blobMatrix(u.x, 0.0, u.z, r * 0.5, u.rig.height * u.scale * 0.15, env.sunDir, this.blobM);
      gl.uniformMatrix4fv(B.u.uModel!, false, this.blobM);
      gl.uniform1f(B.u.uAlpha!, 0.45 * u.shadow);
      gl.drawArrays(gl.TRIANGLES, 0, this.blobBuf.n);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    // Combatientes (a plena luz aunque el escenario se oscurezca en la cinemática de captura).
    gl.useProgram(P.p);
    if (dk < 1) {
      gl.uniform3fv(P.u.uFogCol!, env.fog);
      gl.uniform3fv(P.u.uSunCol!, env.sunCol);
      gl.uniform3fv(P.u.uAmbTop!, env.ambTop);
      gl.uniform3fv(P.u.uAmbBot!, env.ambBottom);
    }
    for (const u of f.units) {
      const fl = Math.min(1, u.flash);
      const white = u.flash > 0;
      if (!white && (u.dim ?? 0) > 0) gl.uniform4f(P.u.uFlash!, 0.02, 0.02, 0.06, Math.min(0.7, u.dim! * 0.62));
      else gl.uniform4f(P.u.uFlash!, 1, white ? 0.85 : 0.3, white ? 0.8 : 0.25, Math.min(0.85, fl * 0.85));
      gl.uniform1f(P.u.uDis!, u.dissolve);
      gl.uniform1f(P.u.uDisY!, u.y);
      const dc = hexRgb(u.dissolveCol ?? '#ffcf70');
      gl.uniform3f(P.u.uDisCol!, dc[0], dc[1], dc[2]);
      const sq = u.squash;
      const base = mul(trs(u.x, u.y, u.z, u.yaw, u.scale), scaleXYZ(1 - sq * 0.1, 1 + sq * 0.12, 1 - sq * 0.1));
      const pose = rigPose(u.rig, u.anim);
      const mats = rigMatrices(u.rig, base, pose);
      u.rig.parts.forEach((part, i) => {
        gl.uniformMatrix4fv(P.u.uModel!, false, mats[i]!);
        this.attr(this.bufFor(part.mesh));
        gl.drawArrays(gl.TRIANGLES, 0, part.mesh.length / STRIDE);
      });
    }
    gl.uniform4f(P.u.uFlash!, 0, 0, 0, 0);
    gl.uniform1f(P.u.uDis!, 0);
    // Anillos del suelo (aura de estado, turno y objetivo) y proyectiles.
    for (const u of f.units) {
      for (const [col, s, spin] of [[u.aura, 1.15, 0.8], [u.ring, 1.35, -1.2]] as const) {
        if (!col) continue;
        const key = `ring${col}`;
        let g = this.statics.get(key);
        if (!g) this.statics.set(key, (g = this.up(ringMesh(col))));
        gl.uniformMatrix4fv(P.u.uModel!, false, trs(u.x, 0.0, u.z, this.t * spin, Math.max(0.7, u.rig.shadow * 2.6 * u.scale) * s * (1 + 0.04 * Math.sin(this.t * 6))));
        this.attr(g.buf);
        gl.drawArrays(gl.TRIANGLES, 0, g.n);
      }
    }
    for (const p of f.projectiles) {
      if (p.kind !== 'arrow') continue;
      let g = this.statics.get('arrow');
      if (!g) this.statics.set('arrow', (g = this.up(arrowMesh())));
      const m = mul(trs(p.x, p.y, p.z, p.yaw ?? 0, p.size), new Float32Array(ident()));
      gl.uniformMatrix4fv(P.u.uModel!, false, mul(m, tiltX(p.pitch ?? 0)));
      this.attr(g.buf);
      gl.drawArrays(gl.TRIANGLES, 0, g.n);
    }
    // Piezas sueltas de la cinemática de captura (runa, esquirlas, anillos de runas).
    if (f.props) for (const pr of f.props) {
      gl.uniformMatrix4fv(P.u.uModel!, false, pr.m);
      this.attr(this.bufFor(pr.mesh));
      gl.drawArrays(gl.TRIANGLES, 0, pr.mesh.length / STRIDE);
    }
    this.noInst();
    // Partículas luminosas, halos de antorchas y proyectiles de energía.
    for (const s of f.sprites) this.spr.add(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]);
    for (const u of f.units) {
      if (!u.tier || u.shadow < 0.3) continue;
      const T = TIER_AURA[u.tier], r = Math.max(0.4, u.rig.shadow * 1.8 * u.scale), h = u.rig.height * u.scale;
      this.spr.add(u.x, u.y + h * 0.45, u.z - 0.2, Math.max(r * 2.6, h * 1.5), 0.13 + 0.04 * Math.sin(this.t * 3), T.halo[0], T.halo[1], T.halo[2]);
      for (let i = 0; i < T.n; i++) {
        const q = tierMote(i, T.n, this.t, r, h);
        this.spr.add(u.x + q.x, u.y + q.y, u.z + q.z, 0.16 + (i % 2) * 0.06, 0.8, T.mote[0], T.mote[1], T.mote[2]);
      }
    }
    for (const p of f.projectiles) {
      if (p.kind !== 'orb') continue;
      const c = hexRgb(p.color);
      this.spr.add(p.x, p.y, p.z, p.size * 2.6, 0.45, c[0], c[1], c[2]);
      this.spr.add(p.x, p.y, p.z, p.size * 1.1, 0.95, 1, 1, 1);
    }
    for (const l of allLights.slice(0, nl)) if (l.k === 'crystal') this.spr.add(l.x, l.y, l.z, 0.45 + l.rad * 0.06, 0.16, l.r * 1.4, l.g * 1.4, l.b * 1.4);
    this.spr.flush(vp, (this.canvas.height / (2 * Math.tan(FOV / 2))));
  }

  private freed = false;
  /** Libera todos los recursos GL y el contexto (idempotente). */
  destroy(): void {
    if (this.freed || this.flatMode) { this.freed = true; return; }
    this.freed = true;
    gpuRegistry.contexts = Math.max(0, gpuRegistry.contexts - 1);
    this.meshes.length = 0;
    this.insts.length = 0;
    this.statics.clear();
    releaseGl(this.gl, this.tracker);
  }

  /** Dibujo del modo simple: degradado del cielo/suelo y una silueta por combatiente (sin 3D). */
  private drawFlat(dt: number, f: Frame): void {
    const c = this.flatCtx;
    if (!c) return;
    this.t += dt;
    const W = this.canvas.width, H = this.canvas.height, k = W / this.w;
    const rgb = (v: number[], m = 1) => `rgb(${Math.round(Math.min(1, v[0]! * m) * 255)},${Math.round(Math.min(1, v[1]! * m) * 255)},${Math.round(Math.min(1, v[2]! * m) * 255)})`;
    const e = this.env;
    const gy = this.project(STAGE_CENTER[0], 0, STAGE_CENTER[2] - 3).y * k;
    const g1 = c.createLinearGradient(0, 0, 0, gy);
    g1.addColorStop(0, rgb(e.skyTop)); g1.addColorStop(1, rgb(e.skyHorizon));
    c.fillStyle = g1; c.fillRect(0, 0, W, H);
    const g2 = c.createLinearGradient(0, gy, 0, H);
    g2.addColorStop(0, rgb(e.fog, 0.9)); g2.addColorStop(1, rgb(e.ambBottom, 1.4));
    c.fillStyle = g2; c.fillRect(0, gy, W, H - gy);
    const dim = 1 - 0.5 * Math.min(1, f.sceneDim ?? 0);
    c.globalAlpha = dim;
    const order = [...f.units].sort((a, b) => a.z - b.z);
    for (const u of order) {
      const a = (1 - Math.min(1, u.dissolve)) * Math.max(0.15, u.shadow);
      if (a <= 0.02) continue;
      const foot = this.project(u.x, u.y, u.z), top = this.project(u.x, u.y + u.rig.height * u.scale, u.z);
      const fx = foot.x * k, fy = foot.y * k, hh = Math.max(6, (foot.y - top.y) * k), ww = hh * 0.42;
      const party = Math.sin(u.yaw) < 0;
      c.globalAlpha = dim * a;
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath(); c.ellipse(fx, fy, ww * 1.1, ww * 0.35, 0, 0, 6.283); c.fill();
      c.fillStyle = u.flash > 0.3 ? '#ffffff' : party ? '#4f86c6' : '#b5483f';
      c.strokeStyle = u.ring ?? 'rgba(255,255,255,0.35)'; c.lineWidth = u.ring ? 3 * k : 1.5 * k;
      c.beginPath(); c.roundRect(fx - ww, fy - hh * 0.78, ww * 2, hh * 0.78, ww * 0.6); c.fill(); c.stroke();
      c.fillStyle = party ? '#f0d3a8' : '#e0b08a';
      c.beginPath(); c.arc(fx, fy - hh * 0.9, ww * 0.62, 0, 6.283); c.fill();
    }
    c.globalAlpha = 1;
    for (const s of f.sprites) {
      const p = this.project(s[0], s[1], s[2]);
      const r = Math.max(2, s[3] * this.ppu * 0.35 * k);
      c.fillStyle = `rgba(${Math.round(Math.min(1, s[5]) * 255)},${Math.round(Math.min(1, s[6]) * 255)},${Math.round(Math.min(1, s[7]) * 255)},${Math.min(0.8, s[4])})`;
      c.beginPath(); c.arc(p.x * k, p.y * k, r, 0, 6.283); c.fill();
    }
  }
}

/** Giro sobre X (cabeceo) para orientar flechas. */
function tiltX(a: number): Mat4 {
  const c = Math.cos(a), s = Math.sin(a), m = ident();
  m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
  return m;
}
