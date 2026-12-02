/**
 * HUD en DOM superpuesto al canvas: vida, maná, XP, nivel, oro, minimapa,
 * registro de mensajes y barra de acciones con botones grandes.
 */
import './v036.css';
import { DAMAGE_LABEL } from '@/game/battle/info';
import { bondBlock } from './bondCard';
import { TONE_COLOR, captureInfo } from '@/game/pets/captureInfo';
import type { Game } from '@/game/game';
import type { Enemy } from '@/game/combat/entities';
import { THREAT_COLOR } from '@/game/stealth';
import { levelProgress } from '@/game/rules/progression';
import type { Settings } from '@/game/settings';
import type { HumanoidColors } from '@/gfx/look';
import { heroPortrait } from '@/gfx/world3d/studio';
import { h } from './dom';
import { getItem } from '@/data/registry';
import { itemIconElement } from '@/gfx/items';
import { iconEl, type IconName } from './icons';
import type { SkillDef } from '@/data/schema';
import type { MapAction } from '@/game/ranged';
import { DiceRoller } from './dice';
import { Joystick } from './joystick';
import { Minimap } from './minimap';
import { SkillBar } from './skillbar';
import './v021.css';
import './v026.css';
import { resBar } from './slotBar';
import { usageOf } from '@/game/items/inventory';
import * as Quests from '@/game/quests/quests';
import { QuestTracker } from './questTracker';
import { ZoomControls } from './zoomControls';
import { PetDock } from './petDock';
import type { PetTab } from './pets';

export interface HudActions {
  onWait(): void;
  onSheet(): void;
  /** Diario de misiones (botón directo en la barra). */
  onJournal(): void;
  /** Ajustes (botón ⚙ directo en la barra). */
  onSettings(): void;
  onInventory(): void;
  onJoystick(dir: { dx: number; dy: number } | null): void;
  /** Gira la cámara un paso (solo en 3D). */
  onRotate(dir: 1 | -1): void;
  /** Toca una casilla (acción contextual). */
  onTapTile(x: number, y: number): void;
  onSkill(skill: SkillDef): void;
  /** Acción ofensiva elegida en el desplegable (entra en modo apuntar). */
  onAct(act: MapAction): void;
  onMinimapTap(x: number, y: number): void;
  onPotion(): void;
  onPetOrders(): void;
  /** Abre la pantalla Mascotas (pestaña/mascota opcionales). */
  onPets(tab?: PetTab, uid?: string): void;
  onPetsOnMap(v: 'ninguna' | 'una' | 'todas'): void;
  onHelp(): void;
  /** Abre la hoja «Descansar». */
  onRest(): void;
  onOpenQuest(id: string | null): void;
  /** Zoom del mapa: +1 acercar, −1 alejar, 0 restablecer. */
  onZoom(dir: -1 | 0 | 1): void;
}

function bar(kind: string, thin = false): { el: HTMLDivElement; fill: HTMLElement; ghost: HTMLElement; label: HTMLElement } {
  const ghost = h('u');
  const fill = h('i');
  const label = h('em');
  const el = h('div', { class: `bar ${kind}${thin ? ' thin' : ''}` }, [ghost, fill, thin ? null : label]);
  return { el, fill, ghost, label };
}

/** Fija el ancho de una barra y anima el cambio (destello al curar, estela al perder). */
function setBar(b: { el: HTMLElement; fill: HTMLElement; ghost: HTMLElement }, pct: number, prev: number): void {
  const w = Math.max(0, Math.min(100, pct));
  b.fill.style.width = `${w}%`;
  b.ghost.style.width = `${Math.max(w, prev)}%`;
  if (prev >= 0 && Math.abs(w - prev) > 0.5) {
    const cls = w > prev ? 'gain' : 'loss';
    b.el.classList.remove('gain', 'loss');
    void b.el.offsetWidth;
    b.el.classList.add(cls);
    window.setTimeout(() => {
      b.ghost.style.width = `${w}%`;
    }, 350);
  } else b.ghost.style.width = `${w}%`;
}

