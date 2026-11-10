import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Copy, KeyRound, Loader2, Plus, Power, ShieldCheck, History } from 'lucide-react';
import { apiFetch } from '../../utils/api';

interface AdminRow { id: string; email: string; role: 'super' | 'admin'; is_active: boolean; last_login_at: string | null; password_changed_at: string | null }

const field = 'w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-gray-900';
const randomPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#%';
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(bytes, b => chars[b % chars.length]).join('');
};

/** Admin → My admin account: change your own password; the super admin also resets other admins' passwords */
const AdminAccounts: React.FC = () => {
  const me = (() => { try { return JSON.parse(localStorage.getItem('admin_info') || 'null'); } catch { return null; } })();
  const isSuper = me?.role === 'super';
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [admins, setAdmins] = useState<AdminRow[] | null>(null);
  const [resetFor, setResetFor] = useState<AdminRow | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [issued, setIssued] = useState<{ email: string; password: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPw, setNewPw] = useState('');
  const [log, setLog] = useState<{ data: { id: number; admin_email: string | null; action: string; target: string | null; ip: string | null; created_at: string }[]; total: number } | null>(null);
  const [logQ, setLogQ] = useState('');
  const loadAdmins = () => apiFetch('/api/admin-auth/admins').then(setAdmins).catch((e: any) => toast.error(e.message));
  const loadLog = (q = logQ, offset = 0) => apiFetch(`/api/admin-auth/audit?limit=50&offset=${offset}&q=${encodeURIComponent(q)}`)
    .then((r: any) => setLog(prev => (offset && prev ? { total: r.total, data: [...prev.data, ...r.data] } : r))).catch((e: any) => toast.error(e.message));

  const addAdmin = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/admin-auth/admins', { method: 'POST', body: JSON.stringify({ email: newEmail, password: newPw }) });
      setIssued({ email: newEmail.trim().toLowerCase(), password: newPw });
      setAdding(false); setNewEmail(''); setNewPw(''); loadAdmins();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };
  const setActive = async (a: AdminRow, active: boolean) => {
    if (!window.confirm(active ? `Switch ${a.email} back on?` : `Switch off ${a.email}? They will be signed out and cannot sign in.`)) return;
    try { await apiFetch(`/api/admin-auth/admins/${a.id}/active`, { method: 'PUT', body: JSON.stringify({ active }) }); loadAdmins(); }
    catch (err: any) { toast.error(err.message); }
  };

  useEffect(() => { if (isSuper) { loadAdmins(); loadLog('', 0); } }, [isSuper]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeOwn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/admin-auth/me/password', { method: 'PUT', body: JSON.stringify({ current_password: current, new_password: next }) });
      toast.success('Your password has been changed');
      setCurrent(''); setNext('');
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };

  const doReset = async () => {
    if (!resetFor) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin-auth/admins/${resetFor.id}/password`, { method: 'PUT', body: JSON.stringify({ new_password: resetPw }) });
      setIssued({ email: resetFor.email, password: resetPw });
      setResetFor(null); setResetPw('');
    } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-gray-900">My admin account</h2>
        <p className="mt-1 text-sm text-gray-600">Signed in as <strong>{me?.email}</strong>{isSuper && ' (super admin)'}.</p>
        <form onSubmit={changeOwn} className="mt-5 grid max-w-md gap-3">
          <label className="text-sm text-gray-600">Current password<input type="password" required autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} className={`${field} mt-1`} /></label>
          <label className="text-sm text-gray-600">New password (at least 8 characters)<input type="password" required minLength={8} autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} className={`${field} mt-1`} /></label>
          <button disabled={busy} className="inline-flex w-fit items-center gap-2 rounded-lg bg-gray-900 px-5 py-2 text-sm font-medium text-white disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}Change my password
          </button>
        </form>
      </div>

      {isSuper && (
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-xl font-semibold text-gray-900"><ShieldCheck className="h-5 w-5" />All admins</h2>
          <p className="mt-1 text-sm text-gray-600">Reset any admin’s password and give them the new one. They’ll still need the code sent to their email to sign in.</p>

          <div className="mt-4">
            {adding ? (
              <div className="flex flex-wrap items-end gap-2 rounded-lg bg-gray-50 p-3">
                <label className="text-xs text-gray-600">Email<input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} className={`${field} mt-1 w-64`} placeholder="new.admin@example.com" /></label>
                <label className="text-xs text-gray-600">Starting password<input value={newPw} onChange={e => setNewPw(e.target.value)} className={`${field} mt-1 w-52 font-mono`} /></label>
                <button type="button" onClick={() => setNewPw(randomPassword())} className="rounded-lg px-3 py-2 text-xs text-gray-600 hover:bg-white">Random</button>
                <button disabled={busy || !newEmail || newPw.length < 8} onClick={addAdmin} className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Add admin</button>
                <button onClick={() => setAdding(false)} className="rounded-lg px-3 py-2 text-sm text-gray-500 hover:bg-white">Cancel</button>
              </div>
            ) : (
              <button onClick={() => { setAdding(true); setNewPw(randomPassword()); setIssued(null); }} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"><Plus className="h-4 w-4" />Add an admin</button>
            )}
          </div>

          {issued && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
              <p className="text-emerald-800">Password for <strong>{issued.email}</strong> — share it with them privately (it won’t be shown again):</p>
              <div className="mt-2 flex items-center gap-2">
                <code className="rounded bg-white px-3 py-1.5 font-mono text-gray-900 ring-1 ring-emerald-200">{issued.password}</code>
                <button onClick={() => { navigator.clipboard?.writeText(issued.password); toast.success('Copied'); }} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-emerald-800 hover:bg-emerald-100"><Copy className="h-4 w-4" />Copy</button>
                <button onClick={() => setIssued(null)} className="ml-auto text-xs text-emerald-700 underline">Done</button>
              </div>
            </div>
          )}

          {!admins ? <Loader2 className="mt-6 h-5 w-5 animate-spin text-gray-400" /> : (
            <div className="mt-5 divide-y divide-gray-100 rounded-xl border border-gray-200">
              {admins.map(a => (
                <div key={a.id} className="p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900">{a.email} {a.role === 'super' && <span className="ml-1 rounded-full bg-gray-900 px-2 py-0.5 text-[10px] uppercase tracking-wide text-white">Super admin</span>}{!a.is_active && <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] uppercase tracking-wide text-red-700">Off</span>}</p>
                      <p className="text-xs text-gray-500">
                        Last sign-in: {a.last_login_at ? new Date(a.last_login_at).toLocaleString('en-IN') : 'never'}
                        {a.password_changed_at && ` · password changed ${new Date(a.password_changed_at).toLocaleDateString('en-IN')}`}
                      </p>
                    </div>
                    {a.role !== 'super' && (
                      <button onClick={() => setActive(a, !a.is_active)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ring-1 ${a.is_active ? 'text-red-700 ring-red-200 hover:bg-red-50' : 'text-emerald-700 ring-emerald-200 hover:bg-emerald-50'}`}>
                        <Power className="h-4 w-4" />{a.is_active ? 'Switch off' : 'Switch on'}
                      </button>
                    )}
                    <button onClick={() => { setResetFor(a); setResetPw(randomPassword()); setIssued(null); }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50">
                      <KeyRound className="h-4 w-4" />Reset password
                    </button>
                  </div>
                  {resetFor?.id === a.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 p-3">
                      <input value={resetPw} onChange={e => setResetPw(e.target.value)} minLength={8} className={`${field} max-w-xs font-mono`} aria-label="New password" />
                      <button type="button" onClick={() => setResetPw(randomPassword())} className="rounded-lg px-3 py-2 text-xs text-gray-600 hover:bg-white">New random</button>
                      <button disabled={busy || resetPw.length < 8} onClick={doReset} className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white disabled:opacity-50">
                        {busy && <Loader2 className="h-4 w-4 animate-spin" />}Set this password
                      </button>
                      <button onClick={() => setResetFor(null)} className="rounded-lg px-3 py-2 text-sm text-gray-500 hover:bg-white">Cancel</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isSuper && (
        <div className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-xl font-semibold text-gray-900"><History className="h-5 w-5" />Activity log</h2>
          <p className="mt-1 text-sm text-gray-600">Every sign-in and every change admins make: who, what and when.</p>
          <form onSubmit={e => { e.preventDefault(); loadLog(logQ, 0); }} className="mt-4">
            <input value={logQ} onChange={e => setLogQ(e.target.value)} placeholder="Filter by admin email or action (press Enter)" className={`${field} max-w-md`} />
          </form>
          {!log ? <Loader2 className="mt-6 h-5 w-5 animate-spin text-gray-400" /> : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-xs uppercase tracking-wide text-gray-500"><tr><th className="py-2 pr-4">When</th><th className="py-2 pr-4">Admin</th><th className="py-2 pr-4">Action</th><th className="py-2">From</th></tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {log.data.map(r => (
                    <tr key={r.id} className={r.action === 'LOGIN_FAILED' ? 'bg-red-50' : ''}>
                      <td className="whitespace-nowrap py-2 pr-4 text-gray-500">{new Date(r.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                      <td className="py-2 pr-4 text-gray-800">{r.admin_email || '—'}</td>
                      <td className="py-2 pr-4"><span className="font-mono text-xs text-gray-700">{r.action === 'LOGIN' ? 'Signed in' : r.action === 'LOGIN_FAILED' ? `Failed sign-in (${r.target || ''})` : r.action}</span>{r.target && !r.action.startsWith('LOGIN') && <span className="block max-w-md truncate text-xs text-gray-400">{r.target}</span>}</td>
                      <td className="whitespace-nowrap py-2 text-xs text-gray-500">{r.ip || ''}</td>
                    </tr>
                  ))}
                  {log.data.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-gray-500">Nothing logged yet.</td></tr>}
                </tbody>
              </table>
              {log.data.length < log.total && <button onClick={() => loadLog(logQ, log.data.length)} className="mt-3 rounded-lg px-4 py-2 text-sm text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50">Show more ({log.total - log.data.length} left)</button>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminAccounts;
