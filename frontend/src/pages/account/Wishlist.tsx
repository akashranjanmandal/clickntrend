import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWishlist } from '../../context/WishlistContext';
import { publicFetch } from '../../utils/api';
import { formatCurrency } from '../../utils/helpers';
import { useSeo } from '../../utils/seo';
import { Empty } from './Account';
import Reveal from '../../motion/Reveal';

interface WishItem { kind: 'product' | 'combo'; id: string; name: string; image_url: string | null; price: number | null; original_price?: number | null; is_active: boolean }

export default function Wishlist() {
  useSeo({ title: 'My wishlist', noindex: true });
  const { user, loading } = useAuth();
  const { has, toggle, reload, count } = useWishlist();
  const [items, setItems] = useState<WishItem[] | null>(null);

  useEffect(() => {
    if (loading) return;
    if (user) { reload().then(setItems); return; }
    // Guests: look the saved hearts up in the catalogue
    Promise.all([publicFetch('/api/products').catch(() => []), publicFetch('/api/combos').catch(() => ({ data: [] }))]).then(([p, c]: any) => {
      const combos = Array.isArray(c) ? c : c?.data || [];
      const all: WishItem[] = [
        ...p.map((x: any) => ({ kind: 'product', id: x.id, name: x.name, image_url: x.image_url, price: x.price, original_price: x.original_price, is_active: true })),
        ...combos.map((x: any) => ({ kind: 'combo', id: x.id, name: x.name, image_url: x.image_url, price: Number(x.discount_price) || null, is_active: true })),
      ];
      setItems(all.filter(i => has(i.kind, i.id)));
    });
  }, [user, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = (items || []).filter(i => has(i.kind, i.id));

  return (
    <div className="min-h-screen bg-theme-paper pb-28 pt-10">
      <div className="container mx-auto px-4">
        <Reveal>
          <h1 className="font-serif text-4xl font-light text-theme-ink md:text-5xl">Your wishlist</h1>
          <p className="mt-2 text-sm text-gray-600">{count} saved {count === 1 ? 'gift' : 'gifts'}{!user && ' · '}{!user && <Link to="/login?next=/wishlist" className="underline">sign in to keep them on every device</Link>}</p>
        </Reveal>

        {items === null ? (
          <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">{[0, 1, 2, 3].map(i => <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-white/70" />)}</div>
        ) : visible.length === 0 ? (
          <div className="mt-10"><Empty icon={Heart} title="Nothing saved yet" text="Tap the heart on any gift to save it here for later.">
            <Link to="/products" className="rounded-full bg-theme-ink px-6 py-3 text-sm text-white">Explore gifts</Link>
          </Empty></div>
        ) : (
          <motion.div layout className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            <AnimatePresence>
              {visible.map(i => (
                <motion.div key={`${i.kind}:${i.id}`} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                  className="group relative overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5">
                  <button onClick={() => toggle(i.kind, i.id, i.name)} aria-label={`Remove ${i.name}`}
                    className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-gray-600 shadow hover:text-rose-600"><X className="h-4 w-4" /></button>
                  <Link to={`/${i.kind}/${i.id}`}>
                    <div className="aspect-square overflow-hidden bg-gray-100">
                      {i.image_url && <img src={i.image_url} alt={i.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />}
                    </div>
                    <div className="p-4">
                      <p className="line-clamp-2 text-sm font-medium text-theme-ink">{i.name}</p>
                      {i.is_active
                        ? <p className="mt-1 text-sm font-semibold text-theme-accent-dark">{i.price != null ? formatCurrency(i.price) : ''}</p>
                        : <p className="mt-1 text-xs text-gray-500">Currently unavailable</p>}
                    </div>
                  </Link>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </div>
    </div>
  );
}
