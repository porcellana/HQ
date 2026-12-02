/**
 * MAPA DEL MUNDO (v0.17): atlas de pergamino con biomas en acuarela, caminos entre zonas visitadas,
 * símbolos de lugares, bruma en lo inexplorado, ficha de lugar y VIAJE RÁPIDO con ruta animada.
 */
import { getZoneDef } from '@/data/registry';
import type { Game } from '@/game/game';
import { activeSeed } from '@/game/world/procgen';
import { atlasBounds, atlasPlaces, atlasRoads, baseZoneId, cellOfZone, checkFastTravel, fastTravelRoute, pointAlong, sizeIconScale, sizeLabel, travelCost, type AtlasPlace } from '@/game/world/fastTravel';
import { CP, buildAtlasTerrain, cellPx, roadPoints, type AtlasLayout } from '@/gfx/atlas';
import { parchmentTexture } from '@/gfx/carto';
import { LABEL_FONT, LABEL_PAD, drawCartouche, drawLeader, dottedRoute, frameLayer } from '@/gfx/mapFrame';
import { drawBadge, drawHereArrow, drawPlaceGlyph, drawPlayerMarker, drawWaypoint, type PlaceGlyph } from '@/gfx/mapIcons';
import { boundsOf, fitBounds, iconForKind, kindPriority, labelVariants, leaderOf, placeLabels, type LabelItem, type Rect } from '@/game/world/mapLayout';
import { h } from './dom';
import './v031.css';
import { iconEl } from './icons';
import { MapView } from './mapView';

const KIND_LABEL: Record<string, string> = { aldea: 'Aldea', pueblo: 'Pueblo', ciudad: 'Ciudad', campamento: 'Campamento', ruinas: 'Ruinas', cueva: 'Cueva', mazmorra: 'Mazmorra', wild: 'Tierras salvajes', nucleo: 'Región' };
const WHAT: Record<string, string> = {
  aldea: 'Gente, una tienda y misiones.', pueblo: 'Tiendas, posada y misiones.', ciudad: 'Mercado, gremios y muchas misiones.',
  campamento: 'Viajeros y algún encargo.', ruinas: 'Ruinas con tesoros y peligros.', cueva: 'Entrada a una cueva con minerales.',
  mazmorra: 'Entrada a una mazmorra con jefe.', wild: 'Caminos, criaturas y hallazgos.', nucleo: 'Zona del mundo inicial.',
};
const CORE_WHAT: Record<string, string> = {
  aldea_brumaroja: 'Tu punto de partida: tiendas, taberna y misiones.', puerto_ceniza: 'Puerto con mercado y barcos.',
  bosque_sombrio: 'Bosque denso con criaturas y vetas.', paso_gris: 'Paso de montaña entre la aldea y el puerto.',
};

/** Texto de duración del viaje: 1 casilla de ruta ≈ 1 hora. */
export const hoursText = (turns: number): string => { const hh = Math.max(1, Math.round(turns / 25)); return `${hh} h`; };

function legendCanvas(kind: PlaceGlyph | 'camino' | 'viaje' | 'tu'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 44; c.className = 'lg-ico';
  const x = c.getContext('2d')!;
  if (kind === 'camino') { x.strokeStyle = 'rgba(60,38,16,0.7)'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(6, 30); x.quadraticCurveTo(22, 10, 38, 20); x.stroke(); x.strokeStyle = '#d8bf86'; x.lineWidth = 3.5; x.stroke(); }
  else if (kind === 'viaje') drawWaypoint(x, 22, 22, 11, 0, false);
  else if (kind === 'tu') drawPlayerMarker(x, 22, 24, 10, 0, 0.3);
  else drawPlaceGlyph(x, kind, 22, 24, 30);
  return c;
}

/** Color de aviso según tu nivel frente a la banda recomendada. */
function bandTone(b: { lo: number; hi: number }, lvl: number): string {
  return lvl + 2 < b.lo ? 'hard' : lvl > b.hi + 3 ? 'easy' : 'ok';
}

