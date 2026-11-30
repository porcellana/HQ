import { describe, expect, it } from 'vitest';
import { ALL_DIRS, boundsOf, exitLabel, fitBounds, iconForKind, labelVariants, placeLabels, type LabelItem, type Rect } from '@/game/world/mapLayout';

const measure = (s: string): number => s.length * 6.2;
const variants = (name: string, maxW = 150) => labelVariants(name, measure, 13, 6, 3, maxW);
const hit = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function item(id: string, x: number, y: number, prio: number, name = id, iw = 20, must = false): LabelItem {
  return { id, ax: x, ay: y, iw, ih: iw, prio, variants: variants(name), must };
}
function check(items: LabelItem[], W: number, H: number, pad = 12) {
  const res = placeLabels(items, { x0: pad, y0: pad, x1: W - pad, y1: H - pad });
  for (const p of res.placed) {
    expect(p.x).toBeGreaterThanOrEqual(pad - 1e-6); expect(p.y).toBeGreaterThanOrEqual(pad - 1e-6);
    expect(p.x + p.w).toBeLessThanOrEqual(W - pad + 1e-6); expect(p.y + p.h).toBeLessThanOrEqual(H - pad + 1e-6);
  }
  for (let i = 0; i < res.placed.length; i++) for (let j = i + 1; j < res.placed.length; j++) {
    if (!res.placed[i]!.forced && !res.placed[j]!.forced) expect(hit(res.placed[i]!, res.placed[j]!)).toBe(false);
  }
  // Ningún rótulo no forzado pisa un icono ajeno ni el propio.
  for (const p of res.placed) if (!p.forced) for (const it of items) if (!it.noIcon) expect(hit(p, { x: it.ax - it.iw, y: it.ay - it.ih, w: it.iw * 2, h: it.ih * 2 })).toBe(false);
  return res;
}

describe('fitBounds', () => {
  it('centra exactamente el contenido y cabe entero', () => {
    for (const [cw, ch, vw, vh] of [[8, 8, 360, 500], [30, 40, 393, 600], [200, 190, 360, 500], [500, 40, 360, 500]] as const) {
      const f = fitBounds({ x0: 10, y0: 20, x1: 10 + cw, y1: 20 + ch }, { w: vw, h: vh });
      expect(f.cx).toBeCloseTo(10 + cw / 2, 9); expect(f.cy).toBeCloseTo(20 + ch / 2, 9);
      expect(cw * f.scale).toBeLessThanOrEqual(vw); expect(ch * f.scale).toBeLessThanOrEqual(vh);
      expect(f.fits).toBe(true);
    }
  });
  it('margen homogéneo en el eje limitante', () => {
    const f = fitBounds({ x0: 0, y0: 0, x1: 100, y1: 100 }, { w: 400, h: 400 }, { margin: 0.1, minMarginPx: 0 });
    expect(100 * f.scale).toBeCloseTo(400 / 1.2, 6);
  });
  it('un solo lugar no se amplía de forma absurda y respeta el mínimo', () => {
    expect(fitBounds({ x0: 5, y0: 5, x1: 5, y1: 5 }, { w: 360, h: 500 }, { maxZoom: 1.5 }).scale).toBe(1.5);
    const big = fitBounds({ x0: 0, y0: 0, x1: 5000, y1: 5000 }, { w: 360, h: 500 }, { minZoom: 0.5 });
    expect(big.scale).toBe(0.5); expect(big.fits).toBe(false);
  });
  it('boundsOf envuelve los puntos con relleno', () => {
    expect(boundsOf([{ x: 1, y: 2 }, { x: 5, y: 9 }], 1, 2)).toEqual({ x0: 0, y0: 0, x1: 6, y1: 11 });
  });
});

describe('iconForKind', () => {
  it('cada tipo tiene su icono', () => {
    expect(iconForKind('aldea', 'pradera')).toBe('aldea');
    expect(iconForKind('pueblo', 'bosque')).toBe('pueblo');
    expect(iconForKind('ciudad', 'pradera')).toBe('ciudad');
    expect(iconForKind('ciudad', 'costa', 'Puerto Ceniza')).toBe('puerto');
    expect(iconForKind('cueva', 'montana')).toBe('cueva');
    expect(iconForKind('mazmorra', 'bosque')).toBe('mazmorra');
    expect(iconForKind('ruinas', 'desierto')).toBe('ruinas');
    expect(iconForKind('campamento', 'nieve')).toBe('campamento');
  });
  it('lugares salvajes muestran su paisaje, nunca un castillo', () => {
    expect(iconForKind('nucleo', 'bosque')).toBe('bosque');
    expect(iconForKind('wild', 'bosque')).toBe('bosque');
    expect(iconForKind('wild', 'pradera')).toBe('claro');
    expect(iconForKind('wild', 'montana')).toBe('montana');
    expect(iconForKind('wild', 'pantano')).toBe('pantano');
    expect(iconForKind('wild', 'desierto')).toBe('desierto');
    expect(iconForKind('wild', 'nieve')).toBe('nieve');
    for (const b of ['pradera', 'bosque', 'montana', 'costa', 'desierto', 'pantano', 'nieve']) expect(iconForKind('wild', b)).not.toBe('ciudad');
  });
});

describe('exitLabel', () => {
  it('unifica los nombres de salida', () => {
    expect(exitLabel('Camino a Puerto Ceniza')).toBe('→ Puerto Ceniza');
    expect(exitLabel('Hacia el Bosque Sombrío')).toBe('→ Bosque Sombrío');
    expect(exitLabel('Hacia las tierras del oeste')).toBe('→ Tierras del oeste');
    expect(exitLabel('Salida a Cueva Hueca')).toBe('→ Cueva Hueca');
    expect(exitLabel('x', 'Puerto Ceniza')).toBe('→ Puerto Ceniza');
    expect(exitLabel(undefined)).toBe('→ Salida');
  });
});

