/**
 * Cookie consent. Essential cookies (sign-in session, cart in this browser) are always on.
 * Marketing (Meta Pixel, for measuring our ads) loads only after the visitor accepts.
 */
export type Consent = 'all' | 'essential';
const KEY = 'gftd_cookie_consent';
const META_PIXEL_ID = '957937870042397';

export const getConsent = (): Consent | null => {
  try { const v = localStorage.getItem(KEY); return v === 'all' || v === 'essential' ? v : null; } catch { return null; }
};

export const setConsent = (v: Consent) => {
  try { localStorage.setItem(KEY, v); } catch { /* storage blocked */ }
  if (v === 'all') loadMetaPixel();
};

let pixelLoaded = false;
/** Standard Meta Pixel bootstrap, run only with consent */
export function loadMetaPixel() {
  if (pixelLoaded || typeof window === 'undefined') return;
  pixelLoaded = true;
  const w = window as any;
  if (!w.fbq) {
    const n: any = (w.fbq = function (...args: any[]) { n.callMethod ? n.callMethod(...args) : n.queue.push(args); });
    if (!w._fbq) w._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
  }
  w.fbq('init', META_PIXEL_ID);
}

/** Records a page view (only when the visitor allowed marketing cookies) */
export function trackPageView() {
  if (getConsent() !== 'all') return;
  loadMetaPixel();
  (window as any).fbq?.('track', 'PageView');
}
