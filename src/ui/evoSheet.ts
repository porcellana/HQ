/**
 * Ficha de EVOLUCIÓN (v0.25): compara las ramas posibles de una mascota (retrato 3D, estadísticas antes → después,
 * movimientos nuevos, requisitos con «Te falta: …», ventajas y desventajas) y deja elegir o decir «Todavía no».
 * Al aceptar lanza la ceremonia 3D (`evoScene.ts`).
 */
import { tapGuard } from './touch';
import type { Game } from '@/game/game';
import * as Pets from '@/game/pets/pets';
import { previewEvolution, STAT_KEYS, STAT_NAME, type EvoPreview } from '@/game/pets/evolution';
import { statArrow, type EvoMode } from '@/gfx/world3d/evo3d';
import { petPortrait } from '@/gfx/world3d/studio';
import { showDialog } from './dialogs';
import { h } from './dom';
import { playEvolution, type EvoOpts } from './evoScene';
import './evo.css';

let provider: (() => EvoOpts) | null = null;
/** La aplicación indica cómo reproducir la ceremonia (ajuste, calidad, sonido, vibración). */
export function configureEvolution(fn: () => EvoOpts): void {
  provider = fn;
}
const opts = (): EvoOpts => provider?.() ?? { mode: 'completa' as EvoMode, low: false, sfx: () => void 0, vibrate: () => void 0 };

function branchCard(pv: EvoPreview, pi: Pets.PetInstance, go: () => void): HTMLElement {
  const to = pv.to;
  const pic = petPortrait(Pets.lookOf(to, pi.shiny), to.stage, '');
  const stats = STAT_KEYS.map((k) => {
    const a = statArrow(pv.before[k], pv.after[k]);
    return h('span', {}, [`${STAT_NAME[k]} ${pv.before[k]}→${pv.after[k]}`, h('i', { class: `evo-delta ${a.cls}`, text: a.text.replace('▲ ', '').replace('▼ ', '') })]);
  });
  const moves = pv.newMoves.map((m) => `${m.icon} ${m.name}`);
  const firstSig = pv.special ? pv.to.learnset.at(-1)?.move : undefined;
  return h('div', { class: `evo-branch${pv.ok ? ' ok' : ' locked'}${pv.special ? ' special' : ''}` }, [
    pic,
    h('div', { class: 'evo-info' }, [
      h('div', { class: 'evo-title' }, [h('b', { text: `${pv.special ? '✦ ' : ''}${to.name}` }), h('small', { class: 'muted', text: `Tipo ${to.type}${pv.typeChange ? ` (antes ${pv.typeChange.from})` : ''}` })]),
      h('div', { class: 'evo-stats' }, stats),
      moves.length || pv.passive?.after ? h('div', { class: 'evo-line', text: `${moves.length ? `🆕 ${moves.join(', ')}` : ''}${moves.length && pv.passive?.after ? ' · ' : ''}${pv.passive?.after ? `Pasiva: ${pv.passive.after.name}` : ''}${firstSig && !moves.length ? ` · Firma: ${Pets.getMove(firstSig)?.name ?? ''}` : ''}` }) : null,
      h('div', { class: 'evo-line pro', text: `＋ ${pv.pros.filter((t) => !t.startsWith('Pasiva')).slice(0, 2).join(' · ')}` }),
      h('div', { class: 'evo-line con', text: `－ ${pv.cons.slice(0, 2).join(' · ')}` }),
      h('div', { class: 'evo-req' }, pv.reqs.map((r) => h('span', { class: r.ok ? 'ok' : 'no', text: `${r.ok ? '✓' : '✗'} ${r.have}` }))),
      pv.ok ? null : h('div', { class: 'evo-line miss', text: `Te falta: ${pv.missing.join(', ')}` }),
      h('button', { class: pv.ok ? 'primary evo-go' : 'evo-go', text: pv.ok ? `Evolucionar en ${to.name}` : 'Aún no', disabled: !pv.ok, onClick: go }),
    ]),
  ]);
}

/** Abre la ficha. `done` se llama al cerrarla (tras evolucionar y ver la ceremonia, o al decir «Todavía no»). */
export function openEvolutionSheet(parent: HTMLElement, game: Game, uid: string, done: () => void): void {
  const root = (parent.closest('#ui') as HTMLElement | null) ?? document.getElementById('ui') ?? parent;
  const pi = Pets.findPet(game.state.pets, uid);
  if (!pi) return done();
  const sp = Pets.getSpecies(pi.species);
  const branches = sp.evolutions ?? [];
  if (!branches.length) return done();
  const ctx = game.evoCtx(pi);
  const previews = branches.map((e) => previewEvolution(pi, e, ctx)).filter((p): p is EvoPreview => !!p);
  const name = Pets.petName(pi);
  const back = h('div', { class: 'evo-sheet-back' });
  const note = h('div', { class: 'evo-line miss' });
  const close = () => back.remove();
  const choose = (pv: EvoPreview) => {
    const run = () => {
      const r = game.requestEvolution(pv.to.id, pi.uid);
      if (typeof r === 'string') { note.textContent = r; return; }
      close();
      void playEvolution(root, r, pi, opts()).then(done);
    };
    if (pv.permanent) {
      showDialog(root, `¿Evolucionar a ${name} en ${pv.to.name}?`, h('div', {}, [
        h('p', { text: 'Es permanente: no se puede deshacer.' }),
        pv.branch.item ? h('p', { class: 'muted', text: 'Se consumirá el objeto.' }) : null,
      ]), [{ label: 'Evolucionar', kind: 'primary', action: run }, { label: 'Cancelar' }]);
    } else run();
  };
  const sheet = h('div', { class: 'evo-sheet' }, [
    h('h3', { text: previews.some((p) => p.ok) ? `¡${name} puede evolucionar!` : `Evolución de ${name}` }),
    h('div', { class: 'evo-warn', text: `Nv ${pi.level} · vínculo ${Math.floor(pi.bond)}. ${previews.length > 1 ? 'Elige su camino: ' : ''}algunas evoluciones son permanentes.` }),
    ...previews.map((pv) => branchCard(pv, pi, () => choose(pv))),
    note,
    h('button', { class: 'evo-later', text: 'Todavía no', onClick: () => { game.declinePetEvolution(pi.uid); close(); done(); } }),
  ]);
  back.append(sheet);
  tapGuard(back, (ev) => { if (ev.target === back) { close(); done(); } });
  root.append(back);
}
