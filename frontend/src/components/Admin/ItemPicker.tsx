import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Loader2, Search, X } from 'lucide-react';
import { apiFetch } from '../../utils/api';

export interface PickRef { kind: 'product' | 'combo'; id: string }
interface Item { kind: 'product' | 'combo'; id: string; name: string; image_url: string | null; price: number | null; is_active: boolean; highlights: string[]; highlight_rank: number }

/**
 * Choose which products/combos appear in a home page row, in order.
 * tag = highlight slug (start from the items carrying it); otherwise start from `initial`.
 */
const ItemPicker: React.FC<{ title: string; tag?: string; initial?: PickRef[]; only?: 'product' | 'combo'; onSave: (items: PickRef[]) => Promise<void>; onClose: () => void }> = ({ title, tag, initial = [], only, onSave, onClose }) => {
  const [items, setItems] = useState<Item[] | null>(null);
  const [picked, setPicked] = useState<PickRef[]>([]);
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch('/api/merch/admin/items').then((r: any) => {
      const list: Item[] = r.items;
      setItems(list);
      setPicked(tag
        ? list.filter(i => i.highlights.includes(tag)).sort((a, b) => a.highlight_rank - b.highlight_rank).map(i => ({ kind: i.kind, id: i.id }))
        : initial.filter(p => list.some(i => i.kind === p.kind && i.id === p.id)));
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const key = (r: PickRef) => `${r.kind}:${r.id}`;
  const pickedKeys = new Set(picked.map(key));
  const byKey = useMemo(() => new Map((items || []).map(i => [key(i), i])), [items]);
  const rest = (items || []).filter(i => (!only || i.kind === only) && !pickedKeys.has(key(i)) && (!q || i.name.toLowerCase().includes(q.toLowerCase())));
  const toggle = (r: PickRef) => setPicked(p => (pickedKeys.has(key(r)) ? p.filter(x => key(x) !== key(r)) : [...p, { kind: r.kind, id: r.id }]));
  const move = (i: number, d: number) => setPicked(p => { const a = [...p]; [a[i], a[i + d]] = [a[i + d], a[i]]; return a; });

  const row = (i: Item, on: boolean, extra?: React.ReactNode) => (
    <div key={key(i)} className={`flex items-center gap-3 rounded-lg p-2 ${on ? 'bg-premium-cream/60' : 'hover:bg-gray-50'} ${i.is_active ? '' : 'opacity-50'}`}>
      <button onClick={() => toggle(i)} aria-label={on ? 'Remove' : 'Add'}
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300'}`}>{on && <Check className="h-3.5 w-3.5" />}</button>
      {i.image_url ? <img src={i.image_url} alt="" className="h-10 w-10 rounded-md object-cover" /> : <div className="h-10 w-10 rounded-md bg-gray-100" />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-gray-900">{i.name}</p>
        <p className="text-xs text-gray-500">{i.kind === 'combo' ? 'Combo' : 'Product'}{i.price != null ? ` · ₹${i.price}` : ''}{!i.is_active && ' · hidden'}</p>
      </div>
      {extra}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b p-4">
          <div><p className="font-semibold text-gray-900">{title}</p><p className="text-xs text-gray-500">Tick items to show them; use the arrows to set the order.</p></div>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        {!items ? <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-premium-gold" /></div> : (
          <div className="flex-1 overflow-y-auto p-4">
            {picked.length > 0 && (
              <div className="mb-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Shown, in this order ({picked.length})</p>
                {picked.map((p, i) => { const it = byKey.get(key(p)); return it && row(it, true,
                  <div className="flex">
                    <button disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 text-gray-500 hover:bg-white disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
                    <button disabled={i === picked.length - 1} onClick={() => move(i, 1)} className="rounded p-1 text-gray-500 hover:bg-white disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
                  </div>); })}
              </div>
            )}
            <div className="relative mb-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search to add…" className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm" />
            </div>
            {rest.map(i => row(i, false))}
            {rest.length === 0 && <p className="p-3 text-sm text-gray-500">{only === 'combo' && !items.some(i => i.kind === 'combo') ? 'No combos yet — create one in Products → Combos.' : 'Nothing else to add.'}</p>}
          </div>
        )}
        <div className="flex justify-end gap-2 border-t p-4">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button disabled={saving || !items} onClick={async () => { setSaving(true); try { await onSave(picked); onClose(); } finally { setSaving(false); } }}
            className="inline-flex items-center gap-2 rounded-lg bg-premium-gold px-5 py-2 text-sm font-medium text-white disabled:opacity-60">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default ItemPicker;
