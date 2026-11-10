import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { SlidersHorizontal, X, Search, Check, ChevronDown } from 'lucide-react';
import { Product, Category, Gender, Combo } from '../types';
import ProductCard from '../components/ProductCard';
import ComboCard from '../components/ComboCard';
import { publicFetch } from '../utils/api';
import { matchesGender } from '../utils/helpers';
import { setSeo } from '../utils/seo';
import { useShopConfig } from '../context/ShopConfigContext';
import { iconFor } from '../content/icons';

type Sort = 'popular' | 'newest' | 'price-low' | 'price-high';
type Kind = 'all' | 'products' | 'combos';

/** Every filter lives in the address bar, so menu links and shared links open pre-filtered */
const PARAMS = ['occasion', 'for', 'category', 'tag', 'price', 'gender', 'type', 'sort', 'search'] as const;

const comboPrice = (c: Combo) =>
  c.discount_price != null ? Number(c.discount_price)
    : (c.combo_products || []).reduce((s: number, cp: any) => s + (Number(cp.product?.price) || 0) * (cp.quantity || 1), 0);

const Products: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { occasions, recipients, highlights, price_bands } = useShopConfig();
  const [products, setProducts] = useState<Product[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [genders, setGenders] = useState<Gender[]>([]);
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);

  const f = {
    occasion: params.get('occasion') || '',
    for: params.get('for') || '',
    category: params.get('category') || '',
    tag: params.get('tag') || '',
    price: params.get('price') || '',
    gender: params.get('gender') || '',
    type: (params.get('type') || 'all') as Kind,
    sort: (params.get('sort') || 'popular') as Sort,
    search: params.get('search') || '',
  };
  const set = (key: typeof PARAMS[number], value: string) => {
    const next = new URLSearchParams(params);
    if (!value || (key === 'type' && value === 'all') || (key === 'sort' && value === 'popular')) next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  };
  const toggle = (key: typeof PARAMS[number], value: string) => set(key, f[key as keyof typeof f] === value ? '' : value);
  const clearAll = () => setParams(new URLSearchParams(), { replace: true });

  // Old links: /products?id=… → the product page
  useEffect(() => {
    const id = params.get('id');
    if (id) navigate(`/product/${id}`, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    Promise.all([
      publicFetch('/api/products').catch(() => []),
      publicFetch('/api/combos').catch(() => []),
      publicFetch('/api/categories').catch(() => []),
      publicFetch('/api/genders').catch(() => []),
    ]).then(([p, c, cat, g]: any[]) => {
      setProducts(Array.isArray(p) ? p : []);
      setCombos(Array.isArray(c) ? c : c?.data || []);
      setCategories(Array.isArray(cat) ? cat : []);
      setGenders(Array.isArray(g) ? g.filter((x: any) => x.is_active !== false) : []);
    }).finally(() => setLoading(false));
  }, []);

  const band = f.price !== '' && Number.isInteger(Number(f.price)) ? price_bands[Number(f.price)] || null : null;
  const occasion = occasions.find(o => o.slug === f.occasion);
  const recipient = recipients.find(r => r.slug === f.for);
  const tag = highlights.find(h => h.slug === f.tag);

  // Page title follows the main filter
  const heading = occasion ? `${occasion.name} gifts` : recipient ? `Gifts ${recipient.name.toLowerCase()}` : tag ? (tag.title || tag.label)
    : f.category ? f.category : f.search ? `Results for “${f.search}”` : 'All gifts';
  useEffect(() => {
    setSeo({
      title: heading,
      description: occasion?.description || `Shop ${heading.toLowerCase()} — personalised gifts made in Kolkata and delivered across India.`,
      path: '/products', noindex: !!f.search,
    });
  }, [heading]); // eslint-disable-line react-hooks/exhaustive-deps

  const results = useMemo(() => {
    const q = f.search.trim().toLowerCase();
    const inBand = (price: number) => !band || ((band.min == null || price >= band.min) && (band.max == null || price <= band.max));
    const common = (x: { occasions?: string[]; recipients?: string[]; badges?: string[] }) =>
      (!f.occasion || x.occasions?.includes(f.occasion)) && (!f.for || x.recipients?.includes(f.for)) && (!f.tag || x.badges?.includes(f.tag));

    const ps = f.type === 'combos' ? [] : products.filter(p =>
      common(p) && inBand(p.price) &&
      (!f.category || (p.categories || []).some((c: any) => c?.name === f.category) || p.category === f.category) &&
      (!f.gender || matchesGender(p.gender, f.gender)) &&
      (!q || [p.name, p.description, p.gender, ...(p.categories || []).map((c: any) => c?.name)].some(v => (v || '').toLowerCase().includes(q))));
    // Combos have no product type or gender, so those two filters show products only
    const cs = f.type === 'products' || f.category || f.gender ? [] : combos.filter(c =>
      common(c) && inBand(comboPrice(c)) && (!q || [c.name, c.description].some(v => (v || '').toLowerCase().includes(q))));

    const rows = [
      ...ps.map(p => ({ kind: 'product' as const, id: p.id, price: p.price, created: p.created_at, rank: (p as any).highlight_rank ?? 100, node: <ProductCard product={p} /> })),
      ...cs.map(c => ({ kind: 'combo' as const, id: c.id, price: comboPrice(c), created: c.created_at, rank: (c as any).highlight_rank ?? 100, node: <ComboCard combo={c} /> })),
    ];
    const byDate = (a: any, b: any) => +new Date(b.created || 0) - +new Date(a.created || 0);
    rows.sort(f.sort === 'price-low' ? (a, b) => a.price - b.price : f.sort === 'price-high' ? (a, b) => b.price - a.price
      : f.sort === 'newest' ? byDate : (a, b) => a.rank - b.rank || byDate(a, b));
    return rows;
  }, [products, combos, f.occasion, f.for, f.tag, f.category, f.gender, f.type, f.sort, f.search, band]); // eslint-disable-line react-hooks/exhaustive-deps

  const active: { key: typeof PARAMS[number]; label: string }[] = [
    occasion && { key: 'occasion' as const, label: occasion.name },
    recipient && { key: 'for' as const, label: recipient.name },
    f.category && { key: 'category' as const, label: f.category },
    tag && { key: 'tag' as const, label: tag.title || tag.label },
    band && { key: 'price' as const, label: band.label },
    f.gender && { key: 'gender' as const, label: genders.find(g => g.name === f.gender)?.display_name || f.gender },
    f.type !== 'all' && { key: 'type' as const, label: f.type === 'combos' ? 'Combos only' : 'Products only' },
    f.search && { key: 'search' as const, label: `“${f.search}”` },
  ].filter(Boolean) as any;

  const filterPanel = (
    <div className="space-y-7">
      <FilterGroup title="Occasion">
        {occasions.map(o => {
          const Icon = iconFor(o.icon);
          return <Option key={o.id} on={f.occasion === o.slug} onClick={() => toggle('occasion', o.slug)} icon={<Icon className="h-4 w-4" strokeWidth={1.5} />}>{o.name}</Option>;
        })}
      </FilterGroup>
      <FilterGroup title="Recipient">
        {recipients.map(r => {
          const Icon = iconFor(r.icon);
          return <Option key={r.id} on={f.for === r.slug} onClick={() => toggle('for', r.slug)} icon={<Icon className="h-4 w-4" strokeWidth={1.5} />}>{r.name}</Option>;
        })}
      </FilterGroup>
      <FilterGroup title="Product type">
        {categories.map(c => <Option key={c.id} on={f.category === c.name} onClick={() => toggle('category', c.name)}>{c.name}</Option>)}
      </FilterGroup>
      {price_bands.length > 0 && (
        <FilterGroup title="Price">
          {price_bands.map((b, i) => <Option key={b.label} on={f.price === String(i)} onClick={() => toggle('price', String(i))}>{b.label}</Option>)}
        </FilterGroup>
      )}
      {highlights.length > 0 && (
        <FilterGroup title="Collections">
          {highlights.map(h => <Option key={h.id} on={f.tag === h.slug} onClick={() => toggle('tag', h.slug)}>{h.title || h.label}</Option>)}
        </FilterGroup>
      )}
      {genders.length > 0 && (
        <FilterGroup title="Style">
          {genders.map(g => <Option key={g.id} on={f.gender === g.name} onClick={() => toggle('gender', g.name)}>{g.display_name}</Option>)}
        </FilterGroup>
      )}
      <FilterGroup title="Show">
        {([['all', 'Everything'], ['products', 'Products'], ['combos', 'Combos']] as const).map(([k, l]) =>
          <Option key={k} on={f.type === k} onClick={() => set('type', k)}>{l}</Option>)}
      </FilterGroup>
    </div>
  );

  return (
    <div className="min-h-screen bg-white pb-24">
      <div className="border-b border-gray-100 bg-theme-paper">
        <div className="container mx-auto px-5 py-10 md:py-14">
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-theme-accent-dark">Shop</p>
          <h1 className="mt-2 font-serif text-4xl font-light text-theme-ink md:text-5xl">{heading}</h1>
          {occasion?.description && <p className="mt-3 max-w-2xl text-gray-600">{occasion.description}</p>}
        </div>
      </div>

      <div className="container mx-auto px-5 py-8">
        {/* Toolbar */}
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <button onClick={() => setSheetOpen(true)} className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-4 py-2.5 text-sm font-medium lg:hidden">
            <SlidersHorizontal className="h-4 w-4" />Filters{active.length > 0 && <span className="rounded-full bg-theme-ink px-2 text-xs text-white">{active.length}</span>}
          </button>
          <form className="relative min-w-[180px] flex-1 md:max-w-xs" onSubmit={e => { e.preventDefault(); set('search', String(new FormData(e.currentTarget).get('q') || '').trim()); }}>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input name="q" defaultValue={f.search} key={f.search} placeholder="Search gifts" className="w-full rounded-full border border-gray-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-theme-accent" />
          </form>
          <p className="ml-auto hidden text-sm text-gray-500 sm:block">{loading ? 'Loading…' : `${results.length} ${results.length === 1 ? 'gift' : 'gifts'}`}</p>
          <div className="relative">
            <select value={f.sort} onChange={e => set('sort', e.target.value)} aria-label="Sort"
              className="appearance-none rounded-full border border-gray-200 bg-white py-2.5 pl-4 pr-9 text-sm outline-none focus:border-theme-accent">
              <option value="popular">Recommended</option>
              <option value="newest">Newest</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          </div>
        </div>

        {active.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center gap-2">
            {active.map(a => (
              <button key={a.key} onClick={() => set(a.key, '')} className="inline-flex items-center gap-1.5 rounded-full bg-theme-ink px-3 py-1.5 text-xs font-medium text-white">
                {a.label}<X className="h-3.5 w-3.5" />
              </button>
            ))}
            <button onClick={clearAll} className="px-2 text-xs font-medium text-gray-500 underline underline-offset-2">Clear all</button>
          </div>
        )}

        <div className="grid gap-10 lg:grid-cols-[240px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto pr-2" data-lenis-prevent>{filterPanel}</div>
          </aside>

          <div>
            {loading ? (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-gray-100" />)}
              </div>
            ) : results.length === 0 ? (
              <div className="rounded-2xl bg-theme-paper px-6 py-16 text-center">
                <h2 className="font-serif text-2xl text-theme-ink">No gifts match these filters</h2>
                <p className="mt-2 text-sm text-gray-600">Try removing a filter or browse everything.</p>
                <button onClick={clearAll} className="mt-6 rounded-full bg-theme-ink px-6 py-3 text-sm text-white">Show all gifts</button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                {results.map(r => <div key={`${r.kind}${r.id}`}>{r.node}</div>)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile filter sheet */}
      <AnimatePresence>
        {sheetOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] bg-black/50" onClick={() => setSheetOpen(false)} />
            <motion.div role="dialog" aria-label="Filters"
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 32, stiffness: 320 }}
              className="fixed inset-x-0 bottom-0 z-[81] flex max-h-[85vh] flex-col rounded-t-3xl bg-white">
              <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                <p className="font-serif text-xl text-theme-ink">Filters</p>
                <button onClick={() => setSheetOpen(false)} aria-label="Close filters" className="rounded-full p-2 hover:bg-gray-100"><X className="h-5 w-5" /></button>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-5" data-lenis-prevent>{filterPanel}</div>
              <div className="flex gap-3 border-t border-gray-100 p-4">
                <button onClick={clearAll} className="flex-1 rounded-full border border-gray-200 py-3 text-sm font-medium">Clear</button>
                <button onClick={() => setSheetOpen(false)} className="flex-[2] rounded-full bg-theme-ink py-3 text-sm font-semibold text-white">Show {results.length} {results.length === 1 ? 'gift' : 'gifts'}</button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

const FilterGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const items = React.Children.toArray(children);
  if (!items.length) return null;
  return (
    <div>
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-gray-500">{title}</p>
      <div className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">{items}</div>
    </div>
  );
};

const Option: React.FC<{ on: boolean; onClick: () => void; icon?: React.ReactNode; children: React.ReactNode }> = ({ on, onClick, icon, children }) => (
  <button onClick={onClick} aria-pressed={on}
    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors lg:rounded-lg lg:border-transparent lg:px-2.5 lg:py-1.5 lg:text-left ${
      on ? 'border-theme-ink bg-theme-ink text-white lg:bg-theme-ink' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
    {icon && <span className={on ? 'text-theme-festive' : 'text-theme-accent-dark'}>{icon}</span>}
    <span className="flex-1">{children}</span>
    {on && <Check className="hidden h-4 w-4 lg:block" />}
  </button>
);

export default Products;
