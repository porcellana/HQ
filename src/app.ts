/**
 * CONTROLADOR DE LA APLICACIÓN
 * ----------------------------
 * Une motor, partida, interfaz y guardado: menú principal, inicio/carga de
 * partida, menú de pausa, autoguardado y ciclo de vida de Android.
 */
import { STEP_SECONDS } from '@/engine/motion';
import { setWalkSpeed } from '@/game/combat/walk';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { ENEMIES, getClass, getZoneDef, PET_SPECIES } from '@/data/registry';
import { npcHumanLook } from '@/gfx/npcstyle';
import * as Pets from '@/game/pets/pets';
import { addItem } from '@/game/items/inventory';
import { wildEnemyDef } from '@/game/pets/wild';
import { createEnemy } from '@/game/combat/entities';
import { createItem } from '@/game/items/items';
import type { Rng } from '@/engine/rng';
import { fitPortrait, heroPortrait, petPortrait } from '@/gfx/world3d/studio';
import { zoneIcons } from '@/game/zoneInfo';
import { GameLoop } from '@/engine/loop';
import { Input } from '@/engine/input';
import { randomSeed } from '@/engine/rng';
import { Game, type LevelUpEvent } from '@/game/game';
import type { Enemy } from '@/game/combat/entities';
import type { Battle } from '@/game/battle/battle';
import { SaveManager, exportCode, importCode } from '@/game/save/saveManager';
import { showExport, showImport } from '@/ui/transfer';
import { defaultStores } from '@/game/save/storage';
import { loadSettings, saveSettings, type Settings } from '@/game/settings';
import { createNewGame, type GameState } from '@/game/state';
import { Renderer3D } from '@/gfx/world3d/renderer3d';
import { gpuReport } from '@/gfx/world3d/gpumem';
import type { DiceEvent } from '@/game/game';
import { BattleScene } from '@/ui/battleScene';
import { heroColors, DEFAULT_HERO_COLORS, type HumanoidColors } from '@/gfx/look';
import { creationScreen } from '@/ui/creation';
import { characterSheet } from '@/ui/sheet';
import { inventoryScreen } from '@/ui/inventory';
import { talentPicker } from '@/ui/talents';
import { npcDialog } from '@/ui/npcDialog';
import { shopScreen } from '@/ui/shop';
import { journalScreen } from '@/ui/journal';
import { zoneMapScreen } from '@/ui/zoneMap';
import { worldMapScreen } from '@/ui/worldMap';
import { configureEvolution, openEvolutionSheet } from '@/ui/evoSheet';
import { playEvolution } from '@/ui/evoScene';
import { playRest } from '@/ui/restScene';
import { restScreen } from '@/ui/restSheet';
import type { RestReport } from '@/game/rest/rest';
import { beastRig, humanoidRig, type BeastLook, type HumanLook, type Rig } from '@/gfx/world3d/models';
import { extent } from '@/gfx/world3d/studio';
import { evolutionScreen, moveChoice, petOrders, petScreen, stableScreen, type PetTab } from '@/ui/pets';
import type { NpcDef } from '@/data/schema';
import { confirmDialog, showDialog } from '@/ui/dialogs';
import { buzz, h } from '@/ui/dom';
import { lootSummary } from '@/ui/lootSummary';
import { MapCaptureUi } from '@/ui/mapCapture';
import { Hud } from '@/ui/hud';
import { SENS_FACTOR } from '@/engine/gestures';
import { mainMenu, settingsScreen } from '@/ui/menus';
import { diag } from '@/game/diag/runtime';
import { gpuCode } from '@/game/diag/log';
import { StageTimer } from '@/game/diag/budget';
import { effectiveSettings, wantFlat } from '@/game/diag/profile';
import { releaseStudio, studioBytes } from '@/gfx/world3d/studio';
import { diagnosticsScreen } from '@/ui/diagnostics';
import { helpScreen } from '@/ui/help';
import { victoryScreen } from '@/ui/victory';
import { sheetDrag, tapGuard } from '@/ui/touch';
import { AudioDirector } from '@/audio/director';

/** Pantallas que se muestran como hoja inferior deslizable. */
const SHEET_SCREENS = ['rest-sheet', 'inventory', 'journal', 'pet-screen', 'stable', 'sheet', 'shop', 'talents', 'help', 'settings'];

/** Cada cuántos turnos se autoguarda además de al cambiar de zona. */
const AUTOSAVE_EVERY_TURNS = 40;

export class App {
  private settings: Settings = loadSettings();
  private readonly saves = new SaveManager(defaultStores(), __APP_VERSION__);
  private r3d: Renderer3D | null = null;
  private colors: HumanoidColors = DEFAULT_HERO_COLORS;
  private readonly glCanvas: HTMLCanvasElement;
  private readonly loop: GameLoop;
  private game: Game | null = null;
  private hud: Hud | null = null;
  private screen: HTMLElement | null = null;
  private pauseClose: (() => void) | null = null;
  private saving: Promise<void> = Promise.resolve();
  private lastSavedTurn = 0;
  private readonly audio = new AudioDirector();
  private readonly sfx = this.audio.sfx;
  /** La pantalla final espera a que se cierre el diálogo de la misión. */
  private pendingVictory = false;
  /** Escena de batalla abierta (el mapa queda en pausa debajo). */
  private scene: BattleScene | null = null;
  /** Abriendo la batalla (guardado, suspensión del mapa, creación de la escena). */
  private opening = false;
  /** Fotogramas de mapa que faltan por dibujarse bien tras una batalla para dar la fase por buena. */
  private returning = 0;
  /** Subidas de nivel que esperan a que acabe el combate y su banner de victoria. */
  private pendingLevelUps: LevelUpEvent[] = [];

