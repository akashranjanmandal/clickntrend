import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { publicFetch } from '../utils/api';
import { BUSINESS } from '../content/business';
import { Occasion, Recipient, HighlightTag, PriceBand, HomeSection } from '../content/catalog';

export interface ShopConfig {
  occasions: Occasion[];
  recipients: Recipient[];
  highlights: HighlightTag[];
  price_bands: PriceBand[];
  home_sections: HomeSection[];
  announcement: string;
  purchase_toasts: boolean;
  /** Free-shipping minimum and flat charge, set in Admin → Payments & COD */
  shipping: { free_above: number; charge: number };
  loaded: boolean;
}

const EMPTY: ShopConfig = { occasions: [], recipients: [], highlights: [], price_bands: [], home_sections: [], announcement: '', purchase_toasts: false,
  shipping: { free_above: BUSINESS.shipping.freeAbove, charge: BUSINESS.shipping.charge }, loaded: false };
const ShopConfigContext = createContext<ShopConfig>(EMPTY);

/** Menus, filters, badges and home sections — all managed in the admin panel (/api/merch/config) */
export const ShopConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<ShopConfig>(EMPTY);
  useEffect(() => {
    publicFetch('/api/merch/config')
      .then((c: any) => setConfig({ ...EMPTY, ...c, loaded: true }))
      .catch(() => setConfig({ ...EMPTY, loaded: true }));
  }, []);
  const value = useMemo(() => config, [config]);
  return <ShopConfigContext.Provider value={value}>{children}</ShopConfigContext.Provider>;
};

export const useShopConfig = () => useContext(ShopConfigContext);

/** Shipping rules as customers see them (live from the admin settings, with the built-in defaults until loaded) */
export const useShipping = () => {
  const { shipping } = useContext(ShopConfigContext);
  return { freeAbove: shipping.free_above, charge: shipping.charge, days: BUSINESS.shipping.days };
};
