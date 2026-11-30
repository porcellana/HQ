/**
 * DESPLEGABLE DE HABILIDADES DEL MAPA (pegado encima de la barra inferior).
 * Fuera de batalla sólo sirven las curativas y la poción rápida; el resto
 * se usa en la escena de batalla.
 */
import type { SkillDef } from '@/data/schema';
import type { Game } from '@/game/game';
import { unlockedSkills } from '@/game/rules/character';
import { itemDef } from '@/game/items/items';
import { skillOffensive, type MapAction } from '@/game/ranged';
import { fullRes, planPay, tierBadge } from '@/game/rules/slots';
import { h } from './dom';

export class SkillBar {
  readonly el: HTMLDivElement;
  private sig = '';
  /** Si la guía de misión está desactivada no se muestra la línea de objetivo. */
  questGuide = true;

  constructor(
    private readonly onSkill: (s: SkillDef) => void,
    private readonly onPotion: () => void,
    private readonly onAct: (a: MapAction) => void = () => void 0,
    private readonly onRest: () => void = () => void 0,
  ) {
    this.el = h('div', { class: 'skill-bar' });
  }

  update(game: Game): void {
    const p = game.state.player;
    const skills = unlockedSkills(game.cls, p.level);
    const potions = p.inventory.filter((x) => { const u = itemDef(x).use; return !!u?.heal && !u.outOfCombatOnly; }).reduce((a, x) => a + x.qty, 0);
    const acts = game.mapActions();
    const tg = new Map(acts.map((a) => [`${a.kind}:${a.id}`, game.actionWhy(a) ?? '']));
    const sig = [potions, skills.map((s) => s.id).join(','), JSON.stringify(p.res ?? ''), p.hp, acts.map((a) => `${a.kind}${a.id}${tg.get(`${a.kind}:${a.id}`)}`).join(','), game.aim?.act.id ?? ''].join('|');
    if (sig === this.sig) return;
    this.sig = sig;
    const entry = (cls: string, ico: string, name: string, badge: string, why: string, onClick: () => void, title: string) =>
      h('button', { class: `dr-item ${cls}${why ? ' blocked' : ''}`, onClick, attrs: { 'aria-label': name, title: why ? `${name}: ${why}` : title } }, [
        h('span', { class: 'ico', text: ico }), h('span', { class: 'nm', text: name }), !why && badge ? h('span', { class: 'bd', text: badge }) : null,
        why ? h('span', { class: 'why', text: why }) : null,
      ]);
    const actItem = (a: MapAction, desc: string) => {
      const sk = a.kind === 'skill' ? skills.find((x) => x.id === a.id) : undefined;
      const base = sk ? tierBadge(sk, p.res, p.level) : a.kind === 'item' ? `×${a.qty ?? 1}` : `${Math.round(a.reach)}`;
      return entry(`act el-${a.element}`, a.icon, a.name, base, game.actionWhy(a) ?? '', () => this.onAct(a), `${desc} · alcance ${Math.round(a.reach)}`);
    };
    const attack = acts.find((a) => a.kind === 'attack');
    this.el.replaceChildren(
      ...(attack ? [actItem(attack, 'Disparar con tu arma a distancia')] : []),
      ...skills.map((sk) => {
        const heal = sk.effects.some((e) => e.type === 'heal');
        if (skillOffensive(sk)) {
          const a = acts.find((x) => x.kind === 'skill' && x.id === sk.id);
          if (a) return actItem(a, sk.description);
        }
        const why = !heal ? 'Sólo en batalla' : p.hp >= p.maxHp ? 'Ya estás sano' : planPay(p.res ?? fullRes(game.cls, p.level), sk).reason ?? '';
        return entry('', sk.icon, sk.name, heal ? tierBadge(sk, p.res, p.level) : '', why, () => this.onSkill(sk), sk.description);
      }),
      ...acts.filter((a) => a.kind === 'item').map((a) => actItem(a, a.bind ? 'Vincular a una criatura salvaje con una runa' : 'Arrojar')),
      ...(potions > 0 ? [entry('potion', '🧪', 'Poción', `×${potions}`, '', this.onPotion, 'Beber una poción de curación')] : []),
      entry('rest', '⛺', 'Descansar', '', '', this.onRest, 'Descanso corto o largo: recupera ranuras, usos y PV'),
    );
  }
}
