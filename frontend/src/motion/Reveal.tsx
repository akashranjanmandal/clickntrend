import React, { useRef } from 'react';
import { gsap, useGSAP, prefersReducedMotion } from './gsap';

type Effect = 'up' | 'fade' | 'scale' | 'left' | 'right' | 'clip';

interface RevealProps extends React.HTMLAttributes<HTMLElement> {
  as?: keyof JSX.IntrinsicElements;
  effect?: Effect;
  delay?: number;
  /** Animate the direct children one after another instead of the block as a whole */
  stagger?: number;
  /** Re-run when these change (e.g. pass the list length once products arrive) */
  deps?: any[];
  children: React.ReactNode;
}

const FROM: Record<Effect, gsap.TweenVars> = {
  up: { y: 48, opacity: 0 },
  fade: { opacity: 0 },
  scale: { scale: 0.92, opacity: 0 },
  left: { x: -60, opacity: 0 },
  right: { x: 60, opacity: 0 },
  clip: { clipPath: 'inset(0 0 100% 0)', y: 24 },
};

/** Content that eases into view as it scrolls onto the screen (once). */
export default function Reveal({ as = 'div', effect = 'up', delay = 0, stagger, deps = [], children, ...rest }: RevealProps) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const targets = stagger ? Array.from(el.children) : el;
    if (stagger && !(targets as Element[]).length) return;
    gsap.from(targets, {
      ...FROM[effect],
      duration: 1,
      delay,
      ease: 'power3.out',
      stagger: stagger || 0,
      clearProps: 'transform,opacity,clipPath',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  }, { scope: ref, dependencies: deps });

  const Tag = as as any;
  return <Tag ref={ref} {...rest}>{children}</Tag>;
}
