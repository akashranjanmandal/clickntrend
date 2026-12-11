import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Star, ChevronLeft, ChevronRight, PenTool, Truck, Share2, RefreshCw, TrendingUp, Minus, Plus, ChevronDown, Clock, PhoneCall, Check } from 'lucide-react';
import { Product, Review, ProductColor, ProductSize } from '../types';
import { formatCurrency, getImageUrl } from '../utils/helpers';
import { useCart } from '../context/CartContext';
import { apiFetch, publicFetch } from '../utils/api';
import toast from 'react-hot-toast';
import ProductCustomizationModal from '../components/ProductCustomizationModal';
import ProductCard from '../components/ProductCard';
import { setSeo, absoluteUrl } from '../utils/seo';
import ItemUnavailable from '../components/ItemUnavailable';
import { shareItem, extractId } from '../utils/share';
import { HighlightBadges, WishlistHeart } from '../components/CardExtras';
import { BUSINESS } from '../content/business';
import { useShopConfig, useShipping } from '../context/ShopConfigContext';
import { shopLink } from '../content/catalog';
import { Upload, Type, Hammer } from 'lucide-react';

/** Date after N working days (Mon–Fri) */
const addWorkingDays = (from: Date, days: number) => {
  const d = new Date(from);
  let left = days;
  while (left > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) left--; }
  return d;
};
const fmtDay = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

