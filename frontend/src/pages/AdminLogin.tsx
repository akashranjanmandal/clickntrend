import React, { useEffect, useState } from 'react';
import { Lock, Eye, EyeOff, Loader2 } from 'lucide-react';
import AdminPanel from '../components/Admin/AdminPanel';
import { useSeo } from '../utils/seo';
import { publicFetch, buildUrl } from '../utils/api';

const AdminLogin: React.FC = () => {
  useSeo({ title: 'Admin', noindex: true });
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);

  // A stored token is only trusted after the server confirms it (it expires after 12 hours)
  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    if (!token) { setChecking(false); return; }
    fetch(buildUrl('/api/admin-auth/me'), { headers: { Authorization: `Bearer ${token}` } })
      .then(r => { if (r.ok) setIsAuthenticated(true); else localStorage.removeItem('admin_token'); })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    try {
      const r: any = await publicFetch('/api/admin-auth/login', { method: 'POST', body: JSON.stringify({ password }) });
      localStorage.setItem('admin_token', r.token);
      setPassword('');
      setIsAuthenticated(true);
    } catch (err: any) {
      setError(err?.message || 'Could not sign in');
    } finally {
      setBusy(false);
    }
  };

  if (isAuthenticated) {
    return <AdminPanel />;
  }
  if (checking) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-premium-gold" /></div>;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-premium-cream to-white flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-premium-gold rounded-full mb-4">
              <Lock className="h-8 w-8 text-white" />
            </div>
            <h1 className="text-3xl font-serif font-bold text-premium-charcoal">
              Admin Portal
            </h1>
            <p className="text-gray-600 mt-2">
              Enter password to access dashboard
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label className="block text-sm font-medium mb-2">
                Admin Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  className="w-full px-4 py-3 pl-12 border rounded-lg focus:border-premium-gold focus:outline-none"
                  placeholder="Enter admin password"
                />
                <Lock className="absolute left-4 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 transform -translate-y-1/2"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5 text-gray-400" />
                  ) : (
                    <Eye className="h-5 w-5 text-gray-400" />
                  )}
                </button>
              </div>
              {error && (
                <p className="text-red-500 text-sm mt-2">{error}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 py-3 bg-premium-gold text-white rounded-lg hover:bg-premium-burgundy transition-colors font-medium disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Login to Dashboard
            </button>
          </form>

          <div className="mt-8 pt-6 border-t text-center">
            <p className="text-sm text-gray-500">
              This is a protected admin area. Unauthorized access is prohibited.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;