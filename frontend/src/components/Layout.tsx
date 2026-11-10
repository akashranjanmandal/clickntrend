import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ShoppingBag, Menu, X, Heart, User, Home as HomeIcon, Grid3X3, CalendarHeart, Phone, Mail, MapPin, ChevronDown, ChevronRight, Instagram, Package, LogOut } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../context/AuthContext';
import { useShopConfig } from '../context/ShopConfigContext';
import CartDrawer from './CartDrawer';
import SearchBox from './SearchBox';
import CookieConsent from './CookieConsent';
import Popup from './Popup';
import PurchaseToast from './PurchaseToast';
import { BUSINESS, fullAddress, POLICY_LINKS } from '../content/business';
import { shopLink } from '../content/catalog';
import { iconFor } from '../content/icons';
import { publicFetch } from '../utils/api';
import { useTheme } from '../themes/ThemeContext';
import { BorderStrip } from '../themes/ThemeArt';
import { SmoothScroll, useLenis } from '../motion/SmoothScroll';

interface Category { id: string; name: string }

const XIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);
const SOCIALS = [
  { href: 'https://www.instagram.com/gftd_gifts/', label: 'Instagram', icon: <Instagram className="h-[18px] w-[18px]" /> },
  { href: 'https://www.facebook.com/profile.php?id=61588448025395', label: 'Facebook', icon: <svg className="h-[18px] w-[18px]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" /></svg> },
  { href: 'https://x.com/gftd_gifting', label: 'X', icon: <XIcon className="h-4 w-4" /> },
  { href: 'https://www.youtube.com/@gftd_gifting', label: 'YouTube', icon: <svg className="h-[18px] w-[18px]" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1c.5-1.9.5-5.8.5-5.8s0-3.9-.5-5.8zM9.5 15.6V8.4l6.3 3.6-6.3 3.6z" /></svg> },
];

/* ───────────────────────────── Desktop mega menu ───────────────────────────── */
type MenuKey = 'shop' | 'occasions' | null;

const MegaMenu: React.FC<{ open: MenuKey; categories: Category[]; onClose: () => void }> = ({ open, categories, onClose }) => {
  const { occasions, recipients, highlights } = useShopConfig();
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key={open}
          initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="absolute inset-x-0 top-full hidden border-t border-gray-100 bg-white shadow-xl md:block"
          onMouseLeave={onClose}
        >
          <div className="container mx-auto px-6 py-8">
            {open === 'shop' ? (
              <div className="grid grid-cols-4 gap-10">
                <MenuColumn title="By product">
                  {categories.map(c => <MenuLink key={c.id} to={shopLink.category(c.name)} onClick={onClose}>{c.name}</MenuLink>)}
                  <MenuLink to="/products" onClick={onClose} strong>All gifts</MenuLink>
                </MenuColumn>
                <MenuColumn title="By recipient">
                  {recipients.map(r => <MenuLink key={r.id} to={shopLink.recipient(r.slug)} onClick={onClose}>{r.name}</MenuLink>)}
                </MenuColumn>
                <MenuColumn title="Collections">
                  {highlights.map(h => <MenuLink key={h.id} to={shopLink.highlight(h.slug)} onClick={onClose}>{h.title || h.label}</MenuLink>)}
                </MenuColumn>
                <MenuColumn title="Combos">
                  <MenuLink to="/combos" onClick={onClose}>Gift combos</MenuLink>
                  <MenuLink to="/custom-combo" onClick={onClose}>Build your own combo</MenuLink>
                </MenuColumn>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2 xl:grid-cols-5">
                {occasions.map(o => {
                  const Icon = iconFor(o.icon);
                  return (
                    <Link key={o.id} to={shopLink.occasion(o.slug)} onClick={onClose}
                      className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-theme-paper">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-theme-accent/10 text-theme-accent-dark"><Icon className="h-4 w-4" strokeWidth={1.5} /></span>
                      <span className="truncate text-sm text-gray-700 group-hover:text-theme-ink">{o.name}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const MenuColumn: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div>
    <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-gray-400">{title}</p>
    <ul className="space-y-2">{React.Children.map(children, c => c && <li>{c}</li>)}</ul>
  </div>
);
const MenuLink: React.FC<{ to: string; onClick: () => void; strong?: boolean; children: React.ReactNode }> = ({ to, onClick, strong, children }) => (
  <Link to={to} onClick={onClick} className={`text-sm transition-colors ${strong ? 'font-medium text-theme-ink' : 'text-gray-600 hover:text-theme-ink'}`}>{children}</Link>
);

/* ───────────────────────────── Mobile menu ───────────────────────────── */
const MobileMenu: React.FC<{ open: boolean; onClose: () => void; categories: Category[] }> = ({ open, onClose, categories }) => {
  const [section, setSection] = useState<string | null>('occasions');
  const { user, signOut } = useAuth();
  const { occasions, recipients, highlights } = useShopConfig();
  const groups: { key: string; title: string; links: { to: string; label: string }[] }[] = [
    { key: 'occasions', title: 'Occasions', links: occasions.map(o => ({ to: shopLink.occasion(o.slug), label: o.name })) },
    { key: 'recipient', title: 'Recipients', links: recipients.map(r => ({ to: shopLink.recipient(r.slug), label: r.name })) },
    { key: 'type', title: 'Products', links: [...categories.map(c => ({ to: shopLink.category(c.name), label: c.name })), { to: '/products', label: 'All gifts' }] },
    { key: 'collections', title: 'Collections', links: [...highlights.map(h => ({ to: shopLink.highlight(h.slug), label: h.title || h.label })), { to: '/combos', label: 'Gift combos' }, { to: '/custom-combo', label: 'Build your own combo' }] },
  ].filter(g => g.links.length);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.aside role="dialog" aria-label="Menu"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            className="fixed inset-y-0 right-0 z-[81] flex w-[88%] max-w-sm flex-col overflow-hidden bg-theme-ink text-white">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
              <span className="text-[11px] uppercase tracking-[0.3em] text-theme-festive">Menu</span>
              <button onClick={onClose} aria-label="Close menu" className="-mr-2 rounded-full p-2 hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
            <Link to={user ? '/account' : '/login'} onClick={onClose} className="mx-5 mt-5 flex items-center gap-3 rounded-2xl bg-white/5 p-4">
              {user?.picture ? <img src={user.picture} alt="" className="h-10 w-10 rounded-full" referrerPolicy="no-referrer" /> : <span className="flex h-10 w-10 items-center justify-center rounded-full bg-theme-accent text-theme-on-accent"><User className="h-5 w-5" /></span>}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user ? `Hi, ${user.name?.split(' ')[0] || 'there'}` : 'Sign in with Google'}</p>
                <p className="text-xs text-white/50">{user ? 'Orders, addresses & wishlist' : 'Track orders, save addresses'}</p>
              </div>
              <ChevronRight className="ml-auto h-4 w-4 text-white/40" />
            </Link>
            <nav className="relative flex-1 overflow-y-auto px-5 py-4" data-lenis-prevent>
              {groups.map(g => (
                <div key={g.key} className="border-b border-white/10">
                  <button onClick={() => setSection(section === g.key ? null : g.key)}
                    className="flex w-full items-center justify-between py-4 text-left font-serif text-xl font-light" aria-expanded={section === g.key}>
                    {g.title}
                    <ChevronDown className={`h-5 w-5 text-white/50 transition-transform ${section === g.key ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence initial={false}>
                    {section === g.key && (
                      <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="grid grid-cols-2 gap-2 pb-4">
                          {g.links.map(l => (
                            <li key={l.to}><Link to={l.to} onClick={onClose} className="block rounded-xl bg-white/5 px-3 py-2.5 text-sm text-white/80 active:bg-white/10">{l.label}</Link></li>
                          ))}
                        </div>
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>
              ))}
              <Link to="/track-order" onClick={onClose} className="flex items-center gap-3 py-4 text-white/80"><Package className="h-5 w-5 text-theme-festive" /> Track your order</Link>
            </nav>
            <div className="space-y-2.5 border-t border-white/10 px-5 py-5 text-sm text-white/70">
              <a href={BUSINESS.phoneHref} className="flex items-center gap-3"><Phone className="h-4 w-4 text-theme-festive" /> {BUSINESS.phone}</a>
              <a href={`mailto:${BUSINESS.email}`} className="flex items-center gap-3"><Mail className="h-4 w-4 text-theme-festive" /> {BUSINESS.email}</a>
              {user && (
                <button onClick={async () => { await signOut(); onClose(); }} className="flex items-center gap-3 pt-2 text-red-300">
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};

/* ───────────────────────────── Mobile tab bar ───────────────────────────── */
const MobileTabBar: React.FC<{ onMenu: () => void; onCart: () => void }> = ({ onMenu, onCart }) => {
  const { itemCount } = useCart();
  const { count: wishCount } = useWishlist();
  const tab = 'relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium';
  return (
    <nav aria-label="Quick links"
      className="fixed inset-x-0 bottom-0 z-[55] flex h-[62px] items-stretch border-t border-black/5 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <NavLink to="/" end className={({ isActive }) => `${tab} ${isActive ? 'text-theme-accent-dark' : 'text-gray-500'}`}><HomeIcon className="h-5 w-5" />Home</NavLink>
      <NavLink to="/products" className={({ isActive }) => `${tab} ${isActive ? 'text-theme-accent-dark' : 'text-gray-500'}`}><Grid3X3 className="h-5 w-5" />Shop</NavLink>
      <button onClick={onMenu} className={`${tab} text-gray-500`}><CalendarHeart className="h-5 w-5" />Occasions</button>
      <NavLink to="/wishlist" className={({ isActive }) => `${tab} ${isActive ? 'text-theme-accent-dark' : 'text-gray-500'}`}>
        <Heart className="h-5 w-5" />Wishlist
        {wishCount > 0 && <span className="absolute right-[22%] top-2 h-2 w-2 rounded-full bg-rose-500" />}
      </NavLink>
      <button onClick={onCart} className={`${tab} text-gray-500`} aria-label={`Cart${itemCount ? ` (${itemCount} items)` : ''}`}>
        <ShoppingBag className="h-5 w-5" />Cart
        {itemCount > 0 && <span className="absolute right-[18%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-theme-accent px-1 text-[9px] font-bold text-theme-on-accent">{itemCount}</span>}
      </button>
    </nav>
  );
};

/* ───────────────────────────── Footer ───────────────────────────── */
const Footer: React.FC<{ logo: string | null }> = ({ logo }) => {
  const { theme } = useTheme();
  const { occasions, highlights } = useShopConfig();
  return (
    <footer className="bg-theme-hero-1 text-white">
      <BorderStrip motif={theme.motif} />
      <div className="container mx-auto px-5 pb-28 pt-14 md:px-6 md:pb-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Link to="/" aria-label="GFTD home">
              {logo ? <img src={logo} alt="GFTD" className="h-14 w-auto" /> : <span className="font-serif text-3xl">GFTD</span>}
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/60">
              Personalised mugs, magnets, cushions, totes and gift combos — made to order in {BUSINESS.address.city} and delivered across India.
            </p>
            <div className="mt-6 flex gap-2.5">
              {SOCIALS.map(s => (
                <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/80 transition-colors hover:border-theme-accent hover:bg-theme-accent hover:text-theme-on-accent">
                  {s.icon}
                </a>
              ))}
            </div>
          </div>
          <FooterCol title="Occasions" links={occasions.slice(0, 7).map(o => ({ to: shopLink.occasion(o.slug), label: o.name }))} />
          <FooterCol title="Shop" links={[
            { to: '/products', label: 'All gifts' },
            ...highlights.slice(0, 3).map(h => ({ to: shopLink.highlight(h.slug), label: h.title || h.label })),
            { to: '/combos', label: 'Gift combos' }, { to: '/custom-combo', label: 'Build a combo' }, { to: '/track-order', label: 'Track order' },
          ]} />
          <FooterCol title="Help" links={POLICY_LINKS.filter(l => ['/faq', '/shipping-policy', '/refund-policy', '/contact', '/about'].includes(l.to)).map(l => ({ to: l.to, label: l.label }))} />
          <div className="lg:col-span-2">
            <p className="mb-4 text-[11px] uppercase tracking-[0.25em] text-theme-festive">Contact</p>
            <ul className="space-y-3 text-sm text-white/70">
              <li><a href={BUSINESS.phoneHref} className="flex gap-2.5 hover:text-white"><Phone className="mt-0.5 h-4 w-4 shrink-0" />{BUSINESS.phone}</a></li>
              <li><a href={`mailto:${BUSINESS.email}`} className="flex gap-2.5 hover:text-white"><Mail className="mt-0.5 h-4 w-4 shrink-0" />{BUSINESS.email}</a></li>
              <li className="flex gap-2.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{fullAddress}</li>
            </ul>
          </div>
        </div>
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-8 text-xs text-white/45 md:flex-row">
          <p>© {new Date().getFullYear()} {BUSINESS.name}. All rights reserved.</p>
          <nav aria-label="Legal" className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            {POLICY_LINKS.map(l => <Link key={l.to} to={l.to} className="py-2 hover:text-white md:py-0">{l.label}</Link>)}
            <button onClick={() => window.dispatchEvent(new Event('gftd:cookie-settings'))} className="py-2 hover:text-white md:py-0">Cookie settings</button>
          </nav>
        </div>
      </div>
    </footer>
  );
};
const FooterCol: React.FC<{ title: string; links: { to: string; label: string }[] }> = ({ title, links }) => (
  <div className="lg:col-span-2">
    <p className="mb-4 text-[11px] uppercase tracking-[0.25em] text-theme-festive">{title}</p>
    <ul className="space-y-1 text-sm md:space-y-2.5">
      {links.map(l => <li key={l.to}><Link to={l.to} className="inline-block py-1.5 text-white/65 transition-colors hover:text-white md:py-0">{l.label}</Link></li>)}
    </ul>
  </div>
);

/* ───────────────────────────── Header + page shell ───────────────────────────── */
const Shell: React.FC = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [mega, setMega] = useState<MenuKey>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const { itemCount } = useCart();
  const { count: wishCount } = useWishlist();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { announcement, highlights } = useShopConfig();
  const lenis = useLenis();
  const location = useLocation();
  const isCheckout = location.pathname === '/checkout';

  useEffect(() => {
    publicFetch('/api/logo/active').then((data: any) => {
      if (!data?.logo_url) return;
      setLogo(data.logo_url);
      if (data.favicon_url) {
        let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
        if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
        link.href = data.favicon_url;
      }
    }).catch(() => {});
    publicFetch('/api/categories').then((r: any) => Array.isArray(r) && setCategories(r)).catch(() => {});
  }, []);

  useEffect(() => { setMenuOpen(false); setMega(null); }, [location]);

  // Freeze page scrolling while a drawer is open
  useEffect(() => {
    if (menuOpen || cartOpen) lenis?.stop(); else lenis?.start();
  }, [menuOpen, cartOpen, lenis]);

  const action = 'relative flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-gray-600 transition-colors hover:text-theme-ink';
  const navBtn = (key: MenuKey, label: string) => (
    <button onMouseEnter={() => setMega(key)} onFocus={() => setMega(key)} onClick={() => setMega(mega === key ? null : key)} aria-expanded={mega === key}
      className={`flex h-full items-center gap-1 border-b-2 text-sm font-medium transition-colors ${mega === key ? 'border-theme-accent text-theme-ink' : 'border-transparent text-gray-700 hover:text-theme-ink'}`}>
      {label}<ChevronDown className={`h-4 w-4 transition-transform ${mega === key ? 'rotate-180' : ''}`} />
    </button>
  );
  const navLink = (to: string, label: string) => (
    <NavLink key={to} to={to} onMouseEnter={() => setMega(null)}
      className={({ isActive }) => `flex h-full items-center border-b-2 text-sm font-medium transition-colors ${isActive ? 'border-theme-accent text-theme-ink' : 'border-transparent text-gray-700 hover:text-theme-ink'}`}>
      {label}
    </NavLink>
  );

  return (
    <div className="min-h-screen bg-white">
      {announcement && (
        <div className="bg-theme-ink px-4 py-2 text-center text-[12px] font-medium text-white">{announcement}</div>
      )}

      <header className="sticky top-0 z-[60] border-b border-gray-100 bg-white/95 backdrop-blur-xl" onMouseLeave={() => setMega(null)}>
        <div className="container mx-auto flex h-16 items-center gap-3 px-4 md:h-[76px] md:gap-8 md:px-6">
          <button onClick={() => setMenuOpen(true)} className="-ml-1 rounded-lg p-2 text-gray-700 md:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <Link to="/" className="flex shrink-0 items-center" aria-label="GFTD home">
            {logo
              ? <img src={logo} alt="GFTD" className="h-10 w-auto md:h-14" onError={() => setLogo(null)} />
              : <span className="font-serif text-3xl tracking-tight text-theme-ink">GFTD</span>}
          </Link>

          <SearchBox className="hidden max-w-2xl flex-1 md:block" />

          <div className="ml-auto flex items-center gap-1 md:gap-3">
            <Link to="/track-order" className={`${action} hidden lg:flex`}><Package className="h-5 w-5" />Track</Link>
            <Link to="/wishlist" className={`${action} hidden md:flex`}>
              <Heart className="h-5 w-5" />Wishlist
              {wishCount > 0 && <span className="absolute right-1 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">{wishCount}</span>}
            </Link>
            {user ? (
              <div className="group relative">
                <Link to="/account" className={action} aria-haspopup="menu" aria-label="My account">
                  {user.picture ? <img src={user.picture} alt="" className="h-5 w-5 rounded-full" referrerPolicy="no-referrer" /> : <User className="h-5 w-5" />}
                  <span className="hidden max-w-[72px] truncate md:block">{user.name?.split(' ')[0] || 'Account'}</span>
                </Link>
                <div role="menu" className="invisible absolute right-0 top-full z-[70] w-52 pt-2 opacity-0 transition-all group-focus-within:visible group-focus-within:opacity-100 md:group-hover:visible md:group-hover:opacity-100">
                  <div className="rounded-xl bg-white p-1.5 shadow-xl ring-1 ring-black/5">
                    <p className="truncate px-3 py-2 text-xs text-gray-500">{user.email}</p>
                    {[['/account?tab=orders', 'My orders'], ['/account?tab=addresses', 'Addresses'], ['/wishlist', 'Wishlist'], ['/account?tab=profile', 'Profile']].map(([to, label]) => (
                      <Link key={to} to={to} role="menuitem" className="block rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">{label}</Link>
                    ))}
                    <button role="menuitem" onClick={async () => { await signOut(); navigate('/'); }} className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-gray-100 px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">
                      <LogOut className="h-4 w-4" />Sign out
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <Link to="/login" className={action} aria-label="Sign in"><User className="h-5 w-5" /><span className="hidden md:block">Sign in</span></Link>
            )}
            <button onClick={() => setCartOpen(true)} className={action} aria-label={`Open cart${itemCount ? ` (${itemCount} items)` : ''}`}>
              <ShoppingBag className="h-5 w-5" /><span className="hidden md:block">Cart</span>
              {itemCount > 0 && (
                <motion.span key={itemCount} initial={{ scale: 0.4 }} animate={{ scale: 1 }}
                  className="absolute right-0.5 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-theme-accent px-1 text-[9px] font-bold text-theme-on-accent">
                  {itemCount}
                </motion.span>
              )}
            </button>
          </div>
        </div>

        {/* Phones: search on its own row */}
        <div className="px-4 pb-3 md:hidden"><SearchBox /></div>

        {/* Desktop: shop navigation row */}
        <nav className="hidden border-t border-gray-100 md:block" aria-label="Main">
          <div className="container mx-auto flex h-11 items-stretch gap-8 px-6">
            {navBtn('shop', 'Shop all')}
            {navBtn('occasions', 'Occasions')}
            {highlights.slice(0, 3).map(h => navLink(shopLink.highlight(h.slug), h.title || h.label))}
            {navLink('/combos', 'Gift combos')}
            {navLink('/custom-combo', 'Build a combo')}
          </div>
        </nav>
        {theme.motif === 'lalpaar' && <BorderStrip motif="lalpaar" className="!h-1.5" />}
        <MegaMenu open={mega} categories={categories} onClose={() => setMega(null)} />
      </header>

      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} categories={categories} />

      <main className="min-h-[60vh]"><Outlet /></main>

      <Footer logo={logo} />

      <CartDrawer isOpen={cartOpen} onClose={() => setCartOpen(false)} />
      {!isCheckout && <MobileTabBar onMenu={() => setMenuOpen(true)} onCart={() => setCartOpen(true)} />}
      <CookieConsent />
      <Popup />
      <PurchaseToast />
    </div>
  );
};

/** Shop pages: smooth scrolling + header, menus and footer */
const Layout: React.FC = () => (
  <SmoothScroll>
    <Shell />
  </SmoothScroll>
);

export default Layout;
