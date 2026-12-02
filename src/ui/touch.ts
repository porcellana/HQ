/**
 * TÁCTIL COMPARTIDO (v0.32.1). Una sola política para todos los menús:
 *  - un toque es un toque si el dedo se movió < `TAP_SLOP` px y no hubo scroll;
 *  - una pulsación larga se cancela al mover > `HOLD_SLOP` px o al hacer scroll;
 *  - una hoja se arrastra desde su asa, o desde el contenido solo si la lista
 *    está en lo alto y el gesto es hacia abajo (nunca roba el scroll);
 *  - las listas se desplazan con `touch-action: pan-y` y sin encadenar al mapa.
 * La lógica de decisión es pura (testeable); el DOM va aparte.
 */
import './v032.css';

export const TAP_SLOP = 10;
export const TAP_MAX_MS = 700;
export const HOLD_SLOP = 8;
/** Tras un scroll, ningún toque ni pulsación larga cuenta durante este tiempo (ms). */
export const SCROLL_QUIET_MS = 140;
export const SHEET_CLOSE_PX = 110;
export const SHEET_CLOSE_FLICK = 0.6;

export const dist = (dx: number, dy: number): number => Math.hypot(dx, dy);

/** ¿Es un toque (y no un arrastre ni una pulsación eterna)? */
export function isTap(dx: number, dy: number, dtMs: number, slop = TAP_SLOP, maxMs = TAP_MAX_MS): boolean {
  return dist(dx, dy) <= slop && dtMs <= maxMs;
}

export type SheetIntent = 'wait' | 'drag' | 'scroll';

/** Decide si un gesto sobre una hoja arrastra la hoja o desplaza la lista. */
export function decideSheetDrag(o: { fromHandle: boolean; scrollTop: number; dx: number; dy: number }, slop = HOLD_SLOP): SheetIntent {
  if (o.fromHandle) return 'drag';
  if (dist(o.dx, o.dy) < slop) return 'wait';
  if (Math.abs(o.dx) > Math.abs(o.dy)) return 'scroll';
  return o.dy > 0 && o.scrollTop <= 0 ? 'drag' : 'scroll';
}

/** ¿Se cierra la hoja al soltar? `vy` en px/ms (positivo = hacia abajo). */
export function sheetShouldClose(dy: number, vy: number): boolean {
  return dy > SHEET_CLOSE_PX || (vy > SHEET_CLOSE_FLICK && dy > 36);
}

/** Estado de una pulsación larga: se arma al bajar el dedo y se cancela por movimiento o scroll. */
export class HoldGuard {
  private sx = 0;
  private sy = 0;
  private t0 = 0;
  armed = false;
  start(x: number, y: number, now: number): void {
    this.sx = x; this.sy = y; this.t0 = now; this.armed = true;
  }
  /** Devuelve true si el movimiento la cancela. */
  move(x: number, y: number): boolean {
    if (this.armed && dist(x - this.sx, y - this.sy) > HOLD_SLOP) this.armed = false;
    return !this.armed;
  }
  /** Se puede disparar si sigue armada y no hubo scroll desde que se empezó. */
  canFire(lastScrollAt: number): boolean {
    return this.armed && !(lastScrollAt >= this.t0 - 1);
  }
  cancel(): void { this.armed = false; }
}

// -------------------------------------------------------------- DOM
let lastScrollAt = -1e9;
let installed = false;
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Marca de tiempo del último scroll de cualquier contenedor. */
export const lastScroll = (): number => lastScrollAt;
export const recentlyScrolled = (ms = SCROLL_QUIET_MS): boolean => now() - lastScrollAt < ms;

/** Una sola vez: registra los scrolls (en captura: `scroll` no burbujea). */
export function installTouchGuards(root: Document | Window = window): void {
  if (installed) return;
  installed = true;
  root.addEventListener('scroll', () => { lastScrollAt = now(); }, { capture: true, passive: true });
}

/** Prepara un contenedor desplazable: pan vertical, sin encadenar scroll al mapa, inercia nativa. */
export function makeScrollable<T extends HTMLElement>(el: T): T {
  el.classList.add('scrollable');
  installTouchGuards();
  return el;
}

/**
 * Activa `handler` solo con un toque limpio: sin arrastre > TAP_SLOP, sin scroll y
 * sin esperar eternidades. Evita el doble disparo y las activaciones al soltar tras
 * desplazar. Con ratón/teclado (click sin puntero previo) funciona igual.
 */
export function tapGuard<T extends HTMLElement>(el: T, handler: (e: MouseEvent) => void): () => void {
  installTouchGuards();
  let down: { x: number; y: number; t: number } | null = null;
  let clean = true;
  const onDown = (e: PointerEvent): void => {
    down = { x: e.clientX, y: e.clientY, t: now() };
    clean = true;
  };
  const onMove = (e: PointerEvent): void => {
    if (down && dist(e.clientX - down.x, e.clientY - down.y) > TAP_SLOP) clean = false;
  };
  const onCancel = (): void => { clean = false; };
  const onClick = (e: MouseEvent): void => {
    const ok = !down || (clean && isTap(e.clientX - down.x, e.clientY - down.y, now() - down.t, TAP_SLOP, 5000) && !(lastScrollAt >= down.t - 1));
    down = null;
    if (ok) handler(e);
  };
  el.addEventListener('pointerdown', onDown, { passive: true });
  el.addEventListener('pointermove', onMove, { passive: true });
  el.addEventListener('pointercancel', onCancel, { passive: true });
  el.addEventListener('click', onClick);
  return () => {
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointercancel', onCancel);
    el.removeEventListener('click', onClick);
  };
}

