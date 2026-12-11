import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { HeroContent } from '../../types';
import { useTheme } from '../../themes/ThemeContext';
import { useShipping } from '../../context/ShopConfigContext';
import ThemeParticles from '../../themes/ThemeParticles';
import { gsap, useGSAP, prefersReducedMotion } from '../../motion/gsap';

const SLIDE_MS = 6500;
const ease = [0.22, 1, 0.36, 1] as const;

/** Headline that rises in word by word */
const SplitTitle: React.FC<{ text: string }> = ({ text }) => (
  <h1 className="font-serif text-[2.4rem] font-light leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl">
    {text.split(' ').map((w, i) => (
      <span key={`${w}-${i}`} className="mr-[0.22em] inline-block overflow-hidden pb-[0.08em] align-bottom">
        <motion.span className="inline-block" initial={{ y: '110%' }} animate={{ y: 0 }} exit={{ y: '-110%' }}
          transition={{ duration: 0.9, delay: 0.15 + i * 0.07, ease }}>
          {w}
        </motion.span>
      </span>
    ))}
  </h1>
);

const ctaHref = (link?: string) => (link && (link.startsWith('/') || link.startsWith('http')) ? link : '/products');
const CtaLink: React.FC<{ to?: string; className: string; children: React.ReactNode }> = ({ to, className, children }) => {
  const href = ctaHref(to);
  return href.startsWith('http')
    ? <a href={href} className={className} target="_blank" rel="noopener noreferrer">{children}</a>
    : <Link to={href} className={className}>{children}</Link>;
};

/**
 * Full-screen hero. Every word, image and button comes from the admin Hero manager;
 * the festival theme only adds the colour wash, artwork, particles and greeting.
 */
