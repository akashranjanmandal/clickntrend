import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Ban, Loader2, Search, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../../utils/api';

interface Customer {
  id: string; email: string; name: string | null; picture: string | null; phone: string | null; is_blocked: boolean; blocked_reason: string | null;
  created_at: string; last_login_at: string; orders: number; cancelled: number; cod_orders: number; spent: number;
}

/** Admin: signed-in customers; block accounts that place fake orders */
const CustomerManager: React.FC = () => {
  const [rows, setRows] = useState<Customer[] | null>(null);
  const [q, setQ] = useState('');
  const load = (query = q) => apiFetch(`/api/account/admin/customers?q=${encodeURIComponent(query)}`).then(setRows).catch((e: any) => toast.error(e.message));
  useEffect(() => { load(''); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setBlocked = async (c: Customer, blocked: boolean) => {
    const reason = blocked ? window.prompt(`Block ${c.email}? They will not be able to sign in or order.\nReason (for your records):`, 'Fake / refused COD orders') : null;
    if (blocked && reason === null) return;
    try {
      await apiFetch(`/api/account/admin/customers/${c.id}/block`, { method: 'PUT', body: JSON.stringify({ blocked, reason }) });
      toast.success(blocked ? 'Customer blocked' : 'Customer unblocked');
      load();
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-gray-900">Customers</h2>
      <p className="mt-1 text-sm text-gray-600">Everyone who has signed in with Google. Accounts with many cancelled COD orders are highlighted — block them to stop fake orders.</p>
      <form onSubmit={e => { e.preventDefault(); load(); }} className="relative mt-5 max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, email or phone" className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm" />
      </form>
      {!rows ? <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-premium-gold" /></div> : (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs uppercase tracking-wide text-gray-500">
              <tr><th className="py-2 pr-4">Customer</th><th className="py-2 pr-4">Phone</th><th className="py-2 pr-4">Orders</th><th className="py-2 pr-4">Cancelled</th><th className="py-2 pr-4">Spent</th><th className="py-2 pr-4">Last sign-in</th><th /></tr>
            </thead>
            <tbody className="divide-y">
              {rows.map(c => {
                const risky = c.cancelled >= 2 && c.cancelled >= c.orders / 2;
                return (
                  <tr key={c.id} className={c.is_blocked ? 'bg-red-50' : risky ? 'bg-amber-50' : ''}>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        {c.picture ? <img src={c.picture} alt="" className="h-8 w-8 rounded-full" referrerPolicy="no-referrer" /> : <div className="h-8 w-8 rounded-full bg-gray-200" />}
                        <div><p className="font-medium text-gray-900">{c.name || '—'}</p><p className="text-xs text-gray-500">{c.email}</p></div>
                      </div>
                      {c.is_blocked && <p className="mt-1 text-xs text-red-700">Blocked{c.blocked_reason ? `: ${c.blocked_reason}` : ''}</p>}
                    </td>
                    <td className="py-3 pr-4">{c.phone || '—'}</td>
                    <td className="py-3 pr-4">{c.orders} <span className="text-xs text-gray-400">({c.cod_orders} COD)</span></td>
                    <td className={`py-3 pr-4 ${risky ? 'font-semibold text-amber-700' : ''}`}>{c.cancelled}</td>
                    <td className="py-3 pr-4">₹{Math.round(c.spent).toLocaleString('en-IN')}</td>
                    <td className="py-3 pr-4 text-xs text-gray-500">{new Date(c.last_login_at).toLocaleDateString('en-IN')}</td>
                    <td className="py-3 text-right">
                      {c.is_blocked
                        ? <button onClick={() => setBlocked(c, false)} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs text-emerald-700 hover:bg-emerald-50"><ShieldCheck className="h-4 w-4" />Unblock</button>
                        : <button onClick={() => setBlocked(c, true)} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs text-red-700 hover:bg-red-50"><Ban className="h-4 w-4" />Block</button>}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-gray-500">No customers yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default CustomerManager;
