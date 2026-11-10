import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Loader2, Package, Plus, ShoppingBag, Users } from 'lucide-react';
import { apiFetch } from '../../utils/api';

interface Dash {
  today: { orders: number; revenue: number };
  week: { orders: number; revenue: number };
  month: { orders: number; revenue: number; previous_revenue: number };
  all: { orders: number; revenue: number };
  daily: { date: string; orders: number; revenue: number }[];
  top_products: { ref: string; name: string; image_url: string | null; units: number }[];
  low_stock: { id: string; name: string; image_url: string | null; stock_quantity: number }[];
  order_status: Record<string, number>;
  customers: { total: number; new_week: number; blocked: number };
  recent_orders: { id: string; custom_order_id: string; customer_name: string; total_amount: number; status: string; payment_method: string; payment_status: string; created_at: string }[];
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const STATUS: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800', processing: 'bg-sky-100 text-sky-800', paid: 'bg-emerald-100 text-emerald-800',
  shipped: 'bg-indigo-100 text-indigo-800', delivered: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-gray-200 text-gray-700',
};

/** Admin home: today's numbers, a 14-day chart, what needs attention, best sellers and recent orders */
const DashboardOverview: React.FC<{
  refreshKey?: number;
  onOrders: (status?: string) => void;
  onOpenOrder: (id: string) => void;
  onLowStock: () => void;
  onCustomers: () => void;
  onAddProduct: () => void;
  onCreateCombo: () => void;
}> = ({ refreshKey, onOrders, onOpenOrder, onLowStock, onCustomers, onAddProduct, onCreateCombo }) => {
  const [d, setD] = useState<Dash | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    apiFetch('/api/admin-insights/dashboard').then(setD).catch((e: any) => setError(e.message));
  }, [refreshKey]);

  if (error) return <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">Could not load the dashboard: {error}</p>;
  if (!d) return <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-premium-gold" /></div>;

  const growth = d.month.previous_revenue > 0 ? ((d.month.revenue - d.month.previous_revenue) / d.month.previous_revenue) * 100 : null;
  const pending = d.order_status.pending || 0;
  const maxRev = Math.max(1, ...d.daily.map(x => x.revenue));
  const card = 'rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5';

  return (
    <div className="space-y-6">
      {/* Numbers */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className={card}>
          <p className="text-xs uppercase tracking-wide text-gray-500">Today</p>
          <p className="mt-2 text-2xl font-semibold text-gray-900">{inr(d.today.revenue)}</p>
          <p className="mt-1 text-sm text-gray-500">{d.today.orders} order{d.today.orders === 1 ? '' : 's'}</p>
        </div>
        <div className={card}>
          <p className="text-xs uppercase tracking-wide text-gray-500">Last 7 days</p>
          <p className="mt-2 text-2xl font-semibold text-gray-900">{inr(d.week.revenue)}</p>
          <p className="mt-1 text-sm text-gray-500">{d.week.orders} orders</p>
        </div>
        <div className={card}>
          <p className="text-xs uppercase tracking-wide text-gray-500">Last 30 days</p>
          <p className="mt-2 text-2xl font-semibold text-gray-900">{inr(d.month.revenue)}</p>
          <p className="mt-1 flex items-center gap-1 text-sm text-gray-500">
            {d.month.orders} orders
            {growth !== null && (
              <span className={`ml-1 inline-flex items-center text-xs font-medium ${growth >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {growth >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}{Math.abs(growth).toFixed(0)}%
              </span>
            )}
          </p>
        </div>
        <button onClick={() => onOrders('pending')} className={`${card} text-left transition hover:ring-amber-300 ${pending ? 'ring-amber-200' : ''}`}>
          <p className="text-xs uppercase tracking-wide text-gray-500">Waiting for you</p>
          <p className={`mt-2 text-2xl font-semibold ${pending ? 'text-amber-600' : 'text-gray-900'}`}>{pending}</p>
          <p className="mt-1 text-sm text-gray-500">pending order{pending === 1 ? '' : 's'}</p>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Chart */}
        <div className={`${card} lg:col-span-2`}>
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold text-gray-900">Revenue, last 14 days</h2>
            <p className="text-xs text-gray-500">All time: {inr(d.all.revenue)} · {d.all.orders} orders</p>
          </div>
          <div className="mt-6 flex h-44 items-end gap-1.5" role="img" aria-label="Revenue per day for the last 14 days">
            {d.daily.map(day => (
              <div key={day.date} className="group relative flex h-full flex-1 flex-col justify-end" title={`${new Date(day.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${inr(day.revenue)} · ${day.orders} order${day.orders === 1 ? '' : 's'}`}>
                <div className={`w-full rounded-t-md transition-all ${day.revenue ? 'bg-gray-900 group-hover:bg-premium-gold' : 'bg-gray-100'}`} style={{ height: `${Math.max(day.revenue ? 6 : 3, (day.revenue / maxRev) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-gray-400">
            <span>{new Date(d.daily[0].date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
            <span>Today</span>
          </div>
        </div>

        {/* Needs attention */}
        <div className={card}>
          <h2 className="font-semibold text-gray-900">Needs attention</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li>
              <button onClick={() => onOrders('pending')} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-gray-50">
                <Package className="h-4 w-4 text-amber-600" /><span className="flex-1">Pending orders</span><strong>{pending}</strong>
              </button>
            </li>
            <li>
              <button onClick={onLowStock} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-gray-50">
                <AlertTriangle className="h-4 w-4 text-red-600" /><span className="flex-1">Low or out of stock</span><strong>{d.low_stock.length}</strong>
              </button>
            </li>
            <li>
              <button onClick={onCustomers} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-gray-50">
                <Users className="h-4 w-4 text-sky-600" /><span className="flex-1">New customers (7 days)</span><strong>{d.customers.new_week}</strong>
              </button>
            </li>
          </ul>
          {d.low_stock.length > 0 && (
            <div className="mt-4 border-t border-gray-100 pt-3">
              {d.low_stock.slice(0, 4).map(p => (
                <p key={p.id} className="flex justify-between py-1 text-xs text-gray-600"><span className="truncate pr-2">{p.name}</span><span className={p.stock_quantity <= 0 ? 'font-semibold text-red-600' : 'text-amber-700'}>{p.stock_quantity <= 0 ? 'Out' : `${p.stock_quantity} left`}</span></p>
              ))}
            </div>
          )}
          <div className="mt-4 flex gap-2 border-t border-gray-100 pt-4">
            <button onClick={onAddProduct} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-sm text-white"><Plus className="h-4 w-4" />Product</button>
            <button onClick={onCreateCombo} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"><ShoppingBag className="h-4 w-4" />Combo</button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Best sellers */}
        <div className={card}>
          <h2 className="font-semibold text-gray-900">Best sellers (30 days)</h2>
          {d.top_products.length === 0 ? <p className="mt-4 text-sm text-gray-500">No sales in the last 30 days.</p> : (
            <ol className="mt-4 space-y-3">
              {d.top_products.map((p, i) => (
                <li key={p.ref} className="flex items-center gap-3">
                  <span className="w-4 text-sm text-gray-400">{i + 1}</span>
                  {p.image_url ? <img src={p.image_url} alt="" className="h-10 w-10 rounded-lg object-cover" /> : <span className="h-10 w-10 rounded-lg bg-gray-100" />}
                  <span className="min-w-0 flex-1 truncate text-sm text-gray-800">{p.name}</span>
                  <span className="text-sm font-semibold text-gray-900">{p.units}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Recent orders */}
        <div className={`${card} lg:col-span-2`}>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Recent orders</h2>
            <button onClick={() => onOrders()} className="text-sm text-premium-gold hover:underline">View all</button>
          </div>
          <div className="mt-3 divide-y divide-gray-100">
            {d.recent_orders.length === 0 && <p className="py-6 text-sm text-gray-500">No orders yet.</p>}
            {d.recent_orders.map(o => (
              <button key={o.id} onClick={() => onOpenOrder(o.id)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-gray-50">
                <span className="w-24 shrink-0 font-mono text-sm text-gray-900">{o.custom_order_id}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-gray-700">{o.customer_name}</span>
                <span className="hidden text-xs text-gray-400 sm:block">{o.payment_method === 'cod' ? 'COD' : 'Online'}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs capitalize ${STATUS[o.status] || 'bg-gray-100 text-gray-700'}`}>{o.status}</span>
                <span className="w-20 text-right text-sm font-semibold text-gray-900">{inr(o.total_amount)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardOverview;
