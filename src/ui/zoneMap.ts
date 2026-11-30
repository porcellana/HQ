/**
 * MAPA GRANDE DE LA ZONA (v0.17): cartografía de fantasía sobre pergamino con el terreno real,
 * niebla integrada, insignias vectoriales por capas (con leyenda y filtros), etiquetas legibles,
 * zoom y arrastre con inercia, ruta punteada hacia el objetivo y botón de viaje rápido.
 */
import type { Game } from '@/game/game';
import { npcMarker } from '@/game/quests/quests';
import { zoneCarto, parchmentTexture } from '@/gfx/carto';
import { drawBadge, drawPlayerMarker, type BadgeKind } from '@/gfx/mapIcons';
import { LABEL_FONT, LABEL_PAD, drawCartouche, drawLeader, drawScaleBar, dottedRoute, frameLayer } from '@/gfx/mapFrame';
import { exitLabel, fitBounds, labelVariants, leaderOf, placeLabels, type Dir, type LabelItem, type Rect } from '@/game/world/mapLayout';
import { getZoneDef } from '@/data/registry';
import { findPath, pathNodeBudget } from '@/engine/pathfinding';
import { LAYER_LABEL, MAP_LAYERS, parseLayers, type MapLayer } from '@/game/world/fastTravel';
import { h } from './dom';
import './v031.css';
import { iconEl } from './icons';

interface Target { x: number; y: number; label: string }

interface Poi {
  layer: MapLayer;
  kind: BadgeKind;
  x: number;
  y: number;
  label?: string;
  prio: number;
  dim?: boolean;
  pulse?: boolean;
  /** Si es una salida pegada a un borde: hacia dónde colocar su rótulo. */
  dirs?: readonly Dir[];
  door?: boolean;
}

const KEY = 'ecos.maplayers';
const LAYER_ICON: Record<MapLayer, BadgeKind> = { pnj: 'npc', tiendas: 'shop', cofres: 'chest', minerales: 'ore', misiones: 'quest', salidas: 'exit', peligro: 'danger', mascotas: 'pet' };

const npcHasShop = (n: { dialog: Record<string, { options: Array<{ action?: { type: string } }> }> }): boolean =>
  Object.values(n.dialog).some((d) => d.options.some((o) => o.action?.type === 'shop'));

/** Insignia pequeña de leyenda (canvas) para los chips de capas. */
function legendIcon(kind: BadgeKind): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 40; c.className = 'lg-ico';
  drawBadge(c.getContext('2d')!, kind, 20, 20, 13);
  return c;
}

