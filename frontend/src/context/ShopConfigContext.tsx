import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { publicFetch } from '../utils/api';
import { Occasion, Recipient, HighlightTag, PriceBand, HomeSection } from '../content/catalog';

export interface ShopConfig {
  occasions: Occasion[];
  recipients: Recipient[];
  highlights: HighlightTag[];
  price_bands: PriceBand[];
  home_sections: HomeSection[];
  announcement: string;
  purchase_toasts: boolean;
  loaded: boolean;
}

const EMPTY: ShopConfig = { occasions: [], recipients: [], highlights: [], price_bands: [], home_sections: [], announcement: '', purchase_toasts: false, loaded: false };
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
