/**
 * Festival themes. Colours are in themes.css; this file holds everything else a theme changes.
 * Ids must match backend/src/utils/themeSettings.ts.
 */
export type ParticleKind =
  | 'sparkle' | 'shiuli' | 'embers' | 'marigold' | 'snow' | 'confetti' | 'palash'
  | 'hearts' | 'gulal' | 'leaves' | 'petals' | 'stars';
/** Decorative pattern used in borders and section backgrounds */
export type Motif = 'lalpaar' | 'alpona' | 'plain';

export interface ThemeDef {
  id: ThemeId;
  name: string;
  /** Short festive greeting (used when no hero slide is set) */
  greeting: string;
  particles: ParticleKind;
  motif: Motif;
  /** Usual time of year, to help when scheduling (festival dates move every year) */
  season: string;
}

export const THEME_IDS = [
  'default', 'durga-puja', 'lakshmi-puja', 'diwali', 'bhai-phota', 'christmas', 'new-year',
  'saraswati-puja', 'valentines', 'dol-jatra', 'poila-baisakh', 'rabindra-jayanti', 'jamai-sasthi',
  'rakhi', 'mothers-day', 'fathers-day', 'eid',
] as const;
export type ThemeId = typeof THEME_IDS[number];

export const THEMES: Record<ThemeId, ThemeDef> = {
  'default': {
    id: 'default', name: 'GFTD Classic',
    greeting: 'Personalised gifts, made in Kolkata',
    particles: 'sparkle', motif: 'plain', season: 'All year',
  },
  'durga-puja': {
    id: 'durga-puja', name: 'Durga Puja',
    greeting: 'Shubho Sharodiya',
    particles: 'shiuli', motif: 'lalpaar', season: 'Sep – Oct',
  },
  'lakshmi-puja': {
    id: 'lakshmi-puja', name: 'Kojagori Lakshmi Puja',
    greeting: 'Shubho Kojagori Lakshmi Puja',
    particles: 'sparkle', motif: 'alpona', season: 'Oct',
  },
  'diwali': {
    id: 'diwali', name: 'Kali Puja & Diwali',
    greeting: 'Shubho Deepaboli',
    particles: 'embers', motif: 'alpona', season: 'Oct – Nov',
  },
  'bhai-phota': {
    id: 'bhai-phota', name: 'Bhai Phota',
    greeting: 'Bhai Phonta-r shubhechha',
    particles: 'marigold', motif: 'lalpaar', season: 'Oct – Nov',
  },
  'christmas': {
    id: 'christmas', name: 'Christmas',
    greeting: 'Merry Christmas',
    particles: 'snow', motif: 'plain', season: 'Dec',
  },
  'new-year': {
    id: 'new-year', name: 'New Year',
    greeting: 'Happy New Year',
    particles: 'confetti', motif: 'plain', season: 'Dec – Jan',
  },
  'saraswati-puja': {
    id: 'saraswati-puja', name: 'Saraswati Puja',
    greeting: 'Shubho Saraswati Puja',
    particles: 'palash', motif: 'alpona', season: 'Jan – Feb',
  },
  'valentines': {
    id: 'valentines', name: 'Valentine’s Day',
    greeting: 'Happy Valentine’s Day',
    particles: 'hearts', motif: 'plain', season: 'Feb',
  },
  'dol-jatra': {
    id: 'dol-jatra', name: 'Dol Jatra & Holi',
    greeting: 'Shubho Dol Purnima',
    particles: 'gulal', motif: 'plain', season: 'Mar',
  },
  'poila-baisakh': {
    id: 'poila-baisakh', name: 'Poila Baisakh (Nobo Borsho)',
    greeting: 'Shubho Nobo Borsho',
    particles: 'marigold', motif: 'lalpaar', season: 'Apr',
  },
  'rabindra-jayanti': {
    id: 'rabindra-jayanti', name: 'Rabindra Jayanti',
    greeting: 'Pochishe Boishakh',
    particles: 'leaves', motif: 'alpona', season: 'May',
  },
  'jamai-sasthi': {
    id: 'jamai-sasthi', name: 'Jamai Sasthi',
    greeting: 'Shubho Jamai Sasthi',
    particles: 'leaves', motif: 'lalpaar', season: 'May – Jun',
  },
  'rakhi': {
    id: 'rakhi', name: 'Raksha Bandhan',
    greeting: 'Happy Raksha Bandhan',
    particles: 'marigold', motif: 'alpona', season: 'Aug',
  },
  'mothers-day': {
    id: 'mothers-day', name: 'Mother’s Day',
    greeting: 'Happy Mother’s Day',
    particles: 'petals', motif: 'plain', season: 'May',
  },
  'fathers-day': {
    id: 'fathers-day', name: 'Father’s Day',
    greeting: 'Happy Father’s Day',
    particles: 'stars', motif: 'plain', season: 'Jun',
  },
  'eid': {
    id: 'eid', name: 'Eid',
    greeting: 'Eid Mubarak',
    particles: 'stars', motif: 'plain', season: 'Varies',
  },
};

export const isThemeId = (v: any): v is ThemeId => typeof v === 'string' && (THEME_IDS as readonly string[]).includes(v);

export interface ThemeEffects { particles: boolean; sitewide: boolean; greeting: boolean }
export const DEFAULT_EFFECTS: ThemeEffects = { particles: true, sitewide: true, greeting: true };

/** Colours for canvas drawing (particles), read from the live CSS variables */
export function themeColour(name: string, el: Element = document.documentElement, alpha = 1) {
  const v = getComputedStyle(el).getPropertyValue(`--c-${name}`).trim() || '212 175 55';
  return `rgb(${v} / ${alpha})`;
}
