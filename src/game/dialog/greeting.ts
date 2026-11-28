/**
 * SALUDOS Y PERSONALIDAD (v0.15.1): lógica pura, testeable.
 * El saludo depende de la hora, la reputación (actitud), si ya has hablado antes,
 * la misión activa con ese PNJ y reacciones a tu clase, trasfondo y nivel.
 */
import { Rng, hashString } from '@/engine/rng';
import { BACKGROUND_REACT, BANKS, CLASS_REACT, LEVEL_REACT, PERSONALITY_MOOD, TITLE_PERSONALITY, type Mood, type Personality } from '@/data/worldgen/dialogos';

export type { Mood, Personality };

export interface GreetCtx {
  npcId: string;
  title?: string;
  /** 0 día … 1 noche cerrada. */
  night: number;
  attitude: number;
  /** Veces que ya has hablado con él/ella. */
  talks: number;
  /** Turnos desde la última charla (null si es la primera). */
  since: number | null;
  level: number;
  classId: string;
  background?: string;
  quest: 'lista' | 'activa' | null;
}

const ALL: Personality[] = ['amable', 'seco', 'charlatan', 'desconfiado', 'solemne', 'bromista'];

/** Personalidad estable de un PNJ: por su título y, si no, por su id. */
export function personalityOf(npcId: string, title?: string): Personality {
  if (npcId.endsWith(':alcalde')) return 'solemne';
  const t = title ?? '';
  for (const [re, p] of TITLE_PERSONALITY) if (re.test(t)) return p;
  return ALL[hashString(npcId) % ALL.length]!;
}

export interface Greeting {
  text: string;
  mood: Mood;
  personality: Personality;
}

export function greet(c: GreetCtx, seed = 0): Greeting {
  const personality = personalityOf(c.npcId, c.title);
  const bank = BANKS[personality];
  const rng = new Rng(hashString(`${c.npcId}:${c.talks}:${seed}`));
  const parts: string[] = [];
  let mood: Mood = PERSONALITY_MOOD[personality];
  if (c.quest === 'lista') { parts.push(rng.pick(bank.lista)); mood = 'feliz'; }
  else if (c.quest === 'activa') parts.push(rng.pick(bank.encurso));
  else if (c.attitude <= -2) { parts.push(rng.pick(bank.frio)); mood = 'enfadado'; }
  else if (c.attitude >= 3) { parts.push(rng.pick(bank.calido)); mood = 'feliz'; }
  else if (c.talks > 0 && (c.since ?? 0) > 0) parts.push(rng.pick(bank.vuelve));
  else parts.push(rng.pick(c.night > 0.5 ? bank.noche : bank.dia));
  // Una reacción a quién eres (no siempre, para no cansar).
  if (c.quest === null && rng.chance(0.55)) {
    const pool: string[] = [];
    const cls = CLASS_REACT[c.classId];
    if (cls) pool.push(...cls);
    const bg = c.background ? BACKGROUND_REACT[c.background] : undefined;
    if (bg) pool.push(...bg);
    const lv = LEVEL_REACT.find((l) => c.level >= l.min);
    if (lv) pool.push(...lv.text);
    if (pool.length) parts.push(rng.pick(pool));
  }
  return { text: parts.join(' '), mood, personality };
}

/** Despedida según personalidad (para el botón «Adiós»). */
export function farewell(npcId: string, title: string | undefined, seed = 0): string {
  const b = BANKS[personalityOf(npcId, title)];
  return new Rng(hashString(`${npcId}:bye:${seed}`)).pick(b.despide);
}

/** Estado de misión de un PNJ para el saludo. */
export function questMoodFor(entries: Array<{ status: string; turnIn: string; giver: string }>, npcId: string): 'lista' | 'activa' | null {
  if (entries.some((e) => e.status === 'lista' && e.turnIn === npcId)) return 'lista';
  if (entries.some((e) => e.status === 'activa' && (e.giver === npcId || e.turnIn === npcId))) return 'activa';
  return null;
}
