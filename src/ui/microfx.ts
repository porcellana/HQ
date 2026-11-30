/**
 * Microanimaciones de la interfaz (v0.34, prefijo v34): estela en barras que bajan y números que
 * cuentan. La lógica numérica es pura; `installMicroFx` sólo observa el DOM y respeta
 * `prefers-reduced-motion`.
 */

/** Valor intermedio del conteo (ease-out cúbico), siempre entero y dentro de [from, to]. */
export function countUpValue(from: number, to: number, k: number): number {
  const t = Math.min(1, Math.max(0, k));
  const e = 1 - Math.pow(1 - t, 3);
  const v = Math.round(from + (to - from) * e);
  return to >= from ? Math.min(to, Math.max(from, v)) : Math.max(to, Math.min(from, v));
}

/** Duración del conteo (ms) según la distancia: breve para cifras pequeñas, tope 700 ms. */
export function countDuration(from: number, to: number): number {
  return Math.min(700, 180 + Math.sqrt(Math.abs(to - from)) * 40);
}

/** Anchura (%) de una barra a partir de su estilo en línea ("42%"), o null. */
export function barPercent(style: string | null | undefined): number | null {
  const m = /width:\s*([\d.]+)%/.exec(style ?? '');
  return m ? parseFloat(m[1]!) : null;
}

const reduced = (): boolean => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** Anima el primer número de `el` hasta `to` (conserva el resto del texto). */
function countText(el: HTMLElement, from: number, to: number, busy: WeakSet<HTMLElement>): void {
  const tmpl = el.textContent ?? '';
  const dur = countDuration(from, to);
  const t0 = performance.now();
  busy.add(el);
  const step = (now: number): void => {
    const k = (now - t0) / dur;
    el.textContent = tmpl.replace(/-?\d+/, String(countUpValue(from, to, k)));
    if (k < 1) requestAnimationFrame(step);
    else setTimeout(() => busy.delete(el), 0);
  };
  requestAnimationFrame(step);
}

export function installMicroFx(root: HTMLElement = document.body): void {
  if (typeof MutationObserver === 'undefined') return;
  const lastBar = new WeakMap<HTMLElement, number>();
  const lastNum = new WeakMap<HTMLElement, number>();
  const busy = new WeakSet<HTMLElement>();
  const mo = new MutationObserver((list) => {
    if (reduced()) return;
    for (const m of list) {
      const t = m.target as HTMLElement;
      if (m.type === 'attributes' && t.tagName === 'I' && t.parentElement?.classList.contains('bar')) {
        const now = barPercent(t.getAttribute('style'));
        const prev = lastBar.get(t);
        if (now !== null) lastBar.set(t, now);
        if (now === null || prev === undefined || now >= prev - 0.5) continue;
        // Estela: un fantasma claro con la anchura anterior que se encoge despacio.
        const bar = t.parentElement;
        bar.querySelectorAll(':scope > .v34-trail').forEach((g) => g.remove());
        const g = document.createElement('b');
        g.className = 'v34-trail';
        g.style.width = `${prev}%`;
        bar.insertBefore(g, t);
        requestAnimationFrame(() => requestAnimationFrame(() => { g.style.width = `${now}%`; g.style.opacity = '0'; }));
        setTimeout(() => g.remove(), 900);
      } else if (t.nodeType === 3 || m.type === 'childList') {
        const el = (t.nodeType === 3 ? t.parentElement : t) as HTMLElement | null;
        if (!el || !el.classList.contains('hud-gold') || busy.has(el)) continue;
        const n = /-?\d+/.exec(el.textContent ?? '');
        if (!n) continue;
        const to = parseInt(n[0], 10), prev = lastNum.get(el);
        lastNum.set(el, to);
        if (prev !== undefined && prev !== to) countText(el, prev, to, busy);
      }
    }
  });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style'] });
}
