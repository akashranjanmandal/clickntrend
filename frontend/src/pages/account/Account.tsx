import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { Package, MapPin, User, Heart, LogOut, Plus, Pencil, Trash2, Star, ChevronRight, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWishlist } from '../../context/WishlistContext';
import { publicFetch } from '../../utils/api';
import AddressForm, { Address, formatAddress } from '../../components/AddressForm';
import { useSeo } from '../../utils/seo';
import { formatCurrency } from '../../utils/helpers';

type Tab = 'orders' | 'addresses' | 'profile';
const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800', confirmed: 'bg-sky-100 text-sky-800', processing: 'bg-sky-100 text-sky-800',
  shipped: 'bg-indigo-100 text-indigo-800', delivered: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-gray-200 text-gray-700',
};

export default function Account() {
  useSeo({ title: 'My account', noindex: true });
  const { user, loading, signOut, updateProfile } = useAuth();
  const { count: wishCount } = useWishlist();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (['orders', 'addresses', 'profile'].includes(params.get('tab') || '') ? params.get('tab') : 'orders') as Tab;

  if (loading) return <div className="flex min-h-[60vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-theme-accent" /></div>;
  if (!user) return <Navigate to="/login?next=/account" replace />;

  const doSignOut = async () => { await signOut(); toast.success('Signed out'); navigate('/'); };
  const nav: { id: Tab | 'wishlist'; label: string; icon: typeof Package }[] = [
    { id: 'orders', label: 'My orders', icon: Package },
    { id: 'addresses', label: 'Addresses', icon: MapPin },
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
    { id: 'profile', label: 'Profile', icon: User },
  ];
  const go = (id: Tab | 'wishlist') => (id === 'wishlist' ? navigate('/wishlist') : setParams({ tab: id }));
  const avatar = user.picture
    ? <img src={user.picture} alt="" referrerPolicy="no-referrer" className="h-12 w-12 rounded-full" />
    : <span className="flex h-12 w-12 items-center justify-center rounded-full bg-theme-accent text-lg font-medium text-theme-on-accent">{(user.name || user.email).charAt(0).toUpperCase()}</span>;

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      <div className="container mx-auto px-4 py-6 md:py-10">
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          {/* Sidebar (desktop) / header + tabs (phones) */}
          <aside className="lg:sticky lg:top-32 lg:self-start">
            <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
              <div className="flex items-center gap-3">
                {avatar}
                <div className="min-w-0">
                  <p className="truncate font-medium text-theme-ink">{user.name || 'Your account'}</p>
                  <p className="truncate text-xs text-gray-500">{user.email}</p>
                </div>
              </div>
              <nav className="no-scrollbar -mx-1 mt-4 flex gap-1 overflow-x-auto lg:mx-0 lg:flex-col">
                {nav.map(n => {
                  const on = n.id === tab;
                  return (
                    <button key={n.id} onClick={() => go(n.id)}
                      className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${on ? 'bg-theme-ink text-white' : 'text-gray-700 hover:bg-gray-50'}`}>
                      <n.icon className="h-4 w-4" />{n.label}
                      {n.id === 'wishlist' && wishCount > 0 && <span className={`ml-auto rounded-full px-2 text-xs ${on ? 'bg-white/20' : 'bg-rose-100 text-rose-700'}`}>{wishCount}</span>}
                    </button>
                  );
                })}
                <button onClick={doSignOut} className="hidden items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 lg:mt-2 lg:flex lg:border-t lg:border-gray-100 lg:pt-4">
                  <LogOut className="h-4 w-4" />Sign out
                </button>
              </nav>
            </div>
          </aside>

          <section>
            <AnimatePresence mode="wait">
              <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                <h1 className="mb-4 font-serif text-2xl text-theme-ink md:text-3xl">{nav.find(n => n.id === tab)?.label}</h1>
                {tab === 'orders' && <Orders />}
                {tab === 'addresses' && <Addresses />}
                {tab === 'profile' && <Profile name={user.name || ''} phone={user.phone || ''} email={user.email} onSave={updateProfile} />}
              </motion.div>
            </AnimatePresence>
            {/* Always reachable on phones */}
            <button onClick={doSignOut} className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-sm font-medium text-red-600 shadow-sm ring-1 ring-black/5 lg:hidden">
              <LogOut className="h-4 w-4" />Sign out
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}

function Orders() {
  const [orders, setOrders] = useState<any[] | null>(null);
  useEffect(() => { publicFetch('/api/account/orders').then(setOrders).catch(() => setOrders([])); }, []);
  if (!orders) return <Skeleton />;
  if (!orders.length) return (
    <Empty icon={Package} title="No orders yet" text="When you place an order it will appear here, with its live status.">
      <Link to="/products" className="rounded-full bg-theme-ink px-6 py-3 text-sm text-white">Start shopping</Link>
    </Empty>
  );
  return (
    <div className="space-y-4">
      {orders.map((o, i) => {
        const items: any[] = Array.isArray(o.items) ? o.items : [];
        return (
          <motion.div key={o.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
            className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-serif text-lg text-theme-ink">{o.custom_order_id}</p>
                <p className="text-xs text-gray-500">{new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · {o.payment_method === 'cod' ? 'Cash on Delivery' : 'Paid online'}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${STATUS_STYLE[o.status] || 'bg-gray-100 text-gray-700'}`}>{o.status}</span>
            </div>
            <div className="mt-4 flex gap-2 overflow-x-auto">
              {items.slice(0, 5).map((it, j) => (
                <div key={j} className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                  {it.image_url && <img src={it.image_url} alt={it.name} className="h-full w-full object-cover" loading="lazy" />}
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-4">
              <p className="text-sm text-gray-600">{items.length} item{items.length === 1 ? '' : 's'} · <span className="font-semibold text-theme-ink">{formatCurrency(o.total_amount)}</span></p>
              <Link to={`/order-confirmation?orderId=${o.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-theme-accent-dark">Details <ChevronRight className="h-4 w-4" /></Link>
            </div>
            {o.tracking_number && <p className="mt-2 text-xs text-gray-500">Tracking: <span className="font-mono">{o.tracking_number}</span></p>}
          </motion.div>
        );
      })}
    </div>
  );
}

function Addresses() {
  const [list, setList] = useState<Address[] | null>(null);
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const load = () => publicFetch('/api/account/addresses').then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);

  const save = async (a: Address) => {
    if (editing && editing !== 'new' && editing.id) await publicFetch(`/api/account/addresses/${editing.id}`, { method: 'PUT', body: JSON.stringify(a) });
    else await publicFetch('/api/account/addresses', { method: 'POST', body: JSON.stringify(a) });
    toast.success('Address saved');
    setEditing(null);
    load();
  };
  const remove = async (a: Address) => {
    if (!window.confirm('Delete this address?')) return;
    await publicFetch(`/api/account/addresses/${a.id}`, { method: 'DELETE' }).catch(() => toast.error('Could not delete'));
    load();
  };

  if (!list) return <Skeleton />;
  return (
    <div className="space-y-4">
      {editing ? (
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5 md:p-7">
          <h2 className="mb-5 font-serif text-xl text-theme-ink">{editing === 'new' ? 'New address' : 'Edit address'}</h2>
          <AddressForm initial={editing === 'new' ? undefined : editing} onSave={save} onCancel={() => setEditing(null)} />
        </div>
      ) : (
        <button onClick={() => setEditing('new')} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-theme-accent/40 bg-white/60 py-5 text-sm font-medium text-theme-accent-dark hover:bg-white">
          <Plus className="h-4 w-4" /> Add a new address
        </button>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {list.map(a => (
          <div key={a.id} className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ${a.is_default ? 'ring-theme-accent' : 'ring-black/5'}`}>
            <div className="mb-2 flex items-center gap-2">
              <span className="text-sm font-semibold text-theme-ink">{a.label || 'Address'}</span>
              {a.is_default && <span className="inline-flex items-center gap-1 rounded-full bg-theme-accent/15 px-2 py-0.5 text-[11px] text-theme-accent-dark"><Star className="h-3 w-3" />Default</span>}
            </div>
            <p className="text-sm text-gray-800">{a.name} · {a.phone}</p>
            <p className="mt-1 text-sm text-gray-600">{formatAddress(a)}</p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setEditing(a)} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100"><Pencil className="h-3.5 w-3.5" />Edit</button>
              <button onClick={() => remove(a)} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs text-red-600 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" />Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Profile({ name, phone, email, onSave }: { name: string; phone: string; email: string; onSave: (d: { name?: string; phone?: string }) => Promise<any> }) {
  const [n, setN] = useState(name);
  const [p, setP] = useState(phone);
  const [busy, setBusy] = useState(false);
  const field = 'w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-theme-accent focus:ring-2 focus:ring-theme-accent/20';
  return (
    <form onSubmit={async e => { e.preventDefault(); setBusy(true); try { await onSave({ name: n, phone: p || undefined }); toast.success('Profile updated'); } catch (err: any) { toast.error(err.message); } finally { setBusy(false); } }}
      className="max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-black/5">
      <label className="block text-sm text-gray-600">Email (from your Google account)<input className={`${field} mt-1.5 bg-gray-50 text-gray-500`} value={email} readOnly /></label>
      <label className="block text-sm text-gray-600">Name<input className={`${field} mt-1.5`} value={n} onChange={e => setN(e.target.value)} /></label>
      <label className="block text-sm text-gray-600">Mobile number<input className={`${field} mt-1.5`} value={p} onChange={e => setP(e.target.value.replace(/\D/g, ''))} maxLength={10} inputMode="numeric" /></label>
      <button disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-theme-ink px-6 py-3 text-sm text-white disabled:opacity-60">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save</button>
    </form>
  );
}

const Skeleton = () => (
  <div className="space-y-4">{[0, 1, 2].map(i => <div key={i} className="h-36 animate-pulse rounded-2xl bg-white/70" />)}</div>
);
export const Empty: React.FC<{ icon: typeof Package; title: string; text: string; children?: React.ReactNode }> = ({ icon: Icon, title, text, children }) => (
  <div className="flex flex-col items-center rounded-3xl bg-white px-6 py-16 text-center shadow-sm ring-1 ring-black/5">
    <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-theme-accent/10 text-theme-accent-dark"><Icon className="h-7 w-7" /></span>
    <h2 className="font-serif text-2xl text-theme-ink">{title}</h2>
    <p className="mt-2 max-w-sm text-sm text-gray-600">{text}</p>
    {children && <div className="mt-6">{children}</div>}
  </div>
);