export function zoneMapScreen(
  game: Game,
  onClose: () => void,
  onGo: (x: number, y: number) => void,
  onWorld: () => void,
): HTMLElement {
  const zone = game.zone;
  const carto = zoneCarto(zone);
  const canvas = h('canvas', { class: 'map-canvas' });
  const info = h('div', { class: 'map-info' });
  const goBtn = h('button', { class: 'primary', text: 'Ir aquí', disabled: true });
  let target: Target | null = null;
  let targetPath: Array<{ x: number; y: number }> = [];

  let layers = parseLayers(null);
  try { layers = parseLayers(localStorage.getItem(KEY)); } catch { /* sin almacenamiento */ }
  const saveLayers = () => { try { localStorage.setItem(KEY, JSON.stringify(layers)); } catch { /* ignorar */ } };

  const chips = h('div', { class: 'map-chips' });
  for (const l of MAP_LAYERS) {
    const b = h('button', { class: 'map-chip', attrs: { 'aria-pressed': String(layers[l]) } }, [legendIcon(LAYER_ICON[l]), h('span', { text: LAYER_LABEL[l] })]);
    b.classList.toggle('off', !layers[l]);
    b.addEventListener('click', () => {
      layers[l] = !layers[l];
      b.classList.toggle('off', !layers[l]);
      b.setAttribute('aria-pressed', String(layers[l]));
      saveLayers();
    });
    chips.append(b);
  }

  const gen = zone.def.generated;
  const PLACE_NAME: Record<string, string> = { wild: 'Tierras salvajes', aldea: 'Aldea', pueblo: 'Pueblo', ciudad: 'Ciudad', campamento: 'Campamento', ruinas: 'Ruinas', cueva: 'Cueva', mazmorra: 'Mazmorra' };
  const kindName = zone.def.kind === 'interior' ? 'Interior' : zone.def.kind === 'dungeon' ? (gen?.place === 'cueva' || /cueva|cavern|gruta/i.test(zone.def.name) ? 'Cueva' : 'Mazmorra') : gen ? PLACE_NAME[gen.place] ?? 'Lugar' : zone.def.kind === 'town' ? (/^aldea/i.test(zone.def.name) ? 'Aldea' : /^pueblo/i.test(zone.def.name) ? 'Pueblo' : /^(ciudad|puerto)/i.test(zone.def.name) ? 'Ciudad' : 'Asentamiento') : 'Tierras salvajes';
  const sub = [kindName, zone.def.level ? `nivel ${zone.def.level}` : '', `${zone.width}×${zone.height}`].filter(Boolean).join(' · ');
  const root = h('div', { class: 'screen map-screen' }, [
    h('div', { class: 'map-top' }, [
      h('div', { class: 'map-title' }, [h('b', { text: zone.def.name.replace(/\s*·\s*Interior$/i, '') }), h('small', { text: sub })]),
      h('button', { class: 'map-close', text: '✕', attrs: { 'aria-label': 'Cerrar' }, onClick: onClose }),
    ]),
    canvas,
    chips,
    h('div', { class: 'map-bottom' }, [
      info,
      h('div', { class: 'map-buttons' }, [
        h('button', { class: 'mini big', attrs: { 'aria-label': 'Alejar' }, onClick: () => zoomBy(1 / 1.5) }, [iconEl('minus')]),
        h('button', { class: 'mini big', attrs: { 'aria-label': 'Acercar' }, onClick: () => zoomBy(1.5) }, [iconEl('plus')]),
        h('button', { class: 'mini big', attrs: { 'aria-label': 'Centrar en mí' }, onClick: () => centerOn(game.view.rx, game.view.ry) }, [iconEl('compass')]),
        h('button', { class: 'mini big', attrs: { 'aria-label': 'Ver toda la zona' }, onClick: () => fitAll(false, true) }, [iconEl('reset')]),
        h('button', { class: 'mini big wide', attrs: { 'aria-label': 'Mapa del mundo y viaje rápido' }, onClick: onWorld }, [iconEl('compass'), h('span', { text: 'Mundo' })]),
        goBtn,
      ]),
    ]),
  ]);

  // ---------------------------------------------------------------- vista
  // Centro (en casillas) y escala (px por casilla); `t*` son los destinos suavizados.
  const view = { cx: 0, cy: 0, s: 0 };
  const tgt = { cx: 0, cy: 0, s: 0 };
  let vel = { x: 0, y: 0 };
  const size = () => ({ w: canvas.clientWidth || 360, h: canvas.clientHeight || 500 });
  const minScale = () => { const { w, h: hh } = size(); return Math.min(w / zone.width, hh / zone.height) * 0.8; };
  const maxScale = 44;
  const clampCenter = (v: { cx: number; cy: number; s: number }) => {
    const { w, h: hh } = size();
    const vw = w / v.s, vh = hh / v.s;
    const mx = Math.max(0, (zone.width - vw) / 2) + 2, my = Math.max(0, (zone.height - vh) / 2) + 2;
    v.cx = Math.max(zone.width / 2 - mx, Math.min(zone.width / 2 + mx, v.cx));
    v.cy = Math.max(zone.height / 2 - my, Math.min(zone.height / 2 + my, v.cy));
  };
  const toTile = (px: number, py: number) => { const { w, h: hh } = size(); return { x: (px - w / 2) / view.s + view.cx, y: (py - hh / 2) / view.s + view.cy }; };
  const centerOn = (tx: number, ty: number) => { tgt.cx = tx + 0.5; tgt.cy = ty + 0.5; clampCenter(tgt); vel = { x: 0, y: 0 }; };
  const zoomBy = (f: number, px?: number, py?: number, instant = false) => {
    const { w, h: hh } = size();
    const ax = px ?? w / 2, ay = py ?? hh / 2;
    const base = instant ? view : tgt;
    const ns = Math.max(minScale(), Math.min(maxScale, base.s * f));
    // Mantener fijo el punto bajo el dedo.
    const tx = (ax - w / 2) / base.s + base.cx, ty = (ay - hh / 2) / base.s + base.cy;
    base.s = ns; base.cx = tx - (ax - w / 2) / ns; base.cy = ty - (ay - hh / 2) / ns;
    clampCenter(base);
    if (instant) { tgt.s = view.s; tgt.cx = view.cx; tgt.cy = view.cy; }
  };

  /** Encuadre de toda la zona centrada; en zonas enormes, centrado en el jugador con zoom legible. */
  /** Rectángulo explorado (con niebla); null si no hay niebla o todo está a la vista. */
  const exploredBounds = (): { x0: number; y0: number; x1: number; y1: number } | null => {
    if (!game.fogActive) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let y = 0; y < zone.height; y++) for (let x = 0; x < zone.width; x++) if (game.isExplored(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  };
  const fitAll = (instant = false, everything = false) => {
    const { w, h: hh } = size();
    let content = { x0: 0, y0: 0, x1: zone.width, y1: zone.height };
    let minZoom = everything ? 0 : 6;
    if (!everything) {
      // Con niebla se encuadra lo explorado (centrado), con un mínimo de 14×14 casillas para no ampliar de más.
      const eb = exploredBounds();
      if (eb) {
        const pad = 3;
        let { x0, y0, x1, y1 } = { x0: eb.x0 - pad, y0: eb.y0 - pad, x1: eb.x1 + pad, y1: eb.y1 + pad };
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, mw = Math.max(x1 - x0, 14), mh = Math.max(y1 - y0, 14);
        x0 = cx - mw / 2; x1 = cx + mw / 2; y0 = cy - mh / 2; y1 = cy + mh / 2;
        content = { x0, y0, x1, y1 };
        minZoom = 8;
      }
    }
    const f = fitBounds(content, { w, h: hh }, { margin: 0.03, minMarginPx: 20, minZoom, maxZoom: 30 });
    const tgtView = f.fits ? { cx: f.cx, cy: f.cy, s: f.scale } : { cx: game.view.rx + 0.5, cy: game.view.ry + 0.5, s: 11 };
    const v = instant ? view : tgt;
    v.s = tgtView.s; v.cx = tgtView.cx; v.cy = tgtView.cy;
    clampCenter(v);
    if (instant) { tgt.s = view.s; tgt.cx = view.cx; tgt.cy = view.cy; }
  };

  const walkable = (x: number, y: number) => zone.isWalkable(x, y);
  const pathTo = (tx: number, ty: number): Array<{ x: number; y: number }> => {
    const p = game.playerPos;
    const path = findPath(zone.width, zone.height, p, { x: tx, y: ty }, walkable, { allowGoalBlocked: true, maxNodes: pathNodeBudget(zone.width, zone.height) });
    return path ? [{ x: p.x + 0.5, y: p.y + 0.5 }, ...path.map((q) => ({ x: q.x + 0.5, y: q.y + 0.5 }))] : [];
  };

  const select = (tx: number, ty: number) => {
    if (!zone.inBounds(tx, ty)) return;
    const near = (x: number, y: number) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) <= 1;
    const exit = zone.exits.find((e) => near(e.x, e.y));
    const npc = game.npcs.find((n) => near(n.x, n.y));
    if (npc) target = { x: npc.x, y: npc.y, label: `Hablar con ${npc.name}` };
    else if (exit) target = { x: exit.x, y: exit.y, label: `Ir a: ${exit.label ?? exit.to}` };
    else if (!game.isExplored(tx, ty)) target = null;
    else if (zone.isWalkable(tx, ty)) target = { x: tx, y: ty, label: 'Ir aquí' };
    else target = { x: tx, y: ty, label: `${zone.tileAt(tx, ty)?.name ?? 'Ahí'}: ir cerca` };
    targetPath = target ? pathTo(target.x, target.y) : [];
    info.textContent = target ? target.label : 'Zona sin explorar.';
    goBtn.disabled = !target;
    goBtn.textContent = target ? 'Ir' : 'Ir aquí';
  };
  goBtn.addEventListener('click', () => { if (target) onGo(target.x, target.y); });

  // ---------------------------------------------------------------- gestos
  const pointers = new Map<number, { x: number; y: number }>();
  let dragged = false;
  let start = { x: 0, y: 0 };
  let pinchDist = 0;
  let lastMove = 0;
  const local = (e: { clientX: number; clientY: number }) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    const p = local(e);
    pointers.set(e.pointerId, p);
    vel = { x: 0, y: 0 };
    if (pointers.size === 1) { dragged = false; start = p; }
    else if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(a!.x - b!.x, a!.y - b!.y); dragged = true; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (pinchDist > 0) zoomBy(d / pinchDist, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2, true);
      pinchDist = d;
      return;
    }
    if (Math.hypot(p.x - start.x, p.y - start.y) > 8) dragged = true;
    if (dragged) {
      const dx = (p.x - prev.x) / view.s, dy = (p.y - prev.y) / view.s;
      view.cx -= dx; view.cy -= dy; clampCenter(view);
      tgt.cx = view.cx; tgt.cy = view.cy; tgt.s = view.s;
      const now = performance.now(); const dt = Math.max(8, now - lastMove) / 1000; lastMove = now;
      vel = { x: -dx / dt, y: -dy / dt };
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (p && !dragged && pointers.size === 0) { const t = toTile(p.x, p.y); select(Math.floor(t.x), Math.floor(t.y)); }
    if (dragged && performance.now() - lastMove > 90) vel = { x: 0, y: 0 };
  });
  canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); const p = local(e); zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, p.x, p.y); }, { passive: false });

  // ------------------------------------------------------------ elementos
  const collectPois = (): Poi[] => {
    const out: Poi[] = [];
    const goal = game.questGoal;
    const groups = new Map<string, { tiles: Array<{ x: number; y: number }>; e: (typeof zone.exits)[number] }>();
    for (const e of zone.exits) {
      if (!game.isExplored(e.x, e.y)) continue;
      const g = groups.get(e.digit);
      if (g) g.tiles.push({ x: e.x, y: e.y }); else groups.set(e.digit, { tiles: [{ x: e.x, y: e.y }], e });
    }
    const said = new Set<string>();
    for (const { tiles, e } of groups.values()) {
      const isGoal = goal?.exitTo === e.to;
      // Centro de las casillas de la salida (una salida puede ocupar varias).
      const cx = tiles.reduce((a, q) => a + q.x, 0) / tiles.length, cy = tiles.reduce((a, q) => a + q.y, 0) / tiles.length;
      let label: string | undefined;
      if (e.door) label = e.label && e.label !== 'Salir' ? e.label : undefined;
      else { label = exitLabel(e.label, getZoneDef(e.to)?.name); if (said.has(label)) label = undefined; else said.add(label); }
      const dirs: Dir[] | undefined = e.door ? undefined
        : cx < zone.width * 0.12 ? ['right', 'belowRight', 'below', 'above']
          : cx > zone.width * 0.88 ? ['left', 'belowLeft', 'below', 'above']
            : cy > zone.height * 0.88 ? ['above', 'aboveRight', 'aboveLeft', 'left', 'right'] : undefined;
      out.push({ layer: 'salidas', kind: isGoal ? 'exitGoal' : 'exit', x: cx, y: cy, label, prio: isGoal ? 9 : e.door ? 2 : 6, pulse: isGoal, dirs, door: !!e.door });
    }
    for (const n of game.npcs) {
      if (!game.isExplored(n.x, n.y)) continue;
      const mk = npcMarker(game.state, n.id);
      const shop = npcHasShop(n);
      if (mk) out.push({ layer: 'misiones', kind: mk === '!' ? 'quest' : 'turnin', x: n.x, y: n.y, label: n.name, prio: 8, pulse: true });
      else if (shop) out.push({ layer: 'tiendas', kind: 'shop', x: n.x, y: n.y, label: n.name, prio: 5 });
      else out.push({ layer: 'pnj', kind: 'npc', x: n.x, y: n.y, label: n.name, prio: 3 });
    }
    for (const f of game.featureSprites()) {
      if (!game.isExplored(f.x, f.y)) continue;
      if (f.sprite.startsWith('chest')) out.push({ layer: 'cofres', kind: f.sprite === 'chestOpen' ? 'chestOpen' : 'chest', x: f.x, y: f.y, prio: 2, dim: f.sprite === 'chestOpen' });
      else if (f.sprite.startsWith('ore')) out.push({ layer: 'minerales', kind: 'ore', x: f.x, y: f.y, prio: 2 });
      else out.push({ layer: 'peligro', kind: 'trap', x: f.x, y: f.y, prio: 2, dim: f.dim });
    }
    for (const e of game.enemies) {
      if (e.hp <= 0) continue;
      if (e.def.pet) { if (game.isVisible(e.x, e.y)) out.push({ layer: 'mascotas', kind: 'pet', x: e.x, y: e.y, prio: 2 }); continue; }
      if (e.alerted || game.isVisible(e.x, e.y)) out.push({ layer: 'peligro', kind: 'danger', x: e.x, y: e.y, prio: 4, pulse: e.alerted });
    }
    if (goal?.point) out.push({ layer: 'misiones', kind: 'goal', x: goal.point.x, y: goal.point.y, label: goal.text.length > 26 ? `${goal.text.slice(0, 25)}…` : goal.text, prio: 10, pulse: true });
    return out;
  };

  // --------------------------------------------------------------- dibujo
  let t = 0;
  let last = performance.now();
  let goalPath: Array<{ x: number; y: number }> = [];
  let goalKey = '';
  let heading = 0;
  let prevPos = { x: game.view.rx, y: game.view.ry };

  const widths = new Map<string, number>();
  const measure = (c2: CanvasRenderingContext2D, txt: string, size: number): number => {
    const k = `${size}|${txt}`; let v = widths.get(k);
    if (v === undefined) { c2.font = LABEL_FONT(size); v = c2.measureText(txt).width; widths.set(k, v); }
    return v;
  };

  const draw = () => {
    if (!root.isConnected) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const { w, h: hh } = size();
    if (!view.s) fitAll(true);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hh * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr); }
    // Suavizado exponencial hacia el destino + inercia del arrastre.
    if (pointers.size === 0) {
      if (Math.abs(vel.x) + Math.abs(vel.y) > 0.05) {
        tgt.cx += vel.x * dt; tgt.cy += vel.y * dt; clampCenter(tgt);
        const f = Math.exp(-dt * 4.5); vel = { x: vel.x * f, y: vel.y * f };
      }
      const k = 1 - Math.exp(-dt * 12);
      view.cx += (tgt.cx - view.cx) * k; view.cy += (tgt.cy - view.cy) * k; view.s += (tgt.s - view.s) * k;
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = ctx.createPattern(parchmentTexture(), 'repeat')!;
    ctx.fillRect(0, 0, w, hh);
    ctx.fillStyle = 'rgba(70,45,20,0.18)'; ctx.fillRect(0, 0, w, hh);
    const s = view.s;
    const ox = w / 2 - view.cx * s, oy = hh / 2 - view.cy * s;
    const at = (x: number, y: number) => ({ x: ox + (x + 0.5) * s, y: oy + (y + 0.5) * s });
    ctx.save();
    ctx.shadowColor = 'rgba(30,18,6,0.55)'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#d9c590'; ctx.fillRect(ox, oy, zone.width * s, zone.height * s);
    ctx.restore();
    ctx.drawImage(carto.base, ox, oy, zone.width * s, zone.height * s);
    const fog = carto.fogLayer(game.fogVersion, game.fogActive, (x, y) => game.isExplored(x, y), (x, y) => game.isVisible(x, y));
    if (fog) ctx.drawImage(fog, ox, oy, zone.width * s, zone.height * s);
    // Borde del mapa: filete doble de tinta con marcas en las esquinas.
    ctx.strokeStyle = 'rgba(58,36,14,0.9)'; ctx.lineWidth = 2; ctx.strokeRect(ox, oy, zone.width * s, zone.height * s);
    ctx.strokeStyle = 'rgba(58,36,14,0.55)'; ctx.lineWidth = 0.8; ctx.strokeRect(ox - 4, oy - 4, zone.width * s + 8, zone.height * s + 8);
    ctx.fillStyle = 'rgba(58,36,14,0.9)';
    for (const [qx, qy] of [[ox - 4, oy - 4], [ox + zone.width * s + 4, oy - 4], [ox - 4, oy + zone.height * s + 4], [ox + zone.width * s + 4, oy + zone.height * s + 4]] as const) { ctx.beginPath(); ctx.arc(qx, qy, 2.2, 0, Math.PI * 2); ctx.fill(); }

    // Ruta de la misión
    const goal = game.questGoal;
    const gk = goal?.point ? `${goal.point.x},${goal.point.y}|${game.playerPos.x},${game.playerPos.y}` : '';
    if (gk !== goalKey) { goalKey = gk; goalPath = goal?.point ? pathTo(goal.point.x, goal.point.y) : []; }
    if (goalPath.length > 1) dottedRoute(ctx, goalPath.map((p) => ({ x: ox + p.x * s, y: oy + p.y * s })), t, '#7fe05a', Math.max(2.5, Math.min(5, s * 0.22)));
    if (targetPath.length > 1) dottedRoute(ctx, targetPath.map((p) => ({ x: ox + p.x * s, y: oy + p.y * s })), t, '#fff3c4', Math.max(2.5, Math.min(5, s * 0.22)));

    // Insignias por capas (ordenadas por y para solapar bien) y etiquetas con prioridad.
    const pois = collectPois().filter((p) => layers[p.layer]);
    const r = Math.max(6.5, Math.min(13, s * 0.4));
    const onScreen = (p: { x: number; y: number }) => p.x > -20 && p.y > -20 && p.x < w + 20 && p.y < hh + 20;
    const sorted = [...pois].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      const c = at(p.x, p.y);
      if (!onScreen(c)) continue;
      drawBadge(ctx, p.kind, c.x, c.y, p.door ? r * 0.8 : r, { dim: p.dim, pulse: p.pulse ? (t * 0.9) % 1 : 0 });
    }
    // Selección
    if (target) {
      const c = at(target.x, target.y);
      const k = 1 + 0.12 * Math.sin(t * 6);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 4;
      ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(r * 1.35, s * 0.6) * k, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    // Jugador
    const pp = { x: game.view.rx, y: game.view.ry };
    const mvx = pp.x - prevPos.x, mvy = pp.y - prevPos.y;
    if (Math.abs(mvx) + Math.abs(mvy) > 0.002) heading = Math.atan2(mvx, -mvy);
    prevPos = pp;
    const pc = at(pp.x, pp.y);
    drawPlayerMarker(ctx, pc.x, pc.y, Math.max(9, Math.min(15, s * 0.5)), heading, t);

    // Etiquetas: una por elemento, junto a su icono y sin solapes (prioridad por importancia).
    {
      const items: LabelItem[] = [];
      const showAll = s >= 11, showDoors = s >= 8;
      const maxW = Math.min(170, w * 0.46);
      for (const p of pois) {
        const c = at(p.x, p.y);
        if (!onScreen(c)) continue;
        const rr = p.door ? r * 0.8 : r;
        const want = !!p.label && (p.door ? showDoors : p.prio >= 6 || showAll);
        const vars = want ? labelVariants(p.label!, (txt) => measure(ctx, txt, 11), 13, LABEL_PAD.x, LABEL_PAD.y, maxW) : [];
        items.push({ id: `${p.kind}:${p.x},${p.y}`, ax: c.x, ay: c.y, iw: rr, ih: rr, prio: p.prio + (p.label ? 0 : -50), variants: vars, must: p.prio >= 9, dirs: p.dirs ? [...p.dirs, 'below', 'above', 'right', 'left'] : undefined });
      }
      const obstacles: Rect[] = [{ x: w - 66, y: 8, w: 60, h: 92 }, { x: 10, y: hh - 44, w: 150, h: 36 }];
      if (game.fogActive) obstacles.push({ x: w - 230, y: hh - 46, w: 210, h: 24 });
      const res = placeLabels(items, { x0: 12, y0: 12, x1: w - 12, y1: hh - 12 }, { obstacles });
      const byKey = new Map(pois.map((p) => [`${p.kind}:${p.x},${p.y}`, p]));
      const byItem = new Map(items.map((i) => [i.id, i]));
      for (const pl of res.placed) { const it = byItem.get(pl.id), ld = it ? leaderOf(it, pl) : null; if (ld) drawLeader(ctx, ld); }
      for (const pl of res.placed) {
        const p = byKey.get(pl.id);
        if (!p || !p.label) continue;
        const col = p.kind === 'goal' || p.kind === 'exitGoal' ? '#1f5a14' : p.kind === 'quest' || p.kind === 'turnin' ? '#6a4400' : '#3a2410';
        drawCartouche(ctx, pl, { size: 11, color: col });
      }
    }
    // Adornos
    ctx.drawImage(frameLayer(w, hh, dpr, { x: w - 38, y: 46, r: 21 }), 0, 0, w, hh);
    const per = [2, 5, 10, 20, 50].find((n) => n * s >= 48) ?? 50;
    drawScaleBar(ctx, 20, hh - 24, per * s, `${per} casillas`);
    if (game.fogActive) { ctx.fillStyle = 'rgba(58,36,14,0.8)'; ctx.font = 'italic 10px Georgia, serif'; ctx.textAlign = 'right'; ctx.fillText('Lo no explorado queda en blanco', w - 26, hh - 30); }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  info.textContent = 'Toca un punto del mapa para ir allí.';
  return root;
}
