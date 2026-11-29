/**
 * Anillo de alcance (v0.21): un disco que se pega al relieve alrededor del jugador con relleno
 * translúcido que gana fuerza hacia el borde, borde fino luminoso, marcas rúnicas y motas que
 * orbitan despacio. El color depende del elemento; se atenúa donde no hay línea de visión o niebla.
 * La malla (alturas + visibilidad) sólo se reconstruye al cambiar de casilla, zona o alcance.
 */
import { makeProg, type Prog } from './glutil';

const SEG = 96;
const RINGS = 16;
/** El disco llega un poco más allá del borde para que el brillo no se corte. */
const OUTER = 1.08;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aLoc;
layout(location=2) in float aVis;
uniform mat4 uVP; uniform vec2 uOff;
out vec2 vP; out float vV; out vec3 vW;
void main(){
  vec3 p = aPos + vec3(uOff.x, 0.0, uOff.y);
  vW = p; vP = aLoc; vV = aVis;
  gl_Position = uVP * vec4(p, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 vP; in float vV; in vec3 vW; out vec4 o;
uniform vec3 uCol; uniform float uTime; uniform float uA; uniform float uR; uniform vec3 uCam; uniform float uFar;
const float TAU = 6.2831853;
void main(){
  float r = length(vP);
  if (r > ${OUTER.toFixed(2)}) discard;
  float ang = atan(vP.y, vP.x);
  float breathe = 0.9 + 0.1 * sin(uTime * 1.3);
  // Anchuras en casillas (no en fracción de radio): el borde es igual de fino con cualquier alcance.
  float dw = (r - 0.985) * uR;
  float fill = pow(smoothstep(0.2, 1.0, r), 2.0) * 0.15;
  float rim = exp(-dw * dw / 0.0012) * 0.8;
  float glow = exp(-dw * dw / 0.09) * 0.2 * breathe;
  // Marcas rúnicas: peine de muescas que gira muy despacio, y un anillo interior discontinuo.
  float k1 = floor(uR * TAU / 0.9), k2 = floor(uR * TAU / 1.6);
  float a1 = ang + uTime * 0.05;
  float tick = smoothstep(0.6, 0.97, abs(sin(a1 * k1))) * smoothstep(0.1, 0.0, abs(dw + 0.3)) * 0.5;
  float a2 = ang - uTime * 0.09;
  float dash = smoothstep(0.4, 0.6, abs(sin(a2 * k2))) * smoothstep(0.03, 0.0, abs(dw + 0.62)) * 0.28;
  // Motas que orbitan por el borde con brillo titilante.
  float motes = 0.0;
  if (r > 0.86) for (int i = 0; i < 14; i++) {
    float fi = float(i);
    float spd = 0.07 + 0.05 * sin(fi * 1.7);
    float ai = fi * TAU / 14.0 + uTime * spd * (mod(fi, 2.0) < 1.0 ? 1.0 : -0.7);
    float da = ang - ai; da = atan(sin(da), cos(da));
    float rr = 0.955 + 0.03 * sin(uTime * 0.7 + fi * 2.3);
    vec2 q = vec2(da * r * uR, (r - rr) * uR);
    float tw = 0.55 + 0.45 * sin(uTime * 2.1 + fi * 3.1);
    motes += exp(-dot(q, q) / 0.012) * tw;
  }
  float line = rim + glow + tick + dash;
  float a = (fill + line + motes * 0.9) * vV * uA;
  // Se funde con la lejanía: el borde que queda muy lejos de la cámara se apaga.
  a *= 1.0 - smoothstep(uFar * 0.6, uFar, length(vW - uCam));
  vec3 c = mix(uCol, vec3(1.0), clamp(rim * 0.2 + motes * 0.35, 0.0, 0.5));
  o = vec4(c, clamp(a, 0.0, 1.0));
}`;

export interface RangeDraw {
  /** Posición visual del jugador (casillas; el centro de la casilla es +0.5). */
  x: number;
  y: number;
  reach: number;
  color: [number, number, number];
  zoneId: string;
  time: number;
  dt: number;
  on: boolean;
  cam: [number, number, number];
  heightAt: (x: number, z: number) => number;
  vis: (tx: number, ty: number) => number;
}

export class RangeFx {
  private readonly prog: Prog;
  private readonly vao: WebGLVertexArrayObject;
  private readonly buf: WebGLBuffer;
  private readonly idx: WebGLBuffer;
  private readonly idxN: number;
  private key = '';
  private base = { x: 0, z: 0 };
  private alpha = 0;
  private cap = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.prog = makeProg(gl, VS, FS, ['uVP', 'uOff', 'uCol', 'uTime', 'uA', 'uR', 'uCam', 'uFar']);
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    this.idx = gl.createBuffer()!;
    const ind: number[] = [];
    const W = SEG + 1;
    for (let r = 0; r < RINGS; r++) for (let s = 0; s < SEG; s++) {
      const a = r * W + s, b = a + 1, c = a + W, d = c + 1;
      ind.push(a, c, b, b, c, d);
    }
    this.idxN = ind.length;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ind), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  /** Radios de cada anillo de la malla: más densos hacia el borde, donde se dibuja el detalle. */
  private static ringR(i: number): number {
    const k = i / RINGS;
    return OUTER * (0.65 * k + 0.35 * k * k * k);
  }

  private build(o: RangeDraw): void {
    const gl = this.gl;
    const W = SEG + 1;
    const data = new Float32Array((RINGS + 1) * W * 6);
    const bx = Math.round(o.x) + 0.5, bz = Math.round(o.y) + 0.5;
    this.base = { x: bx, z: bz };
    const R = o.reach;
    const cache = new Map<number, number>();
    const visAt = (tx: number, ty: number): number => {
      const k = tx * 4096 + ty;
      let v = cache.get(k);
      if (v === undefined) cache.set(k, (v = o.vis(tx, ty)));
      return v;
    };
    let n = 0;
    for (let r = 0; r <= RINGS; r++) {
      const rf = RangeFx.ringR(r);
      for (let s = 0; s <= SEG; s++) {
        const a = (s % SEG) / SEG * Math.PI * 2;
        const lx = Math.cos(a) * rf, lz = Math.sin(a) * rf;
        const wx = bx + lx * R, wz = bz + lz * R;
        // Visibilidad suavizada: media de las cuatro casillas alrededor del vértice.
        let v = 0;
        for (const [ox, oz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) v += visAt(Math.floor(wx + ox), Math.floor(wz + oz));
        data.set([wx, o.heightAt(wx, wz) + 0.07, wz, lx, lz, v / 4], n);
        n += 6;
      }
    }
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 24, 20);
    gl.bindVertexArray(null);
    this.cap = data.length;
  }

  draw(vp: Float32Array, o: RangeDraw): void {
    const gl = this.gl;
    if (this.alpha < 0.01 && o.on) this.key = '';
    this.alpha += ((o.on ? 1 : 0) - this.alpha) * Math.min(1, o.dt * 7);
    if (this.alpha < 0.01) return;
    const key = `${o.zoneId}|${Math.round(o.x)}|${Math.round(o.y)}|${o.reach}`;
    if (key !== this.key || !this.cap) {
      this.key = key;
      this.build(o);
    }
    gl.useProgram(this.prog.p);
    gl.uniformMatrix4fv(this.prog.u.uVP!, false, vp);
    gl.uniform2f(this.prog.u.uOff!, o.x + 0.5 - this.base.x, o.y + 0.5 - this.base.z);
    gl.uniform3f(this.prog.u.uCol!, o.color[0], o.color[1], o.color[2]);
    gl.uniform1f(this.prog.u.uTime!, o.time);
    gl.uniform1f(this.prog.u.uA!, this.alpha);
    gl.uniform1f(this.prog.u.uR!, o.reach);
    gl.uniform3f(this.prog.u.uCam!, o.cam[0], o.cam[1], o.cam[2]);
    gl.uniform1f(this.prog.u.uFar!, 40);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.idxN, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}
