import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { publicFetch } from '../utils/api';
import { PopupConfig } from '../types';

const HIDE_ON = ['/checkout', '/login', '/order-confirmation', '/account'];
const seenKey = (id: string) => `gftd_popup_${id}`;

/** Whether this visitor should see the popup again, following the admin's frequency setting */
const due = (p: PopupConfig) => {
  if (p.display_frequency === 'always') return true;
  try {
    if (p.display_frequency === 'once_per_session') return !sessionStorage.getItem(seenKey(p.id));
    const last = Number(localStorage.getItem(seenKey(p.id)) || 0);
    return Date.now() - last > 24 * 3600 * 1000;
  } catch { return true; }
};
const markSeen = (p: PopupConfig) => {
  try { sessionStorage.setItem(seenKey(p.id), '1'); localStorage.setItem(seenKey(p.id), String(Date.now())); } catch { /* ignore */ }
};

/** Countdown only to the offer's real end date (never a timer that restarts for each visitor) */
function useCountdown(end?: string) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!end) return;
    const tick = () => setLeft(Math.max(0, new Date(end).getTime() - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [end]);
  return left;
}

/** Offer popup set in Admin → Popups. Appears after a short visit, never during checkout. */
export default function Popup() {
  const [popup, setPopup] = useState<PopupConfig | null>(null);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false); // once per page visit, even when the admin chose "always"
  const location = useLocation();
  const hidden = HIDE_ON.some(p => location.pathname.startsWith(p));
  const left = useCountdown(popup?.timer_enabled ? popup.end_date : undefined);

  useEffect(() => {
    publicFetch('/api/popups/active').then((p: PopupConfig | null) => p && due(p) && setPopup(p)).catch(() => {});
  }, []);

  // Show after 8 seconds or once the visitor has scrolled a bit — whichever comes first
  useEffect(() => {
    if (!popup || hidden || open || shown) return;
    const show = () => { setOpen(true); setShown(true); markSeen(popup); publicFetch('/api/popups/track-view', { method: 'POST', body: JSON.stringify({ popup_id: popup.id, session_id: sessionId() }) }).catch(() => {}); cleanup(); };
    const onScroll = () => { if (window.scrollY > window.innerHeight * 0.8) show(); };
    const timer = window.setTimeout(show, 8000);
    window.addEventListener('scroll', onScroll, { passive: true });
    const cleanup = () => { window.clearTimeout(timer); window.removeEventListener('scroll', onScroll); };
    return cleanup;
  }, [popup, hidden, open, shown]);

  if (!popup) return null;
  const close = () => setOpen(false);
  const click = () => {
    publicFetch('/api/popups/track-click', { method: 'POST', body: JSON.stringify({ popup_id: popup.id, session_id: sessionId() }) }).catch(() => {});
    close();
  };
  const cta = popup.cta_link && popup.cta_link.startsWith('/') ? popup.cta_link : '/products';
  const h = left != null ? Math.floor(left / 3600000) : 0, m = left != null ? Math.floor(left / 60000) % 60 : 0, s = left != null ? Math.floor(left / 1000) % 60 : 0;

  return (
    <AnimatePresence>
      {open && !hidden && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-[2px]" onClick={close} />
          <motion.div role="dialog" aria-label={popup.title}
            initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }} transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="fixed inset-x-0 bottom-0 z-[91] mx-auto w-full max-w-3xl overflow-hidden rounded-t-3xl bg-white md:bottom-auto md:top-1/2 md:-translate-y-1/2 md:rounded-3xl">
            <button onClick={close} aria-label="Close" className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-gray-700 shadow hover:bg-white"><X className="h-4 w-4" /></button>
            <div className="grid md:grid-cols-2">
              {popup.image_url && <img src={popup.image_url} alt="" className="h-48 w-full object-cover md:h-full" />}
              <div className={`flex flex-col justify-center p-6 md:p-10 ${popup.image_url ? '' : 'md:col-span-2 md:text-center'}`}>
                {popup.discount_text && <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-theme-accent-dark">{popup.discount_text}</p>}
                {popup.discount_value && <p className="mt-2 font-serif text-5xl font-light text-theme-ink md:text-6xl">{popup.discount_value}</p>}
                <h2 className="mt-3 font-serif text-2xl font-light text-theme-ink">{popup.title}</h2>
                {popup.description && <p className="mt-2 text-sm leading-relaxed text-gray-600">{popup.description}</p>}
                {popup.offer_text && <p className="mt-4 rounded-xl bg-theme-paper px-4 py-3 text-sm font-medium text-theme-ink">{popup.offer_text}</p>}
                {left != null && left > 0 && (
                  <p className="mt-4 text-sm text-gray-600">Offer ends in <span className="font-semibold tabular-nums text-theme-ink">{h}h {String(m).padStart(2, '0')}m {String(s).padStart(2, '0')}s</span></p>
                )}
                <Link to={cta} onClick={click} className="mt-6 inline-flex items-center justify-center rounded-full bg-theme-ink px-7 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-theme-accent-dark">
                  {popup.cta_text || 'Shop now'}
                </Link>
                <button onClick={close} className="mt-3 text-xs text-gray-500 underline-offset-2 hover:underline">No thanks</button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function sessionId() {
  try {
    let id = sessionStorage.getItem('gftd_sid');
    if (!id) { id = Math.random().toString(36).slice(2, 12); sessionStorage.setItem('gftd_sid', id); }
    return id;
  } catch { return 'anon'; }
}
