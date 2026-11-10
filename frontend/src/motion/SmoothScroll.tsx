import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import { useLocation } from 'react-router-dom';
import { gsap, ScrollTrigger, prefersReducedMotion } from './gsap';

/**
 * Buttery page scrolling (Lenis) kept in step with GSAP ScrollTrigger.
 * Phones keep their native touch scrolling (already smooth, and best for battery);
 * the eased scrolling applies to mouse wheels and trackpads.
 * Scroll areas inside modals/drawers scroll normally: mark them with data-lenis-prevent
 * (anything inside role="dialog" is skipped automatically).
 */
const LenisContext = createContext<Lenis | null>(null);
export const useLenis = () => useContext(LenisContext);

export const SmoothScroll: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lenis, setLenis] = useState<Lenis | null>(null);
  const location = useLocation();
  const first = useRef(true);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const l = new Lenis({
      duration: 1.15,
      easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      prevent: node => !!node.closest?.('[role="dialog"], [data-lenis-prevent]'),
    });
    l.on('scroll', ScrollTrigger.update);
    const raf = (time: number) => l.raf(time * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);
    setLenis(l);
    return () => { gsap.ticker.remove(raf); l.destroy(); setLenis(null); };
  }, []);

  // New page → start at the top, and let ScrollTrigger measure the new layout
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (location.hash) return;
    if (lenis) lenis.scrollTo(0, { immediate: true, force: true }); else window.scrollTo(0, 0);
    const id = window.setTimeout(() => ScrollTrigger.refresh(), 120);
    return () => window.clearTimeout(id);
  }, [location.pathname, lenis]);

  return <LenisContext.Provider value={lenis}>{children}</LenisContext.Provider>;
};
