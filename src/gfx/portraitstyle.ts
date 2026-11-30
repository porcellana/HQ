/** Fondo y contraluz de los retratos por clase / oficio / tipo (puro). */
export interface PortraitStyle { bg: [string, string]; rim: string }

const STYLES: Record<string, PortraitStyle> = {
  guerrero: { bg: ['#7a8cb8', '#2a3350'], rim: '#9ac0ff' },
  barbaro: { bg: ['#b8683a', '#3a2216'], rim: '#ffb070' },
  mago: { bg: ['#6a5ad0', '#1e1a46'], rim: '#8ad0ff' },
  picaro: { bg: ['#5a4a78', '#17131f'], rim: '#b090ff' },
  clerigo: { bg: ['#f0e0a0', '#6a5a3a'], rim: '#fff2b0' },
  explorador: { bg: ['#6aa05a', '#1e3320'], rim: '#c0ff98' },
  druida: { bg: ['#7ab050', '#25381c'], rim: '#a8ff80' },
  bardo: { bg: ['#c0608e', '#3a1a30'], rim: '#ffb0d8' },
  herrero: { bg: ['#c07a40', '#3a2216'], rim: '#ffc080' },
  posadera: { bg: ['#d09a58', '#44301a'], rim: '#ffd8a0' },
  guardia: { bg: ['#6a86c0', '#232c48'], rim: '#a8c8ff' },
  mercader: { bg: ['#c0a050', '#3c3018'], rim: '#ffe090' },
  sacerdotisa: { bg: ['#f0e8c8', '#6a5e44'], rim: '#fff4c0' },
  pescador: { bg: ['#5a9ab8', '#1a3040'], rim: '#a8e0ff' },
  anciano: { bg: ['#9a8a70', '#32291c'], rim: '#ffe8c0' },
  nino: { bg: ['#90c070', '#2c4020'], rim: '#d8ffa0' },
};
const DEFAULT: PortraitStyle = { bg: ['#8a7a9a', '#2a2433'], rim: '#a0b8ff' };

/** Colores de fondo (centro, borde) y contraluz para un retrato. */
export function portraitStyle(kind?: string): PortraitStyle {
  return (kind && STYLES[kind]) || DEFAULT;
}

/** Fondo por tipo de criatura (mascotas). */
const TYPE_BG: Record<string, [string, string]> = {
  fuego: ['#e07040', '#3a1a10'], agua: ['#4a9ae0', '#10283c'], planta: ['#6ab050', '#1a3018'], tierra: ['#b09060', '#30261a'],
  aire: ['#a0d0f0', '#28384a'], electrico: ['#f0d850', '#3a3410'], hielo: ['#a0e0f0', '#203a44'], sombra: ['#7a58a8', '#1a1226'],
  luz: ['#f8f0b0', '#4a4430'], normal: ['#a8a0a0', '#2c2a30'],
};
export function typeBackground(type?: string): [string, string] {
  return (type && TYPE_BG[type]) || DEFAULT.bg;
}
