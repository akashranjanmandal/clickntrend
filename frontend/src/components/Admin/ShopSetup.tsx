import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Loader2, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { apiFetch, uploadFetch } from '../../utils/api';
import { ICONS, iconFor } from '../../content/icons';
import { HIGHLIGHT_STYLE_CLASS, PriceBand, HomeSection } from '../../content/catalog';
import { THEMES, ThemeId } from '../../themes/themes';
import ItemPicker, { PickRef } from './ItemPicker';

type ListKey = 'occasions' | 'recipients' | 'highlights';
type Tab = ListKey | 'prices' | 'home' | 'announcement';

const TABS: { id: Tab; label: string; help: string }[] = [
  { id: 'occasions', label: 'Occasions', help: 'Shown in the Occasions menu, the home page tiles and the shop filter. Link a festival theme so its gifts get a banner while that theme is on.' },
  { id: 'recipients', label: 'Recipients', help: '“Who is it for” — shown in the menu, the home page and the shop filter.' },
  { id: 'highlights', label: 'Highlight tags', help: 'Ribbons on product cards (Bestseller, New…). Each tag also gets its own home page row and collection page.' },
  { id: 'prices', label: 'Price ranges', help: 'Price options in the shop filter.' },
  { id: 'home', label: 'Home page', help: 'Order, show/hide and wording of every home page section. The hero is edited in the Hero tab.' },
  { id: 'announcement', label: 'Top bar & notices', help: 'One line at the very top of every page (leave empty to hide it), and the small recent-purchase notices.' },
];

const SECTION_NAMES: Record<string, string> = {
  bestseller: 'Bestsellers row', occasions: 'Shop by occasion', spotlight: 'Festival banner (active theme’s occasion)', new: 'New arrivals row',
  categories: 'Shop by product type', trending: 'Trending row', featured: 'Editor’s picks row', recipients: 'Shop by recipient',
  combos: 'Gift combos', limited: 'Limited edition row', reviews: 'Customer reviews',
};

const field = 'w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-premium-gold';