/** El elemento desplazable más cercano al tocado (hasta `root`); si ninguno desborda, `root`. */
export function scrollerAt(target: EventTarget | null, root: HTMLElement): HTMLElement {
  let n = target instanceof HTMLElement ? target : null;
  while (n && n !== root) {
    if (n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n;
    n = n.parentElement;
  }
  return root;
}

export interface SheetDragOpts {
  /** Lista desplazable de dentro (para arrastrar desde el contenido cuando está arriba del todo). */
  scroller?: HTMLElement | null;
  onClose: () => void;
}

/** Arrastre para cerrar una hoja inferior. Devuelve un `dispose`. */
export function sheetDrag(panel: HTMLElement, handle: HTMLElement, o: SheetDragOpts): () => void {
  let y0 = 0, dy = 0, t0 = 0, active = false;
  const setY = (v: number): void => { dy = Math.max(0, v); panel.style.transform = `translateY(${dy}px)`; };
  const begin = (y: number): void => { active = true; y0 = y; dy = 0; t0 = now(); panel.classList.add('drag'); };
  const finish = (): void => {
    if (!active) return;
    active = false;
    panel.classList.remove('drag');
    const vy = dy / Math.max(1, now() - t0);
    const close = sheetShouldClose(dy, vy);
    panel.style.transform = '';
    if (close) o.onClose();
  };
  const offs: Array<() => void> = [];
  const on = <E extends Event>(el: EventTarget, type: string, fn: (e: E) => void, opts?: AddEventListenerOptions): void => {
    el.addEventListener(type, fn as EventListener, opts);
    offs.push(() => el.removeEventListener(type, fn as EventListener, opts));
  };
  // Asa/cabecera: arrastre inmediato (touch-action: none en el asa).
  // La captura del puntero solo llega al empezar a arrastrar: un toque sobre una pestaña/botón del asa sigue siendo un click.
  let captured = false;
  on<PointerEvent>(handle, 'pointerdown', (e) => { begin(e.clientY); captured = false; });
  on<PointerEvent>(handle, 'pointermove', (e) => {
    if (!active) return;
    if (!captured && Math.abs(e.clientY - y0) > TAP_SLOP) {
      captured = true;
      try { handle.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    }
    if (captured) setY(e.clientY - y0);
  });
  on(handle, 'pointerup', finish);
  on(handle, 'pointercancel', finish);
  // Contenido: solo si la lista está arriba del todo y el gesto va hacia abajo.
  const sc = o.scroller;
  if (sc) {
    let sx = 0, sy = 0, st = 0, mode: SheetIntent = 'wait', tracking = false;
    // El desplazable real puede ser un hijo (lista de la tienda): se busca desde el punto tocado.
    let cur: HTMLElement = sc;
    on<TouchEvent>(sc, 'touchstart', (e) => {
      if (e.touches.length !== 1) { tracking = false; return; }
      tracking = true; mode = 'wait'; sx = e.touches[0]!.clientX; sy = e.touches[0]!.clientY;
      cur = scrollerAt(e.target, sc); st = cur.scrollTop;
    }, { passive: true });
    on<TouchEvent>(sc, 'touchmove', (e) => {
      if (!tracking || e.touches.length !== 1) return;
      const t = e.touches[0]!;
      if (mode === 'wait') {
        mode = decideSheetDrag({ fromHandle: false, scrollTop: Math.min(st, cur.scrollTop), dx: t.clientX - sx, dy: t.clientY - sy });
        if (mode === 'drag') begin(sy);
      }
      if (mode === 'drag') {
        setY(t.clientY - y0);
        if (e.cancelable) e.preventDefault();
      }
    }, { passive: false });
    const end = (): void => { tracking = false; if (mode === 'drag') finish(); mode = 'wait'; };
    on(sc, 'touchend', end, { passive: true });
    on(sc, 'touchcancel', end, { passive: true });
  }
  return () => offs.forEach((f) => f());
}

/**
 * Teclado virtual: con un campo de texto enfocado, reduce las hojas y pantallas a la parte
 * visible (`--kb` = altura tapada) y centra el campo sin saltos bruscos.
 */
export function installKeyboardGuard(): void {
  const vv = window.visualViewport;
  const isField = (e: EventTarget | null): e is HTMLElement => e instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.tagName) && (e as HTMLInputElement).type !== 'file';
  const root = document.documentElement;
  const apply = (): void => {
    const covered = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
    root.style.setProperty('--kb', `${covered}px`);
    root.classList.toggle('kb-open', covered > 80 && isField(document.activeElement));
  };
  vv?.addEventListener('resize', apply);
  vv?.addEventListener('scroll', apply);
  document.addEventListener('focusin', (e) => {
    if (!isField(e.target)) return;
    const el = e.target;
    window.setTimeout(() => { apply(); el.scrollIntoView({ block: 'center', behavior: 'auto' }); }, 320);
  });
  document.addEventListener('focusout', () => window.setTimeout(apply, 120));
}
