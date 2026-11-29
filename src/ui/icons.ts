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
  up: wrap('<path d="M6 14l6-6 6 6"/>'),
  down: wrap('<path d="M6 10l6 6 6-6"/>'),
  pencil: wrap('<path d="M4 20l1-4.2L16.5 4.3a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19z"/><path d="M14.5 6.3l3.2 3.2"/>'),
  farm: wrap('<path d="M3.5 21V10L12 4l8.5 6v11"/><path d="M9 21v-6h6v6M3 21h18"/>'),
  paw: wrap('<circle cx="6.5" cy="10" r="1.8"/><circle cx="10" cy="6" r="1.8"/><circle cx="14" cy="6" r="1.8"/><circle cx="17.5" cy="10" r="1.8"/><path d="M12 12c-3 0-5 3-5 5.200 0 1.800 1.600 2.300 3 1.800 1.200-.4 1.800-.6 2-.6s.8.200 2 .6c1.400.5 3 0 3-1.800C17 15 15 12 12 12z"/>'),
  heart: wrap('<path d="M12 20s-7.500-4.500-7.500-10A4.200 4.200 0 0 1 12 7.500 4.200 4.200 0 0 1 19.500 10c0 5.500-7.500 10-7.500 10z"/>'),
  dna: wrap('<path d="M7 3c0 6 10 6 10 12s-3 6-3 6M17 3c0 6-10 6-10 12s3 6 3 6"/><path d="M8.500 7h7M8.500 17h7"/>'),
  book: wrap('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>'),
  medkit: wrap('<rect x="3.500" y="7" width="17" height="13" rx="3.500"/><path d="M9 7V5.500A1.500 1.500 0 0 1 10.500 4h3A1.500 1.500 0 0 1 15 5.500V7M12 10.500v6M9 13.500h6"/>'),
  swap: wrap('<path d="M4 8h14l-3-3M20 16H6l3 3"/>'),
  star: wrap('<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.800-5.200-2.800-5.200 2.800 1-5.800L3.500 9.700l5.900-.8z"/>'),
};
export type IconName = keyof typeof ICONS;

/** Elemento <span class="ico"> con el icono vectorial. */
export function iconEl(name: IconName): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = 'ico svg';
  s.innerHTML = ICONS[name];
  return s;
}
