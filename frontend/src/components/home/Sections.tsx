import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Star, Quote } from 'lucide-react';
import { gsap, useGSAP, prefersReducedMotion } from '../../motion/gsap';
import Reveal from '../../motion/Reveal';
import { useTheme } from '../../themes/ThemeContext';
import ThemeParticles from '../../themes/ThemeParticles';
import { BorderStrip } from '../../themes/ThemeArt';
import { Occasion, Recipient, shopLink } from '../../content/catalog';
import { iconFor } from '../../content/icons';

/* ───────────── Section heading ───────────── */
export const SectionHeading: React.FC<{ eyebrow?: string; title?: string; text?: string; link?: { to: string; label?: string }; light?: boolean }> = ({ eyebrow, title, text, link, light }) => (
  <div className="mb-8 flex flex-col gap-4 md:mb-12 md:flex-row md:items-end md:justify-between">
    <Reveal effect="up" className="max-w-2xl">
      {eyebrow && <p className={`mb-3 text-[11px] font-semibold uppercase tracking-[0.3em] ${light ? 'text-theme-festive' : 'text-theme-accent-dark'}`}>{eyebrow}</p>}
      {title && <h2 className={`font-serif text-3xl font-light leading-[1.1] md:text-5xl ${light ? 'text-white' : 'text-theme-ink'}`}>{title}</h2>}
      {text && <p className={`mt-3 text-base leading-relaxed ${light ? 'text-white/70' : 'text-gray-600'}`}>{text}</p>}
    </Reveal>
    {link?.label && (
      <Link to={link.to} className={`group inline-flex w-fit shrink-0 items-center gap-2 self-start border-b pb-1 md:self-auto text-sm font-medium ${light ? 'border-white/40 text-white' : 'border-theme-ink/30 text-theme-ink'}`}>
        {link.label}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
      </Link>
    )}
  </div>
);

