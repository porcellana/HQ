/** Iconos vectoriales coherentes (trazo redondeado, currentColor) para la interfaz. */
const wrap = (body: string, fill = 'none'): string =>
  `<svg viewBox="0 0 24 24" width="1em" height="1em" fill="${fill}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  wait: wrap('<path d="M7 3h10M7 21h10"/><path d="M8 3c0 5 4 5.5 4 9s-4 4-4 9M16 3c0 5-4 5.5-4 9s4 4 4 9"/>'),
  skills: wrap('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.7 1.8L21.5 18.5l-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>'),
  bag: wrap('<path d="M8 7V6a4 4 0 0 1 8 0v1"/><rect x="4.5" y="7" width="15" height="14" rx="4"/><path d="M9 13h6M9 17h6"/>'),
  sheet: wrap('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 21c.6-4.4 3.6-6.5 7.5-6.5s6.9 2.1 7.5 6.5"/>'),
  quests: wrap('<path d="M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5z"/><path d="M12 6.5v13"/>'),
  gear: wrap('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8"/>'),
  plus: wrap('<path d="M12 5v14M5 12h14"/>'),
  minus: wrap('<path d="M5 12h14"/>'),
  reset: wrap('<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.5 4.5v4h4"/>'),
  rotate: wrap('<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5"/><path d="M19.5 4.5v4h-4"/>'),
  hand: wrap('<path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11M11 10V5a1.5 1.5 0 0 1 3 0v6M14 10V6.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6 7-2.6 0-4-1.4-5.5-3.8L3.6 14.300a1.500 1.500 0 0 1 2.500-1.600L8 15"/>'),
  compass: wrap('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z" fill="currentColor" stroke="none" opacity=".85"/>'),
};
export type IconName = keyof typeof ICONS;

/** Elemento <span class="ico"> con el icono vectorial. */
export function iconEl(name: IconName): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = 'ico svg';
  s.innerHTML = ICONS[name];
  return s;
}
