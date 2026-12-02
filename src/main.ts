/** Punto de entrada. */
import './ui/styles.css';
import { Capacitor } from '@capacitor/core';
import { App } from './app';
import './ui/v034.css';
import './ui/v037.css';
import './ui/v038.css';
import { installRipple } from './ui/dom';
import { installMicroFx } from './ui/microfx';
import { installKeyboardGuard, installTouchGuards } from './ui/touch';

installRipple();
installMicroFx();
installTouchGuards();
installKeyboardGuard();

import { diag } from './game/diag/runtime';
import { loadSettings } from './game/settings';
import { configureStudio } from './gfx/world3d/studio';

const canvas = document.getElementById('game') as HTMLCanvasElement | null;
const ui = document.getElementById('ui');
if (!canvas || !ui) throw new Error('Falta #game o #ui en index.html');

const gl3d = document.getElementById('game3d') as HTMLCanvasElement | null;
if (!gl3d) throw new Error('Falta #game3d en index.html');
void (async () => {
  // Diagnóstico y perfil seguro antes de crear ningún contexto GL.
  try { await diag.init(loadSettings().safeMode ?? 'auto'); } catch (e) { console.warn('[diag]', e); }
  configureStudio(diag.caps.portraitPx);
  const app = new App(canvas, ui, gl3d);
  void app.start();
})();

// PWA: service worker sólo en producción y fuera de la app nativa.
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e: unknown) => console.warn('SW no registrado', e));
  });
}