  /** Ajustes efectivos: en modo seguro se fuerzan los gráficos mínimos sin tocar lo que eligió el jugador. */
  get eff(): Settings {
    return effectiveSettings(this.settings, diag.safe.safe);
  }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ui: HTMLElement,
    glCanvas: HTMLCanvasElement,
  ) {
    this.glCanvas = glCanvas;
    this.loop = new GameLoop((dt) => this.tick(dt));
    configureEvolution(() => ({
      mode: this.eff.quality === 'baja' && this.eff.evoAnim === 'completa' ? 'corta' : this.eff.evoAnim,
      low: this.eff.quality === 'baja',
      sfx: (id) => this.sfx.play(id, 0, 1),
      vibrate: (ms) => buzz(this.settings.vibration, ms),
    }));
    new Input(canvas, {
      onTap: (x, y) => this.onTap(x, y),
      onHeldDir: (d) => this.setHeldDir(d),
      onZoom: (dir) => this.zoomMap(dir),
      onGesture: (d) => {
        if (!this.game || this.screen || this.pauseClose) return;
        this.r3d?.gesture(d, { sens: SENS_FACTOR[this.settings.cameraSens], invert: this.settings.cameraInvert });
      },
      onGestureEnd: () => {
        this.r3d?.gestureEnd();
        const step = this.renderer.zoomStep;
        if (Math.abs(step - this.settings.zoomStep) > 0.01) {
          this.settings = { ...this.settings, zoomStep: Math.round(step * 100) / 100 };
          saveSettings(this.settings);
        }
      },
      onRecenter: () => this.r3d?.recenter(),
      // Dos dedos: se cancelan la ruta y el movimiento pendientes (no se mueve ni ataca al soltar).
      onPinchStart: () => {
        this.game?.cancelPath();
        if (this.game) this.game.heldDir = null;
      },
      onKey: (code) => {
        if (this.scene) return;
        if (code === 'Space' || code === 'Period') this.game?.waitTurn();
        if (code === 'Escape') this.togglePause();
        if (code === 'KeyC') this.showSheet();
        if (code === 'KeyI') this.showInventory();
        if (code === 'KeyJ') this.showJournal();
        if (code === 'KeyM') this.showZoneMap();
        if (code === 'KeyQ') this.game?.quickPotion();
      },
    });
    window.addEventListener('resize', () => this.layout());
    // El audio sólo puede arrancar tras un gesto del usuario.
    const unlock = (): void => this.sfx.unlock();
    for (const ev of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(ev, unlock, { once: true, passive: true });
    // Clic suave en todos los botones de la interfaz.
    document.addEventListener('click', (e) => {
      const b = (e.target as Element | null)?.closest?.('button');
      if (b && !(b as HTMLButtonElement).disabled) this.sfx.play('ui');
    }, true);
    this.applySettings();
    this.setupLifecycle();
  }

  async start(): Promise<void> {
    if (import.meta.env.DEV) {
      // Ayuda de desarrollo para pruebas visuales (no existe en producción).
      (window as unknown as Record<string, unknown>).__dev = {
        gpu: () => ({ ...gpuReport(), studioBytes: studioBytes(), mapCanvasBytes: this.glCanvas.width * this.glCanvas.height * 4, mb: Math.round((gpuReport().bytes + studioBytes() + this.glCanvas.width * this.glCanvas.height * 4) / 104857.6) / 10, map: this.r3d?.gpuResources ?? 0, suspended: this.r3d?.isSuspended ?? false, scene: !!this.scene, attempts: this.scene?.attempts ?? 0 }),
        heroes: () => {
          const box = document.createElement('div');
          box.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#2a2433;display:flex;flex-wrap:wrap;align-content:flex-start;overflow:auto;padding:6px';
          const cols: Record<string, [string, string, string]> = { guerrero: ['#7a8aa8', '#566580', '#3a3a4a'], barbaro: ['#a0603a', '#7a4426', '#4a3426'], mago: ['#4a5fc0', '#33428a', '#2a2a4a'], picaro: ['#3a3a48', '#2a2a36', '#2a2430'], clerigo: ['#e8e0cc', '#c8bea0', '#6a5a46'], explorador: ['#4f8a4a', '#3a6a38', '#5a4632'], druida: ['#5a8a3a', '#436a2c', '#4a4030'], bardo: ['#a04a7a', '#7a3560', '#3a2a40'] };
          const hairs = ['#3a2418', '#c8a050', '#8a3a22', '#e8e4dc'];
          let i = 0;
          for (const [ov, [cl, cd, pa]] of Object.entries(cols)) {
            const cell = document.createElement('div');
            cell.style.cssText = 'width:25%;color:#fff;font:10px sans-serif;text-align:center';
            const cv = heroPortrait({ hair: hairs[i++ % 4]!, skin: i % 2 ? '#d9a67a' : '#b57a52', cloth: cl, clothDark: cd, pants: pa, hat: cd, overlay: ov });
            cv.style.width = '100%';
            cell.append(cv, ov);
            box.append(cell);
          }
          document.body.append(box);
        },
        gallery: (ids: string[], shiny = false) => {
          const box = document.createElement('div');
          box.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#2a2433;display:flex;flex-wrap:wrap;align-content:flex-start;overflow:auto;padding:6px';
          for (const id of ids) {
            const sp = PET_SPECIES.get(id);
            if (!sp) continue;
            const cell = document.createElement('div');
            cell.style.cssText = 'width:33%;color:#fff;font:11px sans-serif;text-align:center';
            cell.append(petPortrait(Pets.lookOf(sp, shiny), sp.stage, ''), `${sp.name} (${sp.stage})`);
            (cell.firstChild as HTMLElement).style.width = '100%';
            box.append(cell);
          }
          document.body.append(box);
        },
        fight: (battle = 'pradera', ids: string[] = ['goblin', 'goblin'], themeBiome = 'x', night = 0, party = 0) => {
          const g = this.game as unknown as { zone: { def: { generated?: unknown } }; playerPos: { x: number; y: number }; enemies: Enemy[]; spawnEnemy: (id: string, x: number, y: number, l?: number) => Enemy | null; beginBattle: (e: Enemy[]) => void; state: { turn: number; pets: Parameters<typeof Pets.addPet>[0] }; recruitCompanion: (id: string) => string | null; petControl: string };
          g.zone.def.generated = { cx: 0, cy: 0, biome: themeBiome, place: 'x', music: 'x', battle };
          if (night) g.state.turn = 700;
          // Grupo de prueba: compañero + mascotas (party = nº de mascotas).
          if (party > 0) { g.recruitCompanion('sira'); for (const sp of ['brasalon', 'destellin', 'umbrin'].slice(0, party)) Pets.addPet(g.state.pets, Pets.createPet(sp, 5), Date.now()); g.petControl = 'auto'; }
          const es: Enemy[] = [];
          const ring = [[2, -2], [2, 0], [2, 2], [3, -1], [3, 1], [0, 3], [0, -3], [-2, 2], [-2, -2], [4, 0], [4, 2], [4, -2]];
          let k = 0;
          for (const id of ids) {
            while (k < ring.length) {
              const [dx, dy] = ring[k++]!;
              const e = g.spawnEnemy(id, g.playerPos.x + dx!, g.playerPos.y + dy!);
              if (e) { es.push(e); break; }
            }
          }
          g.beginBattle(es);
        },
        /** Captura de prueba: criatura salvaje + runa; `ok` fuerza éxito o fallo. */
        catchDemo: (species = 'umbrin', ok = true) => {
          const g = this.game as unknown as { zone: { def: { generated?: unknown } }; playerPos: { x: number; y: number }; enemies: Enemy[]; rng: Rng; state: { player: Parameters<typeof addItem>[0]; pets: Parameters<typeof Pets.addPet>[0] }; beginBattle: (e: Enemy[]) => { useItem: (uid: string, t: string) => unknown }; petControl: string };
          g.zone.def.generated = { cx: 0, cy: 0, biome: 'x', place: 'x', music: 'x', battle: 'bosque' };
          const e = createEnemy(wildEnemyDef(species, 8, false), g.playerPos.x + 2, g.playerPos.y + 1, g.rng);
          if (ok) e.hp = 1;
          const rune = createItem(ok ? 'runa_vinculo_primigenia' : 'runa_vinculo', 'comun', g.rng);
          addItem(g.state.player, rune);
          const b = g.beginBattle([e]);
          (window as unknown as { __catchGo?: () => boolean }).__catchGo = () => { const sc = this.scene as unknown as { choose?: unknown; run: (fn: () => { ok: boolean }) => void } | null; if (!sc?.choose) return false; const mine = (g.state.player as unknown as { inventory: Array<{ uid: string; id: string }> }).inventory.find((i) => i.id === rune.id); sc.run(() => b.useItem(mine?.uid ?? rune.uid, `e${e.uid}`) as { ok: boolean }); return true; };
        },
        gallery2: (kind: 'enemigos' | 'pnj' | 'clases' = 'enemigos', from = 0, n = 12, cols = 4) => {
          const box = document.createElement('div');
          box.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#2a2433;display:flex;flex-wrap:wrap;align-content:flex-start;overflow:auto;padding:4px';
          const cell = (cv: HTMLCanvasElement, label: string): void => {
            const d = document.createElement('div');
            d.style.cssText = `width:${100 / cols}%;color:#fff;font:9px sans-serif;text-align:center;overflow:hidden;white-space:nowrap`;
            cv.style.width = '100%';
            d.append(cv, label);
            box.append(d);
          };
          if (kind === 'enemigos') {
            for (const d of [...ENEMIES.values()].slice(from, from + n)) {
              const lk = d.look as unknown as BeastLook & { shape: string; overlay?: string; crown?: boolean };
              cell(fitPortrait(`e:${d.id}`, beastRig(lk.shape, lk, lk.overlay, { family: d.family, boss: d.boss, crown: lk.crown }), '', 0.6), d.id.slice(0, 14));
            }
          } else if (kind === 'pnj') {
            const trades = ['herrero', 'posadera', 'guardia', 'mago', 'mercader', 'nino', 'anciano', 'sacerdotisa', 'pescador'];
            const titles = ['Herrero', 'Posadera', 'Guardia', 'Mago', 'Mercader', 'Niño', 'Anciano', 'Sacerdotisa', 'Pescador'];
            trades.forEach((tr, i) => cell(heroPortrait(npcHumanLook({ cloth: ['#7a5a3a', '#8a4a3a', '#6a7a9a', '#4a5fc0', '#7a4a6a', '#5a8a5a', '#8a8a7a', '#e8e0cc', '#4a7a8a'][i]!, clothDark: '#3a2a20', pants: '#3a2a20' }, titles[i], `${tr}:${i}`), '', false), tr));
          } else {
            for (const ov of ['guerrero', 'barbaro', 'mago', 'picaro', 'clerigo', 'explorador', 'druida', 'bardo']) cell(heroPortrait({ hair: '#a8642c', skin: '#d9a67a', cloth: '#5a6a8a', clothDark: '#3a4660', pants: '#3a3340', hat: '#8a90a4', overlay: ov }, '', false), ov);
          }
          const x = document.createElement('div');
          x.textContent = 'x';
          x.style.cssText = 'position:fixed;right:4px;top:4px;color:#fff;font:14px sans-serif';
          x.onclick = () => box.remove();
          box.append(x);
          document.body.append(box);
        },
        evoSheet: (species: string, level: number, bond: number, env?: Record<string, unknown>) => {
          const g = this.game!;
          const p = Pets.createPet(species, level);
          p.bond = bond;
          g.state.pets.team = [p];
          if (env?.place) (g.zone.def as { generated?: unknown }).generated = { cx: 0, cy: 0, biome: env.biome ?? 'bosque', place: env.place, music: 'x', battle: 'x' };
          openEvolutionSheet(this.ui, g, p.uid, () => void 0);
        },
        evoPlay: (species: string, to: string, special = false, mode: 'completa' | 'corta' | 'sin' = 'completa', shiny = false) => {
          const p = Pets.createPet(species, 30);
          if (shiny) p.shiny = true;
          const e = Pets.getSpecies(species).evolutions?.find((x) => x.species === to);
          const env: Pets.EvoEnv = { night: e?.time === 'dia' ? 0 : 1, biome: e?.biome?.[0], place: e?.place?.[0], allies: [{ species: 'gotin' }, { species: 'chispon' }, { species: 'brotin' }] };
          p.bond = 100;
          p.nature = e?.natures?.[0] ?? p.nature;
          const r = Pets.evolveDetailed(p, to, () => true, env)!;
          return playEvolution(this.ui, { ...r, special }, p, { mode, low: false, sfx: () => void 0, vibrate: () => void 0 });
        },
        newGame: (classId = 'guerrero', zone?: string, x?: number, y?: number) => {
          const st = createNewGame({ name: 'Test', classId, portrait: 3, seed: 1234, stats: { FUE: 15, DES: 13, CON: 14, INT: 10, SAB: 12, CAR: 8 }, background: 'aventurero' });
          if (zone) st.player.pos = { zone, x: x ?? st.player.pos.x, y: y ?? st.player.pos.y };
          this.startGame(st);
        },
      };
    }
    await this.showMainMenu();
  }

  // ------------------------------------------------------------- Pantallas
  private setScreen(el: HTMLElement | null): void {
    this.screen?.remove();
    this.screen = null;
    if (!el) return;
    const sheet = SHEET_SCREENS.some((c) => el.classList.contains(c));
    this.screen = sheet ? this.wrapSheet(el) : el;
    this.ui.append(this.screen);
  }

  /** Envuelve una pantalla en una hoja inferior deslizable: se cierra arrastrando hacia abajo o tocando fuera. */
  private wrapSheet(el: HTMLElement): HTMLElement {
    const back = document.createElement('div');
    back.className = 'sheet-back';
    const panel = document.createElement('div');
    panel.className = 'sheet-panel';
    const grab = document.createElement('div');
    grab.className = 'sheet-grab';
    grab.append(document.createElement('i'));
    panel.append(grab, el);
    back.append(panel);
    const close = (): void => {
      const btn = [...el.querySelectorAll('button')].reverse().find((b) => /^(✕\s*)?(cerrar|volver)/i.test(b.textContent?.trim() ?? ''));
      btn?.click();
    };
    sheetDrag(panel, grab, { scroller: el, onClose: close });
    tapGuard(back, (e) => {
      if (e.target === back) close();
    });
    return back;
  }

  private async showMainMenu(): Promise<void> {
    const summary = await this.saves.summary();
    diag.phase('menu');
    this.audio.title();
    this.offerRecovery(summary !== null);
    this.setScreen(
      mainMenu(summary, {
        onContinue: () => void this.continueGame(),
        onNewGame: () => void this.newGame(summary !== null),
        onSettings: () => this.showSettings(() => void this.showMainMenu()),
        onExport: () => void this.exportSave(),
        onImport: () => this.importSave(() => void this.showMainMenu()),
      }),
    );
  }

  private showSettings(back: () => void): void {
    this.setScreen(
      settingsScreen(
        this.settings,
        (s) => {
          this.settings = s;
          saveSettings(s);
          this.applySettings();
        },
        back,
        this.game
          ? null
          : async () => {
              if (await confirmDialog(this.ui, 'Borrar partida', 'Se borrará tu partida guardada y su copia de seguridad. No se puede deshacer.', 'Borrar', true)) {
                await this.saves.deleteAll();
                this.toast('Partida borrada.');
              }
            },
        { onExport: () => void this.exportSave(), onImport: () => this.importSave(back) },
        // Dentro de una partida, aquí van también Guardar, Cómo se juega y Salir (antes en el menú ☰).
        this.game
          ? {
              onRecenter: () => this.r3d?.recenter(),
              onSave: () => {
                void this.autosave('manual').then(() => this.hud?.pushMessage('Partida guardada.', 'good'));
                this.setScreen(null);
              },
              onHelp: () => this.setScreen(helpScreen(() => this.showSettings(back))),
              onQuit: () => {
                this.setScreen(null);
                void this.quitToMenu();
              },
            }
          : undefined,
        { onDiag: () => this.setScreen(diagnosticsScreen(() => this.showSettings(back), this.game ? [`Zona: ${this.game.zone.id} · turno ${this.game.state.turn}`] : [])) },
      ),
    );
  }

  private async exportSave(): Promise<void> {
    let state = this.game?.state;
    if (!state) {
      const res = await this.saves.load();
      if (!res.ok) {
        showDialog(this.ui, 'Exportar partida', 'No hay ninguna partida guardada que exportar.', [{ label: 'Vale' }]);
        return;
      }
      state = res.state;
    } else {
      await this.autosave('exportar');
    }
    showExport(this.ui, exportCode(state, __APP_VERSION__));
  }

  private importSave(back: () => void): void {
    showImport(this.ui, async (code) => {
      const res = importCode(code);
      if (!res.ok) return res.message;
      const wasPlaying = !!this.game;
      this.loop.stop();
      this.game = null;
      this.hud?.root.remove();
      this.hud = null;
      await this.saves.save(res.state);
      this.setScreen(null);
      if (wasPlaying) this.startGame(res.state);
      else back();
      this.toast(`Partida de ${res.state.player.name} importada.`);
      return null;
    });
  }

  /** Renderizador del mapa (siempre 3D). */
  private get renderer(): Renderer3D {
    return this.r3d!;
  }

  /** Crea el renderizador 3D; sin WebGL2 muestra un mensaje claro (no hay respaldo 2D). */
  private initGraphics(): boolean {
    if (this.r3d) return true;
    if (Renderer3D.supported()) {
      try {
        const r = new Renderer3D(this.glCanvas, this.canvas, this.eff.quality);
        r.heroColors = this.colors;
        r.onContextRestored = () => { void this.autosave('contexto').then(() => location.reload()); };
        r.onContextLost = () => {
          diag.note('gl', 'Contexto del mapa perdido', gpuCode('CTX', 1));
          void this.autosave('contexto');
          showDialog(this.ui, 'Gráficos detenidos', 'El sistema ha liberado la memoria gráfica del juego. Pulsa «Recargar» para continuar (tu partida está guardada).', [{ label: 'Recargar', kind: 'primary', action: () => { location.reload(); return false; } }]);
        };
        r.onAutoQuality = (q, dir) => {
          this.toast(dir === 'baja' ? `Rendimiento bajo: calidad gráfica «${q}».` : `Rendimiento estable: calidad gráfica «${q}».`);
        };
        this.r3d = r;
        return true;
      } catch (e) {
        console.warn('[3D] no se pudo iniciar', e);
      }
    }
    this.ui.replaceChildren();
    const box = document.createElement('div');
    box.className = 'fatal';
    box.innerHTML = '<h2>Gráficos 3D no disponibles</h2><p>Este juego necesita <b>WebGL 2</b> y tu dispositivo o navegador no lo admite. Actualiza el sistema, el WebView de Android o prueba con otro navegador (Chrome, Firefox, Edge o Safari recientes).</p>';
    this.ui.append(box);
    return false;
  }

  private applySettings(): void {
    if (!this.initGraphics()) return;
    document.documentElement.classList.toggle('ui-grande', this.settings.uiScale === 'grande');
    this.hud?.applySettings(this.settings);
    if (this.game) {
      this.game.setPetsOnMap(this.eff.petsOnMap ?? 'una');
      this.game.petControl = this.settings.petControl ?? 'manual';
      this.game.captureMode = this.eff.captureAnim ?? 'completa';
      this.game.stepDuration = STEP_SECONDS[this.settings.moveSpeed] ?? STEP_SECONDS.normal;
      setWalkSpeed(1.15 / this.game.stepDuration);
    }
    this.audio.applySettings(this.settings);
    diag.setMode(this.settings.safeMode ?? 'auto');
    const eff = this.eff;
    this.renderer.caps = { mapDpr: diag.caps.mapDpr, msaa: diag.caps.msaa, shadowRes: diag.caps.shadowRes };
    this.renderer.setQuality(eff.quality);
    this.renderer.bloom = eff.bloom;
    this.renderer.weatherOn = eff.weather;
    this.renderer.setStats(this.settings.showFps);
    if (!this.settings.showFps) this.fpsEl?.remove();
    this.renderer.setZoomStep(this.settings.zoomStep);
    if (this.game) this.game.fogOn = this.settings.fog;
    // El tamaño de interfaz cambia el layout: recalculamos el canvas.
    requestAnimationFrame(() => this.layout());
  }

  /** Zoom del mapa (botones, pellizco, rueda, teclas): +1 acercar, −1 alejar, 0 restablecer. */
  /** Transición suave al cambiar de zona (entrar o salir de una casa, cruzar el mapa): negro que se disipa. */
  private zoneFade(color: string): void {
    try {
      const f = document.createElement('div');
      f.className = 'zone-fade';
      f.style.background = color;
      this.ui.append(f);
      requestAnimationFrame(() => { f.style.opacity = '0'; });
      setTimeout(() => f.remove(), 700);
    } catch { /* sin DOM: nada */ }
  }

  private zoomMap(dir: -1 | 0 | 1): void {
    if (!this.game || this.screen || this.pauseClose) return;
    if (dir === 0) this.r3d?.recenter();
    const step = dir === 0 ? this.renderer.resetZoom() : this.renderer.zoomBy(dir);
    if (step !== this.settings.zoomStep) {
      this.settings = { ...this.settings, zoomStep: step };
      saveSettings(this.settings);
    }
  }

  /** Recalcula el canvas y el hueco libre entre el HUD superior y los botones. */
  private layout(): void {
    this.renderer.resize();
    const insets = this.hud?.insets();
    if (insets) {
      const dpr = this.renderer.pixelRatio;
      this.renderer.setInsets(insets.top * dpr, insets.bottom * dpr);
    }
  }

  private toast(text: string): void {
    if (this.hud) this.hud.pushMessage(text);
    else showDialog(this.ui, 'Aviso', text, [{ label: 'Vale' }]);
  }

  // --------------------------------------------------------------- Partida
  private async newGame(hasSave: boolean): Promise<void> {
    if (hasSave) {
      const ok = await confirmDialog(this.ui, 'Nueva partida', 'Ya tienes una partida guardada. Si empiezas otra, se sobrescribirá al guardar.', 'Empezar', true);
      if (!ok) return;
    }
    this.setScreen(
      creationScreen(
        (r) => {
          const state = createNewGame({ ...r, seed: randomSeed() });
          this.startGame(state);
          void this.autosave('nueva partida');
          // Un solo aviso (antes eran tres y tapaban el mapa).
          this.hud?.pushMessage(`¡Suerte, ${r.name}! Toca el mapa para caminar y sigue la brújula verde.`, 'good');
        },
        () => void this.showMainMenu(),
      ),
    );
  }

  /** Tras un cierre inesperado en batalla: aviso y opción de continuar desde el punto previo al combate. */
  private offerRecovery(hasSave: boolean): void {
    const n = diag.notice;
    const inBattle = /batalla|hechizo/.test(diag.boot.phase ?? '');
    if (!n || this.game || !inBattle || !hasSave) return;
    diag.notice = null;
    window.setTimeout(() => {
      showDialog(this.ui, 'La app se cerró', `${n.text}${inBattle && hasSave ? '\n\nTu partida está guardada justo antes del combate: el enemigo sigue vivo y no has gastado el hechizo.' : ''}`, [
        ...(hasSave ? [{ label: inBattle ? 'Continuar antes del combate' : 'Continuar', kind: 'primary' as const, action: () => void this.continueGame() }] : []),
        { label: 'Ahora no' },
      ]);
    }, 250);
  }

  private async continueGame(): Promise<void> {
    const res = await this.saves.load();
    if (!res.ok) {
      showDialog(this.ui, 'No se pudo cargar', res.message, [{ label: 'Vale' }]);
      return;
    }
    this.startGame(res.state);
    if (res.usedBackup) this.hud?.pushMessage('Se cargó la copia de seguridad de tu partida.', 'warn');
    if (res.migratedFrom !== null) this.hud?.pushMessage(`Partida actualizada desde la versión de guardado ${res.migratedFrom}.`, 'good');
  }

  private startGame(state: GameState): void {
    this.setScreen(null);
    this.hud?.root.remove();
    const game = new Game(state);
    this.game = game;
    game.fogOn = this.settings.fog;
    this.lastSavedTurn = state.turn;

    const hud = new Hud({
      onWait: () => game.waitTurn(),
      onSheet: () => this.showSheet(),
      onJournal: () => this.showJournal(),
      onSettings: () => {
        if (this.screen || this.pauseClose) return;
        game.heldDir = null;
        this.showSettings(() => this.setScreen(null));
      },
      onInventory: () => this.showInventory(),
      onJoystick: (d) => this.setHeldDir(d),
      onRotate: (dir) => this.r3d?.rotateStep(dir),
      onTapTile: (x, y) => game.tapTile(x, y),
      onSkill: (sk) => {
        const err = game.useMapSkill(sk.id);
        if (err) hud.pushMessage(err, 'warn');
      },
      onAct: (act) => {
        const err = game.startAim(act);
        if (err) hud.pushMessage(err, 'warn');
      },
      onPotion: () => {
        const err = game.quickPotion();
        if (err) hud.pushMessage(err, 'warn');
      },
      onMinimapTap: () => this.showZoneMap(),
      onPetOrders: () => {
        if (!this.screen && !this.pauseClose) petOrders(this.ui, game, () => this.showPets());
      },
      onPets: (tab, uid) => { if (!this.screen && !this.pauseClose) this.showPets(tab, uid); },
      onPetsOnMap: (v) => { this.settings = { ...this.settings, petsOnMap: v }; saveSettings(this.settings); },
      onHelp: () => { if (!this.screen && !this.pauseClose) this.setScreen(helpScreen(() => this.setScreen(null))); },
      onRest: () => this.showRest(),
      onZoom: (dir) => this.zoomMap(dir),
      onOpenQuest: (id) => {
        if (!this.screen && !this.pauseClose) this.showJournal(id);
      },
    });
    this.hud = hud;
    this.ui.prepend(hud.root);
    hud.setGame(game);
    this.pendingLevelUps = [];
    this.scene?.destroy();
    this.scene = null;
    this.r3d?.resume();
    this.applyLook();
    this.applySettings();

    game.events.on('message', (m) => hud.pushMessage(m.text, m.kind));
    // Captura con runa sobre el mapa (v0.27): capa de cine, resultado y vibración.
    void new MapCaptureUi(this.ui, game, (ms) => buzz(this.settings.vibration, ms));
    // Tiradas fuera de batalla (trampas, diálogos): dado clásico.
    game.events.on('dice', (d) => this.onDice(d));
    // Batalla: aviso breve («!») y escena aparte.
    game.events.on('battleSoon', () => {
      this.sfx.play('combate');
      buzz(this.settings.vibration, 25);
    });
    game.events.on('battleStart', ({ battle }) => {
      diag.phase('iniciando-batalla', `${game.zone.id} x${battle.combatants.length}${battle.hasOpener ? ' apertura' : ''}`);
      this.audio.startBattle(game, battle);
      void this.openBattle(game, battle);
    });
    game.events.on('strikeWon', ({ result, xp }) => {
      const el = h('div', { class: 'strike-loot' }, [h('p', { text: '¡Victoria con un solo golpe!' }), ...lootSummary(result, xp)]);
      this.ui.append(el);
      window.setTimeout(() => el.remove(), 4600);
      buzz(this.settings.vibration, 40);
    });
    game.events.on('playerHurt', ({ amount }) => buzz(this.settings.vibration, Math.min(80, 15 + amount * 4)));
    // La subida de nivel espera a que acabe la batalla.
    game.events.on('levelUp', (ev) => this.pendingLevelUps.push(ev));
    game.events.on('playerDied', () => this.showDeath());
    game.events.on('petTapped', () => {
      if (!this.screen && !this.pauseClose) petOrders(this.ui, game, () => this.showPets());
    });
    game.events.on('petEvent', (ev) => {
      if (ev.kind === 'vinculo') buzz(this.settings.vibration, 40);
    });
    // Entrenamiento del establo mientras no jugabas
    for (const r of game.trainStable()) hud.pushMessage(`🐾 ${r.name} ha subido ${r.levels} nivel${r.levels > 1 ? 'es' : ''} en el establo mientras no estabas.`, 'good');
    game.events.on('sfx', ({ id, delay, rate }) => this.sfx.play(id, delay ?? 0, rate ?? 1));
    game.events.on('victory', () => {
      this.pendingVictory = true;
      void this.autosave('victoria');
    });
    game.events.on('npcTalk', ({ npc }) => this.showNpcDialog(npc));
    game.events.on('restScene', ({ report }) => void this.playRestScene(report));
    game.events.on('zoneChanged', ({ zone, firstVisit }) => {
      this.zoneFade(zone.def.kind === 'interior' ? 'rgba(18,10,4,1)' : 'rgba(6,5,12,1)');
      this.audio.zone(game);
      hud.showBanner(zone.def.name, firstVisit ? zone.def.description : undefined, zoneIcons(zone.def, game.npcs, state));
      buzz(this.settings.vibration, 20);
      void this.autosave('cambio de zona');
    });
    game.events.on('turn', ({ turn }) => {
      if (turn - this.lastSavedTurn >= AUTOSAVE_EVERY_TURNS) void this.autosave('periódico');
    });

    diag.phase('mapa');
    if (diag.notice) {
      hud.pushMessage(diag.notice.text, 'warn');
      diag.notice = null;
    }
    this.audio.zone(game);
    const def = getZoneDef(state.player.pos.zone);
    hud.showBanner(def?.name ?? '', undefined, def ? zoneIcons(def, game.npcs, state) : []);
    this.layout();
    this.loop.start();
    // Sólo en desarrollo (npm run dev): acceso desde la consola del navegador para depurar.
    if (import.meta.env.DEV) Object.assign(window, { __game: game, __app: this });
  }

  /** Aplica aspecto de clase y retrato al mapa y al HUD. */
  private applyLook(): void {
    const p = this.game?.state.player;
    if (!p || !this.hud) return;
    const cls = getClass(p.classId);
    const colors = heroColors(cls.look, p.portrait);
    this.colors = colors;
    if (this.r3d) this.r3d.heroColors = colors;
    this.hud.setPortrait(colors);
    this.hud.setResource(cls.resource.short, cls.resource.color);
  }

  private showLevelUp(ev: LevelUpEvent): void {
    buzz(this.settings.vibration, 60);
    void this.autosave('subida de nivel');
    const body = h('ul', {}, [
      h('li', { text: `+${Math.max(0, ev.hpGain)} PV máximos (vida restaurada)` }),
      ev.mpGain > 0 ? h('li', { text: `+${ev.mpGain} ${this.game?.cls.resource.short ?? 'PM'} máximos` }) : null,
      h('li', { text: `+${ev.points} punto${ev.points > 1 ? 's' : ''} de característica para repartir` }),
      ...ev.skills.map((sk) => h('li', { text: `Nueva habilidad: ${sk.icon} ${sk.name}` })),
    ]);
    if (ev.talentChoices > 0) body.append(h('li', { text: `✦ Elige un talento nuevo (${ev.talentChoices} pendiente${ev.talentChoices > 1 ? 's' : ''})` }));
    const close = showDialog(this.ui, `¡Nivel ${ev.level}!`, body, [
      ...(ev.talentChoices > 0 ? [{ label: '✦ Elegir talento', kind: 'primary' as const, action: () => this.showTalents() }] : []),
      { label: 'Repartir puntos', kind: ev.talentChoices > 0 ? undefined : ('primary' as const), action: () => this.showSheet() },
      { label: 'Seguir', action: () => void 0 },
    ]);
    void close;
    this.ui.querySelector('.modal:last-of-type')?.classList.add('levelup');
  }

  private showDeath(): void {
    buzz(this.settings.vibration, 200);
    window.setTimeout(() => {
      showDialog(this.ui, 'Has caído', 'La oscuridad te envuelve... pero tu historia no termina aquí.', [
        {
          label: 'Despertar en el templo (−10 % de oro)',
          kind: 'primary',
          action: () => {
            this.game?.respawn();
            void this.autosave('reaparición');
          },
        },
        {
          label: 'Cargar la última partida guardada',
          action: () => void this.continueGame(),
        },
      ]);
    }, 700);
  }

  private showInventory(): void {
    const game = this.game;
    if (!game || this.pauseClose || this.screen) return;
    game.heldDir = null;
    this.setScreen(
      inventoryScreen(
        game,
        () => this.setScreen(null),
        () => void this.autosave('mochila'),
        (shopId) => this.setScreen(shopScreen(game, shopId, () => this.showInventory2(), () => void this.autosave('tienda'))),
      ),
    );
  }

  /** Reabre la Mochila al salir de una tienda abierta desde ella. */
  private showInventory2(): void {
    this.setScreen(null);
    this.showInventory();
  }

  private showTalents(): void {
    const game = this.game;
    if (!game) return;
    game.heldDir = null;
    this.setScreen(
      talentPicker(game, () => {
        this.setScreen(null);
        this.applyLook();
        void this.autosave('talento');
      }),
    );
  }

  /** Mapa grande de la zona (al tocar el minimapa). */
  private showZoneMap(): void {
    const game = this.game;
    if (!game || this.pauseClose || this.screen) return;
    game.heldDir = null;
    this.setScreen(
      zoneMapScreen(game, () => this.setScreen(null), (x, y) => {
        this.setScreen(null);
        game.tapTile(x, y);
      }, () => this.showWorldMap()),
    );
  }

  /** Mapa del mundo con ficha de lugar y viaje rápido a zonas visitadas. */
  private showWorldMap(): void {
    const game = this.game;
    if (!game || this.pauseClose) return;
    game.heldDir = null;
    this.setScreen(
      worldMapScreen(game, {
        onClose: () => this.setScreen(null),
        onZone: () => { this.setScreen(null); this.showZoneMap(); },
        onTravel: (id) => {
          this.setScreen(null);
          const res = game.fastTravel(id);
          if (res.ok) { this.zoneFade('rgba(14,10,6,1)'); void this.autosave('viaje'); }
        },
      }),
    );
  }

  private showSheet(): void {
    const game = this.game;
    if (!game || this.pauseClose || this.screen) return;
    game.heldDir = null;
    this.setScreen(
      characterSheet(
        game.state.player,
        () => this.setScreen(null),
        () => void this.autosave('ficha'),
        () => this.showTalents(),
        () => this.showPets(),
      ),
    );
  }

  /** Ficha de la mascota y bestiario. */
  private showPets(tab?: PetTab, uid?: string): void {
    const game = this.game;
    if (!game || this.pauseClose) return;
    this.ui.querySelectorAll('.modal-back').forEach((m) => m.remove());
    this.setScreen(petScreen(game, () => this.setScreen(null), () => void this.autosave('mascota'), (v) => {
      this.settings = { ...this.settings, petsOnMap: v };
      saveSettings(this.settings);
      game.setPetsOnMap(v);
    }, { tab, uid }));
  }

  /** Establo: entrena por el tiempo pasado y muestra el resumen. */
  private showStable(): void {
    const game = this.game;
    if (!game) return;
    const report = game.trainStable();
    this.setScreen(stableScreen(game, report, () => this.setScreen(null), () => void this.autosave('establo')));
  }

  /** Muestra la evolución y la elección de movimientos pendientes de la mascota. */
  private resolvingPet = false;
  private checkPetPending(): void {
    const game = this.game;
    const pi = game?.pendingPet();
    if (!game || !pi || this.resolvingPet || this.screen || this.pauseClose || this.ui.querySelector('.modal-back')) return;
    if (!game.canAct || game.inCombat) return;
    if (!pi.pendingEvolution && !pi.pendingMoves.length) return;
    this.resolvingPet = true;
    const finish = () => {
      this.resolvingPet = false;
      void this.autosave('mascota');
    };
    evolutionScreen(this.ui, game, () => moveChoice(this.ui, game, finish));
  }

  private showRest(): void {
    const game = this.game;
    if (!game || this.pauseClose || this.screen) return;
    game.heldDir = null;
    this.setScreen(restScreen(game, () => this.setScreen(null)));
  }

  /** Escena de campamento tras un descanso; al acabar abre el evento nocturno (si lo hubo) y guarda. */
  private async playRestScene(report: RestReport): Promise<void> {
    const game = this.game;
    if (!game) return;
    this.setScreen(null);
    const p = game.state.player;
    const c = this.colors;
    const hero: HumanLook = { skin: c.skin, hair: c.hair, cloth: c.cloth, clothDark: c.clothDark, pants: c.pants, ...(c.hat ? { hat: c.hat } : {}), ...(c.overlay ? { overlay: c.overlay } : {}) };
    const members: Array<{ rig: Rig; fit: number }> = [];
    const cd = game.companionDef;
    if (cd && !game.state.party.down) members.push({ rig: humanoidRig({ skin: cd.look.skin ?? '#d9a67a', hair: cd.look.hair ?? '#3a2418', cloth: cd.look.cloth, clothDark: cd.look.clothDark, pants: cd.look.pants, ...(cd.look.overlay ? { overlay: cd.look.overlay } : {}) }), fit: 1.02 });
    for (const pet of game.state.pets.team.filter((x) => !Pets.isKO(x)).slice(0, 2)) {
      const sp = Pets.getSpecies(pet.species);
      members.push({ rig: beastRig(sp.look.shape, Pets.lookOf(sp, pet.shiny)), fit: Math.min(1.5, 0.9 / Math.max(0.5, Math.pow(extent(beastRig(sp.look.shape, Pets.lookOf(sp, pet.shiny))), 0.5))) });
    }
    void p;
    const mode = this.eff.quality === 'baja' && this.eff.restAnim === 'completa' ? 'corta' : this.eff.restAnim;
    diag.phase('descanso');
    try {
      await playRest(this.ui, report, { mode, low: this.eff.quality === 'baja', hero, members, sfx: (id) => this.sfx.play(id, 0, 1) });
    } catch (err) {
      console.warn('[descanso] escena no disponible', err);
    }
    this.hud?.pushMessage(`${report.kind === 'long' ? '🌅' : '☕'} ${report.summary}`, 'good');
    void this.autosave(report.kind === 'long' ? 'descanso largo' : 'descanso corto');
    game.finishRest();
  }

  private showJournal(openId: string | null = null): void {
    const game = this.game;
    if (!game || this.pauseClose) return;
    game.heldDir = null;
    this.setScreen(journalScreen(game, () => this.setScreen(null), openId));
  }

  private showNpcDialog(npc: NpcDef): void {
    const game = this.game;
    if (!game) return;
    game.heldDir = null;
    this.ui.querySelector('.dialog-back')?.remove();
    this.ui.append(
      npcDialog(game, npc, {
        openShop: (shopId) => {
          this.setScreen(
            shopScreen(game, shopId, () => this.setScreen(null), () => void this.autosave('tienda')),
          );
        },
        afterService: () => void this.autosave('servicio'),
        openStable: () => this.showStable(),
        close: () => void 0,
      }),
    );
  }

  /** Los márgenes del HUD cambian (barra de habilidades, objetivo): se revisan a menudo. */
  private insetTimer = 0;
  private evoScanT = 0;

  private fpsEl: HTMLElement | null = null;
  private fpsT = 0;
  /** Contador de rendimiento (Ajustes > Contador de fps): fps, llamadas de dibujo, triángulos, resolución y memoria. */
  private showFps(): void {
    if (!this.fpsEl || !this.fpsEl.isConnected) {
      this.fpsEl = document.createElement('div');
      this.fpsEl.className = 'fps-counter';
      this.ui.append(this.fpsEl);
    }
    const now = performance.now();
    if (now - this.fpsT < 500) return;
    this.fpsT = now;
    const s = this.renderer.stats;
    this.fpsEl.textContent = `${s.fps.toFixed(0)} fps · ${s.calls.toFixed(0)} dib · ${(s.tris / 1000).toFixed(0)}k tri · ${s.chunks}/${s.total} ch · ${(s.scale * 100).toFixed(0)}% ${s.quality}${s.shadows ? ' S' : ''}${s.bloom ? ' B' : ''}${s.heapMb ? ` · ${s.heapMb.toFixed(0)}MB` : ''}`;
  }

  private tick(dt: number): void {
    const game = this.game;
    if (!game) return;
    this.checkPetPending();
    this.evoScanT -= dt;
    if (this.evoScanT <= 0 && !game.inCombat) {
      this.evoScanT = 1.5;
      game.scanEvolutions();
    }
    this.insetTimer -= dt;
    if (this.insetTimer <= 0 && this.hud) {
      this.insetTimer = 0.5;
      const ins = this.hud.insets();
      const dpr = this.renderer.pixelRatio;
      this.renderer.setInsets(ins.top * dpr, ins.bottom * dpr);
    }
    const blocked = !!this.ui.querySelector('.modal-back, .dialog-back');
    if (!this.pauseClose && !this.screen && !blocked) game.update(dt);
    this.trackLevelUps(game, blocked);
    if (this.pendingVictory && !this.pauseClose && !this.screen && !blocked) {
      this.pendingVictory = false;
      this.setScreen(victoryScreen(game.state, () => this.setScreen(null), () => void this.quitToMenu()));
    }
    this.audio.update(dt);
    // Con la escena de batalla abierta, el mapa no se dibuja (ahorra batería).
    if (this.scene) return;
    this.renderer.render(game, dt, { grid: this.settings.grid, dayNight: this.settings.dayNight, questGuide: this.settings.questGuide, showVision: this.eff.showVision, showRange: this.settings.showRange, showBindable: this.settings.showBindable });
    if (this.returning > 0 && --this.returning === 0) diag.phase('mapa');
    if (this.settings.showFps) this.showFps();
    this.hud?.setCamYaw(this.r3d?.cameraYaw ?? 0);
    this.hud?.update(game, dt);
    this.hud?.zoom.update(this.renderer.zoomStep, this.renderer.zoomLimits, this.renderer.cameraTouched);
  }

  // ------------------------------------------------------------------- batalla
  private async openBattle(game: Game, battle: Battle): Promise<void> {
    if (this.scene || this.opening || !this.hud) return;
    this.opening = true;
    const T = new StageTimer(() => performance.now());
    game.heldDir = null;
    this.hud.dismissDrawer();
    const eff = this.eff;
    const opener = battle.hasOpener;
    // 1. Guardado previo (punto de recuperación) antes de tocar la memoria gráfica.
    diag.stage('guardado previo');
    await Promise.race([this.autosave('pre-batalla'), new Promise<void>((r) => window.setTimeout(r, 1500))]);
    T.mark('guardado');
    // 2. El mapa libera sombras, bloom, niebla y chunks; se espera para que el sistema recupere la memoria antes de crear la batalla.
    diag.stage('suspender mapa');
    this.r3d?.suspend();
    releaseStudio(diag.safe.safe);
    T.mark('suspender mapa');
    diag.stage('espera de fotogramas');
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    T.mark('espera');
    if (this.scene || !this.game || this.game !== game) { this.opening = false; return; }
    const closeScene = (): void => {
      this.scene?.destroy();
      this.scene = null;
      diag.phase('volviendo-al-mapa');
      this.r3d?.resume();
      this.returning = 24;
    };
    const flat = wantFlat(this.settings.battleMode ?? 'auto', diag.safe.safe, diag.env, opener);
    diag.stage('crear escena de batalla');
    try {
      this.scene = new BattleScene({
        root: this.ui,
        game,
        battle,
        heroColors: this.colors,
        speed: this.settings.battleSpeed,
        fx: eff.combatFx,
        quality: eff.quality,
        captureMode: eff.captureAnim,
        showBindable: this.settings.showBindable,
        preferFlat: flat,
        maxDpr: diag.caps.battleDpr,
        fxScale: diag.caps.fx,
        sfx: (id, rate) => {
          if (id === 'fanfarria') this.audio.endBattle('victoria');
          else if (id === 'derrota') this.audio.endBattle('derrota');
          else this.sfx.play(id, 0, rate ?? 1);
        },
        vibrate: (ms) => buzz(this.settings.vibration, ms),
        onFinish: () => {
          diag.note('batalla', 'Batalla terminada');
          closeScene();
          game.finishBattle();
          this.audio.zone(game);
          diag.guard.stable();
          if (!game.isDead) void this.autosave('batalla');
        },
      });
      T.mark('escena');
      diag.phase('batalla', flat ? 'simple' : '3d');
      diag.note('batalla', `Inicio: ${battle.combatants.length} combatientes${opener ? ' con apertura' : ''}; ${T.summary()}; modo ${flat ? 'simple' : '3D'}; intentos ${this.scene.attempts}`);
    } catch (e) {
      // Último recurso (el modo simple 2D no debería fallar): nunca dejar la batalla bloqueada.
      console.error('[batalla]', e);
      diag.note('error', `No se pudo crear la batalla: ${e instanceof Error ? e.message : String(e)}`, gpuCode('GLE', 9));
      closeScene();
      showDialog(this.ui, 'Gráficos de batalla', 'No se pudo mostrar la batalla. Tu partida se guardó justo antes del combate; pulsa «Continuar» para volver al mapa. (GPU-GLE-9)', [{ label: 'Continuar', kind: 'primary', action: () => { location.reload(); return false; } }]);
    }
    this.opening = false;
    if (this.scene && this.scene.attempts > 1) {
      const code = gpuCode('OOM', this.scene.attempts);
      diag.note('aviso', 'Gráficos de batalla simplificados por falta de memoria', code);
      this.hud.pushMessage(`Gráficos de batalla simplificados por falta de memoria (${code}).`, 'info');
    }
  }

  /** Subidas de nivel: tras la batalla, y sin otro diálogo abierto. */
  private trackLevelUps(game: Game, blocked: boolean): void {
    if (this.pendingLevelUps.length && !blocked && !this.pauseClose && !this.screen && !this.scene && !game.battle) {
      const list = this.pendingLevelUps.splice(0);
      for (const ev of list) this.showLevelUp(ev);
    }
  }

  /** Tirada fuera de batalla (trampas, diálogos, vínculo): dado clásico. */
  private onDice(d: DiceEvent): void {
    this.hud?.dice.show(d);
  }

  private onTap(sx: number, sy: number): void {
    if (!this.game || this.pauseClose || this.screen || this.ui.querySelector('.modal-back, .dialog-back')) return;
    // Un toque en el mapa con el desplegable de habilidades abierto sólo lo cierra.
    if (this.hud?.dismissDrawer()) return;
    if (this.scene || this.game.battle || this.game.pendingBattle) return;
    // Apuntando un hechizo: el toque elige al enemigo a tiro más cercano al dedo (zona de toque generosa).
    const aim = this.game.aim;
    const near = aim ? this.renderer.nearestPick(sx, sy, this.game.actionTargets(aim.act).map((e) => ({ x: e.x, y: e.y }))) : null;
    const t = near ?? this.renderer.screenToTile(sx, sy);
    this.game.tapTile(t.x, t.y);
  }

  private setHeldDir(d: { dx: number; dy: number } | null): void {
    if (!this.game) return;
    if (d) this.game.cancelPath();
    this.game.heldDir = d ? this.r3d!.remap(d) : d;
  }

  /** Guarda en segundo plano; las llamadas se encadenan para no solaparse. */
  private autosave(reason: string): Promise<void> {
    const game = this.game;
    if (!game || game.isDead) return this.saving;
    // Durante la batalla el guardado principal se queda en el punto «pre-batalla» (recuperable si la app se cierra).
    if ((this.scene || game.battle || this.opening) && reason !== 'pre-batalla') return this.saving;
    this.lastSavedTurn = game.state.turn;
    this.saving = this.saving
      .then(() => { game.syncExplored(); return this.saves.save(game.state); })
      .catch((e: unknown) => {
        console.error(`[guardado] falló (${reason})`, e);
        this.hud?.pushMessage('¡No se pudo guardar la partida!', 'warn');
      });
    return this.saving;
  }

  // ----------------------------------------------------------------- Pausa
  private togglePause(): void {
    if (!this.game) return;
    if (this.pauseClose) {
      this.pauseClose();
      this.pauseClose = null;
      return;
    }
    if (this.screen) return;
    this.game.heldDir = null;
    const close = showDialog(this.ui, 'Pausa', null, [
      { label: 'Continuar', kind: 'primary', action: () => void (this.pauseClose = null) },
      {
        label: 'Guardar partida',
        action: () => {
          void this.autosave('manual').then(() => this.hud?.pushMessage('Partida guardada.', 'good'));
          this.pauseClose = null;
        },
      },
      {
        label: '❓ Cómo se juega',
        action: () => {
          this.pauseClose = null;
          this.setScreen(helpScreen(() => this.setScreen(null)));
        },
      },
      {
        label: 'Ajustes',
        action: () => {
          this.pauseClose = null;
          this.showSettings(() => this.setScreen(null));
        },
      },
      {
        label: 'Guardar y salir al menú',
        kind: 'danger',
        action: () => {
          this.pauseClose = null;
          void this.quitToMenu();
        },
      },
    ]);
    this.pauseClose = close;
  }

  private async quitToMenu(): Promise<void> {
    await this.autosave('salir al menú');
    diag.phase('menu');
    diag.cleanExit();
    this.loop.stop();
    this.game = null;
    this.hud?.root.remove();
    this.hud = null;
    await this.showMainMenu();
  }

  // ------------------------------------------------------- Ciclo de vida
  private setupLifecycle(): void {
    // Navegador/PWA: guardar al ocultar o cerrar la pestaña.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') diag.cleanExit();
      else diag.resumed();
      if (document.visibilityState === 'hidden') this.audio.engine.suspend();
      else this.audio.engine.resume();
      if (document.visibilityState === 'hidden') void this.autosave('app oculta');
    });
    window.addEventListener('pagehide', () => { void this.autosave('cierre'); diag.cleanExit(); });
    window.addEventListener('beforeunload', () => diag.cleanExit());

    if (!Capacitor.isNativePlatform()) return;
    void CapApp.addListener('appStateChange', (st) => { if (st.isActive) diag.resumed(); else diag.cleanExit(); });
    void CapApp.addListener('pause', () => {
      diag.cleanExit();
      this.audio.engine.suspend();
      void this.autosave('app en pausa');
    });
    void CapApp.addListener('resume', () => { diag.resumed(); this.audio.engine.resume(); });
    void CapApp.addListener('backButton', () => {
      const modal = this.ui.querySelector('.modal-back, .dialog-back');
      if (this.pauseClose) {
        this.togglePause();
      } else if (modal) {
        modal.remove();
      } else if (this.game && this.screen) {
        this.setScreen(null);
      } else if (this.game) {
        this.togglePause();
      } else if (this.screen && !this.screen.classList.contains('main-menu')) {
        // Ajustes o creación de personaje: Atrás vuelve al menú principal.
        void this.showMainMenu();
      } else {
        void CapApp.exitApp();
      }
    });
  }
}
