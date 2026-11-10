import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, PenTool, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import { Product } from '../types';
import { formatCurrency, getImageUrl } from '../utils/helpers';
import { useCart } from '../context/CartContext';
import ProductCustomizationModal from './ProductCustomizationModal';
import { HighlightBadges, WishlistHeart } from './CardExtras';

/**
 * Product card. Layout rule: nothing sits on top of anything else —
 * tags top-left, heart top-right, "Personalise" bottom-left of the photo,
 * and the price, discount and add button live below the photo.
 */
const ProductCard: React.FC<{ product: Product }> = ({ product }) => {
  const { addItem } = useCart();
  const [showCustomization, setShowCustomization] = useState(false);
  const [hovered, setHovered] = useState(false); // the second photo loads only once the mouse reaches the card

  const activeColors = useMemo(() => (product.has_colors && product.colors ? product.colors.filter(c => c.is_active) : []), [product]);
  const activeSizes = useMemo(() => (product.has_sizes && product.sizes ? product.sizes.filter(s => s.is_active) : []), [product]);
  const [colorId, setColorId] = useState<string | null>(activeColors[0]?.id || null);
  const color = activeColors.find(c => c.id === colorId);
  const size = activeSizes[0];

  const price = product.price + (Number(color?.price_modifier) || 0) + (Number(size?.price_modifier) || 0);
  const mrp = product.original_price && product.original_price > product.price ? product.original_price : null;
  const off = mrp ? Math.round(((mrp - product.price) / mrp) * 100) : 0;

  const images = (color?.image_url ? [color.image_url, ...(color.additional_images || [])] : [product.image_url, ...(product.additional_images || [])]).filter(Boolean);
  const stock = activeColors.length ? (color ? color.stock_quantity : 0) : product.stock_quantity;
  const soldOut = (activeColors.length ? activeColors.every(c => c.stock_quantity <= 0) : stock <= 0);
  const href = `/product/${product.id}`;
  const category = product.categories?.[0]?.name || product.category;

  const quickAdd = () => {
    addItem({
      id: `${product.id}-${color?.id || ''}-${size?.id || ''}-${Date.now()}`,
      name: product.name + (color ? ` (${color.color_name})` : ''),
      price,
      quantity: 1,
      image_url: images[0] || product.image_url,
      type: 'product',
      category: product.category,
      color_id: color?.id, color_name: color?.color_name, color_code: color?.color_code,
      size_id: size?.id, size_name: size?.size_name, size_code: size?.size_code,
    });
    toast.success('Added to cart');
  };

  return (
    <>
      <article onMouseEnter={() => setHovered(true)} className="group/card relative flex h-full flex-col rounded-[22px] bg-white p-2 shadow-[0_1px_0_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/5 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-16px_rgba(0,0,0,0.28)]">
        {/* Photo */}
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-theme-paper">
          <Link to={href} aria-label={product.name} className="absolute inset-0 block">
            {images[0] && <img src={getImageUrl(images[0])} alt={product.name} loading="lazy" decoding="async"
              className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500" />}
            {hovered && images[1] && <img src={getImageUrl(images[1])} alt="" decoding="async" aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover/card:opacity-100" />}
          </Link>

          <HighlightBadges tags={product.badges} className="pointer-events-none absolute left-2.5 top-2.5" max={2} />
          <WishlistHeart kind="product" id={product.id} name={product.name} className="absolute right-2.5 top-2.5 !h-8 !w-8" />

          {product.is_customizable && (
            <span className="pointer-events-none absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-theme-ink shadow-sm backdrop-blur">
              <PenTool className="h-3 w-3" />Personalise
            </span>
          )}
          {soldOut && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
              <span className="rounded-full bg-theme-ink px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-white">Sold out</span>
            </div>
          )}
        </div>

        {/* Details */}
        <div className="flex flex-1 flex-col px-2.5 pb-2.5 pt-3">
          {category && <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-400">{category}</p>}
          <h3 className="mt-1 line-clamp-2 min-h-[2.5rem] font-serif text-[15px] font-normal leading-tight text-theme-ink md:text-base">
            <Link to={href} className="after:absolute after:inset-0 after:content-[''] after:rounded-[22px] [&:focus-visible]:outline-none">{product.name}</Link>
          </h3>

          {!!product.review_count && product.review_count > 0 && (
            <p className="mt-1.5 flex items-center gap-1 text-xs text-gray-600">
              <Star className="h-3.5 w-3.5 fill-theme-accent text-theme-accent" />
              <span className="font-medium">{product.rating?.toFixed(1)}</span>
              <span className="text-gray-400">({product.review_count})</span>
            </p>
          )}

          {activeColors.length > 1 && (
            <div className="relative z-10 mt-2 flex items-center -ml-1.5" role="group" aria-label="Colours">
              {activeColors.slice(0, 5).map(c => {
                const on = c.id === colorId;
                return (
                  <button key={c.id} type="button" onClick={() => setColorId(c.id)} aria-label={`Colour ${c.color_name}`} aria-pressed={on}
                    className="flex h-7 w-7 items-center justify-center">
                    <span className={`h-[18px] w-[18px] rounded-full ring-offset-2 transition ${on ? 'ring-2 ring-theme-ink' : 'ring-1 ring-black/15'}`} style={{ background: c.color_code || '#ddd' }} />
                  </button>
                );
              })}
              {activeColors.length > 5 && <span className="ml-1 text-xs text-gray-400">+{activeColors.length - 5}</span>}
            </div>
          )}

          <div className="mt-auto flex items-end justify-between gap-2 pt-3">
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-lg font-semibold leading-none text-theme-ink">{formatCurrency(price)}</span>
                {mrp && <span className="text-xs text-gray-400 line-through">{formatCurrency(mrp)}</span>}
              </p>
              {off > 0 && <p className="mt-1 text-xs font-semibold text-emerald-700">{off}% off</p>}
            </div>
            <button type="button" disabled={soldOut} onClick={product.is_customizable ? () => setShowCustomization(true) : quickAdd}
              aria-label={product.is_customizable ? `Personalise ${product.name}` : `Add ${product.name} to cart`}
              className="relative z-10 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-theme-ink text-white transition-all duration-300 hover:scale-105 hover:bg-theme-accent-dark active:scale-95 disabled:opacity-40">
              {product.is_customizable ? <PenTool className="h-[18px] w-[18px]" /> : <Plus className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </article>

      {showCustomization && (
        <ProductCustomizationModal
          product={product}
          selectedImageUrl={color?.image_url || product.image_url}
          variant={{
            price,
            color_id: color?.id, color_name: color?.color_name, color_code: color?.color_code,
            size_id: size?.id, size_name: size?.size_name, size_code: size?.size_code,
          }}
          onClose={() => setShowCustomization(false)}
        />
      )}
    </>
  );
};

export default ProductCard;
