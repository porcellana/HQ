/** Vista pura de las tarjetas de mascota (equipo y granja): estado, barras y acciones legales. Sin DOM. */
import type { PetType } from '@/data/schema';
import * as Pets from './pets';

export interface PetCardView {
  uid: string;
  name: string;
  /** Nombre de la especie si tiene mote (si no, vacío). */
  species: string;
  level: number;
  ko: boolean;
  hp: number;
  hpMax: number;
  hpPct: number;
  /** 0..100 (100 en nivel máximo). */
  xpPct: number;
  maxed: boolean;
  bondTier: number;
  bondName: string;
  bondPct: number;
  /** Corazones llenos de 3 (según tramo de vínculo). */
  hearts: number;
  rarity: 'comun' | 'raro' | 'epico';
  shiny: boolean;
  type: PetType;
  /** Estados a mostrar como chips. */
  tags: Array<'herida' | 'evoluciona' | 'shiny' | 'mapa'>;
}

export function petCardView(p: Pets.PetInstance, o: { onMap?: boolean; canEvolve?: boolean } = {}): PetCardView {
  const sp = Pets.getSpecies(p.species);
  const st = Pets.petStats(p);
  const ko = Pets.isKO(p);
  const maxed = p.level >= Pets.PET_MAX_LEVEL;
  const need = Math.max(1, Pets.petXpToNext(p.level));
  const tier = Pets.bondTier(p.bond);
  const tags: PetCardView['tags'] = [];
  if (ko) tags.push('herida');
  if (o.canEvolve) tags.push('evoluciona');
  if (p.shiny) tags.push('shiny');
  if (o.onMap) tags.push('mapa');
  return {
    uid: p.uid, name: Pets.petName(p), species: p.nickname ? sp.name : '', level: p.level, ko,
    hp: ko ? 0 : Math.max(0, Math.min(st.hp, p.hp)), hpMax: st.hp,
    hpPct: ko ? 0 : Math.max(0, Math.min(100, (100 * p.hp) / Math.max(1, st.hp))),
    xpPct: maxed ? 100 : Math.max(0, Math.min(100, (100 * p.xp) / need)), maxed,
    bondTier: tier, bondName: Pets.BOND_TIERS[tier]!.name, bondPct: Math.max(0, Math.min(100, p.bond)), hearts: tier,
    rarity: sp.rarity, shiny: !!p.shiny, type: sp.type, tags,
  };
}

export interface SlotView {
  index: number;
  kind: 'pet' | 'empty';
  uid?: string;
  canUp: boolean;
  canDown: boolean;
  canDeposit: boolean;
  /** Va en el mapa según el ajuste. */
  onMap: boolean;
  /** Acción principal: curar/revivir si está herida o con PV bajos; si no, ninguna. */
  primary: 'revivir' | 'curar' | null;
}

/** Los huecos del equipo (siempre `max`), con lo que se puede hacer en cada uno. */
export function slotViews(team: Pets.PetInstance[], max: number, stableCount: number, stableMax: number, onMap: 'ninguna' | 'una' | 'todas'): SlotView[] {
  const shown = onMap === 'ninguna' ? 0 : onMap === 'una' ? 1 : max;
  return Array.from({ length: max }, (_, i) => {
    const p = team[i];
    if (!p) return { index: i, kind: 'empty', canUp: false, canDown: false, canDeposit: false, onMap: false, primary: null };
    const full = p.hp >= Pets.petStats(p).hp;
    return {
      index: i, kind: 'pet', uid: p.uid, canUp: i > 0, canDown: i < team.length - 1, canDeposit: stableCount < stableMax, onMap: i < shown,
      primary: Pets.isKO(p) ? 'revivir' : full ? null : 'curar',
    };
  });
}

/** Texto del cuidador según el estado de la granja. */
export function farmMessage(teamCount: number, max: number, stable: number, anyKo: boolean): string {
  if (!stable) return 'Tobías: «Aquí no hay nadie todavía. Las que dejes conmigo entrenarán y descansarán.»';
  if (anyKo) return 'Tobías: «Alguna de tu equipo está herida. Déjamela y la cuido con hierbas.»';
  if (teamCount < max) return `Tobías: «Te falta${max - teamCount > 1 ? 'n' : ''} ${max - teamCount} compañera${max - teamCount > 1 ? 's' : ''}. Elige a quien quieras llevar.»`;
  return 'Tobías: «Tu equipo está completo. Cambia cuando quieras: aquí entrenan solas.»';
}