export function worldMapScreen(game: Game, cb: { onClose: () => void; onZone: () => void; onTravel: (id: string) => void }): HTMLElement {
  const seed = activeSeed();
  const visited = game.state.visitedZones;
  const nameOf = (id: string) => getZoneDef(id)?.name ?? id;
  const here = baseZoneId(game.zone.id);
  const goalId = game.questGoal?.zone ? baseZoneId(game.questGoal.zone) : '';
  const places = atlasPlaces(seed, visited, nameOf);
  const roads = atlasRoads(seed, visited);
  const goalCell = goalId ? cellOfZone(goalId) : null;
  const extra = goalCell ? [goalCell] : [];
  const b = atlasBounds([...places, ...extra], 1);
  const lay: AtlasLayout = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 };
  const terrain = buildAtlasTerrain(places, roads, lay);
  const byId = new Map(places.map((p) => [p.id, p]));
  const TW = terrain.width, TH = terrain.height;
  const widths = new Map<string, number>();
  const measure = (ctx: CanvasRenderingContext2D, txt: string, size: number): number => {
    const k = `${size}|${txt}`; let v = widths.get(k);
    if (v === undefined) { ctx.font = LABEL_FONT(size); v = ctx.measureText(txt).width; widths.set(k, v); }
    return v;
  };

  const canvas = h('canvas', { class: 'map-canvas wm-canvas' });
  const card = h('div', { class: 'wm-card' });
  const fade = h('div', { class: 'wm-fade' });
  const nPlaces = places.filter((p) => p.discovered).length;
  const root = h('div', { class: 'screen map-screen wm-screen' }, [
    h('div', { class: 'map-top' }, [
      h('div', { class: 'map-title' }, [h('b', { text: 'Mapa del mundo' }), h('small', { text: `${nPlaces} lugares descubiertos` })]),
      h('button', { class: 'mini', text: 'Zona', attrs: { 'aria-label': 'Mapa de la zona' }, onClick: cb.onZone }),
      h('button', { class: 'map-close', text: '✕', attrs: { 'aria-label': 'Cerrar' }, onClick: cb.onClose }),
    ]),
    canvas,
    card,
    h('div', { class: 'map-chips wm-legend' }, ([['aldea', 'Aldea'], ['pueblo', 'Pueblo'], ['ciudad', 'Ciudad'], ['puerto', 'Puerto'], ['bosque', 'Bosque'], ['montana', 'Montaña'], ['cueva', 'Cueva'], ['mazmorra', 'Mazmorra'], ['ruinas', 'Ruinas'], ['campamento', 'Campamento'], ['viaje', 'Viaje rápido'], ['camino', 'Camino']] as const).map(([k, l]) =>
      h('span', { class: 'map-chip static' }, [legendCanvas(k), h('span', { text: l })]))),
    h('div', { class: 'map-bottom' }, [
      h('div', { class: 'map-buttons' }, [
        h('button', { class: 'mini big', attrs: { 'aria-label': 'Alejar' }, onClick: () => view.zoomBy(1 / 1.5) }, [iconEl('minus')]),
        h('button', { class: 'mini big', attrs: { 'aria-label': 'Acercar' }, onClick: () => view.zoomBy(1.5) }, [iconEl('plus')]),
        h('button', { class: 'mini big wide', attrs: { 'aria-label': 'Centrar en mi posición' }, onClick: () => focus(here) }, [iconEl('compass'), h('span', { text: 'Mi posición' })]),
        h('button', { class: 'mini big wide', attrs: { 'aria-label': 'Ver todo el mapa' }, onClick: () => fitAll(false, true) }, [iconEl('reset'), h('span', { text: 'Ver todo' })]),
      ]),
    ]),
    fade,
  ]);

  let fitScale = 0.3;
  const view = new MapView(canvas, { x0: 0, y0: 0, x1: TW, y1: TH }, () => Math.min(Math.min((canvas.clientWidth || 360) / TW, (canvas.clientHeight || 500) / TH) * 0.55, fitScale * 0.8), 5);
  const posOf = (p: { cx: number; cy: number }) => cellPx(lay, p.cx, p.cy);
  const focus = (id: string) => { const c = cellOfZone(id); if (!c) return; const p = posOf(c); view.goTo(p.x, p.y); };
  /** Encuadre que deja TODO lo descubierto (y el objetivo) centrado en el visor. */
  const computeFit = (w: number, hh: number, minZoom = 0.5) => {
    const pts = places.filter((p) => p.discovered || p.id === goalId).map(posOf);
    if (goalCell) pts.push(posOf(goalCell));
    if (!pts.length) pts.push({ x: TW / 2, y: TH / 2 });
    const content = boundsOf(pts, CP * 0.62, CP * 0.62);
    const f = fitBounds(content, { w, h: hh }, { margin: 0.05, minMarginPx: 18, minZoom, maxZoom: places.filter((p) => p.discovered).length > 2 ? 2.6 : 1.6 });
    return { f, content };
  };
  const fitAll = (instant = false, everything = false) => {
    const { w, h: hh } = view.size;
    const { f } = computeFit(w, hh, everything ? 0.05 : 0.5);
    fitScale = f.scale;
    const hp = byId.get(here);
    // Si no cabe con legibilidad se centra en el jugador con el zoom mínimo legible.
    const c = f.fits || !hp ? { x: f.cx, y: f.cy } : posOf(hp);
    if (instant) view.jump(c.x, c.y, f.scale); else view.goTo(c.x, c.y, f.scale);
  };

  let selected: string | null = null;
  let travel: { pts: Array<{ x: number; y: number }>; t: number; dur: number; to: AtlasPlace; hours: number; done: boolean } | null = null;

  const select = (id: string | null) => {
    selected = id;
    card.replaceChildren();
    card.classList.toggle('open', !!id);
    if (!id) return;
    const p = byId.get(id);
    if (!p) return;
    const def = getZoneDef(p.id);
    const kind = KIND_LABEL[p.place] ?? 'Lugar';
    const goal = goalId === p.id;
    const ico = legendCanvas(p.discovered ? iconForKind(p.place, p.biome, p.name) : 'wild');
    ico.className = 'wm-ico'; ico.width = ico.height = 76;
    if (p.discovered) { const x = ico.getContext('2d')!; x.clearRect(0, 0, 76, 76); drawPlaceGlyph(x, iconForKind(p.place, p.biome, p.name), 38, 42, 56); }
    const head = h('div', { class: 'wm-head' }, [
      ico,
      h('b', { text: p.discovered ? p.name : 'Región inexplorada' }),
      h('button', { class: 'wm-x', text: '✕', attrs: { 'aria-label': 'Cerrar ficha' }, onClick: () => select(null) }),
    ]);
    card.append(head);
    if (!p.discovered) {
      card.append(h('p', { class: 'muted', text: 'Aún no has estado aquí. Llega a pie desde una zona vecina para descubrirla.' }));
      card.append(h('div', { class: 'wm-tags' }, [h('span', { class: `wm-tag lvl ${bandTone(p.band, game.state.player.level)}`, text: `Recomendado Nv ${p.band.lo}–${p.band.hi}` })]));
      if (goal) card.append(h('p', { class: 'wm-goal', text: 'Objetivo de tu misión' }));
      return;
    }
    card.append(h('div', { class: 'wm-tags' }, [
      h('span', { class: 'wm-tag kind', text: kind }), h('span', { class: 'wm-tag', text: p.biomeName }),
      def?.level ? h('span', { class: `wm-tag lvl ${bandTone({ lo: Math.max(1, def.level - 1), hi: def.level + 1 }, game.state.player.level)}`, text: `Recomendado Nv ${Math.max(1, def.level - 1)}–${def.level + 1}` }) : null,
      h('span', { class: 'wm-tag', text: `${sizeLabel(p.size)} · ${p.size.w}×${p.size.h}` }),
      p.waypoint ? h('span', { class: 'wm-tag wp', text: 'Punto de viaje' }) : null,
      p.underground ? h('span', { class: 'wm-tag', text: p.underground === 'cueva' ? 'Con cueva' : 'Con mazmorra' }) : null,
    ]));
    card.append(h('p', { text: CORE_WHAT[p.id] ?? WHAT[p.place] ?? '' }));
    if (goal) card.append(h('p', { class: 'wm-goal', text: 'Objetivo de tu misión' }));
    const chk = checkFastTravel({
      seed, visited, here: game.zone.id, kind: game.zone.def.kind, inBattle: !!game.battle || !!game.pendingBattle, inCombat: game.inCombat,
      dead: game.isDead, gold: game.state.player.gold, to: p.id,
    });
    const route = chk.route ?? fastTravelRoute(seed, visited, here, p.id);
    const cost = chk.cost ?? (route ? travelCost(seed, route) : null);
    const btn = h('button', { class: 'primary wm-go', text: p.id === here ? 'Estás aquí' : 'Viajar', disabled: !chk.ok });
    btn.addEventListener('click', () => startTravel(p));
    const line = cost && p.id !== here
      ? `${cost.steps} ${cost.steps === 1 ? 'tramo' : 'tramos'} · ${hoursText(cost.turns)} · ${cost.free ? 'gratis (entre puntos de viaje)' : `${cost.gold} 🪙`}`
      : '';
    card.append(h('div', { class: 'wm-travel' }, [h('small', { text: chk.ok ? line : (chk.reason ?? line) }), btn]));
  };

  view.onTap = (px, py) => {
    const w = view.toWorld(px, py);
    let best: AtlasPlace | null = null, bd = CP * 0.62;
    for (const p of places) { const c = posOf(p); const d = Math.hypot(c.x - w.x, c.y - w.y); if (d < bd) { bd = d; best = p; } }
    select(best ? best.id : null);
    if (best) { const c = posOf(best); view.goTo(c.x, c.y + (canvas.clientHeight || 500) * 0.14 / view.s); }
  };

  const startTravel = (to: AtlasPlace) => {
    const chk = game.fastTravelCheck(to.id);
    if (!chk.ok || !chk.route) return;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i + 1 < chk.route.length; i++) {
      const a = byId.get(chk.route[i]!), c = byId.get(chk.route[i + 1]!);
      if (!a || !c) continue;
      const seg = roadPoints(lay, a, c);
      pts.push(...(i ? seg.slice(1) : seg));
    }
    if (pts.length < 2) { cb.onTravel(to.id); return; }
    select(null);
    view.locked = true;
    const steps = chk.route.length - 1;
    travel = { pts, t: 0, dur: Math.min(4.2, 1.5 + steps * 0.45), to, hours: chk.cost ? Math.max(1, Math.round(chk.cost.turns / 25)) : 1, done: false };
    root.classList.add('travelling');
    view.goTo(pts[0]!.x, pts[0]!.y, Math.max(1.4, view.scaleTarget));
  };
  canvas.addEventListener('click', () => { if (travel && travel.t > 0.6) travel.t = travel.dur; });

  // --------------------------------------------------------------- dibujo
  let t = 0;
  let last = performance.now();
  let inited = false;
  const draw = () => {
    if (!root.isConnected) return;
    const now = performance.now();
    const dt = Math.min(0.12, (now - last) / 1000);
    last = now; t += dt;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const { w, h: hh } = view.size;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hh * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr); }
    if (!inited) { inited = true; fitAll(true); }
    // Viaje: avanza el marcador y la cámara lo sigue.
    let marker: { x: number; y: number; ang: number } | null = null;
    let prog = 0;
    if (travel) {
      travel.t += dt;
      const k = Math.min(1, travel.t / travel.dur);
      prog = k * k * (3 - 2 * k);
      marker = pointAlong(travel.pts, prog);
      view.goTo(marker.x, marker.y);
      if (travel.t > travel.dur + 0.1 && !travel.done) { travel.done = true; fade.classList.add('on'); setTimeout(() => cb.onTravel(travel!.to.id), 480); }
    }
    view.update(dt);
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = ctx.createPattern(parchmentTexture(), 'repeat')!; ctx.fillRect(0, 0, w, hh);
    ctx.fillStyle = 'rgba(80,55,25,0.16)'; ctx.fillRect(0, 0, w, hh);
    const s = view.s;
    const o = view.toScreen(0, 0);
    ctx.drawImage(terrain, o.x, o.y, TW * s, TH * s);
    const sc = (p: { x: number; y: number }) => ({ x: o.x + p.x * s, y: o.y + p.y * s });

    const gl = Math.max(24, Math.min(60, CP * 0.54 * s));
    // Lugares (de abajo arriba para solapar bien)
    const known = places.filter((p) => p.discovered).sort((a, c) => a.cy - c.cy);
    const glyphOf = (p: AtlasPlace) => iconForKind(p.place, p.biome, p.name);
    const sizeOf = (p: AtlasPlace) => gl * sizeIconScale(p.size);
    for (const p of known) {
      const c = sc(posOf(p));
      if (c.x < -60 || c.y < -60 || c.x > w + 60 || c.y > hh + 60) continue;
      drawPlaceGlyph(ctx, glyphOf(p), c.x, c.y, sizeOf(p));
      if (p.waypoint) drawWaypoint(ctx, c.x + sizeOf(p) * 0.46, c.y - sizeOf(p) * 0.42, Math.max(5, gl * 0.14), t);
    }
    // Ruta del viaje
    if (travel) {
      const pts = travel.pts.map(sc);
      dottedRoute(ctx, pts, t, 'rgba(255,255,255,0.55)', 3);
      const upto = pts.filter((_, i) => i / (pts.length - 1) <= prog);
      if (marker) upto.push(sc(marker));
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); upto.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.strokeStyle = 'rgba(60,30,6,0.7)'; ctx.lineWidth = 6; ctx.stroke();
      ctx.strokeStyle = '#ffd35a'; ctx.lineWidth = 3.5; ctx.shadowColor = '#ffb020'; ctx.shadowBlur = 8; ctx.stroke(); ctx.restore();
    }
    // Objetivo de misión
    if (goalCell && goalId !== here) { const c = sc(posOf(goalCell)); drawBadge(ctx, 'goal', c.x, c.y - gl * 0.5, 13, { pulse: (t * 0.9) % 1 }); }
    // Selección
    if (selected) { const p = byId.get(selected); if (p) { const c = sc(posOf(p)); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 5; ctx.beginPath(); ctx.arc(c.x, c.y, gl * 0.62 + 2 * Math.sin(t * 6), 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0; } }
    // Tú: flecha dorada que flota sobre tu lugar (o el marcador en pleno viaje).
    const hp = byId.get(here);
    if (marker) { const m = sc(marker); drawPlayerMarker(ctx, m.x, m.y, 13, marker.ang + Math.PI / 2, t); }
    else if (hp) { const c = sc(posOf(hp)); drawHereArrow(ctx, c.x, c.y - sizeOf(hp) * 0.55, Math.max(9, gl * 0.2), t); }
    // Etiquetas: siempre bajo su icono, sin solapes (prioridad: aquí > objetivo > ficha > ciudades > aldeas > resto).
    {
      const fs = s > 1.2 ? 12 : 11;
      const items: LabelItem[] = [];
      const obstacles: Rect[] = [{ x: w - 70, y: 10, w: 62, h: 76 }];
      const maxW = Math.min(150, w * 0.42);
      for (const p of known) {
        const c = sc(posOf(p));
        if (c.x < -40 || c.y < -40 || c.x > w + 40 || c.y > hh + 40) continue;
        const sz = sizeOf(p);
        const pri = p.id === here ? 100 : p.id === selected ? 95 : p.id === goalId ? 90 : kindPriority(p.place) + (p.waypoint ? 0.5 : 0);
        const vars = labelVariants(p.name, (txt) => measure(ctx, txt, fs), fs + 2, LABEL_PAD.x, LABEL_PAD.y, maxW);
        const up = p.id === here ? sz * 0.5 : 0;
        if (p.id === here) obstacles.push({ x: c.x - 9, y: c.y - sz * 0.55 - gl * 0.4, w: 18, h: gl * 0.4 });
        items.push({ id: p.id, ax: c.x, ay: c.y, iw: sz * 0.5, ih: sz * 0.5 + up * 0, prio: pri, variants: vars, must: pri >= 90, dirs: ['below', 'belowRight', 'belowLeft', 'right', 'left', 'above', 'aboveRight', 'aboveLeft'] });
      }
      if (goalCell && goalId !== here) { const c = sc(posOf(goalCell)); obstacles.push({ x: c.x - 13, y: c.y - gl * 0.5 - 13, w: 26, h: 26 }); }
      const res = placeLabels(items, { x0: 12, y0: 12, x1: w - 12, y1: hh - 12 }, { obstacles });
      const byItem = new Map(items.map((i) => [i.id, i]));
      for (const pl of res.placed) { const it = byItem.get(pl.id), ld = it ? leaderOf(it, pl) : null; if (ld) drawLeader(ctx, ld); }
      for (const pl of res.placed) {
        const pid = pl.id;
        drawCartouche(ctx, pl, { size: fs, color: pid === here ? '#6a3a00' : pid === goalId ? '#1f5a14' : '#3a2410', accent: pid === here ? '#b8860b' : undefined });
      }
    }
    ctx.drawImage(frameLayer(w, hh, dpr, { x: w - 40, y: 52, r: 22 }), 0, 0, w, hh);
    if (travel) {
      const txt = `Viajando a ${travel.to.name} · ${Math.max(0, Math.round(travel.hours * Math.min(1, travel.t / travel.dur)))} / ${travel.hours} h`;
      ctx.font = '700 13px Georgia, serif';
      const tw = ctx.measureText(txt).width + 24;
      ctx.fillStyle = 'rgba(30,18,6,0.78)'; ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2, hh - 54, tw, 28, 14); ctx.fill();
      ctx.fillStyle = '#f7e6b0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, w / 2, hh - 40);
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  return root;
}
