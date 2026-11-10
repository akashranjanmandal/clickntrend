import React, { useState } from 'react';
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';
import toast from 'react-hot-toast';
import { Loader2 } from 'lucide-react';
import { useAuth, Customer } from '../context/AuthContext';

/** "Continue with Google" — verified on our server, which then starts the session */
export default function GoogleSignIn({ onSignedIn }: { onSignedIn?: (user: Customer) => void }) {
  const { googleClientId, devLogin, signInWithGoogle, devSignIn, loading } = useAuth();
  const [busy, setBusy] = useState(false);

  const done = (u: Customer) => {
    toast.success(`Welcome${u.name ? `, ${u.name.split(' ')[0]}` : ''}!`);
    onSignedIn?.(u);
  };

  if (loading) return <div className="flex h-11 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-theme-accent" /></div>;

  return (
    <div className="flex flex-col items-center gap-3">
      {googleClientId ? (
        <GoogleOAuthProvider clientId={googleClientId}>
          <div className={busy ? 'pointer-events-none opacity-60' : ''}>
            <GoogleLogin
              onSuccess={async ({ credential }) => {
                if (!credential) return;
                setBusy(true);
                try { done(await signInWithGoogle(credential)); }
                catch (e: any) { toast.error(e?.message || 'Sign-in failed. Please try again.'); }
                finally { setBusy(false); }
              }}
              onError={() => toast.error('Google sign-in was cancelled or failed.')}
              shape="pill" size="large" text="continue_with" width="300" logo_alignment="center"
            />
          </div>
        </GoogleOAuthProvider>
      ) : !devLogin ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">Sign-in is being set up. Please try again a little later.</p>
      ) : null}
      {devLogin && (
        <button
          onClick={async () => { setBusy(true); try { done(await devSignIn()); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); } }}
          className="rounded-full border border-dashed border-gray-400 px-5 py-2 text-xs text-gray-600 hover:bg-gray-50">
          Test sign-in (local development only)
        </button>
      )}
    </div>
  );
}
