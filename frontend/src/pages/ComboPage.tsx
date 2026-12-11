import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { PenTool, Share2, ChevronLeft, ChevronRight, Truck, RefreshCw, PhoneCall, Check, Package } from 'lucide-react';
import { Combo, CustomizationData, Product } from '../types';
import { getImageUrl, formatCurrency, getProductImage } from '../utils/helpers';
import { useCart } from '../context/CartContext';
import { apiFetch } from '../utils/api';
import { setSeo, absoluteUrl } from '../utils/seo';
import ItemUnavailable from '../components/ItemUnavailable';
import ComboCustomizationWizard, { WizardDrafts } from '../components/ComboCustomizationWizard';
import toast from 'react-hot-toast';
import { shareItem, extractId } from '../utils/share';
import { HighlightBadges, WishlistHeart } from '../components/CardExtras';
import { BUSINESS } from '../content/business';
import { useShipping } from '../context/ShopConfigContext';

const ComboPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addItem } = useCart();
  const shippingRules = useShipping();

  const [combo, setCombo] = useState<Combo | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariants, setSelectedVariants] = useState<Map<string, { colorId?: string; colorName?: string; colorCode?: string; colorImage?: string; sizeId?: string; sizeName?: string; sizeCode?: string; }>>(new Map());
  // Personalisation is kept per combo line (by index), so closing the wizard
  // and reopening it continues where the customer left off.
  const [showWizard, setShowWizard] = useState(false);
  const [drafts, setDrafts] = useState<WizardDrafts>({});
  const galleryRef = useRef<HTMLDivElement>(null);

  // Repair pasted/garbled links to the clean URL, keeping any query string
  useEffect(() => {
    const cleanId = extractId(id);
    if (cleanId && cleanId !== id) { navigate(`/combo/${cleanId}${window.location.search}`, { replace: true }); return; }
    if (cleanId) fetchCombo(cleanId);
    else { setCombo(null); setLoading(false); }
  }, [id]);


  // SEO: share preview + structured data for the combo
  useEffect(() => {
    if (!combo) return;
    const items = combo.combo_products || combo.products || [];
    const mrp = items.reduce((sum, it) => sum + (it.product?.price || 0) * (it.quantity || 1), 0);
    const price = combo.discount_price != null ? combo.discount_price : mrp;
    const names = items.map(it => it.product?.name).filter(Boolean).join(', ');
    const description = combo.description || `A curated GFTD gift combo${names ? ` with ${names}` : ''}.`;
    setSeo({
      title: combo.name,
      description,
      image: getImageUrl(combo.image_url || ''),
      type: 'product',
      path: `/combo/${combo.id}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: combo.name,
        description,
        image: getAllImages(combo).map(u => absoluteUrl(getImageUrl(u))),
        brand: { '@type': 'Brand', name: 'GFTD' },
        offers: {
          '@type': 'Offer',
          url: absoluteUrl(`/combo/${combo.id}`),
          priceCurrency: 'INR',
          price: Number(price).toFixed(2),
          availability: 'https://schema.org/InStock',
        },
      },
    });
  }, [combo]);

  const getAllImages = (c: Combo) => [c.image_url, ...(c.additional_images || [])].filter(Boolean) as string[];

  const fetchCombo = async (comboId: string) => {
    try {
      setLoading(true);
      const data = await apiFetch(`/api/combos/${comboId}`);
      setCombo(data);
    } catch {
      // Stay on this link (ad/share visitors must not be dumped on the home page)
      setCombo(null);
    }
    finally { setLoading(false); }
  };

  const setVariant = (productId: string, update: object) => {
    setSelectedVariants(prev => { const next = new Map(prev); next.set(productId, { ...(next.get(productId) || {}), ...update }); return next; });
  };

  if (loading) return (
    <div className="container mx-auto grid gap-10 px-4 py-8 lg:grid-cols-2">
      <div className="aspect-square animate-pulse rounded-2xl bg-gray-100" />
      <div className="space-y-4"><div className="h-8 w-3/4 animate-pulse rounded bg-gray-100" /><div className="h-40 animate-pulse rounded bg-gray-100" /></div>
    </div>
  );
  if (!combo) return (
    <ItemUnavailable kind="combo" onShop={() => navigate('/combos')} onHome={() => navigate('/')} />
  );

  const comboProducts = combo.combo_products || combo.products || [];
  const allImages = getAllImages(combo);
  const originalPrice = comboProducts.reduce((sum, item) => sum + (item.product?.price || 0) * (item.quantity || 1), 0);
  const finalPrice = combo.discount_price != null ? combo.discount_price : originalPrice;
  const savings = combo.discount_price != null && combo.discount_price < originalPrice ? originalPrice - combo.discount_price : 0;
  const savingsPercentage = savings > 0 ? Math.round((savings / originalPrice) * 100) : 0;
  const customizableItems = comboProducts
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.product?.is_customizable);

  const validateVariants = (): boolean => {
    for (const item of comboProducts) {
      const p = item.product; if (!p) continue;
      const v = selectedVariants.get(p.id) || {};
      if (p.has_colors && p.colors && p.colors.length > 0 && !v.colorId) { toast.error(`Select colour for ${p.name}`); return false; }
      if (p.has_sizes && p.sizes && p.sizes.length > 0 && !v.sizeId) { toast.error(`Select size for ${p.name}`); return false; }
    }
    return true;
  };

  const handleAddToCart = () => {
    if (!validateVariants()) return;
    if (customizableItems.length > 0) setShowWizard(true);
    else commitToCart({});
  };

  const commitToCart = (customizations: Record<number, CustomizationData>) => {
    const payload = comboProducts.map((item, index) => {
      const p = item.product; const v = p ? (selectedVariants.get(p.id) || {}) : {};
      return { id: p?.id || '', name: p?.name || '', quantity: item.quantity, price: p?.price || 0,
        image_url: v.colorImage || (p ? (p.image_url || '') : ''), customization: customizations[index],
        color_id: v.colorId, color_name: v.colorName, color_code: v.colorCode, size_id: v.sizeId, size_name: v.sizeName, size_code: v.sizeCode };
    });
    addItem({ id: `combo-${combo.id}-${Date.now()}`, name: combo.name, price: finalPrice, quantity: 1, image_url: combo.image_url || '', type: 'combo', combo_products: payload } as any);
    setShowWizard(false);
    setDrafts({});
    toast.success('Combo added to cart');
  };

  const wizardItems = customizableItems.map(({ item, index }) => ({
    key: index,
    product: item.product as Product,
    quantity: item.quantity || 1,
    imageUrl: selectedVariants.get(item.product!.id)?.colorImage || item.product?.image_url,
  }));
  const needsSelection = comboProducts.some(item => {
    const p = item.product; if (!p) return false; const v = selectedVariants.get(p.id) || {};
    return (p.has_colors && p.colors && p.colors.length > 0 && !v.colorId) || (p.has_sizes && p.sizes && p.sizes.length > 0 && !v.sizeId);
  });

  const img = allImages[Math.min(selectedImageIdx, allImages.length - 1)];
  const go = (d: number) => setSelectedImageIdx(i => (i + d + allImages.length) % allImages.length);

  return (
    <div className="bg-white pb-28 md:pb-16">
      <nav aria-label="Breadcrumb" className="container mx-auto flex items-center gap-2 overflow-x-auto whitespace-nowrap px-4 py-4 text-xs text-gray-500">
        <Link to="/" className="hover:text-theme-ink">Home</Link><span>/</span>
        <Link to="/combos" className="hover:text-theme-ink">Gift combos</Link><span>/</span>
        <span className="truncate text-gray-800">{combo.name}</span>
      </nav>

      <div className="container mx-auto grid gap-8 px-4 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        {/* Gallery */}
        <div className="lg:sticky lg:top-36 lg:self-start">
          <div className="relative -mx-4 lg:mx-0">
            <div ref={galleryRef} onScroll={() => { const el = galleryRef.current; if (el) setSelectedImageIdx(Math.round(el.scrollLeft / el.clientWidth)); }}
              className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto lg:hidden">
              {allImages.map((u, i) => (
                <div key={i} className="aspect-square w-full shrink-0 snap-center bg-gray-50"><img src={getImageUrl(u)} alt={i ? '' : combo.name} className="h-full w-full object-cover" /></div>
              ))}
            </div>
            <div className="group relative hidden aspect-square overflow-hidden rounded-2xl bg-gray-50 lg:block">
              {img && <img src={getImageUrl(img)} alt={combo.name} className="h-full w-full object-cover" />}
              {allImages.length > 1 && (<>
                <button onClick={() => go(-1)} aria-label="Previous photo" className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 opacity-0 shadow transition-opacity group-hover:opacity-100"><ChevronLeft className="h-5 w-5" /></button>
                <button onClick={() => go(1)} aria-label="Next photo" className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 opacity-0 shadow transition-opacity group-hover:opacity-100"><ChevronRight className="h-5 w-5" /></button>
              </>)}
            </div>
            {allImages.length > 1 && (
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/30 px-2.5 py-1.5 backdrop-blur lg:hidden">
                {allImages.map((_, i) => <span key={i} className={`h-1.5 rounded-full ${i === selectedImageIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`} />)}
              </div>
            )}
          </div>
          {allImages.length > 1 && (
            <div className="mt-3 hidden gap-3 lg:flex">
              {allImages.map((u, i) => (
                <button key={i} onClick={() => setSelectedImageIdx(i)} aria-label={`Show photo ${i + 1}`}
                  className={`h-20 w-20 overflow-hidden rounded-xl ring-2 ${i === selectedImageIdx ? 'ring-theme-ink' : 'ring-transparent hover:ring-gray-200'}`}>
                  <img src={getImageUrl(u)} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Buying panel */}
        <div>
          <HighlightBadges tags={combo.badges} className="mb-3 !flex-row" max={3} />
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-theme-accent-dark">Gift combo · {comboProducts.length} items</p>
              <h1 className="mt-1 font-serif text-3xl font-light leading-tight text-theme-ink md:text-4xl">{combo.name}</h1>
            </div>
            <WishlistHeart kind="combo" id={combo.id} name={combo.name} className="!shadow-none ring-1 ring-gray-200" />
            <button onClick={() => shareItem('combo', combo.id, combo.name)} aria-label="Share" className="flex h-9 w-9 items-center justify-center rounded-full ring-1 ring-gray-200 hover:bg-gray-50"><Share2 className="h-4 w-4" /></button>
          </div>

          <div className="mt-5 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-semibold text-theme-ink">{formatCurrency(finalPrice)}</span>
            {savings > 0 && <span className="text-lg text-gray-400 line-through">{formatCurrency(originalPrice)}</span>}
            {savingsPercentage > 0 && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">You save {formatCurrency(savings)}</span>}
          </div>
          <p className="mt-1 text-xs text-gray-500">Inclusive of all taxes</p>
          {combo.description && <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-gray-700">{combo.description}</p>}

          {/* What's inside */}
          <div className="mt-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-gray-500">What’s inside</h2>
            <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-100">
              {comboProducts.map((item, idx) => {
                const p = item.product as Product | undefined; if (!p) return null;
                const v = selectedVariants.get(p.id) || {};
                const colors = (p.colors || []).filter((c: any) => c.is_active !== false);
                const sizes = (p.sizes || []).filter((s: any) => s.is_active !== false);
                return (
                  <li key={idx} className="p-4">
                    <div className="flex gap-4">
                      <img src={getImageUrl(v.colorImage || getProductImage(p))} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                      <div className="min-w-0 flex-1">
                        <Link to={`/product/${p.id}`} className="line-clamp-2 text-sm font-medium text-theme-ink hover:underline">{p.name}</Link>
                        <p className="mt-0.5 text-xs text-gray-500">Qty {item.quantity || 1}{p.is_customizable && ' · personalised'}</p>
                      </div>
                    </div>
                    {p.has_colors && colors.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 pl-20">
                        {colors.map((c: any) => {
                          const on = v.colorId === c.id;
                          return (
                            <button key={c.id} onClick={() => setVariant(p.id, { colorId: c.id, colorName: c.color_name, colorCode: c.color_code, colorImage: c.image_url })}
                              aria-label={`${p.name}: ${c.color_name}`} aria-pressed={on}
                              className={`flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs ${on ? 'border-theme-ink bg-theme-ink text-white' : 'border-gray-200 text-gray-700'}`}>
                              <span className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ background: c.color_code }} />{c.color_name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {p.has_sizes && sizes.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2 pl-20">
                        {sizes.map((sz: any) => {
                          const on = v.sizeId === sz.id;
                          return (
                            <button key={sz.id} onClick={() => setVariant(p.id, { sizeId: sz.id, sizeName: sz.size_name, sizeCode: sz.size_code })} aria-pressed={on}
                              className={`rounded-full border px-3.5 py-2 text-xs ${on ? 'border-theme-ink bg-theme-ink text-white' : 'border-gray-200 text-gray-700'}`}>{sz.size_name}</button>
                          );
                        })}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {needsSelection && <p className="mt-4 text-xs font-medium text-amber-700">Choose a colour/size for each item above to continue.</p>}
          <button onClick={handleAddToCart} disabled={needsSelection}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-theme-ink px-6 py-4 text-sm font-semibold text-white transition-colors hover:bg-theme-accent-dark disabled:opacity-50">
            {customizableItems.length > 0 ? <><PenTool className="h-4 w-4" />Personalise & add · {formatCurrency(finalPrice)}</> : <>Add combo to cart · {formatCurrency(finalPrice)}</>}
          </button>
          {customizableItems.length > 0 && <p className="mt-2 text-center text-xs text-gray-500">You’ll add photos and text for {customizableItems.length} item{customizableItems.length === 1 ? '' : 's'} in the next step.</p>}

          <ul className="mt-8 space-y-3 rounded-2xl bg-theme-paper p-5 text-sm text-gray-700">
            <li className="flex gap-3"><Package className="mt-0.5 h-4 w-4 shrink-0 text-theme-accent-dark" />Packed together, gift-ready</li>
            <li className="flex gap-3"><Truck className="mt-0.5 h-4 w-4 shrink-0 text-theme-accent-dark" />Free shipping above {formatCurrency(shippingRules.freeAbove)} · delivered in {BUSINESS.shipping.days}</li>
            <li className="flex gap-3"><PhoneCall className="mt-0.5 h-4 w-4 shrink-0 text-theme-accent-dark" />Cancel by phone within 2 hours of ordering</li>
            <li className="flex gap-3"><RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-theme-accent-dark" />Damaged or wrong item? Report within 48 hours for a replacement</li>
          </ul>
          <p className="mt-6 text-sm text-gray-600">Want a different mix? <Link to="/custom-combo" className="font-medium text-theme-ink underline">Build your own combo</Link> <Check className="inline h-3.5 w-3.5 text-emerald-600" /> save up to 30%.</p>
        </div>
      </div>

      {/* Phones: buy bar */}
      <div className="fixed inset-x-0 bottom-[62px] z-50 flex items-center gap-3 border-t border-gray-100 bg-white/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="min-w-0 flex-1"><p className="truncate text-xs text-gray-500">{combo.name}</p><p className="font-semibold text-theme-ink">{formatCurrency(finalPrice)}</p></div>
        <button onClick={handleAddToCart} disabled={needsSelection} className="rounded-full bg-theme-ink px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{customizableItems.length ? 'Personalise' : 'Add to cart'}</button>
      </div>

      {showWizard && (
        <ComboCustomizationWizard
          items={wizardItems}
          drafts={drafts}
          onDraftsChange={setDrafts}
          totalPrice={finalPrice}
          onClose={() => setShowWizard(false)}
          onComplete={commitToCart}
        />
      )}
    </div>
  );
};

export default ComboPage;
