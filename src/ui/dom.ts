/** Mini-ayudante para crear elementos DOM de forma declarativa y tipada. */
type Props = {
  class?: string;
  text?: string;
  html?: string;
  onClick?: (e: MouseEvent) => void;
  disabled?: boolean;
  attrs?: Record<string, string>;
};

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  children: Array<Node | string | null | undefined | false> = [],
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.text !== undefined) el.textContent = props.text;
  if (props.html !== undefined) el.innerHTML = props.html;
  if (props.onClick) el.addEventListener('click', props.onClick as EventListener);
  if (props.disabled && 'disabled' in el) (el as HTMLButtonElement).disabled = true;
  for (const [k, v] of Object.entries(props.attrs ?? {})) el.setAttribute(k, v);
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

/** Vibración corta si el dispositivo y los ajustes lo permiten. */
export function buzz(enabled: boolean, ms = 12): void {
  if (enabled && 'vibrate' in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {
      /* algunos navegadores lo bloquean */
    }
  }
}

/** Ondas táctiles: círculo que se expande desde el punto de pulsación de cualquier botón. */
export function installRipple(root: Document = document): void {
  root.addEventListener(
    'pointerdown',
    (e) => {
      const b = (e.target as Element | null)?.closest?.('button');
      if (!b || (b as HTMLButtonElement).disabled || b.classList.contains('no-ripple')) return;
      const r = b.getBoundingClientRect();
      const d = Math.max(r.width, r.height) * 1.6;
      const s = document.createElement('span');
      s.className = 'ripple';
      s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
      b.append(s);
      window.setTimeout(() => s.remove(), 520);
    },
    { passive: true },
  );
}
