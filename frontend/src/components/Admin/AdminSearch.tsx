import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Package, Search, ShoppingBag, Tag, Ticket, Users, Gift } from 'lucide-react';
import { apiFetch } from '../../utils/api';

export type SearchPick =
  | { kind: 'order'; id: string; label: string }
  | { kind: 'product'; id: string; label: string }
  | { kind: 'combo'; id: string; label: string }
  | { kind: 'customer'; label: string }
  | { kind: 'coupon'; label: string };

interface Results {
  orders: { id: string; custom_order_id: string; customer_name: string; customer_phone: string; total_amount: number; status: string }[];
  products: { id: string; name: string; sku: string | null; price: number; image_url: string | null; is_active: boolean; stock_quantity: number }[];
  combos: { id: string; name: string; image_url: string | null; is_active: boolean }[];
  customers: { id: string; name: string | null; email: string; phone: string | null; is_blocked: boolean }[];
  coupons: { id: string; code: string; is_active: boolean }[];
}
const EMPTY: Results = { orders: [], products: [], combos: [], customers: [], coupons: [] };

/** One search for the whole admin: orders (number, name, phone, email, tracking), products (name, SKU), combos, customers, coupons. Ctrl/⌘ + K opens it. */
const AdminSearch: React.FC<{ onPick: (p: SearchPick) => void }> = ({ onPick }) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Results>(EMPTY);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(o => !o); }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (open) { setQ(''); setRes(EMPTY); setTimeout(() => input.current?.focus(), 30); } }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRes(EMPTY); setLoading(false); return; }
    setLoading(true);
    const id = setTimeout(() => {
      apiFetch(`/api/admin-insights/search?q=${encodeURIComponent(term)}`).then(setRes).catch(() => setRes(EMPTY)).finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(id);
  }, [q]);

  const rows = useMemo(() => [
    ...res.orders.map(o => ({ pick: { kind: 'order', id: o.id, label: o.custom_order_id } as SearchPick, icon: Package, title: `${o.custom_order_id} · ${o.customer_name}`, sub: `₹${Math.round(o.total_amount)} · ${o.status}${o.customer_phone ? ` · ${o.customer_phone}` : ''}`, group: 'Orders' })),
    ...res.products.map(p => ({ pick: { kind: 'product', id: p.id, label: p.name } as SearchPick, icon: ShoppingBag, title: p.name, sub: `₹${p.price}${p.sku ? ` · ${p.sku}` : ''} · ${p.stock_quantity <= 0 ? 'out of stock' : `${p.stock_quantity} in stock`}${p.is_active ? '' : ' · hidden'}`, group: 'Products' })),
    ...res.combos.map(c => ({ pick: { kind: 'combo', id: c.id, label: c.name } as SearchPick, icon: Gift, title: c.name, sub: c.is_active ? 'Combo' : 'Combo · hidden', group: 'Combos' })),
    ...res.customers.map(c => ({ pick: { kind: 'customer', label: c.email } as SearchPick, icon: Users, title: c.name || c.email, sub: `${c.email}${c.phone ? ` · ${c.phone}` : ''}${c.is_blocked ? ' · blocked' : ''}`, group: 'Customers' })),
    ...res.coupons.map(c => ({ pick: { kind: 'coupon', label: c.code } as SearchPick, icon: Ticket, title: c.code, sub: c.is_active ? 'Coupon' : 'Coupon · off', group: 'Coupons' })),
  ], [res]);
  useEffect(() => setActive(0), [rows.length]);

  const choose = (i: number) => { const r = rows[i]; if (!r) return; setOpen(false); onPick(r.pick); };

  return (
    <>
      <button onClick={() => setOpen(true)} className="hidden items-center gap-2 whitespace-nowrap rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-500 hover:bg-white md:flex" aria-label="Search the admin">
        <Search className="h-4 w-4" />Search<kbd className="ml-4 whitespace-nowrap rounded border border-gray-200 bg-white px-1.5 text-[11px] text-gray-500">Ctrl K</kbd>
      </button>
      <button onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-gray-100 md:hidden" aria-label="Search the admin"><Search className="h-5 w-5" /></button>

      {open && (
        <div className="fixed inset-0 z-[120] flex items-start justify-center bg-black/40 p-4 pt-[12vh]" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Search" className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-gray-100 px-4">
              <Search className="h-5 w-5 text-gray-400" />
              <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Order number, customer name or phone, product name or SKU, coupon…"
                onKeyDown={e => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, rows.length - 1)); }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
                  else if (e.key === 'Enter') choose(active);
                }}
                className="h-14 flex-1 bg-transparent text-sm outline-none" aria-label="Search the admin" />
              {loading && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
              <kbd className="rounded border border-gray-200 px-1.5 text-[11px] text-gray-400">Esc</kbd>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-2">
              {q.trim().length < 2 ? (
                <p className="p-6 text-center text-sm text-gray-500">Type at least 2 letters. Search finds orders, products, combos, customers and coupons.</p>
              ) : rows.length === 0 && !loading ? (
                <p className="p-6 text-center text-sm text-gray-500">No results for “{q.trim()}”.</p>
              ) : rows.map((r, i) => {
                const Icon = r.icon;
                const first = i === 0 || rows[i - 1].group !== r.group;
                return (
                  <React.Fragment key={`${r.group}${i}`}>
                    {first && <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400">{r.group}</p>}
                    <button onMouseEnter={() => setActive(i)} onClick={() => choose(i)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ${active === i ? 'bg-gray-100' : ''}`}>
                      <Icon className="h-4 w-4 shrink-0 text-gray-500" />
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm text-gray-900">{r.title}</span><span className="block truncate text-xs text-gray-500">{r.sub}</span></span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AdminSearch;
