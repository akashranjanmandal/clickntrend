import React, { useEffect, useRef, useState } from 'react';
import { Lock, Eye, EyeOff, Loader2, Mail, ArrowLeft } from 'lucide-react';
import AdminPanel from '../components/Admin/AdminPanel';
import { useSeo } from '../utils/seo';
import { publicFetch, buildUrl } from '../utils/api';

/** Admin sign-in: email + password, then the 6-digit code emailed to that admin */
const AdminLogin: React.FC = () => {
  useSeo({ title: 'Admin', noindex: true });
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [step, setStep] = useState<'password' | 'code'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<{ id: string; sentTo: string } | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);

  // A stored token is only trusted after the server confirms it (it expires after 12 hours)
  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (!token) { setChecking(false); return; }
    fetch(buildUrl('/api/admin-auth/me'), { headers: { Authorization: `Bearer ${token}` } })
      .then(async r => {
        if (r.ok) { localStorage.setItem('admin_info', JSON.stringify((await r.json()).admin)); setAuthed(true); }
        else { localStorage.removeItem('admin_token'); localStorage.removeItem('admin_info'); }
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = window.setTimeout(() => setResendIn(s => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [resendIn]);

  const restart = (message = '') => { setStep('password'); setChallenge(null); setCode(''); setError(message); };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const r: any = await publicFetch('/api/admin-auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      setChallenge({ id: r.challenge_id, sentTo: r.sent_to });
      setStep('code'); setResendIn(60); setPassword('');
      setTimeout(() => codeRef.current?.focus(), 50);
    } catch (err: any) {
      setError(err?.message || 'Could not sign in');
    } finally { setBusy(false); }
  };

  const submitCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy || !challenge || code.length !== 6) return;
    setBusy(true); setError('');
    try {
      const r: any = await publicFetch('/api/admin-auth/verify', { method: 'POST', body: JSON.stringify({ challenge_id: challenge.id, code }) });
      localStorage.setItem('admin_token', r.token);
      localStorage.setItem('admin_info', JSON.stringify(r.admin));
      setAuthed(true);
    } catch (err: any) {
      if (err?.code === 'RESTART') restart(err.message);
      else { setError(err?.message || 'Wrong code'); setCode(''); codeRef.current?.focus(); }
    } finally { setBusy(false); }
  };

  const resend = async () => {
    if (!challenge || resendIn > 0) return;
    setError('');
    try {
      await publicFetch('/api/admin-auth/resend', { method: 'POST', body: JSON.stringify({ challenge_id: challenge.id }) });
      setResendIn(60);
    } catch (err: any) {
      if (err?.code === 'RESTART') restart(err.message); else setError(err?.message || 'Could not resend the code');
    }
  };

  // Typing the 6th digit signs in straight away
  useEffect(() => { if (step === 'code' && code.length === 6) submitCode(); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  if (authed) return <AdminPanel />;
  if (checking) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-premium-gold" /></div>;

  const field = 'w-full rounded-xl border border-gray-200 py-3 pl-11 pr-4 text-sm outline-none focus:border-gray-900';
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl ring-1 ring-black/5">
        <div className="mb-8 text-center">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gray-900 text-white"><Lock className="h-5 w-5" /></span>
          <h1 className="font-serif text-2xl text-gray-900">GFTD Admin</h1>
          <p className="mt-1 text-sm text-gray-500">{step === 'password' ? 'Sign in with your admin email' : `Enter the code sent to ${challenge?.sentTo}`}</p>
        </div>

        {step === 'password' ? (
          <form onSubmit={submitPassword} className="space-y-4">
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input type="email" required autoComplete="username" value={email} onChange={e => { setEmail(e.target.value); setError(''); }} placeholder="Admin email" className={field} />
            </div>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input type={showPassword ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={e => { setPassword(e.target.value); setError(''); }} placeholder="Password" className={`${field} pr-11`} />
              <button type="button" onClick={() => setShowPassword(s => !s)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gray-900 py-3 text-sm font-medium text-white disabled:opacity-60">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}Continue
            </button>
          </form>
        ) : (
          <form onSubmit={submitCode} className="space-y-4">
            <input ref={codeRef} value={code} onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
              inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" aria-label="6-digit code"
              className="w-full rounded-xl border border-gray-200 py-4 text-center font-mono text-2xl tracking-[0.5em] outline-none focus:border-gray-900" />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button disabled={busy || code.length !== 6} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gray-900 py-3 text-sm font-medium text-white disabled:opacity-60">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}Sign in
            </button>
            <div className="flex items-center justify-between text-sm">
              <button type="button" onClick={() => restart()} className="inline-flex items-center gap-1 text-gray-500 hover:text-gray-900"><ArrowLeft className="h-4 w-4" />Back</button>
              <button type="button" onClick={resend} disabled={resendIn > 0} className="text-gray-700 underline-offset-2 hover:underline disabled:text-gray-400 disabled:no-underline">
                {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
              </button>
            </div>
            <p className="text-center text-xs text-gray-400">The code expires in 10 minutes. Check spam if it hasn’t arrived.</p>
          </form>
        )}
      </div>
    </div>
  );
};

export default AdminLogin;
