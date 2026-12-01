/** Pantallas de menú: principal, ajustes y menú de pausa. */
import { getZoneDef } from '@/data/registry';
import type { SaveSummary } from '@/game/save/saveManager';
import type { Settings } from '@/game/settings';
import { DEFAULT_HERO_COLORS } from '@/gfx/look';
import { heroPortrait } from '@/gfx/world3d/studio';
import { h } from './dom';

export interface MainMenuActions {
  onContinue(): void;
  onNewGame(): void;
  onSettings(): void;
  onExport?(): void;
  onImport?(): void;
}

function heroImage(): HTMLCanvasElement {
  return heroPortrait({ ...DEFAULT_HERO_COLORS, overlay: 'guerrero', hat: '#aeb3c2' }, 'menu-hero');
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function mainMenu(save: SaveSummary | null, actions: MainMenuActions): HTMLElement {
  const zoneName = save ? (getZoneDef(save.zone)?.name ?? save.zone) : '';
  const cont = h('button', { class: 'primary', onClick: actions.onContinue, disabled: !save }, [
    'Continuar',
    save ? h('span', { class: 'save-info', text: `${save.name} · Nv ${save.level} · ${zoneName} · ${formatDate(save.savedAt)}` }) : null,
  ]);
  return h('div', { class: 'screen main-menu' }, [
    heroImage(),
    h('h1', { text: 'ECOS DEL ABISMO' }),
    h('div', { class: 'subtitle', text: 'Un mazmorreo de espada, dados y sombra' }),
    h('div', { class: 'menu-buttons' }, [
      cont,
      h('button', { text: 'Nueva partida', onClick: actions.onNewGame }),
      h('button', { text: 'Ajustes', onClick: actions.onSettings }),
      actions.onExport && actions.onImport
        ? h('div', { class: 'menu-row' }, [h('button', { text: '📤 Exportar', onClick: actions.onExport }), h('button', { text: '📥 Importar', onClick: actions.onImport })])
        : null,
    ]),
    h('div', { class: 'version', text: `v${__APP_VERSION__} · ${__BUILD_DATE__}` }),
  ]);
}

type Option<T> = { value: T; label: string };

/** Pantalla de ajustes. `onChange` recibe los ajustes nuevos al instante. */
const LEVELS: Option<Settings['music']>[] = [
  { value: 'off', label: 'Apagada' },
  { value: 'bajo', label: 'Baja' },
  { value: 'medio', label: 'Media' },
  { value: 'alto', label: 'Alta' },
];
const SFX_LEVELS: Option<Settings['volume']>[] = [
  { value: 'bajo', label: 'Bajos' },
  { value: 'medio', label: 'Medios' },
  { value: 'alto', label: 'Altos' },
];

export function settingsScreen(
  current: Settings,
  onChange: (s: Settings) => void,
  onBack: () => void,
  onDeleteSave: (() => void) | null,
  transfer?: { onExport: () => void; onImport: () => void },
  inGame?: { onRecenter?: () => void; onSave: () => void; onHelp: () => void; onQuit: () => void },
  tech?: { onDiag: () => void },
): HTMLElement {
  const s = { ...current };
  const row = <K extends keyof Settings>(label: string, key: K, options: Option<Settings[K]>[]) => {
    const btn = h('button');
    const refresh = () => (btn.textContent = options.find((o) => o.value === s[key])?.label ?? String(s[key]));
    btn.addEventListener('click', () => {
      const i = options.findIndex((o) => o.value === s[key]);
      s[key] = options[(i + 1) % options.length]!.value;
      refresh();
      onChange({ ...s });
    });
    refresh();
    return h('div', { class: 'setting-row' }, [h('span', { text: label }), btn]);
  };
  const onOff: Option<boolean>[] = [
    { value: true, label: 'Sí' },
    { value: false, label: 'No' },
  ];
  return h('div', { class: 'screen settings' }, [
    h('h2', { text: 'Ajustes' }),
    h('div', { class: 'settings-list' }, [
      row('Calidad gráfica', 'quality', [
        { value: 'baja', label: 'Baja' },
        { value: 'media', label: 'Media' },
        { value: 'alta', label: 'Alta' },
      ]),
      row('Modo seguro', 'safeMode', [
        { value: 'auto', label: 'Auto' },
        { value: 'si', label: 'Sí' },
        { value: 'no', label: 'No' },
      ]),
      row('Batalla: 3D / Simple', 'battleMode', [
        { value: 'auto', label: 'Auto' },
        { value: '3d', label: '3D' },
        { value: 'simple', label: 'Simple' },
      ]),
      row('Velocidad de batalla', 'battleSpeed', [
        { value: 'normal', label: 'Normal' },
        { value: 'rapida', label: 'Rápida' },
      ]),
      row('Efectos de batalla', 'combatFx', [
        { value: 'completos', label: 'Completos' },
        { value: 'reducidos', label: 'Reducidos' },
        { value: 'minimos', label: 'Mínimos' },
      ]),
      row('Animaciones de captura', 'captureAnim', [
        { value: 'completa', label: 'Completa' },
        { value: 'corta', label: 'Corta' },
        { value: 'sin', label: 'Sin' },
      ]),
      row('Animación de evolución', 'evoAnim', [
        { value: 'completa', label: 'Completa' },
        { value: 'corta', label: 'Corta' },
        { value: 'sin', label: 'Sin' },
      ]),
      row('Animación de descanso', 'restAnim', [
        { value: 'completa', label: 'Completa' },
        { value: 'corta', label: 'Corta' },
        { value: 'sin', label: 'Sin' },
      ]),
      row('Control de mascotas', 'petControl', [
        { value: 'manual', label: 'Manual' },
        { value: 'auto', label: 'Automático' },
      ]),
      row('Joystick virtual', 'joystick', onOff),
      row('Mano dominante', 'hand', [
        { value: 'derecha', label: 'Derecha' },
        { value: 'izquierda', label: 'Izquierda' },
      ]),
      row('Velocidad de movimiento', 'moveSpeed', [
        { value: 'lenta', label: 'Lenta' },
        { value: 'normal', label: 'Normal' },
        { value: 'rapida', label: 'Rápida' },
      ]),
      row('Mascotas que me siguen en el mapa', 'petsOnMap', [
        { value: 'ninguna', label: 'Ninguna' },
        { value: 'una', label: '1' },
        { value: 'todas', label: 'Todas' },
      ]),
      row('Tamaño de interfaz', 'uiScale', [
        { value: 'normal', label: 'Normal' },
        { value: 'grande', label: 'Grande' },
      ]),
      row('Cuadrícula del mapa', 'grid', onOff),
      row('Vibración', 'vibration', onOff),
      row('Sonido (general)', 'sound', onOff),
      row('Música', 'music', LEVELS),
      row('Efectos', 'volume', SFX_LEVELS),
      row('Ambiente', 'ambient', LEVELS),
      row('Niebla de exploración', 'fog', onOff),
      row('Minimapa gira con la cámara', 'minimapRot', onOff),
      row('Resplandor (calidad alta)', 'bloom', onOff),
      row('Mostrar visión de enemigos', 'showVision', onOff),
      row('Mostrar rango de alcance', 'showRange', onOff),
      row('Señalar criaturas vinculables', 'showBindable', onOff),
      row('Atajo de mascotas en el mapa', 'petDock', onOff),
      row('Clima (lluvia, nieve, niebla)', 'weather', onOff),
      row('Contador de fps', 'showFps', onOff),
      row('Cámara: invertir giro', 'cameraInvert', onOff),
      row('Cámara: sensibilidad', 'cameraSens', [
        { value: 'baja', label: 'Baja' },
        { value: 'media', label: 'Media' },
        { value: 'alta', label: 'Alta' },
      ]),
      inGame?.onRecenter ? h('button', { text: '🧭 Recentrar cámara', onClick: inGame.onRecenter }) : null,
      row('Día y noche', 'dayNight', onOff),
      tech ? h('button', { text: '🔧 Ayuda técnica: Diagnóstico', onClick: tech.onDiag }) : null,
      inGame ? h('button', { text: '💾 Guardar partida', onClick: inGame.onSave }) : null,
      inGame ? h('button', { text: '❓ Cómo se juega', onClick: inGame.onHelp }) : null,
      transfer ? h('button', { text: '📤 Exportar partida', onClick: transfer.onExport }) : null,
      transfer ? h('button', { text: '📥 Importar partida', onClick: transfer.onImport }) : null,
      onDeleteSave ? h('button', { class: 'danger', text: 'Borrar partida guardada', onClick: onDeleteSave }) : null,
      inGame ? h('button', { class: 'danger', text: '🏠 Guardar y salir al menú', onClick: inGame.onQuit }) : null,
      h('button', { class: 'primary', text: 'Volver', onClick: onBack }),
    ]),
  ]);
}
