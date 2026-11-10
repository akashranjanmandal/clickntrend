import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2, Save, Search } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { HIGHLIGHT_STYLE_CLASS } from '../../content/catalog';

interface Item {
  kind: 'product' | 'combo'; id: string; name: string; image_url: string | null; price: number | null; is_active: boolean;
  highlights: string[]; highlight_until: string | null; highlight_rank: number; occasions: string[]; recipients: string[]; sold_30d: number;
}

/** Admin: put products and combos into collections, occasions and recipient groups */
const MerchManager: React.FC = () => {
  const [data, setData] = useState<{ items: Item[]; occasions: any[]; recipients: any[]; highlights: any[] } | null>(null);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | 'product' | 'combo'>('all');
  const [dirty, setDirty] = useState<Record<string, Item>>({});
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => { apiFetch('/api/merch/admin/items').then(setData).catch((e: any) => toast.error(e.message)); }, []);

  const rows = useMemo(() => (data?.items || []).filter(i =>
    (kind === 'all' || i.kind === kind) && (!q || i.name.toLowerCase().includes(q.toLowerCase()))), [data, q, kind]);

  if (!data) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-premium-gold" /></div>;

  const key = (i: Item) => `${i.kind}:${i.id}`;
  const current = (i: Item) => dirty[key(i)] || i;
  const edit = (i: Item, patch: Partial<Item>) => setDirty(d => ({ ...d, [key(i)]: { ...current(i), ...patch } }));
  const flip = (list: string[], slug: string) => (list.includes(slug) ? list.filter(s => s !== slug) : [...list, slug]);

  const save = async (i: Item) => {
    const row = current(i);
    setSaving(key(i));
    try {
      await apiFetch(`/api/merch/admin/${i.kind}/${i.id}`, { method: 'PUT', body: JSON.stringify(row) });
      setData(d => d && ({ ...d, items: d.items.map(x => (key(x) === key(i) ? row : x)) }));
      setDirty(d => { const n = { ...d }; delete n[key(i)]; return n; });
      toast.success(`Saved “${i.name}”`);
    } catch (e: any) { toast.error(e.message); } finally { setSaving(null); }
  };

  const chip = (on: boolean, label: string, onClick: () => void, cls = '') => (
    <button key={label} type="button" onClick={onClick}
      className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? cls || 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>{label}</button>
  );

  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-gray-900">Tag products</h2>
      <p className="mt-1 text-sm text-gray-600">Choose which collections, occasions and recipient groups each gift appears in. Manage the lists themselves in Shop setup.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name" className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm" />
        </div>
        <select value={kind} onChange={e => setKind(e.target.value as any)} className="rounded-lg border border-gray-200 px-3 py-2 text-sm">
          <option value="all">Products and combos</option><option value="product">Products</option><option value="combo">Combos</option>
        </select>
      </div>

      <div className="mt-6 space-y-4">
        {rows.map(i => {
          const r = current(i);
          const changed = !!dirty[key(i)];
          return (
            <div key={key(i)} className={`rounded-xl border p-4 ${changed ? 'border-premium-gold' : 'border-gray-200'} ${i.is_active ? '' : 'opacity-60'}`}>
              <div className="flex items-center gap-3">
                {i.image_url ? <img src={i.image_url} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <div className="h-12 w-12 rounded-lg bg-gray-100" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">{i.name} <span className="text-xs font-normal text-gray-400">· {i.kind}{!i.is_active && ' · hidden'}</span></p>
                  <p className="text-xs text-gray-500">{i.price != null ? `₹${i.price}` : ''} · sold {i.sold_30d} in 30 days</p>
                </div>
                <button disabled={!changed || saving === key(i)} onClick={() => save(i)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-premium-gold px-4 py-2 text-xs font-medium text-white disabled:opacity-40">
                  {saving === key(i) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}Save
                </button>
              </div>
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="w-24 text-xs font-medium text-gray-500">Collections</span>
                  {data.highlights.map(h => chip(r.highlights.includes(h.slug), h.label, () => edit(i, { highlights: flip(r.highlights, h.slug) }), `border-transparent ${HIGHLIGHT_STYLE_CLASS[h.style] || ''}`))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="w-24 text-xs font-medium text-gray-500">Occasions</span>
                  {data.occasions.map(o => chip(r.occasions.includes(o.slug), o.name, () => edit(i, { occasions: flip(r.occasions, o.slug) })))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="w-24 text-xs font-medium text-gray-500">Recipients</span>
                  {data.recipients.map(x => chip(r.recipients.includes(x.slug), x.name, () => edit(i, { recipients: flip(r.recipients, x.slug) })))}
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600">
                  <label className="flex items-center gap-2">Tags end on
                    <input type="date" value={r.highlight_until || ''} onChange={e => edit(i, { highlight_until: e.target.value || null })} className="rounded-lg border px-2 py-1" />
                  </label>
                  <label className="flex items-center gap-2">Position in rows (lower first)
                    <input type="number" min={0} max={1000} value={r.highlight_rank} onChange={e => edit(i, { highlight_rank: Number(e.target.value) })} className="w-20 rounded-lg border px-2 py-1" />
                  </label>
                </div>
              </div>
            </div>
          );
        })}
        {rows.length === 0 && <p className="text-sm text-gray-500">No matches.</p>}
      </div>
    </div>
  );
};

export default MerchManager;
