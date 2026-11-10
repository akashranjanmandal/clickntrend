import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Heart } from 'lucide-react';
import { publicFetch } from '../utils/api';
import { useAuth } from './AuthContext';

export type WishKind = 'product' | 'combo';
interface WishKey { kind: WishKind; id: string }

interface WishlistState {
  count: number;
  has: (kind: WishKind, id: string) => boolean;
  toggle: (kind: WishKind, id: string, name?: string) => Promise<void>;
  /** Server copy with names/prices (signed in) — the Wishlist page loads this */
  reload: () => Promise<any[]>;
}

const LOCAL_KEY = 'gftd_wishlist';
const key = (k: WishKind, id: string) => `${k}:${id}`;
const readLocal = (): WishKey[] => {
  try { const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); return Array.isArray(v) ? v.filter(x => x?.kind && x?.id) : []; } catch { return []; }
};
const writeLocal = (items: WishKey[]) => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(items)); } catch { /* ignore */ } };

const WishlistContext = createContext<WishlistState | null>(null);

/**
 * Wishlist: kept in this browser for guests, saved to the account once signed in
 * (guest hearts are merged into the account at sign-in).
 */
export const WishlistProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  const [keys, setKeys] = useState<Set<string>>(() => new Set(readLocal().map(i => key(i.kind, i.id))));
  const merged = useRef<string | null>(null);

  const reload = useCallback(async () => {
    if (!user) return [];
    const rows: any[] = await publicFetch('/api/account/wishlist').catch(() => []);
    setKeys(new Set(rows.map(r => key(r.kind, r.id))));
    return rows;
  }, [user]);

  useEffect(() => {
    if (loading) return;
    if (!user) { merged.current = null; setKeys(new Set(readLocal().map(i => key(i.kind, i.id)))); return; }
    if (merged.current === user.id) return;
    merged.current = user.id;
    (async () => {
      const local = readLocal();
      for (const i of local) await publicFetch('/api/account/wishlist', { method: 'POST', body: JSON.stringify(i) }).catch(() => {});
      if (local.length) writeLocal([]);
      await reload();
    })();
  }, [user, loading, reload]);

  const toggle = useCallback(async (kind: WishKind, id: string, name?: string) => {
    const k = key(kind, id);
    const adding = !keys.has(k);
    setKeys(prev => { const n = new Set(prev); adding ? n.add(k) : n.delete(k); return n; });
    try {
      if (user) {
        if (adding) await publicFetch('/api/account/wishlist', { method: 'POST', body: JSON.stringify({ kind, id }) });
        else await publicFetch(`/api/account/wishlist/${kind}/${id}`, { method: 'DELETE' });
      } else {
        const list = readLocal().filter(i => key(i.kind, i.id) !== k);
        writeLocal(adding ? [{ kind, id }, ...list] : list);
      }
      toast.success(adding ? `${name ? `“${name}”` : 'Saved'} added to your wishlist` : 'Removed from your wishlist', { icon: adding ? <Heart className="h-4 w-4 fill-rose-500 text-rose-500" /> : undefined });
    } catch {
      setKeys(prev => { const n = new Set(prev); adding ? n.delete(k) : n.add(k); return n; });
      toast.error('Could not update your wishlist. Please try again.');
    }
  }, [keys, user]);

  const value = useMemo(() => ({ count: keys.size, has: (k: WishKind, id: string) => keys.has(key(k, id)), toggle, reload }), [keys, toggle, reload]);
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
};

export const useWishlist = () => {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider');
  return ctx;
};