export class Hud {
  readonly root: HTMLDivElement;
  private readonly minimap = new Minimap();
  private readonly joystick: Joystick;
  private readonly portrait: HTMLCanvasElement;
  private readonly nameEl: HTMLElement;
  private readonly goldEl: HTMLElement;
  private readonly hp = bar('hp');
  private readonly xp = bar('xp', true);
  private readonly lvlEl: HTMLElement;
  private pct = { hp: -1, mp: -1, xp: -1 };
  private readonly banner: HTMLDivElement;
  private readonly log: HTMLDivElement;
  private readonly actionBar: HTMLDivElement;
  readonly skillBar: SkillBar;
  /** Barra del modo apuntar (v0.21): objetivo, «Cancelar» y «Lanzar». */
  private readonly aimBar: HTMLDivElement;
  /** Ranuras (◆◇) o usos de la clase, en lugar de la barra de recurso. */
  private readonly resEl: HTMLDivElement = h('div', { class: 'hud-res' });
  private resSig = '';
  private aimSig = '';
  readonly dice = new DiceRoller();
  readonly zoom: ZoomControls;
  /** Botón contextual «Interactuar» (hablar, abrir, minar, recoger). */
  private readonly ctxBtn: HTMLButtonElement;
  private ctxSig = '';
  private ctxAct: { x: number; y: number; ambush: boolean } | null = null;
  private game: Game | null = null;
  private readonly sneakBtn: HTMLButtonElement;
  private readonly sneakExp: HTMLElement;
  private readonly enemyCard: HTMLElement;
  private cardEnemy: Enemy | null = null;
  private cardT = 0;
  private expT = 0;
  private ctxT = 0;
  /** Desplegable de habilidades abierto. */
  skillsOpen = false;
  private bannerTimer = 0;
  /** Última firma de datos mostrada, para no tocar el DOM si no cambia nada. */
  private lastSig = '';
  /** Mini barra del compañero. */
  private readonly allyEl: HTMLDivElement;
  private allySig = '';
  readonly petDock: PetDock;
  private layoutTick = 0;
  readonly tracker: QuestTracker;
  /** Columna izquierda bajo el panel. */
  private readonly leftCol: HTMLDivElement;
  /** Botón ✨ de la barra de exploración (abre el desplegable de habilidades). */
  private readonly drawerBtn: HTMLButtonElement;
  private readonly bagBtn!: HTMLButtonElement;
  /** Botón 📖 de la barra: se marca con ❗ cuando hay una misión lista para entregar. */
  private readonly questsBtn: HTMLButtonElement;

