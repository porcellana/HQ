/**
 * Escena de DESCANSO en 3D (v0.28). Dos mitades:
 *   - piezas PURAS (testeables): línea de tiempo según modo, reloj del cielo durante el descanso, colores del cielo;
 *   - `CampStage`: WebGL2 propio con el campamento (hoguera, tienda, árboles, héroe sentado, compañeros y mascotas),
 *     iluminado por la hoguera y por el sol/luna del reloj del día. Las chispas y las estrellas se pintan en 2D encima.
 */
import { DAY_LENGTH_TURNS, nightAmount } from '../viewconst';
import { clockAt, flicker, type DayClock } from './daycycle';
import { initWorldSamplers, makeProg, type Prog } from './glutil';
import { ident, lookAt, mul, perspective, scaleXYZ, translate, trs, type Mat4 } from './mat';
import { hexRgb, MeshBuilder, type RGB } from './mesh';
import { emissive, humanoidRig, staticModel, type HumanLook, type Rig } from './models';
import { rigMatrices, rigPose, type Pose } from './anim';
import { WORLD_FS, WORLD_VS } from './shaders';
import { envFor, type Env, type ZoneStyle } from './style';
import type { V3 } from './capture3d';

export type RestMode = 'completa' | 'corta' | 'sin';

/** Duración (s) de la escena: descanso largo (noche entera) o corto (sentarse y beber). */
export function restTimeline(kind: 'short' | 'long', mode: RestMode): { total: number; fade: number } {
  if (mode === 'sin') return { total: 0, fade: 0 };
  if (kind === 'short') return { total: mode === 'corta' ? 1.6 : 3.4, fade: 0.5 };
  return { total: mode === 'corta' ? 3.2 : 7.5, fade: 0.8 };
}

/** Turno de juego en el progreso k (0..1) de la escena: el reloj va del atardecer al amanecer. */
export function turnAt(from: number, to: number, k: number): number {
  return from + (to - from) * Math.max(0, Math.min(1, k));
}

/** Reloj del cielo en un turno (misma función que el mapa). */
export function skyClock(turn: number): DayClock {
  const t = (((turn % DAY_LENGTH_TURNS) + DAY_LENGTH_TURNS) % DAY_LENGTH_TURNS) / DAY_LENGTH_TURNS;
  return clockAt(t, nightAmount(turn));
}

const rgbCss = (c: RGB, k = 1): string => `rgb(${Math.round(Math.min(1, c[0] * k) * 255)},${Math.round(Math.min(1, c[1] * k) * 255)},${Math.round(Math.min(1, c[2] * k) * 255)})`;

/** Colores del degradado de cielo (arriba, horizonte) y brillo de estrellas para un entorno. */
export function skyColors(env: Env): { top: string; bottom: string; stars: number } {
  return { top: rgbCss(env.skyTop), bottom: rgbCss(env.skyHorizon), stars: Math.max(0, Math.min(1, env.stars)) };
}

const OUTDOOR: ZoneStyle = {
  fog: hexRgb('#1d2a3a'), fogDensity: 0.02, skyTop: hexRgb('#5d9ad6'), skyHorizon: hexRgb('#d3e4ea'), particles: 'ninguna', wind: 0.4, snowy: false,
  enclosed: false, cozy: false, sun: hexRgb('#fff0cf'), lush: true,
};
const COZY: ZoneStyle = { ...OUTDOOR, enclosed: true, cozy: true, fog: hexRgb('#1c1109'), skyTop: hexRgb('#1c1109'), skyHorizon: hexRgb('#2a180c') };

export function campEnv(clock: DayClock, indoor: boolean, tint?: RGB): Env {
  const e = envFor(indoor ? COZY : OUTDOOR, clock.night, 0, clock.t, clock);
  if (tint && !indoor) return { ...e, fog: [e.fog[0] * 0.7 + tint[0] * 0.3, e.fog[1] * 0.7 + tint[1] * 0.3, e.fog[2] * 0.7 + tint[2] * 0.3] };
  return e;
}

export interface CampMember {
  rig: Rig;
  /** Posición en el círculo (ángulo en radianes y radio). */
  ang: number;
  r: number;
  sit: boolean;
  fit: number;
  seed: number;
}

export interface CampOpts {
  w: number;
  h: number;
  place: 'campo' | 'campamento' | 'posada' | 'casa';
  hero: HumanLook;
  members: CampMember[];
  ground: string;
}

const UNIFORMS = ['uVP', 'uModel', 'uTime', 'uWind', 'uCam', 'uFogCol', 'uFogDen', 'uFogOff', 'uSunDir', 'uSunCol', 'uAmbTop', 'uAmbBot', 'uFlash', 'uL', 'uLC', 'uNL', 'uWin', 'uDis', 'uDisY', 'uDisCol'];

