import React from 'react';
import { Heart } from 'lucide-react';
import { motion } from 'framer-motion';
import { HIGHLIGHT_STYLE_CLASS } from '../content/catalog';
import { useShopConfig } from '../context/ShopConfigContext';
import { useWishlist, WishKind } from '../context/WishlistContext';

/** Admin highlight tags (Bestseller, New, …) as small ribbons — at most two, in the admin's order */
export const HighlightBadges: React.FC<{ tags?: string[] | null; className?: string; max?: number }> = ({ tags, className = '', max = 2 }) => {
  const { highlights } = useShopConfig();
  const list = highlights.filter(h => tags?.includes(h.slug)).slice(0, max);
  if (!list.length) return null;
  return (
    <div className={`flex flex-col items-start gap-1.5 ${className}`}>
      {list.map((h, i) => (
        <motion.span key={h.slug} initial={{ x: -24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.1 + i * 0.08 }}
          className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider shadow-md ${HIGHLIGHT_STYLE_CLASS[h.style] || HIGHLIGHT_STYLE_CLASS.accent}`}>
          {h.label}
        </motion.span>
      ))}
    </div>
  );
};

/** Heart button that saves the item to the wishlist (works for guests too) */
export const WishlistHeart: React.FC<{ kind: WishKind; id: string; name?: string; className?: string }> = ({ kind, id, name, className = '' }) => {
  const { has, toggle } = useWishlist();
  const on = has(kind, id);
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.8 }}
      onClick={e => { e.preventDefault(); e.stopPropagation(); toggle(kind, id, name); }}
      aria-label={on ? `Remove ${name || 'item'} from wishlist` : `Save ${name || 'item'} to wishlist`}
      aria-pressed={on}
      className={`flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow-md backdrop-blur transition-colors hover:bg-white ${className}`}>
      <motion.span key={String(on)} initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }}>
        <Heart className={`h-[18px] w-[18px] ${on ? 'fill-rose-500 text-rose-500' : 'text-gray-700'}`} />
      </motion.span>
    </motion.button>
  );
};
