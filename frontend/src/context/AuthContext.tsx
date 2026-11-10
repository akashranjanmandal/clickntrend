import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { publicFetch } from '../utils/api';

export interface Customer { id: string; email: string; name: string | null; picture: string | null; phone: string | null }

interface AuthState {
  user: Customer | null;
  /** True until the first "who am I" check finishes */
  loading: boolean;
  googleClientId: string | null;
  devLogin: boolean;
  signInWithGoogle: (credential: string) => Promise<Customer>;
  devSignIn: (email?: string) => Promise<Customer>;
  signOut: () => Promise<void>;
  updateProfile: (data: { name?: string; phone?: string }) => Promise<Customer>;
}

const AuthContext = createContext<AuthState | null>(null);

/** Customer sign-in (Google). The session is an httpOnly cookie set by the server. */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [devLogin, setDevLogin] = useState(false);

  useEffect(() => {
    Promise.all([
      publicFetch('/api/account/me').then((r: any) => setUser(r?.user || null)).catch(() => setUser(null)),
      publicFetch('/api/account/config').then((r: any) => { setGoogleClientId(r?.google_client_id || null); setDevLogin(!!r?.dev_login); }).catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  const signInWithGoogle = useCallback(async (credential: string) => {
    const r: any = await publicFetch('/api/account/google', { method: 'POST', body: JSON.stringify({ credential }) });
    setUser(r.user);
    return r.user;
  }, []);

  const devSignIn = useCallback(async (email?: string) => {
    const r: any = await publicFetch('/api/account/dev-login', { method: 'POST', body: JSON.stringify({ email }) });
    setUser(r.user);
    return r.user;
  }, []);

  const signOut = useCallback(async () => {
    await publicFetch('/api/account/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (data: { name?: string; phone?: string }) => {
    const r: any = await publicFetch('/api/account/me', { method: 'PUT', body: JSON.stringify(data) });
    setUser(r.user);
    return r.user;
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, googleClientId, devLogin, signInWithGoogle, devSignIn, signOut, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
