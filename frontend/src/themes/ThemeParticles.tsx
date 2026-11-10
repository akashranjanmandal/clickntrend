import React, { useEffect, useRef } from 'react';
import { ParticleKind, themeColour } from './themes';

/**
 * Festival particles on one canvas: shiuli flowers, diya embers, snow, confetti…
 * Light on phones (fewer particles), paused when the tab is hidden, off for "reduce motion".
 */
interface Props {
  kind: ParticleKind;
  /** 'page' = fixed over the whole site (sparse); 'hero' = fills its parent (denser) */
  mode?: 'page' | 'hero';
  className?: string;
}

interface P { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; a: number; phase: number; colour: string; }

const RISING: ParticleKind[] = ['embers'];
const TWINKLING: ParticleKind[] = ['stars', 'sparkle'];

export default function ThemeParticles({ kind, mode = 'page', className = '' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0, h = 0;
    const resize = () => {
      const box = mode === 'page' ? { width: window.innerWidth, height: window.innerHeight } : canvas.parentElement!.getBoundingClientRect();
      w = box.width; h = box.height;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const mobile = window.innerWidth < 768;
    const base = mode === 'page' ? (mobile ? 8 : 16) : (mobile ? 12 : 26);
    const count = kind === 'gulal' ? Math.round(base * 0.6) : base;

    const accent = themeColour('accent'), light = themeColour('accent-light'), festive = themeColour('festive'), wine = themeColour('wine');
    const palette: Record<ParticleKind, string[]> = {
      sparkle: [accent, light, festive],
      shiuli: ['#FFFFFF'],
      embers: ['#FFB347', '#FFD166', '#FF8C1A'],
      marigold: ['#FF9F1C', '#FFB703', '#F48C06'],
      snow: ['#FFFFFF'],
      confetti: [accent, light, festive, wine, '#FFFFFF'],
      palash: ['#E85D04', '#F48C06', '#DC2F02'],
      hearts: [accent, light, festive],
      gulal: ['#E64980', '#FAB005', '#40C057', '#7048E8', '#FF6B6B', '#22B8CF'],
      leaves: ['#6A994E', '#A7C957', '#8B5E34'],
      petals: ['#F3A5C1', '#E64980', '#FFC9DE'],
      stars: [accent, light, '#FFFFFF'],
    };
    const colours = palette[kind];

    const spawn = (initial: boolean): P => {
      const rising = RISING.includes(kind), twinkle = TWINKLING.includes(kind);
      const size = kind === 'gulal' ? 18 + Math.random() * 30 : kind === 'snow' ? 1.5 + Math.random() * 2.5 : 3 + Math.random() * 4.5;
      return {
        x: Math.random() * w,
        y: twinkle || initial ? Math.random() * h : rising ? h + 10 : -20,
        vx: (Math.random() - 0.5) * (kind === 'gulal' ? 0.15 : 0.4),
        vy: twinkle ? 0 : (rising ? -1 : 1) * (kind === 'gulal' ? 0.15 : 0.35 + Math.random() * 0.8),
        r: size, rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.03,
        a: kind === 'gulal' ? 0.1 + Math.random() * 0.1 : 0.45 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        colour: colours[Math.floor(Math.random() * colours.length)],
      };
    };
    const ps: P[] = Array.from({ length: count }, () => spawn(true));

    const petal = (p: P, len: number, wid: number) => {
      ctx.beginPath(); ctx.ellipse(0, -len / 2, wid, len / 2, 0, 0, Math.PI * 2); ctx.fill();
    };
    const draw = (p: P, t: number) => {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.globalAlpha = TWINKLING.includes(kind) ? p.a * (0.35 + 0.65 * Math.abs(Math.sin(t / 900 + p.phase))) : p.a;
      ctx.fillStyle = p.colour;
      switch (kind) {
        case 'shiuli': // five white petals with the orange coral stem
          for (let i = 0; i < 5; i++) { ctx.rotate((Math.PI * 2) / 5); petal(p, p.r * 1.2, p.r * 0.38); }
          ctx.fillStyle = '#F77F00'; ctx.beginPath(); ctx.arc(0, 0, p.r * 0.32, 0, Math.PI * 2); ctx.fill();
          ctx.fillRect(-p.r * 0.12, 0, p.r * 0.24, p.r * 1.1);
          break;
        case 'marigold':
          for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); petal(p, p.r, p.r * 0.45); }
          ctx.fillStyle = '#E85D04'; ctx.beginPath(); ctx.arc(0, 0, p.r * 0.35, 0, Math.PI * 2); ctx.fill();
          break;
        case 'palash': // curved beak-like flame-of-the-forest petal
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(p.r * 1.4, -p.r * 0.4, p.r * 0.6, p.r * 1.3); ctx.quadraticCurveTo(p.r * 0.3, p.r * 0.4, 0, 0); ctx.fill();
          break;
        case 'petals':
          petal(p, p.r * 1.4, p.r * 0.6);
          break;
        case 'leaves':
          ctx.beginPath(); ctx.moveTo(0, -p.r); ctx.quadraticCurveTo(p.r * 0.9, 0, 0, p.r); ctx.quadraticCurveTo(-p.r * 0.9, 0, 0, -p.r); ctx.fill();
          break;
        case 'embers': {
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.r);
          g.addColorStop(0, p.colour); g.addColorStop(1, 'rgba(255,140,26,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
          break;
        }
        case 'snow':
          ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
          break;
        case 'confetti':
          ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
          break;
        case 'hearts': {
          const s = p.r / 6;
          ctx.beginPath(); ctx.moveTo(0, 2 * s);
          ctx.bezierCurveTo(-6 * s, -2 * s, -3 * s, -7 * s, 0, -3.5 * s);
          ctx.bezierCurveTo(3 * s, -7 * s, 6 * s, -2 * s, 0, 2 * s); ctx.fill();
          break;
        }
        case 'gulal': {
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.r);
          g.addColorStop(0, p.colour); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
          break;
        }
        case 'stars':
        case 'sparkle': { // four-point twinkle
          const r = p.r * 0.9;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.28 : r; const ang = (i * Math.PI) / 4; ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); }
          ctx.closePath(); ctx.fill();
          break;
        }
      }
      ctx.restore();
    };

    let raf = 0, last = performance.now(), running = true;
    const tick = (t: number) => {
      const dt = Math.min((t - last) / 16.7, 3); last = t;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.x += (p.vx + Math.sin(t / 1400 + p.phase) * 0.25) * dt;
        p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.y > h + 30 || p.y < -40 || p.x < -40 || p.x > w + 40) ps[i] = spawn(false);
        draw(ps[i], t);
      }
      if (running) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onVisibility = () => {
      running = !document.hidden;
      if (running) { last = performance.now(); raf = requestAnimationFrame(tick); } else cancelAnimationFrame(raf);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', resize);
    return () => { running = false; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('resize', resize); };
  }, [kind, mode]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none ${mode === 'page' ? 'fixed inset-0 z-[60]' : 'absolute inset-0'} ${className}`}
    />
  );
}
