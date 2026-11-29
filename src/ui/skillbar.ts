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
  ) {
    this.el = h('div', { class: 'skill-bar' });
  }

  update(game: Game): void {
    const p = game.state.player;
    const skills = unlockedSkills(game.cls, p.level);
    const potions = p.inventory.filter((x) => { const u = itemDef(x).use; return !!u?.heal && !u.outOfCombatOnly; }).reduce((a, x) => a + x.qty, 0);
    const acts = game.mapActions();
    const tg = new Map(acts.map((a) => [`${a.kind}:${a.id}`, game.actionTargets(a).length]));
    const sig = [potions, skills.map((s) => s.id).join(','), p.mp, p.hp, acts.map((a) => `${a.kind}${a.id}${tg.get(`${a.kind}:${a.id}`)}`).join(','), game.aim?.act.id ?? ''].join('|');
    if (sig === this.sig) return;
    this.sig = sig;
    const item = (cls: string, ico: string, name: string, badge: string, onClick: () => void, title: string) =>
      h('button', { class: `dr-item ${cls}`, onClick, attrs: { 'aria-label': name, title } }, [
        h('span', { class: 'ico', text: ico }), h('span', { class: 'nm', text: name }), badge ? h('span', { class: 'bd', text: badge }) : null,
      ]);
    const actItem = (a: MapAction, desc: string) => {
      const n = tg.get(`${a.kind}:${a.id}`) ?? 0;
      const noMp = a.kind === 'skill' && p.mp < a.cost;
      const why = noMp ? `Falta ${game.cls.resource.name.toLowerCase()}.` : n === 0 ? (a.bind ? 'sin criatura vinculable a tiro' : 'sin objetivo a tiro') : '';
      const badge = why && !noMp ? (a.bind ? 'sin criatura' : 'sin objetivo') : a.kind === 'skill' ? `${a.cost}` : a.kind === 'item' ? `×${a.qty ?? 1}` : `${Math.round(a.reach)}`;
      return item(`act el-${a.element}${why ? ' blocked' : ''}`, a.icon, a.name, badge, () => this.onAct(a), why ? `${a.name}: ${why}` : `${desc} · alcance ${Math.round(a.reach)}`);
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
        const blocked = !heal || p.mp < sk.cost;
        return item(blocked ? 'blocked' : '', sk.icon, sk.name, heal ? `${sk.cost}` : 'batalla', () => this.onSkill(sk), sk.description);
      }),
      ...acts.filter((a) => a.kind === 'item').map((a) => actItem(a, a.bind ? 'Vincular a una criatura salvaje con una runa' : 'Arrojar')),
      ...(potions > 0 ? [item('potion', '🧪', 'Poción', `×${potions}`, this.onPotion, 'Beber una poción de curación')] : []),
    );
  }
}
