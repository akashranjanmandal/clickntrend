import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { publicFetch } from '../utils/api';
import { THEMES, ThemeDef, ThemeEffects, DEFAULT_EFFECTS, isThemeId, ThemeId } from './themes';

interface ThemeState {
  theme: ThemeDef;
  effects: ThemeEffects;
  /** True when shown through ?theme=… (admin preview), not the live setting */
  previewing: boolean;
}

const STORAGE_KEY = 'gftd_theme';
const ThemeContext = createContext<ThemeState>({ theme: THEMES.default, effects: DEFAULT_EFFECTS, previewing: false });

const readCached = (): { id: ThemeId; effects: ThemeEffects } => {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (v && isThemeId(v.id)) return { id: v.id, effects: { ...DEFAULT_EFFECTS, ...v.effects } };
  } catch { /* storage blocked */ }
  return { id: 'default', effects: DEFAULT_EFFECTS };
};

/** ?theme=diwali in the address bar previews a theme for this browser tab (used by the admin "Preview" button) */
const previewFromUrl = (): ThemeId | null => {
  const q = new URLSearchParams(window.location.search).get('theme');
  if (isThemeId(q)) { try { sessionStorage.setItem('gftd_theme_preview', q); } catch { /* ignore */ } return q; }
  try { const s = sessionStorage.getItem('gftd_theme_preview'); return isThemeId(s) ? s : null; } catch { return null; }
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const cached = useMemo(readCached, []);
  const [id, setId] = useState<ThemeId>(() => previewFromUrl() || cached.id);
  const [effects, setEffects] = useState<ThemeEffects>(cached.effects);
  const [previewing] = useState(() => !!previewFromUrl());

  useEffect(() => {
    publicFetch('/api/settings?key=theme')
      .then((r: any) => {
        const v = r?.value;
        if (!v || !isThemeId(v.theme)) return;
        const fx = { ...DEFAULT_EFFECTS, ...v.effects };
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: v.theme, effects: fx })); } catch { /* ignore */ }
        setEffects(fx);
        if (!previewing) setId(v.theme);
      })
      .catch(() => { /* keep the cached theme */ });
  }, [previewing]);

  // The whole site reads its colours from <html data-theme="…"> (themes.css)
  useEffect(() => {
    document.documentElement.dataset.theme = id;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--c-hero-1').trim()})`;
  }, [id]);

  const value = useMemo(() => ({ theme: THEMES[id], effects, previewing }), [id, effects, previewing]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => useContext(ThemeContext);
