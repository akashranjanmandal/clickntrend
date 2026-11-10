import React from 'react';
import { Motif } from './themes';

/**
 * Festival border strip: Bengali themes get the lal-paar (red-border saree) band,
 * others a fine accent line. Draws with the theme colours.
 */
export const BorderStrip: React.FC<{ motif: Motif; className?: string; flip?: boolean }> = ({ motif, className = '', flip }) => {
  if (motif === 'plain') {
    return <div aria-hidden="true" className={`h-[3px] bg-gradient-to-r from-transparent via-theme-accent to-transparent ${className}`} />;
  }
  if (motif === 'alpona') {
    return (
      <div aria-hidden="true" className={`h-4 ${className}`}
        style={{
          backgroundImage: `radial-gradient(circle, rgb(var(--c-accent)) 1.6px, transparent 2px), radial-gradient(circle, rgb(var(--c-accent) / 0.5) 1px, transparent 1.4px)`,
          backgroundSize: '16px 16px, 16px 16px', backgroundPosition: '0 4px, 8px 4px',
        }} />
    );
  }
  return (
    <div aria-hidden="true" className={`relative h-5 overflow-hidden ${flip ? 'rotate-180' : ''} ${className}`}>
      <div className="absolute inset-x-0 top-0 h-3 bg-theme-accent" />
      <svg className="absolute inset-x-0 top-[9px] h-3 w-full" preserveAspectRatio="none" viewBox="0 0 120 12" aria-hidden="true">
        <defs>
          <pattern id="lalpaar-zig" width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M0 2 L6 9 L12 2" fill="none" stroke="rgb(var(--c-festive))" strokeWidth="1.6" />
          </pattern>
        </defs>
        <rect width="120" height="12" fill="url(#lalpaar-zig)" />
      </svg>
    </div>
  );
};