/** heroes = null while loading (the frame shows, the words wait for the admin content) */
export default function CinematicHero({ heroes }: { heroes: HeroContent[] | null }) {
  const { theme, effects } = useTheme();
  const { freeAbove, charge } = useShipping();
  // {free_above} / {charge} in hero text follow the shipping settings (Admin → Payments & COD)
  const fill = (t: string) => t.replace(/\{free_above\}/g, String(freeAbove)).replace(/\{charge\}/g, String(charge));
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const root = useRef<HTMLElement>(null);
  const progress = useRef<HTMLSpanElement[]>([]);
  const slides = heroes || [];
  const hero = slides[index];

  const go = useCallback((i: number) => setIndex((i + slides.length) % Math.max(slides.length, 1)), [slides.length]);

  // Story-style progress bars drive the slideshow
  useEffect(() => {
    if (slides.length < 2) return;
    const bar = progress.current[index];
    if (!bar) return;
    const tween = gsap.fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: SLIDE_MS / 1000, ease: 'none', onComplete: () => go(index + 1) });
    progress.current.forEach((b, i) => { if (b && i !== index) gsap.set(b, { scaleX: i < index ? 1 : 0 }); });
    if (paused) tween.pause();
    const onVis = () => (document.hidden ? tween.pause() : !paused && tween.resume());
    document.addEventListener('visibilitychange', onVis);
    return () => { tween.kill(); document.removeEventListener('visibilitychange', onVis); };
  }, [index, paused, slides.length, go]);

  // Scroll: the media drifts slower than the page and the words lift away
  useGSAP(() => {
    if (prefersReducedMotion() || !root.current) return;
    const st = { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true };
    gsap.to('[data-hero-media]', { yPercent: 18, scale: 1.08, ease: 'none', scrollTrigger: st });
    gsap.to('[data-hero-copy]', { yPercent: -30, opacity: 0, ease: 'none', scrollTrigger: { ...st, end: '70% top' } });
  }, { scope: root });

  const align = hero?.content_alignment === 'center' ? 'items-center text-center' : hero?.content_alignment === 'right' ? 'items-end text-right' : 'items-start text-left';

  return (
    <section ref={root} className="relative flex h-[64svh] min-h-[440px] items-end overflow-hidden bg-theme-hero-1 text-theme-hero-ink md:h-[min(76vh,720px)]"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} aria-roledescription="carousel">
      {/* Media */}
      <div data-hero-media className="absolute inset-0 will-change-transform">
        <AnimatePresence mode="sync">
          {hero && (
            <motion.div key={hero.id} className="absolute inset-0"
              initial={{ opacity: 0, scale: 1.12 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              transition={{ opacity: { duration: 1.1 }, scale: { duration: SLIDE_MS / 1000 + 1, ease: 'linear' } }}>
              {hero.media_type === 'video' ? (
                <video className="h-full w-full object-cover" src={hero.media_url} poster={hero.video_poster_url}
                  autoPlay muted playsInline loop={hero.loop !== false} preload="metadata" />
              ) : (
                <img className="h-full w-full object-cover" src={hero.media_url} alt="" fetchPriority={index === 0 ? 'high' : 'auto'} decoding="async" />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Festival colour wash */}
      <div className="absolute inset-0 bg-gradient-to-t from-theme-hero-1 via-theme-hero-1/55 to-theme-hero-1/10" />
      <div className="absolute inset-0 bg-gradient-to-r from-theme-hero-2/70 via-transparent to-transparent" />
      {effects.particles && <ThemeParticles key={theme.id} kind={theme.particles} mode="hero" />}

      {/* Words */}
      <div data-hero-copy className={`container relative mx-auto flex flex-col px-5 pb-20 md:px-8 md:pb-24 ${align}`}>
        <AnimatePresence mode="wait">
          {hero ? (
            <motion.div key={hero.id} className={`flex max-w-4xl flex-col ${align}`} exit={{ opacity: 0, transition: { duration: 0.35 } }}>
              {hero.eyebrow && (
                <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
                  className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-[11px] font-medium uppercase tracking-[0.25em] backdrop-blur">
                  <span className="h-1.5 w-1.5 rounded-full bg-theme-accent" />{hero.eyebrow}
                </motion.span>
              )}
              <SplitTitle text={hero.title} />
              {hero.subtitle && (
                <motion.p initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.55, ease }}
                  className="mt-5 max-w-xl text-base leading-relaxed text-white/80 md:text-lg">{fill(hero.subtitle)}</motion.p>
              )}
              <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.7, ease }}
                className="mt-8 flex flex-wrap gap-3">
                {hero.cta_text && (
                  <CtaLink to={hero.cta_link} className="group inline-flex items-center gap-2 rounded-full bg-theme-accent px-7 py-3.5 text-sm font-semibold text-theme-on-accent shadow-xl shadow-black/20 transition-transform hover:scale-[1.04] active:scale-95">
                    {hero.cta_text}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </CtaLink>
                )}
                {hero.secondary_cta_text && (
                  <CtaLink to={hero.secondary_cta_link} className="inline-flex items-center gap-2 rounded-full border border-white/40 px-7 py-3.5 text-sm font-medium text-white backdrop-blur transition-colors hover:bg-white/10">
                    {hero.secondary_cta_text}
                  </CtaLink>
                )}
              </motion.div>
              {!!hero.highlights?.length && (
                <motion.ul initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.95 }} className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/70">
                  {hero.highlights.slice(0, 4).map(h => <li key={h} className="flex items-center gap-2"><span className="h-1 w-1 rounded-full bg-theme-accent-light" />{fill(h)}</li>)}
                </motion.ul>
              )}
            </motion.div>
          ) : heroes === null ? null : (
            <motion.div key="theme" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`flex max-w-4xl flex-col ${align}`}>
              <SplitTitle text={theme.greeting} />
              <Link to="/products" className="mt-8 inline-flex w-fit items-center gap-2 rounded-full bg-theme-accent px-7 py-3.5 text-sm font-semibold text-theme-on-accent">Explore gifts <ArrowRight className="h-4 w-4" /></Link>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Story progress + controls */}
      {slides.length > 1 && (
        <div className="absolute inset-x-0 bottom-8 z-10">
          <div className="container mx-auto flex items-center gap-4 px-5 md:px-8">
            <div className="flex flex-1 gap-2">
              {slides.map((s, i) => (
                <button key={s.id} onClick={() => go(i)} aria-label={`Show slide ${i + 1}`} className="group h-6 flex-1 py-2.5">
                  <span className="relative block h-[3px] overflow-hidden rounded-full bg-white/25">
                    <span ref={el => { if (el) progress.current[i] = el; }} className="absolute inset-0 origin-left scale-x-0 rounded-full bg-white" />
                  </span>
                </button>
              ))}
            </div>
            <button onClick={() => setPaused(p => !p)} aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 text-white backdrop-blur hover:bg-white/10">
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          </div>
        </div>
      )}
      {slides.length <= 1 && (
        <div className="absolute bottom-8 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-white/60 md:flex">
          Scroll
          <span className="relative h-12 w-px overflow-hidden bg-white/20"><span className="absolute inset-x-0 top-0 h-1/2 animate-[scrollcue_1.8s_ease-in-out_infinite] bg-white" /></span>
        </div>
      )}
    </section>
  );
}
