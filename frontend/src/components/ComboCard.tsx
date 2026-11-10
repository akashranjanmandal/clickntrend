import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Combo, ComboProduct } from '../types';
import { formatCurrency, getImageUrl, getProductImage } from '../utils/helpers';
import { HighlightBadges, WishlistHeart } from './CardExtras';

/**
 * Combo card — same frame as the product card, so mixed grids line up.
 * The overlapping thumbnails show what's inside; price and saving sit below the photo.
 */
const ComboCard: React.FC<{ combo: Combo; onShowMore?: (combo: Combo) => void }> = ({ combo }) => {
  const [hovered, setHovered] = useState(false);
  const items: ComboProduct[] = combo.combo_products || [];
  const mrp = items.reduce((sum, it) => sum + (it.product?.price || 0) * (it.quantity || 1), 0);
  const price = combo.discount_price != null ? Number(combo.discount_price) : mrp;
  const saving = mrp > price ? mrp - price : 0;
  const count = items.reduce((n, it) => n + (it.quantity || 1), 0);
  const images = [combo.image_url, ...(combo.additional_images || [])].filter(Boolean) as string[];
  const href = `/combo/${combo.id}`;

  return (
    <article onMouseEnter={() => setHovered(true)} className="group/card relative flex h-full flex-col rounded-[22px] bg-white p-2 shadow-[0_1px_0_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/5 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-16px_rgba(0,0,0,0.28)]">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-theme-paper">
        <Link to={href} aria-label={combo.name} className="absolute inset-0 block">
          {images[0] && <img src={getImageUrl(images[0])} alt={combo.name} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />}
          {hovered && images[1] && <img src={getImageUrl(images[1])} alt="" aria-hidden="true" decoding="async"
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100" />}
        </Link>

        <HighlightBadges tags={combo.badges} className="pointer-events-none absolute left-2.5 top-2.5" max={2} />
        <WishlistHeart kind="combo" id={combo.id} name={combo.name} className="absolute right-2.5 top-2.5 !h-8 !w-8" />

        {items.length > 0 && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 flex items-center rounded-full bg-white/90 py-1 pl-1 pr-3 shadow-sm backdrop-blur">
            <span className="flex -space-x-2">
              {items.slice(0, 3).map((it, i) => (
                <img key={i} src={getImageUrl(getProductImage(it.product as any))} alt="" loading="lazy" className="h-6 w-6 rounded-full object-cover ring-2 ring-white" />
              ))}
            </span>
            <span className="ml-2 text-[10px] font-semibold uppercase tracking-wider text-theme-ink">{count} items</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col px-2.5 pb-2.5 pt-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-400">Gift combo</p>
        <h3 className="mt-1 line-clamp-2 min-h-[2.5rem] font-serif text-[15px] font-normal leading-tight text-theme-ink md:text-base">
          <Link to={href} className="after:absolute after:inset-0 after:content-[''] after:rounded-[22px] [&:focus-visible]:outline-none">{combo.name}</Link>
        </h3>

        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-lg font-semibold leading-none text-theme-ink">{formatCurrency(price)}</span>
              {saving > 0 && <span className="text-xs text-gray-400 line-through">{formatCurrency(mrp)}</span>}
            </p>
            {saving > 0 && <p className="mt-1 text-xs font-semibold text-emerald-700">Save {formatCurrency(saving)}</p>}
          </div>
          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-theme-ink text-white transition-all duration-300 group-hover/card:bg-theme-accent-dark group-hover/card:rotate-45">
            <ArrowUpRight className="h-5 w-5" />
          </span>
        </div>
      </div>
    </article>
  );
};

export default ComboCard;
