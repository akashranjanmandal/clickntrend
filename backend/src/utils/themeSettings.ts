import { pool } from './db';

/**
 * Festival themes. The colours and artwork live in the frontend (themes.css / themes.ts);
 * the backend only stores which theme is on, the date schedule and the effect switches.
 * Keep this list in sync with frontend/src/themes/themes.ts.
 */
export const THEME_IDS = [
  'default', 'durga-puja', 'lakshmi-puja', 'diwali', 'bhai-phota', 'christmas', 'new-year',
  'saraswati-puja', 'valentines', 'dol-jatra', 'poila-baisakh', 'rabindra-jayanti', 'jamai-sasthi',
  'rakhi', 'mothers-day', 'fathers-day', 'eid',
] as const;
export type ThemeId = typeof THEME_IDS[number];

export interface ThemeScheduleEntry { id: string; theme: ThemeId; start: string; end: string; label?: string }
export interface ThemeSettings {
  /** Theme used when no schedule entry covers today */
  active: ThemeId;
  schedule: ThemeScheduleEntry[];
  effects: { particles: boolean; sitewide: boolean; greeting: boolean };
}

const DEFAULTS: ThemeSettings = {
  active: 'default',
  schedule: [],
  effects: { particles: true, sitewide: true, greeting: true },
};

const isThemeId = (v: any): v is ThemeId => THEME_IDS.includes(v);
const isDate = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** Today's date in India (YYYY-MM-DD) — schedules are set in IST */
export const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

export async function getThemeSettings(): Promise<ThemeSettings> {
  const { rows } = await pool.query(`SELECT value FROM site_settings WHERE key = 'theme'`);
  return normaliseThemeSettings(rows[0]?.value || {});
}

/** Cleans admin input (or stored JSON) into a valid settings object */
export function normaliseThemeSettings(v: any): ThemeSettings {
  const effects = v?.effects || {};
  return {
    active: isThemeId(v?.active) ? v.active : DEFAULTS.active,
    schedule: (Array.isArray(v?.schedule) ? v.schedule : [])
      .filter((s: any) => isThemeId(s?.theme) && isDate(s?.start) && isDate(s?.end) && s.start <= s.end)
      .slice(0, 60)
      .map((s: any, i: number) => ({
        id: typeof s.id === 'string' && s.id ? s.id.slice(0, 40) : `s${Date.now()}${i}`,
        theme: s.theme, start: s.start, end: s.end,
        ...(typeof s.label === 'string' && s.label.trim() ? { label: s.label.trim().slice(0, 60) } : {}),
      }))
      .sort((a: ThemeScheduleEntry, b: ThemeScheduleEntry) => a.start.localeCompare(b.start)),
    effects: {
      particles: effects.particles !== false,
      sitewide: effects.sitewide !== false,
      greeting: effects.greeting !== false,
    },
  };
}

/** The theme showing right now: a schedule entry covering today wins (the latest-starting one), else the manual choice */
export function resolveTheme(settings: ThemeSettings, today = todayIST()) {
  const current = settings.schedule.filter(s => s.start <= today && today <= s.end).sort((a, b) => b.start.localeCompare(a.start))[0];
  return { theme: current?.theme || settings.active, scheduled: current || null };
}

export async function getCurrentTheme() {
  const settings = await getThemeSettings();
  return { ...resolveTheme(settings), effects: settings.effects };
}