/** Admin: every list, filter and home section of the shop */
const ShopSetup: React.FC = () => {
  const [tab, setTab] = useState<Tab>('occasions');
  const [lists, setLists] = useState<Record<ListKey, any[]> & { highlight_styles: string[] } | null>(null);
  const [settings, setSettings] = useState<{ announcement: string; purchase_toasts: boolean; price_bands: PriceBand[]; home_sections: HomeSection[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState<HomeSection | null>(null);

  const loadLists = () => apiFetch('/api/merch/admin/lists').then(setLists).catch((e: any) => toast.error(e.message));
  useEffect(() => {
    loadLists();
    apiFetch('/api/merch/admin/settings').then(setSettings).catch((e: any) => toast.error(e.message));
  }, []);

  const saveSettings = async (next = settings) => {
    if (!next) return;
    setSaving(true);
    try {
      setSettings(await apiFetch('/api/merch/admin/settings', { method: 'PUT', body: JSON.stringify(next) }));
      toast.success('Saved — the shop shows it on the next page load');
    } catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };

  const info = TABS.find(t => t.id === tab)!;
  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-gray-900">Shop setup</h2>
      <div className="mt-4 flex flex-wrap gap-2 border-b border-gray-100 pb-4">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`rounded-full px-4 py-2 text-sm font-medium ${tab === t.id ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>{t.label}</button>
        ))}
      </div>
      <p className="mt-4 text-sm text-gray-600">{info.help}</p>

      <div className="mt-6">
        {(tab === 'occasions' || tab === 'recipients' || tab === 'highlights') && (
          lists ? <ListEditor kind={tab} rows={lists[tab]} styles={lists.highlight_styles} onChange={loadLists} />
            : <Loader2 className="h-6 w-6 animate-spin text-premium-gold" />
        )}

        {tab === 'prices' && settings && (
          <div className="space-y-3">
            {settings.price_bands.map((b, i) => (
              <div key={i} className="grid items-center gap-3 sm:grid-cols-[1.5fr_1fr_1fr_auto]">
                <input className={field} value={b.label} placeholder="Label, e.g. Under ₹299"
                  onChange={e => setSettings({ ...settings, price_bands: settings.price_bands.map((x, j) => j === i ? { ...x, label: e.target.value } : x) })} />
                <input className={field} type="number" min={0} value={b.min ?? ''} placeholder="From ₹ (empty = any)"
                  onChange={e => setSettings({ ...settings, price_bands: settings.price_bands.map((x, j) => j === i ? { ...x, min: e.target.value === '' ? null : Number(e.target.value) } : x) })} />
                <input className={field} type="number" min={0} value={b.max ?? ''} placeholder="To ₹ (empty = any)"
                  onChange={e => setSettings({ ...settings, price_bands: settings.price_bands.map((x, j) => j === i ? { ...x, max: e.target.value === '' ? null : Number(e.target.value) } : x) })} />
                <button onClick={() => setSettings({ ...settings, price_bands: settings.price_bands.filter((_, j) => j !== i) })} className="rounded-lg p-2 text-red-600 hover:bg-red-50" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <div className="flex gap-3 pt-2">
              <button onClick={() => setSettings({ ...settings, price_bands: [...settings.price_bands, { label: '', min: null, max: null }] })} className="inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-sm"><Plus className="h-4 w-4" />Add range</button>
              <SaveButton saving={saving} onClick={() => saveSettings()} />
            </div>
          </div>
        )}

        {tab === 'home' && settings && (
          <div className="space-y-3">
            {lists && lists.highlights.some((h: any) => !settings.home_sections.some(x => x.id === h.slug)) && (
              <button onClick={() => setSettings({ ...settings, home_sections: [...settings.home_sections, ...lists.highlights
                .filter((h: any) => !settings.home_sections.some(x => x.id === h.slug))
                .map((h: any) => ({ id: h.slug, visible: true, eyebrow: h.label, title: h.title || h.label, link_label: 'See all' }))] })}
                className="w-full rounded-lg border border-dashed border-gray-300 p-3 text-left text-sm text-gray-600 hover:bg-gray-50">
                + Add rows for your new highlight tags
              </button>
            )}
            {settings.home_sections.map((s, i) => (
              <HomeSectionRow key={s.id} section={s} name={SECTION_NAMES[s.id] || lists?.highlights.find((h: any) => h.slug === s.id)?.title || s.id}
                pickable={s.id === 'combos' || !!lists?.highlights.some((h: any) => h.slug === s.id)} onPick={() => setPicking(s)}
                first={i === 0} last={i === settings.home_sections.length - 1}
                onChange={patch => setSettings({ ...settings, home_sections: settings.home_sections.map((x, j) => j === i ? { ...x, ...patch } : x) })}
                onMove={d => {
                  const arr = [...settings.home_sections];
                  [arr[i], arr[i + d]] = [arr[i + d], arr[i]];
                  setSettings({ ...settings, home_sections: arr });
                }} />
            ))}
            <SaveButton saving={saving} onClick={() => saveSettings()} />
            {picking && (
              <ItemPicker
                title={`Choose items — ${SECTION_NAMES[picking.id] || picking.id}`}
                tag={picking.id === 'combos' ? undefined : picking.id}
                initial={picking.items as PickRef[] | undefined}
                onClose={() => setPicking(null)}
                onSave={async items => {
                  if (picking.id === 'combos') {
                    const next = { ...settings, home_sections: settings.home_sections.map(x => x.id === 'combos' ? { ...x, items } : x) };
                    await saveSettings(next);
                  } else {
                    await apiFetch(`/api/merch/admin/highlights/${picking.id}/items`, { method: 'PUT', body: JSON.stringify({ items }) })
                      .then(() => toast.success('Row updated — these items now carry the tag'))
                      .catch((e: any) => toast.error(e.message));
                  }
                }}
              />
            )}
          </div>
        )}

        {tab === 'announcement' && settings && (
          <div className="max-w-xl space-y-3">
            <input className={field} maxLength={140} value={settings.announcement} placeholder="e.g. Free shipping on orders above ₹{free_above}"
              onChange={e => setSettings({ ...settings, announcement: e.target.value })} />
            <p className="text-xs text-gray-500">Tip: write <code>{'{free_above}'}</code> and <code>{'{charge}'}</code> to follow the numbers set in Payments &amp; COD → Shipping.</p>
            <label className="flex items-start gap-2 pt-2 text-sm text-gray-700">
              <input type="checkbox" className="mt-1" checked={settings.purchase_toasts} onChange={e => setSettings({ ...settings, purchase_toasts: e.target.checked })} />
              <span>Show recent-purchase notices<br /><span className="text-xs text-gray-500">e.g. “S. from Behala bought Photo Mug · 2 hours ago”. Only real orders from the last 14 days; first-name initial and city only.</span></span>
            </label>
            <SaveButton saving={saving} onClick={() => saveSettings()} />
          </div>
        )}
      </div>
    </div>
  );
};

const SaveButton: React.FC<{ saving: boolean; onClick: () => void; label?: string }> = ({ saving, onClick, label = 'Save' }) => (
  <button disabled={saving} onClick={onClick} className="inline-flex items-center gap-2 rounded-lg bg-premium-gold px-5 py-2 text-sm font-medium text-white disabled:opacity-60">
    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{label}
  </button>
);

/* ───────────── Home section row ───────────── */
const HomeSectionRow: React.FC<{ section: HomeSection; name: string; first: boolean; last: boolean; pickable?: boolean; onPick?: () => void; onChange: (p: Partial<HomeSection>) => void; onMove: (d: 1 | -1) => void }> = ({ section: s, name, first, last, pickable, onPick, onChange, onMove }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className={`rounded-xl border ${s.visible ? 'border-gray-200' : 'border-dashed border-gray-200 bg-gray-50'}`}>
      <div className="flex items-center gap-2 p-3">
        <div className="flex flex-col">
          <button disabled={first} onClick={() => onMove(-1)} className="rounded p-0.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
          <button disabled={last} onClick={() => onMove(1)} className="rounded p-0.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
        </div>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium ${s.visible ? 'text-gray-900' : 'text-gray-400'}`}>{name}</p>
          <p className="truncate text-xs text-gray-500">{s.title}</p>
        </div>
        <button onClick={() => onChange({ visible: !s.visible })} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100">
          {s.visible ? <><Eye className="h-4 w-4" />Shown</> : <><EyeOff className="h-4 w-4" />Hidden</>}
        </button>
        {pickable && <button onClick={onPick} className="inline-flex items-center gap-1 rounded-lg bg-gray-900 px-3 py-1.5 text-xs text-white hover:bg-gray-700"><Plus className="h-4 w-4" />Choose products</button>}
        <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100"><Pencil className="h-4 w-4" />Wording</button>
      </div>
      {open && (
        <div className="grid gap-3 border-t border-gray-100 p-3 sm:grid-cols-2">
          <label className="text-xs text-gray-500">Small heading<input className={field} value={s.eyebrow || ''} onChange={e => onChange({ eyebrow: e.target.value })} /></label>
          <label className="text-xs text-gray-500">Title{s.id === 'spotlight' && ' ({occasion} = festival name)'}<input className={field} value={s.title || ''} onChange={e => onChange({ title: e.target.value })} /></label>
          <label className="text-xs text-gray-500 sm:col-span-2">Text (optional)<textarea className={field} rows={2} value={s.text || ''} onChange={e => onChange({ text: e.target.value })} /></label>
          <label className="text-xs text-gray-500">Link text (empty = no link)<input className={field} value={s.link_label || ''} onChange={e => onChange({ link_label: e.target.value })} /></label>
        </div>
      )}
    </div>
  );
};