/* ───────────── Horizontal rail (swipe on phones, arrows on desktop) ───────────── */
export const Rail: React.FC<{ children: React.ReactNode[]; itemClass?: string; light?: boolean }> = ({ children, itemClass = 'w-[72vw] sm:w-[46vw] md:w-[300px] lg:w-[320px]', light }) => {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });
  return (
    <div className="relative">
      <div ref={ref} className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-5 px-5 pb-4 md:gap-6">
        {children.map((c, i) => (
          <Reveal key={i} effect="up" delay={Math.min(i, 5) * 0.06} className={`shrink-0 snap-start ${itemClass}`}>{c}</Reveal>
        ))}
      </div>
      {children.length > 3 && (
        <div className="mt-2 hidden justify-end gap-2 md:flex">
          {([-1, 1] as const).map(d => (
            <button key={d} onClick={() => scroll(d)} aria-label={d < 0 ? 'Previous' : 'Next'}
              className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${light ? 'border-white/25 text-white hover:bg-white hover:text-theme-ink' : 'border-theme-ink/15 text-theme-ink hover:bg-theme-ink hover:text-white'}`}>
              {d < 0 ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* ───────────── Shop by occasion ───────────── */
export const OccasionGrid: React.FC<{ occasions: Occasion[]; spotlightSlug?: string | null }> = ({ occasions, spotlightSlug }) => {
  // Festival in season first, then occasions that have gifts (admin order otherwise)
  const list = [...occasions].sort((a, b) =>
    Number(b.slug === spotlightSlug) - Number(a.slug === spotlightSlug) || Number(!!b.item_count) - Number(!!a.item_count) || a.display_order - b.display_order
  ).slice(0, 8);
  if (!list.length) return null;
  return (
    <Reveal stagger={0.05} deps={[list.length]} className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
      {list.map(o => {
        const Icon = iconFor(o.icon);
        return (
          <Link key={o.id} to={shopLink.occasion(o.slug)}
            className="group relative flex aspect-[5/4] flex-col justify-between overflow-hidden rounded-2xl bg-theme-ink p-4 text-white md:aspect-[4/3] md:p-6">
            {o.image_url && o.image_fit === 'contain' ? (
              <>
                <div className="absolute inset-0 bg-gradient-to-br from-theme-hero-2 to-theme-ink" />
                <img src={o.image_url} alt="" loading="lazy" className="absolute right-4 top-4 h-1/2 w-1/2 object-contain opacity-90 transition-transform duration-700 group-hover:scale-105 md:right-6 md:top-6" />
              </>
            ) : o.image_url ? (
              <>
                <img src={o.image_url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              </>
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-theme-hero-2 to-theme-ink" />
            )}
            <span className="relative flex h-10 w-10 items-center justify-center rounded-full border border-theme-festive/50 text-theme-festive transition-colors duration-500 group-hover:border-theme-festive group-hover:bg-theme-festive group-hover:text-theme-ink">
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </span>
            <div className="relative">
              <p className="font-serif text-xl font-light leading-tight md:text-2xl">{o.name}</p>
              <span className="mt-1 inline-flex items-center gap-1 text-xs text-white/65 transition-all group-hover:gap-2 group-hover:text-white">
                {o.item_count ? `${o.item_count} gift${o.item_count === 1 ? '' : 's'}` : 'Explore'} <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </Link>
        );
      })}
    </Reveal>
  );
};

/* ───────────── Festival collection: horizontal, pinned on desktop ───────────── */
export const FestivalSpotlight: React.FC<{ title: string; text?: string | null; link: { to: string; label?: string }; children: React.ReactNode[] }> = ({ title, text, link, children }) => {
  const { theme, effects } = useTheme();
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (prefersReducedMotion() || !track.current || !section.current) return;
    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px)', () => {
      const distance = () => Math.max(0, track.current!.scrollWidth - window.innerWidth + 80);
      if (distance() < 50) return;
      gsap.to(track.current, {
        x: () => -distance(), ease: 'none',
        scrollTrigger: { trigger: section.current, start: 'top top', end: () => `+=${distance()}`, scrub: 0.8, pin: true, invalidateOnRefresh: true },
      });
    });
    return () => mm.revert();
  }, { scope: section, dependencies: [children.length] });

  return (
    <section ref={section} className="relative overflow-hidden bg-gradient-to-br from-theme-hero-1 via-theme-hero-2 to-theme-hero-3 py-16 text-white lg:flex lg:h-screen lg:items-center lg:py-0">
      <BorderStrip motif={theme.motif} className="absolute inset-x-0 top-0" />
      {effects.particles && <ThemeParticles key={theme.id} kind={theme.particles} mode="hero" className="opacity-60" />}
      <div ref={track} className="no-scrollbar relative flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 lg:snap-none lg:gap-8 lg:overflow-visible lg:px-[6vw]">
        <div className="flex w-[78vw] shrink-0 snap-start flex-col justify-center sm:w-[50vw] lg:w-[30vw]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-theme-festive">{theme.name}</p>
          <h2 className="mt-3 font-serif text-4xl font-light leading-[1.05] md:text-6xl">{title}</h2>
          {text && <p className="mt-4 max-w-sm text-white/75">{text}</p>}
          {link.label && (
            <Link to={link.to} className="mt-8 inline-flex w-fit items-center gap-2 rounded-full bg-theme-accent px-6 py-3 text-sm font-semibold text-theme-on-accent transition-transform hover:scale-105">
              {link.label} <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
        {children.map((c, i) => <div key={i} className="w-[72vw] shrink-0 snap-start sm:w-[42vw] lg:w-[300px] lg:self-center">{c}</div>)}
      </div>
    </section>
  );
};

/* ───────────── Shop by recipient ───────────── */
export const RecipientRow: React.FC<{ recipients: Recipient[] }> = ({ recipients }) => (
  <Reveal stagger={0.05} deps={[recipients.length]} className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0 lg:grid-cols-7">
    {recipients.map(r => {
      const Icon = iconFor(r.icon);
      return (
        <Link key={r.id} to={shopLink.recipient(r.slug)}
          className="group flex w-36 shrink-0 snap-start flex-col items-center rounded-2xl border border-theme-ink/10 bg-white px-3 py-6 text-center transition-colors duration-300 hover:border-theme-ink hover:bg-theme-ink md:w-auto">
          {r.image_url
            ? <img src={r.image_url} alt="" loading="lazy" className={`h-16 w-16 rounded-full ${r.image_fit === 'contain' ? 'bg-white object-contain p-2.5 ring-1 ring-black/5' : 'object-cover'}`} />
            : <span className="flex h-14 w-14 items-center justify-center rounded-full bg-theme-accent/10 text-theme-accent-dark transition-colors duration-300 group-hover:bg-theme-accent group-hover:text-theme-on-accent">
                <Icon className="h-6 w-6" strokeWidth={1.5} />
              </span>}
          <p className="mt-4 text-sm font-medium text-theme-ink transition-colors group-hover:text-white">{r.name}</p>
          <p className="mt-0.5 text-xs text-gray-500 transition-colors group-hover:text-white/60">{r.item_count ? `${r.item_count} gifts` : 'Explore'}</p>
        </Link>
      );
    })}
  </Reveal>
);

/* ───────────── Real approved reviews only ───────────── */
export interface FeaturedReview { id: string; user_name: string; rating: number; comment: string; product_id: string; product_name: string; image_url?: string }

export const ReviewWall: React.FC<{ reviews: FeaturedReview[] }> = ({ reviews }) => (
  <Rail itemClass="w-[82vw] sm:w-[60vw] md:w-[380px]">
    {reviews.map(r => (
      <figure key={r.id} className="flex h-full flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-black/5">
        <Quote className="h-6 w-6 text-theme-accent" />
        <div className="mt-3 flex gap-0.5">{Array.from({ length: 5 }, (_, i) => <Star key={i} className={`h-4 w-4 ${i < r.rating ? 'fill-theme-accent text-theme-accent' : 'text-gray-200'}`} />)}</div>
        <blockquote className="mt-3 line-clamp-5 flex-1 text-base leading-relaxed text-theme-ink">“{r.comment}”</blockquote>
        <figcaption className="mt-5 flex items-center gap-3 border-t border-gray-100 pt-4">
          {r.image_url && <img src={r.image_url} alt="" className="h-10 w-10 rounded-lg object-cover" loading="lazy" />}
          <div className="min-w-0">
            <p className="text-sm font-medium text-theme-ink">{r.user_name}</p>
            <Link to={`/product/${r.product_id}`} className="block truncate text-xs text-gray-500 hover:text-theme-accent-dark">{r.product_name}</Link>
          </div>
        </figcaption>
      </figure>
    ))}
  </Rail>
);
