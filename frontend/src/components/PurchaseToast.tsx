import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { publicFetch } from '../utils/api';
import { useShopConfig } from '../context/ShopConfigContext';

interface Purchase { who: string; city: string; item_name: string; ref: string | null; image_url: string | null; at: string }

const ago = (iso: string) => {
  const min = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
};

/** Real recent orders, at most 3 per visit, never during checkout. Turned on/off in Admin → Shop setup. */
export default function PurchaseToast() {
  const { purchase_toasts } = useShopConfig();
  const [list, setList] = useState<Purchase[]>([]);
  const [current, setCurrent] = useState<Purchase | null>(null);
  const location = useLocation();
  const quiet = ['/checkout', '/login', '/account', '/order-confirmation'].some(p => location.pathname.startsWith(p));

  useEffect(() => {
    if (!purchase_toasts) return;
    try { if (sessionStorage.getItem('gftd_toasts_off')) return; } catch { /* ignore */ }
    publicFetch('/api/merch/recent-purchases').then((r: any) => Array.isArray(r) && setList(r.filter((p: Purchase) => p.item_name))).catch(() => {});
  }, [purchase_toasts]);

  useEffect(() => {
    if (!list.length || quiet) return;
    let i = 0;
    let hide = 0;
    const show = () => {
      if (i >= Math.min(3, list.length)) return;
      setCurrent(list[i++]);
      hide = window.setTimeout(() => setCurrent(null), 6000);
    };
    const first = window.setTimeout(show, 15000);
    const every = window.setInterval(show, 40000);
    return () => { window.clearTimeout(first); window.clearInterval(every); window.clearTimeout(hide); setCurrent(null); };
  }, [list, quiet]);

  return (
    <AnimatePresence>
      {current && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
          className="fixed bottom-[74px] left-3 z-[65] flex max-w-[320px] items-center gap-3 rounded-2xl bg-white p-3 pr-9 shadow-xl ring-1 ring-black/5 md:bottom-6 md:left-6">
          {current.image_url && <img src={current.image_url} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />}
          <div className="min-w-0 text-xs">
            <p className="text-gray-500">{current.who} from {current.city} bought</p>
            {current.ref
              ? <Link to={`/product/${current.ref}`} className="line-clamp-1 font-medium text-theme-ink hover:underline">{current.item_name}</Link>
              : <p className="line-clamp-1 font-medium text-theme-ink">{current.item_name}</p>}
            <p className="text-gray-400">{ago(current.at)}</p>
          </div>
          <button onClick={() => { setCurrent(null); setList([]); try { sessionStorage.setItem('gftd_toasts_off', '1'); } catch { /* ignore */ } }}
            aria-label="Hide purchase notices" className="absolute right-2 top-2 rounded-full p-1 text-gray-400 hover:bg-gray-100"><X className="h-3.5 w-3.5" /></button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