/* ───────────── Occasions / recipients / highlight tags ───────────── */
const ListEditor: React.FC<{ kind: ListKey; rows: any[]; styles: string[]; onChange: () => void }> = ({ kind, rows, styles, onChange }) => {
  const [editing, setEditing] = useState<any | null>(null);
  const isTag = kind === 'highlights';
  const nameKey = isTag ? 'label' : 'name';

  const blank = isTag ? { label: '', title: '', style: 'accent', display_order: (rows.length + 1) * 10, is_active: true }
    : { name: '', description: '', icon: kind === 'occasions' ? 'gift' : 'user', image_url: '', theme_id: '', display_order: (rows.length + 1) * 10, is_active: true };

  const save = async (row: any) => {
    try {
      if (row.id) await apiFetch(`/api/merch/admin/${kind}/${row.id}`, { method: 'PUT', body: JSON.stringify(row) });
      else await apiFetch(`/api/merch/admin/${kind}`, { method: 'POST', body: JSON.stringify(row) });
      toast.success('Saved');
      setEditing(null);
      onChange();
    } catch (e: any) { toast.error(e.message); }
  };
  const remove = async (row: any) => {
    if (!window.confirm(`Delete “${row[nameKey]}”? Products tagged with it will be untagged.`)) return;
    try { await apiFetch(`/api/merch/admin/${kind}/${row.id}`, { method: 'DELETE' }); toast.success('Deleted'); onChange(); }
    catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="space-y-3">
      {editing ? (
        <RowForm kind={kind} row={editing} styles={styles} onSave={save} onCancel={() => setEditing(null)} />
      ) : (
        <button onClick={() => setEditing(blank)} className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white"><Plus className="h-4 w-4" />Add</button>
      )}
      <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
        {rows.map(r => {
          const Icon = iconFor(r.icon);
          return (
            <div key={r.id} className={`flex items-center gap-3 p-3 ${r.is_active ? '' : 'opacity-50'}`}>
              {isTag
                ? <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${HIGHLIGHT_STYLE_CLASS[r.style] || ''}`}>{r.label}</span>
                : r.image_url ? <img src={r.image_url} alt="" className="h-10 w-10 rounded-lg object-cover" />
                : <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 text-gray-700"><Icon className="h-5 w-5" strokeWidth={1.5} /></span>}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-900">{isTag ? r.title || r.label : r.name}{!r.is_active && ' (hidden)'}</p>
                <p className="truncate text-xs text-gray-500">
                  /{r.slug}{r.theme_id && ` · festival: ${THEMES[r.theme_id as ThemeId]?.name || r.theme_id}`} · order {r.display_order}
                </p>
              </div>
              <button onClick={() => setEditing({ ...r, theme_id: r.theme_id || '', image_url: r.image_url || '', description: r.description || '', title: r.title || '' })} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" aria-label="Edit"><Pencil className="h-4 w-4" /></button>
              <button onClick={() => remove(r)} className="rounded-lg p-2 text-red-600 hover:bg-red-50" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
            </div>
          );
        })}
        {rows.length === 0 && <p className="p-4 text-sm text-gray-500">Nothing here yet.</p>}
      </div>
    </div>
  );
};

const RowForm: React.FC<{ kind: ListKey; row: any; styles: string[]; onSave: (r: any) => Promise<void>; onCancel: () => void }> = ({ kind, row, styles, onSave, onCancel }) => {
  const [r, setR] = useState(row);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const isTag = kind === 'highlights';
  const set = (k: string, v: any) => setR({ ...r, [k]: v });

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData(); fd.append('image', file);
      const res: any = await uploadFetch('/api/upload/upload-image', fd);
      set('image_url', res.image_url);
    } catch (e: any) { toast.error(e.message); } finally { setUploading(false); }
  };

  return (
    <form onSubmit={async e => { e.preventDefault(); setBusy(true); await onSave(r); setBusy(false); }} className="space-y-4 rounded-xl border border-premium-gold/40 bg-premium-cream/40 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {isTag ? (
          <>
            <label className="text-xs text-gray-600">Ribbon text<input className={field} required maxLength={30} value={r.label} onChange={e => set('label', e.target.value)} placeholder="Bestseller" /></label>
            <label className="text-xs text-gray-600">Collection name<input className={field} maxLength={60} value={r.title} onChange={e => set('title', e.target.value)} placeholder="Bestsellers" /></label>
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-xs text-gray-600">Ribbon colour</p>
              <div className="flex flex-wrap gap-2">
                {styles.map(s => (
                  <button type="button" key={s} onClick={() => set('style', s)}
                    className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${HIGHLIGHT_STYLE_CLASS[s]} ${r.style === s ? 'ring-2 ring-offset-2 ring-gray-900' : ''}`}>{r.label || 'Sample'}</button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <label className="text-xs text-gray-600">Name<input className={field} required maxLength={60} value={r.name} onChange={e => set('name', e.target.value)} /></label>
            {kind === 'occasions' && (
              <label className="text-xs text-gray-600">Festival theme (optional)
                <select className={field} value={r.theme_id} onChange={e => set('theme_id', e.target.value)}>
                  <option value="">None</option>
                  {Object.values(THEMES).filter(t => t.id !== 'default').map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
            )}
            {kind === 'occasions' && (
              <label className="text-xs text-gray-600 sm:col-span-2">Short description (shop page and festival banner)
                <textarea className={field} rows={2} maxLength={300} value={r.description} onChange={e => set('description', e.target.value)} />
              </label>
            )}
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-xs text-gray-600">Icon</p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(ICONS).map(([name, Icon]) => (
                  <button type="button" key={name} title={name} onClick={() => set('icon', name)}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${r.icon === name ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}>
                    <Icon className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-xs text-gray-600">Photo (optional — replaces the icon on the home page)</p>
              <div className="flex items-center gap-3">
                {r.image_url && <img src={r.image_url} alt="" className="h-14 w-14 rounded-lg object-cover" />}
                <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-2 text-sm">
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{r.image_url ? 'Change' : 'Upload'}
                </button>
                {r.image_url && <button type="button" onClick={() => set('image_url', '')} className="text-sm text-red-600">Remove</button>}
                {r.image_url && (
                  <div className="ml-2 flex overflow-hidden rounded-lg border bg-white text-xs">
                    {([['cover', 'Photo — fill'], ['contain', 'Icon / logo — fit']] as const).map(([v, l]) => (
                      <button type="button" key={v} onClick={() => set('image_fit', v)}
                        className={`px-3 py-2 ${(r.image_fit || 'cover') === v ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-50'}`}>{l}</button>
                    ))}
                  </div>
                )}
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => e.target.files?.[0] && upload(e.target.files[0])} />
              </div>
            </div>
          </>
        )}
        <label className="text-xs text-gray-600">Order (lower shows first)<input className={field} type="number" value={r.display_order} onChange={e => set('display_order', Number(e.target.value))} /></label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-gray-700"><input type="checkbox" checked={r.is_active} onChange={e => set('is_active', e.target.checked)} />Show on the shop</label>
      </div>
      <div className="flex gap-2">
        <button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-premium-gold px-5 py-2 text-sm font-medium text-white disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save</button>
        <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100"><X className="h-4 w-4" />Cancel</button>
      </div>
    </form>
  );
};

export default ShopSetup;
