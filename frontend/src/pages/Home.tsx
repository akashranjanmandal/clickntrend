import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { publicFetch } from '../utils/api';
import { useSeo } from '../utils/seo';
import { Product, Category, HeroContent, Combo } from '../types';
import { Occasion, Recipient, HighlightTag, ShowcaseItem, HomeSection, shopLink } from '../content/catalog';
import ProductCard from '../components/ProductCard';
import ComboCard from '../components/ComboCard';
import CinematicHero from '../components/home/CinematicHero';
import { SectionHeading, Rail, OccasionGrid, FestivalSpotlight, RecipientRow, ReviewWall, FeaturedReview } from '../components/home/Sections';
import Reveal from '../motion/Reveal';
import { useTheme } from '../themes/ThemeContext';
import { useShopConfig } from '../context/ShopConfigContext';
import { ScrollTrigger } from '../motion/gsap';
import { categoryIcon } from '../content/icons';

interface MerchHome {
  sections: Record<string, ShowcaseItem[]>;
  highlights: HighlightTag[];
  occasions: Occasion[];
  spotlight: (Occasion & { items: ShowcaseItem[] }) | null;
  recipients: Recipient[];
}

/**
 * Home page. The sections, their order, wording and visibility are set in the admin panel
 * (Shop setup → Home page); products appear through the admin's tags and occasions.
 */
