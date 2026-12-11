import React, { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Minus, Plus, Trash2, ShoppingBag, Truck, PenTool } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatCurrency } from '../utils/helpers';
import { useShipping } from '../context/ShopConfigContext';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Slide-in cart: items, quantities, free-shipping progress, checkout */
const CartDrawer: React.FC<CartDrawerProps> = ({ isOpen, onClose }) => {
  const { items, removeItem, updateQuantity, total } = useCart();
  const navigate = useNavigate();
  const { freeAbove } = useShipping();
  const toFree = Math.max(0, freeAbove - total);
  const count = items.reduce((n, i) => n + i.quantity, 0);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const goCheckout = () => { onClose(); navigate('/checkout'); };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] bg-black/50" onClick={onClose} />
          <motion.aside role="dialog" aria-label="Your cart"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            className="fixed inset-y-0 right-0 z-[81] flex w-full flex-col bg-white shadow-2xl sm:max-w-md">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <h2 className="font-serif text-2xl font-light text-theme-ink">Your cart {count > 0 && <span className="text-base text-gray-400">({count})</span>}</h2>
              <button onClick={onClose} aria-label="Close cart" className="rounded-full p-2 hover:bg-gray-100"><X className="h-5 w-5" /></button>
            </div>

            {items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-theme-paper text-theme-accent-dark"><ShoppingBag className="h-7 w-7" /></span>
                <p className="mt-4 font-serif text-xl text-theme-ink">Your cart is empty</p>
                <p className="mt-1 text-sm text-gray-500">Find something they’ll love.</p>
                <Link to="/products" onClick={onClose} className="mt-6 rounded-full bg-theme-ink px-6 py-3 text-sm font-medium text-white">Shop gifts</Link>
              </div>
            ) : (
              <>
                {/* Free shipping progress */}
                <div className="border-b border-gray-100 px-5 py-3">
                  <p className="flex items-center gap-2 text-xs text-gray-700">
                    <Truck className="h-4 w-4 text-theme-accent-dark" />
                    {toFree > 0 ? <>Add <strong>{formatCurrency(toFree)}</strong> more for free shipping</> : <strong>You’ve unlocked free shipping</strong>}
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
                    <motion.div className="h-full rounded-full bg-theme-accent" initial={false} animate={{ width: `${Math.min(100, (total / freeAbove) * 100)}%` }} transition={{ duration: 0.5 }} />
                  </div>
                </div>

                <ul className="flex-1 divide-y divide-gray-100 overflow-y-auto px-5" data-lenis-prevent>
                  <AnimatePresence initial={false}>
                    {items.map(item => {
                      const personalised = !!item.customization && ((item.customization as any).text_lines?.some((t: string) => t?.trim()) || (item.customization as any).image_urls?.length);
                      return (
                        <motion.li key={item.id} layout exit={{ opacity: 0, x: 40 }} className="flex gap-4 py-4">
                          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                            {item.image_url && <img src={item.image_url} alt="" className="h-full w-full object-cover" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="line-clamp-2 text-sm font-medium text-theme-ink">{item.name}</p>
                              <button onClick={() => removeItem(item.id)} aria-label={`Remove ${item.name}`} className="shrink-0 rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                              {item.color_name && <span className="inline-flex items-center gap-1">{item.color_code && <span className="h-3 w-3 rounded-full ring-1 ring-black/10" style={{ background: item.color_code }} />}{item.color_name}</span>}
                              {item.size_name && <span>Size {item.size_name}</span>}
                              {item.type === 'combo' && <span>Combo</span>}
                              {personalised && <span className="inline-flex items-center gap-1 text-theme-accent-dark"><PenTool className="h-3 w-3" />Personalised</span>}
                            </div>
                            <div className="mt-3 flex items-center justify-between">
                              <div className="flex items-center rounded-full border border-gray-200">
                                <button onClick={() => updateQuantity(item.id, Math.max(1, item.quantity - 1))} disabled={item.quantity <= 1} aria-label="Decrease quantity" className="p-1.5 text-gray-600 disabled:opacity-30"><Minus className="h-3.5 w-3.5" /></button>
                                <span className="w-7 text-center text-sm font-medium tabular-nums">{item.quantity}</span>
                                <button onClick={() => updateQuantity(item.id, Math.min(50, item.quantity + 1))} aria-label="Increase quantity" className="p-1.5 text-gray-600"><Plus className="h-3.5 w-3.5" /></button>
                              </div>
                              <p className="text-sm font-semibold text-theme-ink">{formatCurrency(item.price * item.quantity)}</p>
                            </div>
                          </div>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>

                <div className="border-t border-gray-100 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Subtotal</span>
                    <span className="text-lg font-semibold text-theme-ink">{formatCurrency(total)}</span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">Shipping and any coupon are applied at checkout.</p>
                  <button onClick={goCheckout} className="mt-4 w-full rounded-full bg-theme-ink py-3.5 text-sm font-semibold text-white transition-colors hover:bg-theme-accent-dark">
                    Checkout · {formatCurrency(total)}
                  </button>
                  <button onClick={onClose} className="mt-2 w-full py-2 text-sm text-gray-600 hover:text-theme-ink">Continue shopping</button>
                </div>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};

export default CartDrawer;
