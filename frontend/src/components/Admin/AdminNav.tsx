import React, { useEffect, useState } from 'react';
import { BarChart3, Cloud, Gift, Image as ImageIcon, LogOut, Menu, Megaphone, Package, Palette, RefreshCw, Settings, Shield, ShoppingBag, Sparkles, Star, Tag, Ticket, Users, X, LayoutGrid, SlidersHorizontal } from 'lucide-react';
import AdminSearch, { SearchPick } from './AdminSearch';

export type AdminTab =
  | 'dashboard' | 'orders' | 'products' | 'combos' | 'coupons' | 'categories' | 'genders' | 'hero' | 'reviews'
  | 'popups' | 'logo' | 'storage' | 'settings' | 'theme' | 'shopsetup' | 'merch' | 'customers' | 'admins';

const GROUPS: { title: string; items: { id: AdminTab; label: string; icon: typeof Package }[] }[] = [
  { title: 'Overview', items: [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'orders', label: 'Orders', icon: Package },
  ] },
  { title: 'Catalogue', items: [
    { id: 'products', label: 'Products', icon: ShoppingBag },
    { id: 'combos', label: 'Combos', icon: Gift },
    { id: 'categories', label: 'Categories', icon: LayoutGrid },
    { id: 'genders', label: 'Genders', icon: Users },
    { id: 'merch', label: 'Tag products', icon: Tag },
    { id: 'shopsetup', label: 'Shop setup', icon: SlidersHorizontal },
  ] },
  { title: 'Customers', items: [
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'coupons', label: 'Coupons', icon: Ticket },
    { id: 'reviews', label: 'Reviews', icon: Star },
  ] },
  { title: 'Storefront', items: [
    { id: 'hero', label: 'Hero banners', icon: ImageIcon },
    { id: 'popups', label: 'Popups', icon: Megaphone },
    { id: 'theme', label: 'Festival theme', icon: Palette },
    { id: 'logo', label: 'Logo', icon: Sparkles },
  ] },
  { title: 'System', items: [
    { id: 'storage', label: 'Cloud storage', icon: Cloud },
    { id: 'settings', label: 'Payments & COD', icon: Settings },
    { id: 'admins', label: 'My account', icon: Shield },
  ] },
];
export const TAB_TITLES: Record<string, string> = Object.fromEntries(GROUPS.flatMap(g => g.items.map(i => [i.id, i.label])));

interface Props {
  active: AdminTab;
  onTab: (t: AdminTab) => void;
  admin: { email?: string; role?: string } | null;
  pendingOrders?: number;
  onLogout: () => void;
  onRefresh: () => void;
  onSearchPick: (p: SearchPick) => void;
}

/** Admin navigation: a sidebar on desktop, a slide-out menu on phones, and a slim top bar with search */
const AdminNav: React.FC<Props> = ({ active, onTab, admin, pendingOrders = 0, onLogout, onRefresh, onSearchPick }) => {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [active]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const nav = (
    <nav aria-label="Admin sections" className="flex-1 overflow-y-auto px-3 pb-4">
      {GROUPS.map(g => (
        <div key={g.title} className="mt-5 first:mt-2">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">{g.title}</p>
          {g.items.map(i => {
            const on = active === i.id;
            const Icon = i.icon;
            return (
              <button key={i.id} onClick={() => { onTab(i.id); setOpen(false); }} aria-current={on ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${on ? 'bg-gray-900 font-medium text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />
                <span className="flex-1 truncate">{i.label}</span>
                {i.id === 'orders' && pendingOrders > 0 && <span className={`rounded-full px-2 py-0.5 text-xs ${on ? 'bg-white/20' : 'bg-amber-100 text-amber-800'}`}>{pendingOrders}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  const who = (
    <div className="border-t border-gray-100 p-4">
      <p className="truncate text-sm font-medium text-gray-900" title={admin?.email}>{admin?.email || 'Admin'}</p>
      <p className="text-xs text-gray-500">{admin?.role === 'super' ? 'Super admin' : 'Admin'}</p>
      <button onClick={onLogout} className="mt-3 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"><LogOut className="h-4 w-4" />Sign out</button>
    </div>
  );

  const brand = (
    <div className="flex h-16 shrink-0 items-center gap-2.5 px-5">
      <Shield className="h-6 w-6 text-premium-gold" />
      <span className="font-serif text-lg font-bold text-gray-900">GFTD Admin</span>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-gray-200 bg-white lg:flex">
        {brand}{nav}{who}
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur lg:pl-64">
        <div className="flex h-14 items-center gap-3 px-4 lg:px-8">
          <button onClick={() => setOpen(true)} className="-ml-1 rounded-lg p-2 text-gray-700 hover:bg-gray-100 lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold text-gray-900 lg:text-lg">{TAB_TITLES[active] || 'Admin'}</h1>
          <AdminSearch onPick={onSearchPick} />
          <button onClick={onRefresh} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" title="Refresh" aria-label="Refresh data"><RefreshCw className="h-[18px] w-[18px]" /></button>
          <button onClick={() => onTab('admins')} className="hidden max-w-[200px] items-center gap-2 truncate rounded-full bg-gray-100 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-200 xl:flex" title="My admin account">
            {admin?.role === 'super' && <span className="rounded-full bg-gray-900 px-1.5 text-[10px] uppercase text-white">Super</span>}
            <span className="truncate">{admin?.email}</span>
          </button>
        </div>
      </header>

      {/* Phone menu */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-label="Admin menu">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between pr-2">
              {brand}
              <button onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Close menu"><X className="h-5 w-5" /></button>
            </div>
            {nav}{who}
          </div>
        </div>
      )}
    </>
  );
};

export default AdminNav;
