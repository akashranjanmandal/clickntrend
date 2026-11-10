import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays, Check, ExternalLink, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { THEMES, THEME_IDS, ThemeId } from '../../themes/themes';

interface ScheduleEntry { id: string; theme: ThemeId; start: string; end: string; label?: string }
interface Settings { active: ThemeId; schedule: ScheduleEntry[]; effects: { particles: boolean; sitewide: boolean; greeting: boolean } }

const SWATCHES = ['hero-1', 'hero-3', 'accent', 'festive', 'paper'];

/** Admin: pick the festival theme now, or schedule themes by date */
const ThemeManager: React.FC = () => {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [current, setCurrent] = useState<{ theme: ThemeId; scheduled: ScheduleEntry | null } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch('/api/settings/admin/theme')
      .then((r: any) => { setSettings(r.value); setCurrent(r.current); })
      .catch((e: any) => toast.error(e.message));
  }, []);

  const save = async (next: Settings, message = 'Theme settings saved') => {
    setSaving(true);
    try {
      const r: any = await apiFetch('/api/settings/admin/theme', { method: 'PUT', body: JSON.stringify(next) });
      setSettings(r.value); setCurrent(r.current);
      toast.success(message);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-premium-gold" /></div>;

  const today = new Date().toISOString().slice(0, 10);
  const updateEntry = (i: number, patch: Partial<ScheduleEntry>) =>
    setSettings({ ...settings, schedule: settings.schedule.map((s, j) => (j === i ? { ...s, ...patch } : s)) });

  return (
    <div className="space-y-8">
      <div className="rounded-2xl bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Festival theme</h2>
            <p className="mt-1 text-sm text-gray-600">
              Showing now: <strong>{current ? THEMES[current.theme].name : '…'}</strong>
              {current?.scheduled ? ` (scheduled ${current.scheduled.start} → ${current.scheduled.end})` : ' (manual choice)'}
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={settings.effects.particles}
              onChange={e => save({ ...settings, effects: { ...settings.effects, particles: e.target.checked } }, e.target.checked ? 'Festive particles on' : 'Festive particles off')} />
            Festive particles in the hero and festival banner
          </label>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {THEME_IDS.map(id => {
            const t = THEMES[id];
            const isManual = settings.active === id;
            const isLive = current?.theme === id;
            return (
              <div key={id} data-theme={id} className={`overflow-hidden rounded-xl border-2 ${isLive ? 'border-emerald-500' : 'border-gray-100'}`}>
                <div className="flex h-20 items-end bg-gradient-to-br from-theme-hero-1 via-theme-hero-2 to-theme-hero-3 p-3">
                  <span className="text-lg font-light text-white" style={{ fontFamily: 'Fraunces, serif' }}>{t.name}</span>
                </div>
                <div className="flex gap-1 px-3 pt-3">
                  {SWATCHES.map(s => <span key={s} className="h-5 flex-1 rounded" style={{ background: `rgb(var(--c-${s}))` }} />)}
                </div>
                <div className="p-3">
                  <p className="text-xs text-gray-500">Usually: {t.season}</p>
                  <div className="mt-3 flex gap-2">
                    <button disabled={saving || isManual} onClick={() => save({ ...settings, active: id }, `${t.name} theme is now on`)}
                      className={`flex-1 rounded-lg px-3 py-2 text-xs font-medium ${isManual ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-900 text-white hover:bg-gray-700'}`}>
                      {isManual ? <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" />In use</span> : 'Use now'}
                    </button>
                    <a href={`/?theme=${id}`} target="_blank" rel="noopener noreferrer" title="Preview on the site (only for you)"
                      className="flex items-center justify-center rounded-lg border border-gray-200 px-3 text-gray-600 hover:bg-gray-50">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-gray-500">“Preview” opens the shop in that theme in a new tab, only in your browser. Close the tab to stop previewing.</p>
      </div>

      <div className="rounded-2xl bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-semibold text-gray-900"><CalendarDays className="h-5 w-5" />Schedule</h2>
            <p className="mt-1 text-sm text-gray-600">During these dates the theme switches automatically (India time). Outside them, the manual choice above is used.</p>
          </div>
          <button onClick={() => setSettings({ ...settings, schedule: [...settings.schedule, { id: `n${Date.now()}`, theme: 'durga-puja', start: today, end: today }] })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white"><Plus className="h-4 w-4" />Add dates</button>
        </div>

        <div className="mt-5 space-y-3">
          {settings.schedule.length === 0 && <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">No scheduled themes yet.</p>}
          {settings.schedule.map((s, i) => (
            <div key={s.id} className="grid items-center gap-3 rounded-lg border border-gray-100 p-3 md:grid-cols-[1.4fr_1fr_1fr_1.2fr_auto]">
              <select value={s.theme} onChange={e => updateEntry(i, { theme: e.target.value as ThemeId })} className="rounded-lg border px-3 py-2 text-sm">
                {THEME_IDS.map(id => <option key={id} value={id}>{THEMES[id].name}</option>)}
              </select>
              <input type="date" value={s.start} onChange={e => updateEntry(i, { start: e.target.value })} className="rounded-lg border px-3 py-2 text-sm" aria-label="Start date" />
              <input type="date" value={s.end} min={s.start} onChange={e => updateEntry(i, { end: e.target.value })} className="rounded-lg border px-3 py-2 text-sm" aria-label="End date" />
              <input value={s.label || ''} placeholder="Note (optional)" onChange={e => updateEntry(i, { label: e.target.value })} className="rounded-lg border px-3 py-2 text-sm" />
              <button onClick={() => setSettings({ ...settings, schedule: settings.schedule.filter((_, j) => j !== i) })} aria-label="Remove"
                className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <button disabled={saving} onClick={() => save(settings, 'Schedule saved')}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-premium-gold px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save schedule
        </button>
      </div>
    </div>
  );
};

export default ThemeManager;
