import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';

export interface Address {
  id?: string; label?: string | null; name: string; phone: string; alt_phone?: string | null;
  address: string; city: string; state: string; pincode: string; is_default?: boolean;
}
export const EMPTY_ADDRESS: Address = { label: '', name: '', phone: '', alt_phone: '', address: '', city: '', state: 'West Bengal', pincode: '', is_default: false };
export const formatAddress = (a: Address) => `${a.address}, ${a.city}, ${a.state} - ${a.pincode}`;

const field = 'w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-theme-accent focus:ring-2 focus:ring-theme-accent/20';

/** Address fields (account page + checkout "new address") */
export default function AddressForm({ initial, onSave, onCancel, saveLabel = 'Save address' }: {
  initial?: Address; onSave: (a: Address) => Promise<void>; onCancel?: () => void; saveLabel?: string;
}) {
  const [a, setA] = useState<Address>({ ...EMPTY_ADDRESS, ...initial });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof Address) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setA({ ...a, [k]: e.target.value }); setError(''); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await onSave(a); } catch (err: any) { setError(err?.message || 'Could not save the address'); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        {['Home', 'Office', 'Maa-Baba', 'Other'].map(l => (
          <button type="button" key={l} onClick={() => setA({ ...a, label: l })}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${a.label === l ? 'border-theme-accent bg-theme-accent text-theme-on-accent' : 'border-gray-200 text-gray-600 hover:border-theme-accent/60'}`}>{l}</button>
        ))}
      </div>
      <input className={field} placeholder="Recipient’s full name" value={a.name} onChange={set('name')} autoComplete="name" required />
      <input className={field} placeholder="Mobile number (10 digits)" value={a.phone} onChange={set('phone')} inputMode="numeric" maxLength={10} autoComplete="tel-national" required />
      <textarea className={`${field} sm:col-span-2`} rows={2} placeholder="House / flat, street, area, landmark" value={a.address} onChange={set('address')} autoComplete="street-address" required />
      <input className={field} placeholder="City" value={a.city} onChange={set('city')} autoComplete="address-level2" required />
      <input className={field} placeholder="State" value={a.state} onChange={set('state')} autoComplete="address-level1" required />
      <input className={field} placeholder="Pincode" value={a.pincode} onChange={set('pincode')} inputMode="numeric" maxLength={6} autoComplete="postal-code" required />
      <input className={field} placeholder="Alternate number (optional)" value={a.alt_phone || ''} onChange={set('alt_phone')} inputMode="numeric" maxLength={10} />
      <label className="flex items-center gap-2 text-sm text-gray-600 sm:col-span-2">
        <input type="checkbox" checked={!!a.is_default} onChange={e => setA({ ...a, is_default: e.target.checked })} className="h-4 w-4 accent-[rgb(var(--c-accent))]" />
        Use as my default address
      </label>
      {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <div className="flex gap-3 sm:col-span-2">
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-theme-ink px-6 py-3 text-sm font-medium text-white transition hover:bg-theme-accent-dark disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}{saveLabel}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className="rounded-full px-5 py-3 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>}
      </div>
    </form>
  );
}