  constructor(actions: HudActions) {
    this.portrait = h('canvas', { class: 'hud-portrait' });
    this.portrait.width = 96;
    this.portrait.height = 96;
    this.portrait.addEventListener('click', () => actions.onSheet());
    this.nameEl = h('b');
    this.lvlEl = h('span', { class: 'hud-lvl' });
    this.goldEl = h('span', { class: 'hud-gold' });
    this.allyEl = h('div', { class: 'hud-ally' });
    this.petDock = new PetDock({ onOpen: actions.onPets, onPetsOnMap: actions.onPetsOnMap, onHelp: actions.onHelp, say: (t, k) => this.pushMessage(t, k) });
    const panel = h('div', { class: 'hud-panel' }, [
      h('div', { class: 'hud-face' }, [this.portrait, this.lvlEl]),
      h('div', { class: 'hud-name' }, [this.nameEl, this.goldEl]),
      this.hp.el,
      this.resEl,
      this.xp.el,
      this.allyEl,
    ]);
    this.banner = h('div', { class: 'zone-banner' });
    this.log = h('div', { class: 'log' });
    this.joystick = new Joystick(actions.onJoystick);

    const btn = (ico: IconName, label: string, fn: () => void) =>
      h('button', { onClick: fn, attrs: { 'aria-label': label } }, [iconEl(ico), h('span', { class: 'lbl', text: label })]);
    // Barra inferior de exploración (una sola línea): accesos directos a todo.
    this.drawerBtn = btn('skills', 'Habilidad', () => {
      this.skillsOpen = !this.skillsOpen;
    });
    this.questsBtn = btn('quests', 'Misiones', actions.onJournal);
    this.actionBar = h('div', { class: 'action-bar' }, [
      btn('wait', 'Esperar', actions.onWait),
      this.drawerBtn,
      (this.bagBtn = btn('bag', 'Mochila', actions.onInventory)),
      btn('sheet', 'Ficha', actions.onSheet),
      this.questsBtn,
      btn('gear', 'Ajustes', actions.onSettings),
    ]);

    // El desplegable de habilidades se cierra al elegir cualquier opción.
    const closing = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A): void => {
      this.skillsOpen = false;
      fn(...a);
    };
    this.skillBar = new SkillBar(closing(actions.onSkill), closing(actions.onPotion), closing(actions.onAct), closing(actions.onRest));
    this.aimBar = h('div', { class: 'aim-bar' });
    this.aimBar.style.display = 'none';
    this.zoom = new ZoomControls(actions.onZoom, actions.onRotate);
    this.sneakExp = h('span', { class: 'sneak-exp' });
    this.sneakBtn = h('button', { class: 'zoom-btn small sneak', attrs: { 'aria-label': 'Sigilo' } }, [h('span', { text: '🥷' }), this.sneakExp]);
    this.sneakBtn.addEventListener('click', () => { if (this.game) this.game.setSneaking(!this.game.sneaking); });
    this.zoom.el.prepend(this.petDock.btn);
    this.zoom.el.append(this.sneakBtn);
    this.enemyCard = h('div', { class: 'enemy-card' });
    this.enemyCard.style.display = 'none';
    this.ctxBtn = h('button', { class: 'ctx-btn', attrs: { 'aria-label': 'Interactuar' } });
    this.ctxBtn.style.display = 'none';
    this.ctxBtn.addEventListener('click', () => {
      const a = this.ctxAct;
      const en = a?.ambush ? this.game?.enemyAt(a.x, a.y) : undefined;
      if (en) this.game?.ambushEnemy(en);
      else if (a) actions.onTapTile(a.x, a.y);
    });
    this.minimap.onTapTile = actions.onMinimapTap;
    this.tracker = new QuestTracker(actions.onOpenQuest, () => void 0);
    this.leftCol = h('div', { class: 'hud-left' }, []);
    this.root = h('div', { class: 'hud passthrough' }, [
      h('div', { class: 'hud-top' }, [panel, h('div', { class: 'mini-frame' }, [this.minimap.el])]),
      this.leftCol,
      this.banner,
      this.log,
      this.dice.el,
      this.zoom.el,
      this.enemyCard,
      this.ctxBtn,
      this.joystick.el,
      this.tracker.el,
      this.skillBar.el,
      this.aimBar,
      this.actionBar,
    ]);
  }

  /** Enlaza la partida. */
  setGame(game: Game): void {
    this.game = game;
    this.petDock.bind(game, this.root);
    game.events.on('enemyInspect', ({ enemy }) => this.showEnemy(enemy));
  }

  /** Ficha rápida de un enemigo tocado: nombre, nivel, tipo, grupo y amenaza. */
  private showEnemy(e: Enemy): void {
    this.cardEnemy = e;
    this.cardT = 5;
    this.renderCard();
  }

  private renderCard(): void {
    const g = this.game, e = this.cardEnemy;
    if (!g || !e || e.hp <= 0) {
      this.cardEnemy = null;
      this.enemyCard.style.display = 'none';
      return;
    }
    const b = g.enemyBrief(e);
    const col = THREAT_COLOR[b.threat];
    const kids: Array<HTMLElement | string> = [
      h('div', { class: 'ec-name', text: `${b.name} · Nv ${b.level}` }),
      h('div', { class: 'ec-sub' }, [`${b.family} · ${b.count > 1 ? `grupo de ${b.count}` : 'solo'} · `, (() => { const bb = h('b', { text: `amenaza ${b.threat}` }); bb.style.color = col; return bb; })(), ` · ${b.state}`]),
    ];
    kids.push(bondBlock(b.bond));
    if (g.ambushTarget() === e) kids.push(h('button', { class: 'ec-go', text: '🗡 Emboscar', onClick: () => g.ambushEnemy(e) }));
    this.enemyCard.replaceChildren(...kids);
    this.enemyCard.style.borderColor = col;
    this.enemyCard.style.display = '';
  }

  /** Barra del modo apuntar: qué lanzas, a quién y los botones. */
  private updateAim(game: Game): void {
    const aim = game.aim;
    if (!aim) {
      if (this.aimSig) { this.aimSig = ''; this.aimBar.style.display = 'none'; }
      return;
    }
    const rep = game.actionReport(aim.act);
    const ok = rep.filter((r) => r.ok);
    const n = ok.length;
    const bad = rep.filter((r) => !r.ok && r.dist <= aim.act.reach + 2.5).slice(0, 3);
    const pv = aim.act.bind ? null : game.aimPreview();
    const sig = `${aim.act.id}|${aim.target?.uid ?? ''}|${n}|${pv ? `${pv.index}|${pv.target.hp}|${pv.area.length}|${aim.picked ? 1 : 0}` : ''}|${bad.map((b) => b.e.uid + (b.reason ?? '')).join(',')}|${aim.act.bind ? `${aim.target?.hp ?? ''}|${aim.target?.statuses.length ?? 0}|${aim.runeUid ?? ''}|${aim.auto !== undefined}` : ''}`;
    if (sig === this.aimSig) return;
    this.aimSig = sig;
    const t = aim.target;
    const info = t ? `${t.def.name} · Nv ${t.def.level}${n > 1 ? ` · +${n - 1} a tiro` : ''}` : n > 1 ? 'Toca un enemigo o lanza al más cercano' : (rep[0]?.reason ?? 'Nadie a tiro');
    const verb = aim.act.bind ? 'Lanzar runa' : 'Lanzar';
    // v0.36: ficha del objetivo marcado (selector ◀ ▶, vida, debilidades, daño estimado y área).
    const sel = pv ? this.aimSelector(game, pv, n) : null;
    const go = h('button', { class: 'aim-go big', text: aim.auto !== undefined ? '🐾 Lanzando…' : `${aim.act.icon} ${verb}`, onClick: () => { const err = game.castFromMap(); if (err) this.pushMessage(err, 'warn'); } });
    if (!n) go.disabled = true;
    const whyList = bad.length ? [h('div', { class: 'aim-why' }, bad.map((b) => h('span', { text: `${b.e.def.name} Nv ${b.e.def.level}: ${b.reason ?? ''}` })))] : [];
    let picker: HTMLElement | null = null;
    let bond: HTMLElement | null = null;
    if (aim.act.bind && t) {
      const choices = game.bindChoices(t);
      const cur = choices.find((c) => c.uid === aim.runeUid);
      if (choices.length > 1 || (choices[0] && aim.auto === undefined)) {
        picker = h('div', { class: 'rune-pick' }, choices.map((c) => {
          const def = getItem(c.spec.id);
          const b = h('button', { class: `rune-opt${c.uid === aim.runeUid ? ' sel' : ''}`, attrs: { style: `--rc:${c.spec.color}`, 'aria-label': c.spec.name } }, [
            def ? itemIconElement(def.icon, 'item-icon') : null,
            h('span', {}, [h('b', { text: `${Math.round(c.odds.chance * 100)}%` }), h('small', { text: `${c.spec.name.replace(/^Runa (de |del )?/, '')} ×${c.qty}` })]),
            c.recommended ? h('span', { class: 'star', text: '⭐' }) : null,
          ]);
          b.addEventListener('click', () => game.setAimRune(c.uid));
          return b;
        }));
      }
      const ci = captureInfo(t, game.state, undefined, cur?.spec ?? null);
      const pct = Math.round(ci.chance * 100);
      bond = h('div', { class: 'aim-odds' }, [
        h('div', { class: 'aim-odds-bar' }, [h('i', { attrs: { style: `width:${pct}%;background:${TONE_COLOR[ci.tone]}` } })]),
        h('b', { text: `${pct}%` }),
        h('span', { class: 'aim-odds-tip', text: `${ci.speciesName} · ${ci.tip}` }),
        h('div', { class: 'aim-odds-parts' }, ci.parts.slice(0, 4).map((x) => h('span', { class: x.delta >= 0 ? 'pos' : 'neg', text: `${x.label} ${x.delta >= 0 ? '+' : '−'}${Math.round(Math.abs(x.delta) * 100)}%` }))),
      ]);
    }
    this.aimBar.replaceChildren(
      h('div', { class: 'aim-info' }, [h('b', { text: `${aim.act.icon} ${aim.act.bind ? (game.aim?.runeUid ? game.runeAt(game.aim.runeUid)?.name ?? aim.act.name : aim.act.name) : aim.act.name}` }), h('span', { text: `alcance ${Math.round(aim.act.bind && aim.runeUid ? game.runeAt(aim.runeUid)?.reach ?? aim.act.reach : aim.act.reach)} · ${info}` })]),
      h('button', { class: 'aim-cancel', text: 'Cancelar', onClick: () => game.cancelAim() }),
      go,
      ...(sel ? [sel] : []),
      ...(picker ? [picker] : []),
      ...(bond ? [bond] : []),
      ...whyList,
    );
    this.aimBar.dataset.el = aim.act.element;
    this.aimBar.style.display = '';
    const selEl = this.aimBar.querySelector<HTMLElement>('.rune-opt.sel');
    if (selEl && selEl.parentElement) selEl.parentElement.scrollLeft = Math.max(0, selEl.offsetLeft - 40);
  }

  /** Selector de objetivo de la barra de apuntar (v0.36). */
  private aimSelector(game: Game, pv: NonNullable<ReturnType<Game['aimPreview']>>, n: number): HTMLElement {
    const t = pv.target, est = pv.est;
    const ratio = Math.max(0, Math.min(1, t.hp / Math.max(1, t.maxHp)));
    const typ = (x: string): string => DAMAGE_LABEL[x as keyof typeof DAMAGE_LABEL] ?? x;
    const chips: HTMLElement[] = [];
    if (est.type && est.vulnerable.includes(est.type)) chips.push(h('span', { class: 'weak', text: `¡Débil a ${typ(est.type).toLowerCase()}!` }));
    else if (est.type && est.resist.includes(est.type)) chips.push(h('span', { class: 'res', text: `Resiste ${typ(est.type).toLowerCase()}` }));
    else {
      if (est.vulnerable.length) chips.push(h('span', { class: 'weak', text: `Débil: ${est.vulnerable.map((x) => typ(x).toLowerCase()).join(', ')}` }));
      if (est.resist.length) chips.push(h('span', { class: 'res', text: `Resiste: ${est.resist.map((x) => typ(x).toLowerCase()).join(', ')}` }));
    }
    if (est.save) chips.push(h('span', { text: `Salvación ${est.save}` }));
    if (pv.radius > 0) chips.push(h('span', { class: 'area', text: `Área: alcanza a ${pv.area.length}` }));
    const dmg = est.range ? `${est.range.min === est.range.max ? est.range.min : `${est.range.min}–${est.range.max}`} daño` : '';
    const nav = (d: 1 | -1): HTMLElement => { const b = h('button', { class: 'aim-nav', text: d < 0 ? '◀' : '▶', attrs: { 'aria-label': d < 0 ? 'Objetivo anterior' : 'Objetivo siguiente' }, onClick: () => game.cycleAim(d) }); b.disabled = n < 2; return b; };
    return h('div', { class: 'aim-sel' }, [
      nav(-1),
      h('div', { class: 'aim-sel-body' }, [
        h('div', { class: 'aim-sel-name' }, [h('b', { text: `${t.def.name} · Nv ${t.def.level}` }), h('span', { text: n > 1 ? ` ${pv.index + 1}/${n}` : '' }), h('em', { text: dmg })]),
        h('div', { class: 'aim-sel-hp' }, [h('i', { attrs: { style: `width:${Math.round(ratio * 100)}%;background:${ratio > 0.5 ? '#d8b040' : '#e05040'}` } }), h('small', { text: `${t.hp}/${t.maxHp}` })]),
        ...(chips.length ? [h('div', { class: 'aim-sel-chips' }, chips)] : []),
        ...(n > 1 ? [h('div', { class: 'aim-sel-hint', text: 'Toca otro enemigo para cambiar' })] : []),
      ]),
      nav(1),
    ]);
  }

  /** Giro de la cámara para orientar el minimapa. */
  setCamYaw(y: number): void {
    this.minimap.yaw = y;
  }

  applySettings(s: Settings): void {
    this.minimap.rotate = s.minimapRot;
    this.joystick.el.style.display = s.joystick ? '' : 'none';
    this.joystick.setSide(s.hand);
    this.actionBar.classList.toggle('izquierda', s.hand === 'izquierda');
    this.skillBar.el.classList.toggle('izquierda', s.hand === 'izquierda');
    this.skillBar.questGuide = s.questGuide;
    this.tracker.enabled = s.questGuide;
    this.petDock.setVisible(s.petDock !== false);
  }

  /** Altura en px CSS tapada por el panel superior y la barra de acciones. */
  insets(): { top: number; bottom: number } {
    const top = this.root.querySelector('.hud-top')?.getBoundingClientRect().bottom ?? 0;
    const barTop = this.actionBar.style.display !== 'none' ? this.actionBar.getBoundingClientRect().top : 0;
    const bar = barTop > 0 ? barTop : window.innerHeight;
    return { top: top + 4, bottom: Math.max(0, window.innerHeight - bar) + 4 };
  }

  /** Cierra el desplegable de habilidades si estaba abierto. Devuelve true si lo cerró. */
  dismissDrawer(): boolean {
    if (this.game?.aim) {
      this.game.cancelAim();
      return true;
    }
    if (!this.skillsOpen) return false;
    this.skillsOpen = false;
    return true;
  }

  setPortrait(colors: HumanoidColors): void {
    const c = this.portrait.getContext('2d')!;
    c.imageSmoothingEnabled = true;
    c.clearRect(0, 0, this.portrait.width, this.portrait.height);
    c.drawImage(heroPortrait(colors, '', true), 0, 0, this.portrait.width, this.portrait.height);
  }

  showBanner(title: string, subtitle?: string, icons: ReadonlyArray<{ icon: string; label: string }> = []): void {
    const row = icons.length
      ? [h('span', { class: 'zb-icons' }, icons.map((i) => h('span', { text: i.icon, attrs: { title: i.label, 'aria-label': i.label } })))]
      : [];
    this.banner.replaceChildren(h('b', { text: title }), ...row, ...(subtitle ? [h('small', { text: subtitle })] : []));
    this.banner.classList.add('show');
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('show'), 2400);
  }

  pushMessage(text: string, kind: 'info' | 'warn' | 'good' | 'combat' = 'info'): void {
    const el = h('div', { class: kind, text });
    this.log.append(el);
    while (this.log.childElementCount > 3) this.log.firstElementChild?.remove();
    window.setTimeout(() => el.remove(), 4200);
  }

  /** Nombre corto y color del recurso de la clase (PM, VIG, ENE, FE). */
  setResource(short: string, color: string): void {
    void short; void color; // el recurso ahora son ranuras y usos (ver slotBar)
    this.resSig = '';
    this.lastSig = '';
  }

  update(game: Game, dt: number): void {
    const p = game.state.player;
    const prog = levelProgress(p.xp);
    const hpNow = p.hp;
    const rsig = `${p.level}|${JSON.stringify(p.res ?? '')}`;
    if (rsig !== this.resSig) {
      this.resSig = rsig;
      const bar = resBar(p.res, game.cls, p.level, { compact: true });
      this.resEl.replaceChildren(...(bar ? [bar] : []));
    }
    const sig = `${p.name}|${p.level}|${p.gold}|${hpNow}/${p.maxHp}|${p.xp}|${p.attributePoints}`;
    if (sig !== this.lastSig) {
      this.lastSig = sig;
      this.nameEl.replaceChildren(
        p.name,
        ...(p.attributePoints > 0 ? [h('span', { class: 'hud-points', text: ' ✚' })] : []),
      );
      this.lvlEl.textContent = String(p.level);
      this.lvlEl.title = `Nivel ${p.level}`;
      this.goldEl.textContent = `● ${p.gold} oro`;
      const hpP = (100 * hpNow) / Math.max(1, p.maxHp);
      setBar(this.hp, hpP, this.pct.hp);
      this.pct.hp = hpP;
      this.hp.el.classList.toggle('low', hpP <= 30 && hpNow > 0);
      this.hp.label.textContent = `PV ${hpNow}/${p.maxHp}`;
      setBar(this.xp, prog.ratio * 100, this.pct.xp);
      this.pct.xp = prog.ratio * 100;
      this.xp.el.title = prog.needed ? `XP ${prog.current}/${prog.needed}` : 'Nivel máximo';
    }
    this.ctxT -= dt;
    if (this.ctxT <= 0) {
      this.ctxT = 0.2;
      const a = game.contextAction();
      this.ctxAct = a ? { x: a.x, y: a.y, ambush: a.kind === 'emboscar' } : null;
      const sig = a ? `${a.kind}|${a.label}` : '';
      if (sig !== this.ctxSig) {
        this.ctxSig = sig;
        this.ctxBtn.style.display = a ? '' : 'none';
        if (a) this.ctxBtn.replaceChildren(h('span', { class: 'ico', text: a.icon }), h('span', { text: a.label }));
      }
    }
    if (this.cardEnemy) {
      this.cardT -= dt;
      if (this.cardT <= 0 || game.battle || game.pendingBattle) { this.cardEnemy = null; this.enemyCard.style.display = 'none'; game.inspected = null; }
      else if (this.expT <= 0) this.renderCard();
    }
    this.expT -= dt;
    if (this.expT <= 0) {
      this.expT = 0.25;
      const ex = game.exposure();
      const lab = ex < 0.3 ? 'Oculto' : ex < 0.6 ? 'Discreto' : 'Visible';
      this.sneakBtn.classList.toggle('active', game.sneaking);
      if (this.sneakExp.textContent !== lab) this.sneakExp.textContent = lab;
      this.sneakExp.dataset.lv = lab;
    }
    this.minimap.draw(game, dt);
    this.skillBar.update(game);
    {
      const pl = game.state.player;
      const u = usageOf(pl, pl.inventory);
      const st = u.total >= u.capacity ? 'full' : u.total >= u.capacity * 0.85 ? 'near' : '';
      if (this.bagBtn.dataset.fill !== st) { if (st) this.bagBtn.dataset.fill = st; else delete this.bagBtn.dataset.fill; }
    }
    game.setPreview(this.skillsOpen && !game.battle);
    this.updateAim(game);
    this.tracker.update(game);
    this.actionBar.style.display = game.battle || game.pendingBattle ? 'none' : '';
    this.skillBar.el.style.display = this.skillsOpen && !game.battle ? '' : 'none';
    this.drawerBtn.classList.toggle('active', this.skillsOpen);
    this.questsBtn.classList.toggle('alert', Quests.activeQuests(game.state).some((q) => Quests.isReady(game.state, q)));
    // Compañero: nombre y vida
    const cd = game.companionDef;
    const party = game.state.party;
    const max = cd ? game.allyStats().maxHp : 0;
    const asig = cd ? `${cd.id}|${party.hp}|${max}|${party.down}|${party.approval[cd.id] ?? 0}` : '';
    // Los avisos de estado van justo debajo del panel (que crece con compañero y mascota).
    if (++this.layoutTick % 30 === 0) {
      const bottom = this.portrait.closest('.hud-panel')?.getBoundingClientRect().bottom ?? 0;
      if (bottom > 0) this.leftCol.style.top = `${Math.round(bottom + 4)}px`;
    }
    this.petDock.update(game);
    if (asig !== this.allySig) {
      this.allySig = asig;
      this.allyEl.style.display = cd ? '' : 'none';
      // Los avisos de estado van justo debajo del panel (que crece con el compañero).
      requestAnimationFrame(() => {
        const bottom = this.portrait.closest('.hud-panel')?.getBoundingClientRect().bottom ?? 0;
        if (bottom > 0) this.leftCol.style.top = `${Math.round(bottom + 4)}px`;
      });
      if (cd) {
        const ap = party.approval[cd.id] ?? 0;
        const mood = ap >= 4 ? '😊' : ap <= -4 ? '😠' : '😐';
        this.allyEl.replaceChildren(
          h('span', { class: 'ally-name', text: `${cd.name} ${party.down ? '💀' : mood}` }),
          h('div', { class: 'bar hp thin ally' }, [h('i', { attrs: { style: `width:${party.down ? 0 : (100 * party.hp) / Math.max(1, max)}%` } })]),
        );
      }
    }
  }
}
