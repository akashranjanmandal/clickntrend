import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2, X } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { HIGHLIGHT_STYLE_CLASS } from '../../content/catalog';

/** Pick tags, occasions and recipients for one product or combo (opened from the product/combo lists) */
const TagEditor: React.FC<{ kind: 'product' | 'combo'; id: string; name: string; onClose: () => void }> = ({ kind, id, name, onClose }) => {
  const [lists, setLists] = useState<{ highlights: any[]; occasions: any[]; recipients: any[] } | null>(null);
  const [row, setRow] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch('/api/merch/admin/items').then((r: any) => {
      setLists({ highlights: r.highlights, occasions: r.occasions, recipients: r.recipients });
      setRow(r.items.find((i: any) => i.kind === kind && i.id === id) || null);
    }).catch((e: any) => toast.error(e.message));
  }, [kind, id]);

  const flip = (k: 'highlights' | 'occasions' | 'recipients', slug: string) =>
    setRow((r: any) => ({ ...r, [k]: r[k].includes(slug) ? r[k].filter((s: string) => s !== slug) : [...r[k], slug] }));

  const save = async () => {
    setSaving(true);
    try {
      await apiFetch(`/api/merch/admin/${kind}/${id}`, { method: 'PUT', body: JSON.stringify(row) });
      toast.success('Tags saved');
      onClose();
    } catch (e: any) { toast.error(e.message); } finally { setSaving(false); }
  };

  const group = (title: string, k: 'highlights' | 'occasions' | 'recipients', items: any[], hint: string) => (
    <div>
      <p className="text-sm font-medium text-gray-900">{title}</p>
      <p className="mb-2 text-xs text-gray-500">{hint}</p>
      <div className="flex flex-wrap gap-2">
        {items.map(x => {
          const on = row[k].includes(x.slug);
          const style = k === 'highlights' && on ? `border-transparent ${HIGHLIGHT_STYLE_CLASS[x.style] || ''}` : on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-700 hover:bg-gray-50';
          return <button key={x.slug} type="button" onClick={() => flip(k, x.slug)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${style}`}>{x.label || x.name}</button>;
        })}
        {items.length === 0 && <span className="text-xs text-gray-400">None yet — add some in Shop setup.</span>}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-2xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b p-4">
          <div className="min-w-0"><p className="font-semibold text-gray-900">Tags</p><p className="truncate text-xs text-gray-500">{name}</p></div>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        {!row || !lists ? <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-premium-gold" /></div> : (
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            {group('Highlight tags', 'highlights', lists.highlights, 'Ribbon on the card, its own home row and collection page (e.g. Bestseller, Special offer).')}
            {group('Occasions', 'occasions', lists.occasions, 'Shows under these occasions (e.g. Durga Puja, Birthday).')}
            {group('Recipients', 'recipients', lists.recipients, 'Shows under “Who is it for”.')}
            <div className="flex flex-wrap gap-4 text-xs text-gray-600">
              <label className="flex items-center gap-2">Highlight tags end on
                <input type="date" value={row.highlight_until || ''} onChange={e => setRow({ ...row, highlight_until: e.target.value || null })} className="rounded-lg border px-2 py-1" />
              </label>
              <label className="flex items-center gap-2">Position in rows
                <input type="number" min={0} max={1000} value={row.highlight_rank} onChange={e => setRow({ ...row, highlight_rank: Number(e.target.value) })} className="w-20 rounded-lg border px-2 py-1" />
              </label>
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2 border-t p-4">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button disabled={saving || !row} onClick={save} className="inline-flex items-center gap-2 rounded-lg bg-premium-gold px-5 py-2 text-sm font-medium text-white disabled:opacity-60">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default TagEditor;