/** Fold-out information section */
const Fold: React.FC<{ title: string; defaultOpen?: boolean; children: React.ReactNode }> = ({ title, defaultOpen, children }) => {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className="border-b border-gray-100">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex w-full items-center justify-between py-4 text-left text-sm font-medium text-theme-ink">
        {title}<ChevronDown className={`h-4 w-4 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="pb-5 text-sm leading-relaxed text-gray-600">{children}</div>}
    </div>
  );
};

const Stars: React.FC<{ value: number; size?: string }> = ({ value, size = 'h-4 w-4' }) => (
  <span className="flex">{[1, 2, 3, 4, 5].map(s => <Star key={s} className={`${size} ${s <= Math.round(value) ? 'fill-theme-accent text-theme-accent' : 'text-gray-200'}`} />)}</span>
);

const ProductPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const { occasions: allOccasions, recipients: allRecipients } = useShopConfig();
  const shippingRules = useShipping();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [showCustomization, setShowCustomization] = useState(false);
  const [reviewSort, setReviewSort] = useState<'newest' | 'highest' | 'lowest'>('newest');
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);

  const [colors, setColors] = useState<ProductColor[]>([]);
  const [sizes, setSizes] = useState<ProductSize[]>([]);
  const [selectedColor, setSelectedColor] = useState<ProductColor | null>(null);
  const [selectedSize, setSelectedSize] = useState<ProductSize | null>(null);

  const [weekBuyers, setWeekBuyers] = useState(0);
  const buyBoxRef = useRef<HTMLDivElement>(null);
  const [showStickyBuy, setShowStickyBuy] = useState(false);
  const [reviewForm, setReviewForm] = useState({ user_name: '', user_email: '', rating: 5, comment: '' });

  // SEO: title, share preview and Product structured data (price, stock, rating)
  useEffect(() => {
    if (!product) return;
    const image = absoluteUrl(getImageUrl(product.image_url || ''));
    const images = [product.image_url, ...(product.additional_images || [])].filter(Boolean).map(u => absoluteUrl(getImageUrl(u as string)));
    const rated = reviews.length > 0;
    const avg = rated ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;
    setSeo({
      title: product.name,
      description: product.description || `Shop ${product.name} at GFTD — personalised gifts delivered across India.`,
      image,
      type: 'product',
      path: `/product/${product.id}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.description,
        image: images,
        sku: product.sku || product.id,
        brand: { '@type': 'Brand', name: 'GFTD' },
        offers: {
          '@type': 'Offer',
          url: absoluteUrl(`/product/${product.id}`),
          priceCurrency: 'INR',
          price: Number(product.price).toFixed(2),
          availability: (product.stock_quantity ?? 1) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          itemCondition: 'https://schema.org/NewCondition',
        },
        ...(rated && {
          aggregateRating: { '@type': 'AggregateRating', ratingValue: avg.toFixed(1), reviewCount: reviews.length },
        }),
      },
    });
  }, [product, reviews]);

  // Repair pasted/garbled links ("/product/<id>%20some%20text") to the clean URL, keeping any query string
  useEffect(() => {
    const cleanId = extractId(id);
    if (cleanId && cleanId !== id) { navigate(`/product/${cleanId}${window.location.search}`, { replace: true }); return; }
    if (cleanId) fetchProduct(cleanId);
    else { setProduct(null); setLoading(false); }
  }, [id]);

  // New colour → start from its first photo
  useEffect(() => { setSelectedImage(0); }, [selectedColor?.id]);

  const fetchProduct = async (productId: string) => {
    try {
      setLoading(true);
      const data = await apiFetch(`/api/products/${productId}`);
      setProduct(data);


      const productColors: ProductColor[] = data.colors || [];
      const productSizes: ProductSize[] = data.sizes || [];
      setColors(productColors);
      setSizes(productSizes);
      const defColor = productColors.find((c: ProductColor) => c.is_active);
      if (defColor) setSelectedColor(defColor);
      const defSize = productSizes.find((s: ProductSize) => s.is_active);
      if (defSize) setSelectedSize(defSize);

      fetchReviews(productId);
      fetchRelatedProducts(data);
    } catch (err) {
      // Stay on this link (ad/share visitors must not be dumped on the home page);
      // the page shows an "unavailable" message with ways to keep shopping.
      setProduct(null);
    } finally {
      setLoading(false);
    }
  };

  const fetchReviews = async (productId: string) => {
    try {
      setLoadingReviews(true);
      const data = await apiFetch(`/api/reviews/product/${productId}`);
      setReviews((data || []).filter((r: Review) => r.is_approved));
    } catch { } finally { setLoadingReviews(false); }
  };

  const fetchRelatedProducts = async (currentProduct: Product) => {
    try {
      const categoryName =
        currentProduct.categories?.[0]?.name ||
        currentProduct.category;
      if (!categoryName) return;

      const allProducts: Product[] = await apiFetch('/api/products');
      const related = (allProducts || [])
        .filter(p =>
          p.id !== currentProduct.id &&
          p.is_active &&
          (
            p.categories?.some((c: any) => c.name === categoryName) ||
            p.category === categoryName
          )
        )
        .slice(0, 4);
      setRelatedProducts(related);
    } catch { /* non-critical */ }
  };

  const getCurrentImages = () => {
    if (selectedColor?.image_url) return [selectedColor.image_url, ...(selectedColor.additional_images || [])];
    if (product?.has_colors && colors.length > 0) {
      const first = colors.find(c => c.is_active !== false);
      if (first?.image_url) return [first.image_url, ...(first.additional_images || [])];
    }
    if (!product) return [];
    return product.additional_images?.length ? [product.image_url, ...product.additional_images] : [product.image_url];
  };

  const getCurrentPrice = () => {
    if (!product) return 0;
    let price = parseFloat(String(product.price)) || 0;
    if (selectedColor) price += parseFloat(String(selectedColor.price_modifier)) || 0;
    if (selectedSize) price += parseFloat(String(selectedSize.price_modifier)) || 0;
    return price;
  };

  const getCurrentStock = () => {
    if (selectedColor && selectedSize) return Math.min(selectedColor.stock_quantity, selectedSize.stock_quantity);
    if (selectedColor) return selectedColor.stock_quantity;
    if (selectedSize) return selectedSize.stock_quantity;
    return product?.stock_quantity ?? 0;
  };

  const getCurrentImage = () => {
    if (selectedColor?.image_url) return selectedColor.image_url;
    if (product?.has_colors && colors.length > 0) {
      const first = colors.find(c => c.is_active !== false);
      if (first?.image_url) return first.image_url;
    }
    return product?.image_url || '';
  };

  // Real orders in the last 7 days (shown from the first buyer, never invented)
  useEffect(() => {
    if (!product?.id) return;
    publicFetch(`/api/merch/activity/${product.id}`).then((a: any) => setWeekBuyers(a?.week_orders || 0)).catch(() => {});
  }, [product?.id]);

  // Phones: a buy bar appears once the main button has scrolled away
  useEffect(() => {
    const check = () => {
      const el = buyBoxRef.current;
      setShowStickyBuy(!!el && el.getBoundingClientRect().bottom < 0);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, [product?.id, loading]);

  const handleAddToCart = () => {
    if (!product) return;
    const currentStock = getCurrentStock();
    if (currentStock < quantity) { toast.error(`Only ${currentStock} items available`); return; }
    const name = product.name
      + (selectedColor ? ` (${selectedColor.color_name}` + (selectedSize ? `, ${selectedSize.size_name})` : ')') : '')
      + (!selectedColor && selectedSize ? ` (${selectedSize.size_name})` : '');
    for (let i = 0; i < quantity; i++) {
      addItem({
        id: `${product.id}-${selectedColor?.id || ''}-${selectedSize?.id || ''}-${Date.now()}-${i}`,
        name, price: getCurrentPrice(), quantity: 1, image_url: getCurrentImage(), type: 'product',
        category: product.category,
        color_id: selectedColor?.id, color_name: selectedColor?.color_name, color_code: selectedColor?.color_code,
        size_id: selectedSize?.id, size_name: selectedSize?.size_name, size_code: selectedSize?.size_code,
      });
    }
    toast.success(`${quantity} item${quantity > 1 ? 's' : ''} added to cart!`);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewForm.user_name.trim() || !reviewForm.comment.trim()) { toast.error('Please fill in all required fields'); return; }
    setSubmitting(true);
    try {
      await apiFetch('/api/reviews', { method: 'POST', body: JSON.stringify({ product_id: product?.id, ...reviewForm }) });
      toast.success('Review submitted! Pending approval.');
      setShowReviewForm(false);
      setReviewForm({ user_name: '', user_email: '', rating: 5, comment: '' });
    } catch (err: any) { toast.error(err.message || 'Failed to submit review'); }
    finally { setSubmitting(false); }
  };

  const handleShare = () => {
    if (product) shareItem('product', product.id, product.name);
  };

  const averageRating = reviews.length > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  const activeColors = colors.filter(c => c.is_active);
  const activeSizes = sizes.filter(s => s.is_active);
  const currentStock = getCurrentStock();
  const productImages = getCurrentImages();
  const ratingDistribution = [5, 4, 3, 2, 1].map(r => ({
    rating: r, count: reviews.filter(rv => rv.rating === r).length,
    pct: reviews.length ? (reviews.filter(rv => rv.rating === r).length / reviews.length) * 100 : 0
  }));
  const getSortedReviews = () => {
    if (reviewSort === 'highest') return [...reviews].sort((a, b) => b.rating - a.rating);
    if (reviewSort === 'lowest') return [...reviews].sort((a, b) => a.rating - b.rating);
    return [...reviews].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  };

  if (loading) return (
    <div className="container mx-auto grid gap-10 px-4 py-8 lg:grid-cols-2">
      <div className="aspect-square animate-pulse rounded-2xl bg-gray-100" />
      <div className="space-y-4"><div className="h-8 w-3/4 animate-pulse rounded bg-gray-100" /><div className="h-6 w-1/3 animate-pulse rounded bg-gray-100" /><div className="h-40 animate-pulse rounded bg-gray-100" /></div>
    </div>
  );
  if (!product) return <ItemUnavailable kind="product" onShop={() => navigate('/products')} onHome={() => navigate('/')} />;

  const price = getCurrentPrice();
  const mrp = product.original_price && product.original_price > price ? product.original_price : null;
  const save = mrp ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const category = product.categories?.[0]?.name || product.category;
  const img = productImages[Math.min(selectedImage, productImages.length - 1)] || product.image_url;
  const go = (d: number) => setSelectedImage(i => (i + d + productImages.length) % productImages.length);
  const outOfStock = currentStock <= 0;

  const onGalleryScroll = () => {
    const el = galleryRef.current;
    if (el) setSelectedImage(Math.round(el.scrollLeft / el.clientWidth));
  };

  const buyButton = (cls = '') => product.is_customizable ? (
    <button onClick={() => setShowCustomization(true)} disabled={outOfStock}
      className={`flex items-center justify-center gap-2 rounded-full bg-theme-ink px-6 py-4 text-sm font-semibold text-white transition-colors hover:bg-theme-accent-dark disabled:opacity-50 ${cls}`}>
      <PenTool className="h-4 w-4" />{outOfStock ? 'Out of stock' : 'Personalise & add to cart'}
    </button>
  ) : (
    <button onClick={handleAddToCart} disabled={outOfStock}
      className={`flex items-center justify-center gap-2 rounded-full bg-theme-ink px-6 py-4 text-sm font-semibold text-white transition-colors hover:bg-theme-accent-dark disabled:opacity-50 ${cls}`}>
      {outOfStock ? 'Out of stock' : `Add to cart · ${formatCurrency(price * quantity)}`}
    </button>
  );

  return (
    <div className="bg-white pb-28 md:pb-16">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="container mx-auto flex items-center gap-2 overflow-x-auto whitespace-nowrap px-4 py-4 text-xs text-gray-500">
        <Link to="/" className="hover:text-theme-ink">Home</Link><span>/</span>
        {category && <><Link to={`/products?category=${encodeURIComponent(category)}`} className="hover:text-theme-ink">{category}</Link><span>/</span></>}
        <span className="truncate text-gray-800">{product.name}</span>
      </nav>

      <div className="container mx-auto grid gap-8 px-4 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        {/* ── Gallery ── */}
        <div className="lg:sticky lg:top-36 lg:self-start">
          {/* Phones: swipe */}
          <div className="relative -mx-4 lg:hidden">
            <div ref={galleryRef} onScroll={onGalleryScroll} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto">
              {productImages.map((u, i) => (
                <div key={i} className="aspect-square w-full shrink-0 snap-center bg-gray-50">
                  <img src={getImageUrl(u)} alt={i === 0 ? product.name : `${product.name} — photo ${i + 1}`} className="h-full w-full object-cover" loading={i ? 'lazy' : 'eager'} />
                </div>
              ))}
            </div>
            {productImages.length > 1 && (
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/30 px-2.5 py-1.5 backdrop-blur">
                {productImages.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === selectedImage ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`} />)}
              </div>
            )}
          </div>

          {/* Desktop: thumbnails + zoom */}
          <div className="hidden gap-4 lg:flex">
            {productImages.length > 1 && (
              <div className="flex w-20 shrink-0 flex-col gap-3">
                {productImages.map((u, i) => (
                  <button key={i} onClick={() => setSelectedImage(i)} aria-label={`Show photo ${i + 1}`}
                    className={`aspect-square overflow-hidden rounded-xl ring-2 transition ${i === selectedImage ? 'ring-theme-ink' : 'ring-transparent hover:ring-gray-200'}`}>
                    <img src={getImageUrl(u)} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
            <div className="group relative aspect-square flex-1 cursor-zoom-in overflow-hidden rounded-2xl bg-gray-50"
              onMouseMove={e => { const r = e.currentTarget.getBoundingClientRect(); setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); }}
              onMouseLeave={() => setZoom(null)}>
              <img src={getImageUrl(img)} alt={product.name} className="h-full w-full object-cover transition-transform duration-200"
                style={zoom ? { transform: 'scale(1.8)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined} />
              {productImages.length > 1 && (
                <>
                  <button onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 opacity-0 shadow transition-opacity group-hover:opacity-100"><ChevronLeft className="h-5 w-5" /></button>
                  <button onClick={() => go(1)} aria-label="Next photo" className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 opacity-0 shadow transition-opacity group-hover:opacity-100"><ChevronRight className="h-5 w-5" /></button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── Buying panel ── */}
        <div>
          <HighlightBadges tags={product.badges} className="mb-3 !flex-row" max={3} />
          <div className="flex items-start gap-3">
            <h1 className="flex-1 font-serif text-3xl font-light leading-tight text-theme-ink md:text-4xl">{product.name}</h1>
            <WishlistHeart kind="product" id={product.id} name={product.name} className="!shadow-none ring-1 ring-gray-200" />
            <button onClick={handleShare} aria-label="Share" className="flex h-9 w-9 items-center justify-center rounded-full ring-1 ring-gray-200 hover:bg-gray-50"><Share2 className="h-4 w-4" /></button>
          </div>
          {reviews.length > 0 && (
            <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-theme-ink">
              <Stars value={averageRating} /> {averageRating.toFixed(1)} · {reviews.length} review{reviews.length === 1 ? '' : 's'}
            </a>
          )}

          <div className="mt-5 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-semibold text-theme-ink">{formatCurrency(price)}</span>
            {mrp && <span className="text-lg text-gray-400 line-through">{formatCurrency(mrp)}</span>}
            {save > 0 && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{save}% off</span>}
          </div>
          <p className="mt-1 text-xs text-gray-500">Inclusive of all taxes{product.is_customizable && product.customization_price ? ` · personalisation +${formatCurrency(product.customization_price)}` : ''}</p>
          {weekBuyers >= 1 && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700">
              <TrendingUp className="h-3.5 w-3.5" />{weekBuyers} {weekBuyers === 1 ? 'person' : 'people'} bought this in the last 7 days
            </p>
          )}

          {activeColors.length > 0 && (
            <div className="mt-7">
              <p className="mb-3 text-sm text-gray-700">Colour: <span className="font-medium text-theme-ink">{selectedColor?.color_name}</span></p>
              <div className="flex flex-wrap gap-2.5">
                {activeColors.map(c => {
                  const on = selectedColor?.id === c.id;
                  return (
                    <button key={c.id} onClick={() => setSelectedColor(c)} aria-label={`Colour ${c.color_name}`} aria-pressed={on} disabled={c.stock_quantity <= 0}
                      className={`relative h-14 w-14 overflow-hidden rounded-xl ring-2 transition disabled:opacity-40 ${on ? 'ring-theme-ink' : 'ring-gray-200 hover:ring-gray-400'}`}>
                      {c.image_url ? <img src={getImageUrl(c.image_url)} alt="" className="h-full w-full object-cover" /> : <span className="block h-full w-full" style={{ background: c.color_code }} />}
                      {on && <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-theme-ink text-white"><Check className="h-3 w-3" /></span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeSizes.length > 0 && (
            <div className="mt-6">
              <p className="mb-3 text-sm text-gray-700">Size: <span className="font-medium text-theme-ink">{selectedSize?.size_name}</span></p>
              <div className="flex flex-wrap gap-2">
                {activeSizes.map(sz => {
                  const on = selectedSize?.id === sz.id;
                  return (
                    <button key={sz.id} onClick={() => setSelectedSize(sz)} aria-pressed={on} disabled={sz.stock_quantity <= 0}
                      className={`min-w-[52px] rounded-full border px-4 py-2 text-sm transition disabled:opacity-40 ${on ? 'border-theme-ink bg-theme-ink text-white' : 'border-gray-200 text-gray-700 hover:border-gray-400'}`}>
                      {sz.size_name}{Number(sz.price_modifier) > 0 && <span className="ml-1 text-xs opacity-70">+{formatCurrency(Number(sz.price_modifier))}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div ref={buyBoxRef} className="mt-8 flex gap-3">
            {!product.is_customizable && (
              <div className="flex items-center rounded-full border border-gray-200">
                <button onClick={() => setQuantity(q => Math.max(1, q - 1))} disabled={quantity <= 1} aria-label="Decrease quantity" className="p-3.5 disabled:opacity-30"><Minus className="h-4 w-4" /></button>
                <span className="w-8 text-center font-medium tabular-nums">{quantity}</span>
                <button onClick={() => setQuantity(q => Math.min(Math.max(currentStock, 1), q + 1))} disabled={quantity >= currentStock} aria-label="Increase quantity" className="p-3.5 disabled:opacity-30"><Plus className="h-4 w-4" /></button>
              </div>
            )}
            {buyButton('flex-1')}
          </div>
          {currentStock > 0 && currentStock <= 5 && <p className="mt-3 text-xs font-medium text-amber-700">Only {currentStock} left in stock</p>}

          <ul className="mt-8 space-y-3 rounded-2xl bg-theme-paper p-5 text-sm text-gray-700">
            <li className="flex gap-3"><Truck className="mt-0.5 h-4 w-4 shrink-0 text-theme-accent-dark" /><span>Order today and it should arrive <strong>{fmtDay(addWorkingDays(new Date(), 3))} – {fmtDay(addWorkingDays(new Date(), 5))}</strong> <span className="text-gray-500">(estimate, {BUSINESS.shipping.days})</span>. Free shipping above {formatCurrency(shippingRules.freeAbove)}.</span></li>
            <li className="flex gap-3"><PhoneCall className="mt-0.5 h-4 w-4 shrink-0 text-theme-accent-dark" />Changed your mind? Cancel by phone within 2 hours of ordering</li>
            <li className="flex gap-3"><RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-theme-accent-dark" />{product.is_customizable ? 'Made just for you — replaced if it arrives damaged (report within 48 hours)' : 'Easy returns within 7 days of delivery'}</li>
            {product.is_customizable && <li className="flex gap-3"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-theme-accent-dark" />Preview your personalisation before adding to cart</li>}
          </ul>

          {(() => {
            const links = [
              ...(product.occasions || []).map(slug => allOccasions.find(o => o.slug === slug)).filter(Boolean).map(o => ({ to: shopLink.occasion(o!.slug), label: o!.name })),
              ...(product.recipients || []).map(slug => allRecipients.find(r => r.slug === slug)).filter(Boolean).map(r => ({ to: shopLink.recipient(r!.slug), label: r!.name })),
            ];
            return links.length > 0 && (
              <div className="mt-6">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">Perfect for</p>
                <div className="flex flex-wrap gap-2">
                  {links.map(l => <Link key={l.to} to={l.to} className="rounded-full border border-gray-200 px-3.5 py-1.5 text-sm text-gray-700 transition-colors hover:border-theme-ink hover:text-theme-ink">{l.label}</Link>)}
                </div>
              </div>
            );
          })()}

          {product.is_customizable && (
            <ol className="mt-6 grid grid-cols-3 gap-3 text-center">
              {[{ icon: Upload, t: 'Add your photo' }, { icon: Type, t: 'Write your message' }, { icon: Hammer, t: 'We make it for you' }].map(({ icon: Icon, t }, i) => (
                <li key={t} className="rounded-2xl border border-gray-100 px-2 py-4">
                  <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-theme-accent/10 text-theme-accent-dark"><Icon className="h-4 w-4" /></span>
                  <p className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">Step {i + 1}</p>
                  <p className="text-xs text-gray-700">{t}</p>
                </li>
              ))}
            </ol>
          )}

          <div className="mt-6 border-t border-gray-100">
            {product.description && <Fold title="Description" defaultOpen><p className="whitespace-pre-line">{product.description}</p></Fold>}
            <Fold title="Details">
              <dl className="grid grid-cols-[120px_1fr] gap-y-2">
                {category && <><dt className="text-gray-500">Type</dt><dd>{category}</dd></>}
                {product.sku && <><dt className="text-gray-500">SKU</dt><dd>{product.sku}</dd></>}
                <dt className="text-gray-500">Personalised</dt><dd>{product.is_customizable ? 'Yes — your photo and words' : 'No'}</dd>
                {product.is_customizable && !!product.max_customization_images && <><dt className="text-gray-500">Photos</dt><dd>Up to {product.max_customization_images}</dd></>}
                {product.is_customizable && !!product.max_customization_lines && <><dt className="text-gray-500">Text</dt><dd>Up to {product.max_customization_lines} line{product.max_customization_lines === 1 ? '' : 's'}</dd></>}
              </dl>
            </Fold>
            <Fold title="Shipping & returns">
              <p>We ship across India; most orders arrive in {BUSINESS.shipping.days}. Shipping is free above {formatCurrency(shippingRules.freeAbove)}, otherwise {formatCurrency(shippingRules.charge)}.</p>
              <p className="mt-2">Personalised gifts can’t be returned, but if anything arrives damaged or wrong we’ll replace or refund it. <Link to="/refund-policy" className="underline">Read the full policy</Link>.</p>
            </Fold>
          </div>
        </div>
      </div>

      {/* ── Reviews ── */}
      <section id="reviews" className="container mx-auto mt-16 scroll-mt-40 px-4">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-100 pb-6">
          <div>
            <h2 className="font-serif text-3xl font-light text-theme-ink">Reviews</h2>
            {reviews.length > 0 && <p className="mt-2 flex items-center gap-2 text-sm text-gray-600"><Stars value={averageRating} /> {averageRating.toFixed(1)} out of 5 · {reviews.length} review{reviews.length === 1 ? '' : 's'}</p>}
          </div>
          <button onClick={() => setShowReviewForm(v => !v)} className="rounded-full border border-theme-ink px-5 py-2.5 text-sm font-medium text-theme-ink hover:bg-theme-ink hover:text-white">Write a review</button>
        </div>

        {showReviewForm && (
          <form onSubmit={handleSubmitReview} className="mt-6 grid max-w-2xl gap-3 rounded-2xl bg-gray-50 p-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-sm text-gray-700">Your rating</p>
              <div className="flex gap-1">{[1, 2, 3, 4, 5].map(r => (
                <button type="button" key={r} onClick={() => setReviewForm(f => ({ ...f, rating: r }))} aria-label={`${r} star${r > 1 ? 's' : ''}`}>
                  <Star className={`h-7 w-7 ${r <= reviewForm.rating ? 'fill-theme-accent text-theme-accent' : 'text-gray-300'}`} />
                </button>))}</div>
            </div>
            <input required maxLength={80} placeholder="Your name *" value={reviewForm.user_name} onChange={e => setReviewForm(f => ({ ...f, user_name: e.target.value }))} className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-theme-ink" />
            <input type="email" placeholder="Email (not shown)" value={reviewForm.user_email} onChange={e => setReviewForm(f => ({ ...f, user_email: e.target.value }))} className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-theme-ink" />
            <textarea required maxLength={2000} rows={4} placeholder="What did you love? *" value={reviewForm.comment} onChange={e => setReviewForm(f => ({ ...f, comment: e.target.value }))} className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-theme-ink sm:col-span-2" />
            <div className="flex gap-2 sm:col-span-2">
              <button disabled={submitting} className="rounded-full bg-theme-ink px-6 py-3 text-sm font-medium text-white disabled:opacity-60">{submitting ? 'Sending…' : 'Submit review'}</button>
              <button type="button" onClick={() => setShowReviewForm(false)} className="rounded-full px-5 py-3 text-sm text-gray-600 hover:bg-white">Cancel</button>
            </div>
            <p className="text-xs text-gray-500 sm:col-span-2">Reviews appear after a quick check by our team.</p>
          </form>
        )}

        {loadingReviews ? <p className="mt-6 text-sm text-gray-500">Loading reviews…</p> : reviews.length === 0 ? (
          <p className="mt-6 text-sm text-gray-500">No reviews yet. Bought this? Be the first to share how it went.</p>
        ) : (
          <div className="mt-8 grid gap-10 lg:grid-cols-[260px_1fr]">
            <div className="space-y-2">
              {ratingDistribution.map(d => (
                <div key={d.rating} className="flex items-center gap-3 text-xs text-gray-600">
                  <span className="w-3">{d.rating}</span><Star className="h-3.5 w-3.5 fill-theme-accent text-theme-accent" />
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100"><span className="block h-full rounded-full bg-theme-accent" style={{ width: `${d.pct}%` }} /></span>
                  <span className="w-6 text-right">{d.count}</span>
                </div>
              ))}
              <select value={reviewSort} onChange={e => setReviewSort(e.target.value as any)} aria-label="Sort reviews" className="mt-4 w-full rounded-full border border-gray-200 px-4 py-2 text-sm">
                <option value="newest">Newest first</option><option value="highest">Highest rated</option><option value="lowest">Lowest rated</option>
              </select>
            </div>
            <ul className="divide-y divide-gray-100">
              {getSortedReviews().map(r => (
                <li key={r.id} className="py-5 first:pt-0">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-theme-ink">{r.user_name}</p>
                    <span className="text-xs text-gray-400">{new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  </div>
                  <div className="mt-1"><Stars value={r.rating} size="h-3.5 w-3.5" /></div>
                  <p className="mt-2 text-sm leading-relaxed text-gray-700">{r.comment}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* ── Related ── */}
      {relatedProducts.length > 0 && (
        <section className="container mx-auto mt-16 px-4">
          <h2 className="mb-6 font-serif text-3xl font-light text-theme-ink">You may also like</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {relatedProducts.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      {showCustomization && (
        <ProductCustomizationModal
          product={product}
          selectedImageUrl={getCurrentImage()}
          variant={{
            price: getCurrentPrice(),
            color_id: selectedColor?.id, color_name: selectedColor?.color_name, color_code: selectedColor?.color_code,
            size_id: selectedSize?.id, size_name: selectedSize?.size_name, size_code: selectedSize?.size_code,
          }}
          onClose={() => setShowCustomization(false)}
        />
      )}

      {/* Phones: buy bar once the main button scrolls away */}
      {showStickyBuy && (
        <div className="fixed inset-x-0 bottom-[62px] z-50 flex items-center gap-3 border-t border-gray-100 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.2)] backdrop-blur md:hidden">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs text-gray-500">{product.name}</p>
            <p className="font-semibold text-theme-ink">{formatCurrency(price)}</p>
          </div>
          {buyButton('!px-5 !py-3')}
        </div>
      )}
    </div>
  );
};

export default ProductPage;