const Home: React.FC = () => {
  useSeo({ path: '/' });
  const { theme } = useTheme();
  const { home_sections } = useShopConfig();
  const [heroes, setHeroes] = useState<HeroContent[] | null>(null);
  const [merch, setMerch] = useState<MerchHome | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [reviews, setReviews] = useState<FeaturedReview[]>([]);

  useEffect(() => {
    publicFetch('/api/hero').then((h: any) => setHeroes(Array.isArray(h) ? h.filter((x: HeroContent) => x.is_active !== false) : [])).catch(() => setHeroes([]));
    publicFetch('/api/products').then((p: any) => Array.isArray(p) && setProducts(p)).catch(() => {});
    publicFetch('/api/combos').then((c: any) => setCombos(Array.isArray(c) ? c : c?.data || [])).catch(() => {});
    publicFetch('/api/categories').then((c: any) => Array.isArray(c) && setCategories(c)).catch(() => {});
    publicFetch('/api/reviews/featured').then((r: any) => Array.isArray(r) && setReviews(r)).catch(() => {});
  }, []);

  // Sections + the festival collection for the theme on screen (also for admin previews)
  useEffect(() => {
    publicFetch(`/api/merch/home?theme=${theme.id}`).then(setMerch).catch(() => {});
  }, [theme.id]);

  // Pinned sections measure the page; re-measure once content has arrived
  useEffect(() => {
    const id = window.setTimeout(() => ScrollTrigger.refresh(), 300);
    return () => window.clearTimeout(id);
  }, [merch, products.length, combos.length, heroes, home_sections]);

  const productById = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);
  const comboById = useMemo(() => new Map(combos.map(c => [c.id, c])), [combos]);
  const cards = (items: ShowcaseItem[] = []) => items
    .map(i => i.kind === 'product'
      ? productById.has(i.id) && <ProductCard key={`p${i.id}`} product={productById.get(i.id)!} />
      : comboById.has(i.id) && <ComboCard key={`c${i.id}`} combo={comboById.get(i.id)!} />)
    .filter(Boolean) as React.ReactElement[];

  const categoryCounts = useMemo(() => {
    const m: Record<string, number> = {};
    products.forEach(p => (p.categories || []).forEach((c: any) => { if (c?.id) m[c.id] = (m[c.id] || 0) + 1; }));
    return m;
  }, [products]);

  /** One block per admin section id */
  const render = (s: HomeSection): React.ReactNode => {
    const heading = (to: string, light = false) => <SectionHeading eyebrow={s.eyebrow} title={s.title} text={s.text} link={{ to, label: s.link_label }} light={light} />;
    switch (s.id) {
      case 'occasions':
        return !!merch?.occasions.length && (
          <section key={s.id} className="bg-theme-paper py-16 md:py-24">
            <div className="container mx-auto px-5">{heading('/products')}<OccasionGrid occasions={merch.occasions} spotlightSlug={merch.spotlight?.slug} /></div>
          </section>
        );
      case 'spotlight': {
        const sp = merch?.spotlight;
        const items = cards(sp?.items);
        return sp && items.length >= 2 && (
          <FestivalSpotlight key={s.id} title={(s.title || '{occasion} gifts').replace('{occasion}', sp.name)} text={sp.description}
            link={{ to: shopLink.occasion(sp.slug), label: s.link_label }}>{items}</FestivalSpotlight>
        );
      }
      case 'categories':
        return categories.length > 0 && (
          <section key={s.id} className="container mx-auto px-5 py-16 md:py-24">
            {heading('/products')}
            <Reveal stagger={0.05} deps={[categories.length]} className="grid grid-cols-3 gap-3 sm:gap-4 lg:grid-cols-6">
              {categories.map(c => {
                const Icon = categoryIcon(c.name);
                const img = (c as any).image_url as string | undefined;
                return (
                  <Link key={c.id} to={shopLink.category(c.name)} className="group block text-center">
                    <div className="relative aspect-square overflow-hidden rounded-2xl bg-theme-paper ring-1 ring-theme-ink/5 transition-shadow duration-300 group-hover:shadow-lg">
                      {img
                        ? <img src={img} alt="" loading="lazy" className="h-full w-full object-contain p-[18%] transition-transform duration-700 group-hover:scale-105" />
                        : <div className="flex h-full w-full items-center justify-center"><Icon className="h-10 w-10 text-theme-accent-dark md:h-12 md:w-12" strokeWidth={1.2} /></div>}
                    </div>
                    <p className="mt-2.5 text-sm font-medium text-theme-ink md:text-base">{c.name}</p>
                    <p className="text-xs text-gray-500">{categoryCounts[c.id] ? `${categoryCounts[c.id]} products` : 'Explore'}</p>
                  </Link>
                );
              })}
            </Reveal>
          </section>
        );
      case 'recipients':
        return !!merch?.recipients.length && (
          <section key={s.id} className="container mx-auto px-5 py-16 md:py-24">{heading('/products')}<RecipientRow recipients={merch.recipients} /></section>
        );
      case 'combos':
        return (
          <section key={s.id} className="bg-theme-paper py-16 md:py-24">
            <div className="container mx-auto px-5">
              {heading('/combos')}
              {(() => {
                // Admin's picks for this row (in order), else every combo
                const picked = s.items?.length ? cards(s.items.map(i => ({ ...i } as ShowcaseItem))) : combos.slice(0, 10).map(c => <ComboCard key={c.id} combo={c} />);
                return picked.length > 0 && <Rail>{picked}</Rail>;
              })()}
              <Link to="/custom-combo" className="group mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl bg-theme-ink p-6 text-white md:flex-row md:items-center md:p-8">
                <div>
                  <h3 className="font-serif text-2xl font-light md:text-3xl">Build your own combo</h3>
                  <p className="mt-1 text-sm text-white/70">Pick any gifts — the more you add, the more you save.</p>
                </div>
                <span className="inline-flex items-center gap-2 rounded-full bg-theme-accent px-6 py-3 text-sm font-semibold text-theme-on-accent transition-transform group-hover:scale-105">
                  Start building <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            </div>
          </section>
        );
      case 'reviews':
        return reviews.length > 0 && (
          <section key={s.id} className="container mx-auto px-5 py-16 md:py-24">{heading('/products')}<ReviewWall reviews={reviews} /></section>
        );
      default: {
        // A highlight-tag rail (bestseller, new, trending, featured, limited — or any tag the admin adds)
        const items = cards(merch?.sections[s.id]);
        if (!items.length) return null;
        const dark = s.id === 'trending';
        return (
          <section key={s.id} className={dark ? 'bg-theme-ink py-16 text-white md:py-24' : 'py-16 md:py-24'}>
            <div className="container mx-auto px-5">{heading(shopLink.highlight(s.id), dark)}<Rail light={dark}>{items}</Rail></div>
          </section>
        );
      }
    }
  };

  // Highlight tags the admin created after the defaults get a rail too (after the configured sections)
  const sections: HomeSection[] = [
    ...home_sections,
    ...(merch?.highlights || [])
      .filter(h => !home_sections.some(s => s.id === h.slug))
      .map(h => ({ id: h.slug, visible: true, eyebrow: h.label, title: h.title || h.label, link_label: 'See all' })),
  ];

  return (
    <div className="overflow-x-clip bg-white">
      <CinematicHero heroes={heroes} />
      {sections.filter(s => s.visible).map(render)}
    </div>
  );
};

export default Home;