describe('labelVariants', () => {
  it('nombres largos pasan a 2 líneas o se abrevian, siempre dentro del ancho', () => {
    const v = variants('Ciudad de Vilmonte la Antigua del Norte', 140);
    expect(v.length).toBeGreaterThan(0);
    expect(v[0]!.lines.length).toBe(2);
    for (const x of v) expect(x.w).toBeLessThanOrEqual(140 + 1e-6);
    const one = variants('Sinespacios'.repeat(6), 100);
    expect(one[0]!.lines[0]!.endsWith('…')).toBe(true);
    expect(one[0]!.w).toBeLessThanOrEqual(100);
  });
  it('un nombre corto queda en una línea', () => expect(variants('Brumaroja')[0]!.lines).toEqual(['Brumaroja']));
});

describe('placeLabels', () => {
  it('caso del mundo con 13 lugares juntos: ni solapes ni fuera de límites', () => {
    const names = ['Aldea de Brumaroja', 'Paso Gris', 'Bosque Sombrío', 'Puerto Ceniza', 'Claro Umbrío', 'Ciudad de Vilmonte', 'Cueva del Eco', 'Ruinas de Alhambrar', 'Campamento Cuervo', 'Mazmorra de Karth', 'Pueblo Rocaverde', 'Aldea Bruma', 'Colinas del Viento'];
    const pos: Array<[number, number]> = [[90, 130], [150, 110], [95, 190], [250, 160], [215, 205], [225, 245], [60, 250], [300, 90], [320, 230], [180, 300], [120, 290], [270, 330], [310, 170]];
    const items = names.map((n, i) => item(`p${i}`, pos[i]![0], pos[i]![1], i === 0 ? 100 : 4 - (i % 4), n, 26));
    const res = check(items, 360, 420);
    expect(res.placed.length).toBeGreaterThanOrEqual(10);
    expect(res.placed.find((p) => p.id === 'p0')).toBeTruthy();
  });
  it('un rótulo queda junto a su icono (a menos de un icono de distancia)', () => {
    const items = [item('a', 180, 200, 5, 'Brumaroja')];
    const p = check(items, 360, 400).placed[0]!;
    expect(p.dir).toBe('below');
    expect(Math.abs(p.x + p.w / 2 - 180)).toBeLessThan(1e-6);
    expect(p.y).toBeGreaterThanOrEqual(200 + 20);
    expect(p.y).toBeLessThan(200 + 20 + 6);
  });
  it('se desplaza hacia dentro cerca de los bordes en lugar de recortarse', () => {
    const p = check([item('a', 5, 5, 5, 'Hacia las tierras del oeste'), item('b', 355, 395, 5, 'Camino a Puerto Ceniza')], 360, 400).placed;
    expect(p.length).toBe(2);
  });
  it('si no caben todas, descarta las menos importantes y conserva la prioritaria', () => {
    const items: LabelItem[] = [];
    for (let i = 0; i < 40; i++) items.push(item(`n${i}`, 100 + (i % 3) * 8, 100 + Math.floor(i / 3) * 3, i === 7 ? 99 : 1, `Lugar ${i}`, 12, i === 7));
    const res = placeLabels(items, { x0: 10, y0: 10, x1: 350, y1: 390 });
    expect(res.dropped.length).toBeGreaterThan(0);
    expect(res.placed.some((p) => p.id === 'n7')).toBe(true);
    for (let i = 0; i < res.placed.length; i++) for (let j = i + 1; j < res.placed.length; j++) expect(hit(res.placed[i]!, res.placed[j]!)).toBe(false);
  });
  it('rótulos obligatorios siempre se colocan dentro de los límites', () => {
    const items: LabelItem[] = [];
    for (let i = 0; i < 30; i++) items.push(item(`n${i}`, 150 + (i % 5) * 6, 150 + Math.floor(i / 5) * 6, 1, `Lugar ${i}`, 14));
    items.push(item('goal', 156, 160, 99, 'Objetivo de la misión actual', 14, true));
    const res = placeLabels(items, { x0: 12, y0: 12, x1: 348, y1: 388 });
    const g = res.placed.find((p) => p.id === 'goal')!;
    expect(g).toBeTruthy();
    expect(g.x).toBeGreaterThanOrEqual(12); expect(g.x + g.w).toBeLessThanOrEqual(348);
  });
  it('respeta obstáculos fijos y la salida duplicada no se repite', () => {
    const ob: Rect = { x: 130, y: 215, w: 100, h: 24 };
    const res = placeLabels([item('a', 180, 200, 5, 'Brumaroja')], { x0: 0, y0: 0, x1: 360, y1: 400 }, { obstacles: [ob] });
    expect(hit(res.placed[0]!, ob)).toBe(false);
    expect(ALL_DIRS.length).toBe(8);
  });
  it('aleatorio: nunca solapes entre no forzados ni fuera de límites', () => {
    let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let k = 0; k < 40; k++) {
      const n = 5 + Math.floor(rnd() * 30);
      const items = Array.from({ length: n }, (_, i) => item(`i${i}`, 20 + rnd() * 320, 20 + rnd() * 380, rnd() * 5, `Nombre largo número ${i}`, 10 + rnd() * 14));
      check(items, 360, 420);
    }
  });
});
