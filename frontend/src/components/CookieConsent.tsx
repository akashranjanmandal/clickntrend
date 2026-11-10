import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { getConsent, setConsent, trackPageView } from '../utils/consent';

/** Small cookie notice: essential cookies always, Meta Pixel only with permission */
export default function CookieConsent() {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    if (!getConsent()) { const id = window.setTimeout(() => setOpen(true), 1200); return () => window.clearTimeout(id); }
  }, []);
  useEffect(() => {
    const reopen = () => setOpen(true);
    window.addEventListener('gftd:cookie-settings', reopen);
    return () => window.removeEventListener('gftd:cookie-settings', reopen);
  }, []);
  // A page view per page (single-page app), only with consent
  useEffect(() => { trackPageView(); }, [location.pathname]);

  const choose = (v: 'all' | 'essential') => {
    setConsent(v);
    setOpen(false);
    if (v === 'all') trackPageView();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div role="dialog" aria-label="Cookie preferences"
          initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: 0.3 }}
          className="fixed inset-x-3 bottom-[74px] z-[70] mx-auto max-w-xl rounded-2xl bg-theme-ink p-5 text-white shadow-2xl md:bottom-6">
          <p className="text-sm leading-relaxed text-white/85">
            We use essential cookies to keep you signed in and remember your cart. With your permission, we also use
            Meta Pixel to measure our ads. <Link to="/privacy-policy#cookies" className="underline underline-offset-2">Learn more</Link>
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={() => choose('all')} className="rounded-full bg-theme-accent px-5 py-2.5 text-sm font-semibold text-theme-on-accent">Accept all</button>
            <button onClick={() => choose('essential')} className="rounded-full border border-white/30 px-5 py-2.5 text-sm text-white hover:bg-white/10">Essential only</button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
