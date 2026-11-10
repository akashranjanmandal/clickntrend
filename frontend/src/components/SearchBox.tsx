import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, X, Clock, ArrowUpRight, Loader2 } from 'lucide-react';
import { publicFetch } from '../utils/api';
import { formatCurrency } from '../utils/helpers';
import { useShopConfig } from '../context/ShopConfigContext';
import { shopLink } from '../content/catalog';
import { iconFor, categoryIcon } from '../content/icons';

interface Results {
  products: { id: string; name: string; image_url: string | null; price: number | null; original_price: number | null; category: string | null }[];
  combos: { id: string; name: string; image_url: string | null; price: number | null }[];
  categories: { id: string; name: string }[];
  occasions: { id: string; slug: string; name: string; icon: string | null }[];
  recipients: { id: string; slug: string; name: string; icon: string | null }[];
}
const EMPTY: Results = { products: [], combos: [], categories: [], occasions: [], recipients: [] };
const RECENT_KEY = 'gftd_recent_searches';
const readRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').slice(0, 5); } catch { return []; } };

/** Highlight the typed text inside a suggestion */
const Mark: React.FC<{ text: string; q: string }> = ({ text, q }) => {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (!q || i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<strong className="font-semibold text-theme-ink">{text.slice(i, i + q.length)}</strong>{text.slice(i + q.length)}</>;
};

/** Search for the whole shop, with live suggestions. Enter opens the full results page. */
export default function SearchBox({ className = '', autoFocus = false, onDone }: { className?: string; autoFocus?: boolean; onDone?: () => void }) {
  const navigate = useNavigate();
  const { occasions, highlights } = useShopConfig();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<Results>(EMPTY);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>(readRecent);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // Debounced live search
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRes(EMPTY); setLoading(false); return; }
    setLoading(true);
    const id = window.setTimeout(() => {
      publicFetch(`/api/merch/search?q=${encodeURIComponent(term)}`).then(setRes).catch(() => setRes(EMPTY)).finally(() => setLoading(false));
    }, 180);
    return () => window.clearTimeout(id);
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const remember = (term: string) => {
    const list = [term, ...readRecent().filter(t => t.toLowerCase() !== term.toLowerCase())].slice(0, 5);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch { /* ignore */ }
    setRecent(list);
  };
  const go = (to: string, term?: string) => {
    if (term) remember(term);
    setOpen(false); setQ(''); input.current?.blur(); onDone?.();
    navigate(to);
  };

  // Every selectable row, in display order (for arrow keys)
  const term = q.trim();
  const rows = useMemo(() => {
    const r: { to: string; term?: string }[] = [];
    res.categories.forEach(c => r.push({ to: shopLink.category(c.name), term }));
    res.occasions.forEach(o => r.push({ to: shopLink.occasion(o.slug), term }));
    res.recipients.forEach(x => r.push({ to: shopLink.recipient(x.slug), term }));
    res.products.forEach(p => r.push({ to: `/product/${p.id}`, term }));
    res.combos.forEach(c => r.push({ to: `/combo/${c.id}`, term }));
    return r;
  }, [res, term]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (active >= 0 && rows[active]) return go(rows[active].to, rows[active].term);
    if (term) go(`/products?search=${encodeURIComponent(term)}`, term);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => Math.min(a + 1, rows.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, -1)); }
    else if (e.key === 'Escape') { setOpen(false); input.current?.blur(); }
  };
  useEffect(() => setActive(-1), [res]);

  let idx = -1;
  const rowCls = (i: number) => `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${active === i ? 'bg-theme-paper' : 'hover:bg-gray-50'}`;
  const hasResults = rows.length > 0;
  const popular = [...highlights.slice(0, 3).map(h => ({ to: shopLink.highlight(h.slug), label: h.title || h.label })), ...occasions.slice(0, 4).map(o => ({ to: shopLink.occasion(o.slug), label: o.name }))];

  return (
    <div ref={box} className={`relative ${className}`}>
      <form onSubmit={submit} role="search">
        <label className="flex h-11 items-center gap-2.5 rounded-full border border-gray-200 bg-gray-50 px-4 transition-colors focus-within:border-theme-ink focus-within:bg-white">
          <Search className="h-[18px] w-[18px] shrink-0 text-gray-500" />
          <input ref={input} value={q} autoFocus={autoFocus} onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
            type="search" enterKeyHint="search" autoComplete="off" placeholder="Search mugs, cushions, occasions…" aria-label="Search the shop"
            className="min-w-0 flex-1 bg-transparent text-sm text-theme-ink outline-none placeholder:text-gray-500 [&::-webkit-search-cancel-button]:hidden" />
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
            : q && <button type="button" onClick={() => { setQ(''); input.current?.focus(); }} aria-label="Clear search" className="rounded-full p-0.5 text-gray-400 hover:text-gray-700"><X className="h-4 w-4" /></button>}
        </label>
      </form>

      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+8px)] z-[90] max-h-[70vh] overflow-y-auto rounded-2xl bg-white p-2 shadow-2xl ring-1 ring-black/5" data-lenis-prevent>
          {term.length < 2 ? (
            <div className="p-2">
              {recent.length > 0 && (
                <div className="mb-4">
                  <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">Recent searches</p>
                  {recent.map(t => (
                    <button key={t} onClick={() => go(`/products?search=${encodeURIComponent(t)}`, t)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm text-gray-700 hover:bg-gray-50">
                      <Clock className="h-4 w-4 text-gray-400" />{t}
                    </button>
                  ))}
                </div>
              )}
              {popular.length > 0 && (
                <div>
                  <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400">Popular</p>
                  <div className="flex flex-wrap gap-2 px-1 pb-1">
                    {popular.map(p => <button key={p.to} onClick={() => go(p.to)} className="rounded-full border border-gray-200 px-3 py-1.5 text-xs text-gray-700 hover:border-theme-ink">{p.label}</button>)}
                  </div>
                </div>
              )}
            </div>
          ) : !hasResults && !loading ? (
            <p className="p-4 text-sm text-gray-500">No matches for “{term}”. Try “mug”, “cushion” or an occasion.</p>
          ) : (
            <>
              {(res.categories.length + res.occasions.length + res.recipients.length) > 0 && (
                <div className="mb-1 border-b border-gray-100 pb-1">
                  {res.categories.map(c => { idx++; const i = idx; const Icon = categoryIcon(c.name); return (
                    <button key={c.id} onMouseEnter={() => setActive(i)} onClick={() => go(shopLink.category(c.name), term)} className={rowCls(i)}>
                      <Icon className="h-4 w-4 text-theme-accent-dark" strokeWidth={1.5} /><span className="text-gray-700"><Mark text={c.name} q={term} /></span><span className="ml-auto text-xs text-gray-400">Product type</span>
                    </button>); })}
                  {res.occasions.map(o => { idx++; const i = idx; const Icon = iconFor(o.icon); return (
                    <button key={o.id} onMouseEnter={() => setActive(i)} onClick={() => go(shopLink.occasion(o.slug), term)} className={rowCls(i)}>
                      <Icon className="h-4 w-4 text-theme-accent-dark" strokeWidth={1.5} /><span className="text-gray-700"><Mark text={o.name} q={term} /> gifts</span><span className="ml-auto text-xs text-gray-400">Occasion</span>
                    </button>); })}
                  {res.recipients.map(x => { idx++; const i = idx; const Icon = iconFor(x.icon); return (
                    <button key={x.id} onMouseEnter={() => setActive(i)} onClick={() => go(shopLink.recipient(x.slug), term)} className={rowCls(i)}>
                      <Icon className="h-4 w-4 text-theme-accent-dark" strokeWidth={1.5} /><span className="text-gray-700">Gifts <Mark text={x.name.toLowerCase()} q={term} /></span><span className="ml-auto text-xs text-gray-400">Recipient</span>
                    </button>); })}
                </div>
              )}
              {[...res.products.map(p => ({ ...p, kind: 'product' as const, sub: p.category })), ...res.combos.map(c => ({ ...c, kind: 'combo' as const, sub: 'Gift combo', original_price: null }))].map(p => {
                idx++; const i = idx;
                return (
                  <button key={`${p.kind}${p.id}`} onMouseEnter={() => setActive(i)} onClick={() => go(`/${p.kind}/${p.id}`, term)} className={rowCls(i)}>
                    <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100">{p.image_url && <img src={p.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 text-gray-700"><Mark text={p.name} q={term} /></span>
                      {p.sub && <span className="block text-xs text-gray-400">{p.sub}</span>}
                    </span>
                    {p.price != null && <span className="shrink-0 text-right text-sm font-semibold text-theme-ink">{formatCurrency(p.price)}{p.original_price && p.original_price > p.price && <span className="block text-[11px] font-normal text-gray-400 line-through">{formatCurrency(p.original_price)}</span>}</span>}
                  </button>
                );
              })}
              <Link to={`/products?search=${encodeURIComponent(term)}`} onClick={() => { remember(term); setOpen(false); setQ(''); onDone?.(); }}
                className="mt-1 flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-theme-ink hover:bg-gray-50">
                See all results for “{term}”<ArrowUpRight className="h-4 w-4" />
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