/** Pose «sentado»: piernas hacia delante, cuerpo más bajo y cabeza hacia el fuego. */
function sitPose(rig: Rig, time: number, seed: number, sip: number): Pose {
  const p = rigPose(rig, { state: 'idle', k: 0, time, walkT: 0, walk: 0, seed });
  p.body.dy = -0.34;
  p.legs.l.rx = -1.45; p.legs.r.rx = -1.45; p.legs.a.rx = 0; p.legs.b.rx = 0;
  p.arms.l.rx = -0.5; p.arms.r.rx = -0.5 - sip * 1.1;
  p.head.rx = 0.06 + sip * -0.2;
  return p;
}

export class CampStage {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private prog: Prog;
  private buf = new WeakMap<Float32Array, WebGLBuffer>();
  private vp: Mat4 = ident();
  eye: V3 = [0, 2.6, 5.4];
  private readonly target: V3 = [0, 1.05, 0];
  private ground: Float32Array;
  private props: Array<{ mesh: Float32Array; m: Mat4 }> = [];
  private hero: Rig;

  constructor(private readonly o: CampOpts) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = o.w;
    this.canvas.height = o.h;
    const gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error('WebGL2 no disponible');
    this.gl = gl;
    this.prog = makeProg(gl, WORLD_VS, WORLD_FS, UNIFORMS);
    initWorldSamplers(gl, this.prog);
    gl.enable(gl.DEPTH_TEST);
    gl.vertexAttribDivisor(4, 1);
    gl.vertexAttribDivisor(5, 1);
    this.hero = humanoidRig(o.hero);
    const g = new MeshBuilder();
    const gc = hexRgb(o.ground);
    g.lathe(0, 0, [[0, 0], [3, 0], [6, -0.05], [12, -0.35], [12.2, -3]], gc, { seg: 28, lo: 0.8, hi: 1.1 });
    this.ground = g.toArray();
    this.buildProps();
    this.setAspect();
  }

  private buildProps(): void {
    const o = this.o, indoor = o.place === 'posada' || o.place === 'casa';
    const put = (id: string, x: number, z: number, ry = 0, s = 1): void => {
      const mesh = staticModel(id);
      if (mesh) this.props.push({ mesh, m: trs(x, 0, z, ry, s) });
    };
    put(indoor ? 'brazier' : 'campfire', 0, 0, 0, indoor ? 1 : 1.9);
    if (indoor) {
      put('bed', -2.3, -1.1, 1.2, 1.3);
      put('table', 2.3, -0.9, 0.3, 1);
      put('barrel', 2.7, 0.7, 0, 1);
    } else {
      put('tent', -2.4, -1.5, 0.7, 1.5);
      put('log', 1.5, 1.0, 0.5, 1.4);
      put('log', -1.3, 1.3, -0.4, 1.3);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.3 + Math.sin(i * 7.3) * 0.12;
        const r = 9.2 + ((i * 5) % 4) * 0.9;
        put(i % 3 === 0 ? 'pine0' : i % 3 === 1 ? 'tree0' : 'tree1', Math.cos(a) * r, Math.sin(a) * r, a * 3, 1.5 + (i % 3) * 0.25);
      }
      put('rock0', 3.6, 0.4, 0.2, 0.7);
      put('rock1', -3.9, 2.4, 0.9, 0.6);
      put('flowers', 0.9, 2.5, 0, 1);
      put('tuft', -3.1, 0.9, 0, 1.2);
      put('tuft', 2.8, -2.4, 0, 1.2);
    }
  }

  setAspect(): void {
    this.vp = mul(perspective(1.12, this.o.w / this.o.h, 0.1, 60), lookAt(this.eye, this.target));
  }

  /** Proyecta un punto a píxeles del lienzo (para las chispas 2D). */
  project(p: V3): [number, number, number] {
    const m = this.vp;
    const x = m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!;
    const y = m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!;
    const w = m[3]! * p[0] + m[7]! * p[1] + m[11]! * p[2] + m[15]!;
    return [(x / w * 0.5 + 0.5) * this.o.w, (1 - (y / w * 0.5 + 0.5)) * this.o.h, w];
  }

  private mesh(a: Float32Array): WebGLBuffer {
    let b = this.buf.get(a);
    if (!b) {
      const gl = this.gl;
      b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
      this.buf.set(a, b);
    }
    return b;
  }

  private drawMesh(P: Prog, mesh: Float32Array, m: Mat4): void {
    const gl = this.gl;
    gl.uniformMatrix4fv(P.u.uModel!, false, m);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh(mesh));
    for (const [loc, size, off] of [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]] as const) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 40, off);
    }
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 10);
  }

  /** Posición mundo de un miembro (ángulo en el círculo alrededor del fuego). */
  static spot(ang: number, r: number): V3 {
    return [Math.cos(ang) * r, 0, Math.sin(ang) * r];
  }

  draw(time: number, env: Env, sip: number): void {
    const gl = this.gl, P = this.prog, o = this.o;
    // Cámara suave alrededor del campamento.
    const a = 0.75 + Math.sin(time * 0.16) * 0.55 + time * 0.03;
    const R = 6.6 - Math.min(1, time / 4) * 0.7;
    this.eye = [Math.sin(a) * R, 3.2 + Math.sin(time * 0.2) * 0.25, Math.cos(a) * R];
    this.setAspect();
    gl.viewport(0, 0, o.w, o.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP!, false, this.vp);
    gl.uniform1f(P.u.uTime!, time);
    gl.uniform1f(P.u.uWind!, 0.5);
    gl.uniform3fv(P.u.uCam!, this.eye);
    gl.uniform3fv(P.u.uFogCol!, env.fog);
    gl.uniform1f(P.u.uFogDen!, 0.012);
    gl.uniform1f(P.u.uFogOff!, 9);
    gl.uniform3fv(P.u.uSunDir!, env.sunDir);
    gl.uniform3fv(P.u.uSunCol!, env.sunCol);
    gl.uniform3fv(P.u.uAmbTop!, env.ambTop);
    gl.uniform3fv(P.u.uAmbBot!, env.ambBottom);
    gl.uniform1f(P.u.uWin!, 1);
    gl.uniform1f(P.u.uDis!, 0);
    gl.uniform4f(P.u.uFlash!, 0, 0, 0, 0);
    // La hoguera es la luz principal (con parpadeo) + una luz de relleno cálida más baja.
    const fl = flicker(time, 3);
    gl.uniform4fv(P.u.uL!, new Float32Array([0, 0.9, 0, 8.5, 1.4, 0.7, -1.6, 4.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    gl.uniform3fv(P.u.uLC!, new Float32Array([2.5 * fl, 1.35 * fl, 0.55 * fl, 0.8, 0.45, 0.2, ...new Array(24).fill(0)]));
    gl.uniform1i(P.u.uNL!, 2);
    gl.disableVertexAttribArray(4);
    gl.disableVertexAttribArray(5);
    gl.vertexAttrib4f(4, 0, 0, 0, 0);
    gl.vertexAttrib4f(5, 1, 1, 1, 1);
    this.drawMesh(P, this.ground, ident());
    for (const p of this.props) this.drawMesh(P, p.mesh, p.m);
    // Héroe sentado frente a la cámara a la izquierda del fuego y los demás en círculo.
    const seat = (rig: Rig, fit: number, x: number, z: number, seed: number, sitting: boolean, sipK: number): void => {
      const yaw = Math.atan2(-x, -z);
      const pose = sitting ? sitPose(rig, time, seed, sipK) : rigPose(rig, { state: 'idle', k: 0, time, walkT: 0, walk: 0, seed });
      const mats = rigMatrices(rig, trs(x, 0, z, yaw, fit), pose);
      rig.parts.forEach((part, i) => this.drawMesh(P, part.mesh, mats[i] ?? ident()));
    };
    const hp = CampStage.spot(2.55, 1.55);
    seat(this.hero, 1.4, hp[0], hp[2], 1, true, sip);
    for (const m of o.members) {
      const q = CampStage.spot(m.ang, m.r);
      seat(m.rig, m.fit, q[0], q[2], m.seed, m.sit, 0);
    }
    // Llamas que bailan: el modelo de la hoguera ya trae su malla emisiva; añadimos un núcleo que late.
    gl.uniform4f(P.u.uFlash!, 0, 0, 0, 0);
    const k = 0.9 + 0.2 * Math.sin(time * 9) + 0.1 * Math.sin(time * 17);
    const core = this.emberMesh();
    this.drawMesh(P, core, mul(translate(0, 0.08, 0), scaleXYZ(0.55, 0.6 * k, 0.55)));
  }

  private ember: Float32Array | null = null;
  private emberMesh(): Float32Array {
    if (!this.ember) {
      const m = new MeshBuilder();
      m.lathe(0, 0, [[0.2, 0.05], [0.26, 0.28], [0.13, 0.62], [0.04, 0.88], [0, 0.96]], hexRgb('#ffb347'), { seg: 8, sway: 0.5, lo: 1, hi: 1.15 });
      emissive(m, 0);
      this.ember = m.toArray();
    }
    return this.ember;
  }

  destroy(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
