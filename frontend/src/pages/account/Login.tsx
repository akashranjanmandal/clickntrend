import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import GoogleSignIn from '../../components/GoogleSignIn';
import { useAuth } from '../../context/AuthContext';
import { publicFetch } from '../../utils/api';
import { useSeo } from '../../utils/seo';

/** Only same-site paths are allowed as the place to return to */
export const safeNext = (v: string | null) => (v && v.startsWith('/') && !v.startsWith('//') ? v : '/account');

export default function Login() {
  useSeo({ title: 'Sign in', noindex: true });
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const forCheckout = params.get('reason') === 'checkout';
  const [image, setImage] = useState<string | null>(null);

  // The left panel uses the shop's own hero photo (set in Admin → Hero)
  useEffect(() => {
    publicFetch('/api/hero').then((h: any) => {
      const first = (Array.isArray(h) ? h : []).find((x: any) => x.is_active !== false && (x.media_type !== 'video' || x.video_poster_url));
      if (first) setImage(first.media_type === 'video' ? first.video_poster_url : first.media_url);
    }).catch(() => {});
  }, []);

  if (!loading && user) return <Navigate to={next} replace />;

  return (
    <div className="grid min-h-[calc(100vh-140px)] bg-white lg:grid-cols-2">
      {/* Brand panel (desktop) */}
      <div className="relative hidden overflow-hidden bg-theme-ink lg:block">
        {image && <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/10" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <h2 className="max-w-md font-serif text-4xl font-light leading-tight">Personalised gifts, made in Kolkata.</h2>
        </div>
      </div>

      {/* Sign-in panel */}
      <div className="flex items-center justify-center px-5 py-12 sm:px-10">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="w-full max-w-sm text-center">
          <h1 className="font-serif text-3xl font-light text-theme-ink">{forCheckout ? 'Sign in to place your order' : 'Sign in or create an account'}</h1>
          <p className="mt-2 text-sm text-gray-600">
            {forCheckout ? 'Your cart is saved.' : 'One tap with Google — new accounts are created automatically.'}
          </p>

          <div className="mt-8"><GoogleSignIn onSignedIn={() => navigate(next, { replace: true })} /></div>

          <p className="mt-8 text-center text-xs text-gray-500">
            By continuing you agree to our <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy-policy" className="underline">Privacy Policy</Link>.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
