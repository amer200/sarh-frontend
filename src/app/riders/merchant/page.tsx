'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Store,
    Power,
    RefreshCw,
    LogOut,
    CheckCircle2,
    XCircle,
    Bike,
    Plus,
    Trash2,
    AlertCircle,
    Phone
} from 'lucide-react';
import { playGoSfx } from '@/lib/sarhGoFeedback';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
const MERCHANT_TOKEN_KEY = 'sarh_rider_merchant_token';

interface MenuItem {
    name: string;
    price: number;
    category: string;
    isAvailable: boolean;
}

interface MerchantProfile {
    _id: string;
    name: string;
    category: string;
    phone: string;
    address: string;
    isOpen: boolean;
    menu: MenuItem[];
}

interface MerchantOrder {
    _id: string;
    orderCode: string;
    customerName: string;
    customerPhone: string;
    dropoffAddress: string;
    items: Array<{ name: string; price: number; qty: number }>;
    freeTextOrder?: string;
    notes?: string;
    orderAmount: number;
    deliveryFee: number;
    merchantStatus: 'none' | 'pending_merchant' | 'preparing' | 'ready' | 'rejected';
    status: string;
    riderId?: { name: string; phone: string } | null;
    createdAt: string;
}

export default function SarhGoMerchantPage() {
    const [token, setToken] = useState<string | null>(null);
    const [merchant, setMerchant] = useState<MerchantProfile | null>(null);
    const [orders, setOrders] = useState<MerchantOrder[]>([]);
    const [freeOnlineRiders, setFreeOnlineRiders] = useState<number>(0);
    const [tab, setTab] = useState<'orders' | 'menu'>('orders');

    const [phone, setPhone] = useState('');
    const [pin, setPin] = useState('');
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    // Menu form
    const [itemName, setItemName] = useState('');
    const [itemPrice, setItemPrice] = useState('');
    const [itemCategory, setItemCategory] = useState('رئيسي');

    const seenPendingRef = useRef<Set<string>>(new Set());
    const initDoneRef = useRef(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const saved = localStorage.getItem(MERCHANT_TOKEN_KEY);
        if (saved) setToken(saved);
    }, []);

    const mFetch = useCallback(async (path: string, options: RequestInit = {}, overrideToken?: string | null) => {
        const tk = overrideToken ?? token;
        const res = await fetch(`${API_BASE}/riders${path}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(tk ? { Authorization: `Bearer ${tk}` } : {}),
                ...(options.headers || {})
            }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'تعذر تنفيذ الطلب');
        return data;
    }, [token]);

    const loadOrders = useCallback(async (tk: string) => {
        try {
            const data = await mFetch('/merchant/orders', {}, tk);
            setMerchant(data.merchant);
            setFreeOnlineRiders(Number(data.freeOnlineRiders || 0));
            const nextOrders: MerchantOrder[] = data.orders || [];
            if (initDoneRef.current) {
                const hasNewPending = nextOrders.some(
                    (o) => o.merchantStatus === 'pending_merchant' && !seenPendingRef.current.has(o._id)
                );
                if (hasNewPending) playGoSfx('accept');
            }
            seenPendingRef.current = new Set(nextOrders.map((o) => o._id));
            initDoneRef.current = true;
            setOrders(nextOrders);
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : '';
            if (msg.includes('انتهت صلاحية') || msg.includes('غير صالح')) {
                localStorage.removeItem(MERCHANT_TOKEN_KEY);
                setToken(null);
                setMerchant(null);
            }
        }
    }, [mFetch]);

    useEffect(() => {
        if (!token) return;
        loadOrders(token);
        const timer = setInterval(() => loadOrders(token), 5000);
        return () => clearInterval(timer);
    }, [token, loadOrders]);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setErrorMsg(null);
        try {
            const data = await mFetch('/merchant/login', {
                method: 'POST',
                body: JSON.stringify({ phone, pin })
            }, null);
            localStorage.setItem(MERCHANT_TOKEN_KEY, data.token);
            setToken(data.token);
            setMerchant(data.merchant);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر الدخول');
        } finally {
            setLoading(false);
        }
    };

    const handleAction = async (
        orderId: string,
        action: 'accept_prepare' | 'ready_for_rider' | 'reject',
        prepMinutes?: number
    ) => {
        setErrorMsg(null);
        try {
            playGoSfx(action === 'reject' ? 'tap' : 'success');
            await mFetch(`/merchant/orders/${orderId}/action`, {
                method: 'PATCH',
                body: JSON.stringify({ action, ...(prepMinutes ? { prepMinutes } : {}) })
            });
            setSuccessMsg(
                action === 'ready_for_rider'
                    ? 'تم طرح الطلب لكل طيّاري أسوان بشارة «جاهز للاستلام فوراً»! 🏍️'
                    : action === 'accept_prepare'
                        ? `تم قبول الطلب (${prepMinutes || 15} د) وسينزل للطيّارين قبل الجاهزية بـ 5 دقائق ✅`
                        : 'تم رفض الطلب'
            );
            if (token) await loadOrders(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث الطلب');
        }
    };

    const handleToggleOpen = async () => {
        if (!merchant) return;
        try {
            const data = await mFetch('/merchant/toggle-open', {
                method: 'PATCH',
                body: JSON.stringify({ isOpen: !merchant.isOpen })
            });
            setMerchant(data.merchant);
        } catch {
            // ignore
        }
    };

    const handleAddMenuItem = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!merchant || !itemName.trim()) return;
        const nextMenu = [
            ...(merchant.menu || []),
            { name: itemName.trim(), price: Number(itemPrice) || 0, category: itemCategory || 'عام', isAvailable: true }
        ];
        try {
            const data = await mFetch('/merchant/menu', {
                method: 'PATCH',
                body: JSON.stringify({ menu: nextMenu })
            });
            setMerchant(data.merchant);
            setItemName('');
            setItemPrice('');
            setSuccessMsg('تمت إضافة الصنف للمنيو ✅');
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ المنيو');
        }
    };

    const handleDeleteMenuItem = async (idx: number) => {
        if (!merchant) return;
        const nextMenu = (merchant.menu || []).filter((_, i) => i !== idx);
        try {
            const data = await mFetch('/merchant/menu', {
                method: 'PATCH',
                body: JSON.stringify({ menu: nextMenu })
            });
            setMerchant(data.merchant);
        } catch {
            // ignore
        }
    };

    if (!token || !merchant) {
        return (
            <div dir="rtl" className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
                <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
                    <div className="flex items-center justify-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                            <Store className="w-6 h-6 text-emerald-400" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold">شاشة المطاعم والمحلات — SARH Go</h1>
                            <p className="text-xs text-slate-400">استقبال طلبات أسوان بـ 0% عمولة</p>
                        </div>
                    </div>
                    {errorMsg && (
                        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                            <AlertCircle className="w-4 h-4" /> {errorMsg}
                        </div>
                    )}
                    <form onSubmit={handleLogin} className="space-y-3.5">
                        <input
                            required
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="رقم موبايل المحل *"
                            className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                        />
                        <input
                            required
                            type="password"
                            inputMode="numeric"
                            value={pin}
                            onChange={(e) => setPin(e.target.value)}
                            placeholder="الرقم السري (PIN) *"
                            className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm tracking-widest"
                        />
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm"
                        >
                            {loading ? 'جاري الدخول...' : 'دخول لشاشة المحل'}
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    return (
        <div dir="rtl" className="min-h-screen bg-slate-950 text-white pb-16">
            <header className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                    <Store className="w-6 h-6 text-emerald-400" />
                    <div>
                        <div className="font-bold text-sm">{merchant.name}</div>
                        <div className="text-[11px] text-slate-400">{merchant.address}</div>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={handleToggleOpen}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1 ${merchant.isOpen ? 'bg-emerald-500 text-slate-950' : 'bg-red-500/20 text-red-300'}`}
                    >
                        <Power className="w-3.5 h-3.5" /> {merchant.isOpen ? 'مفتوح' : 'مغلق'}
                    </button>
                    <button onClick={() => token && loadOrders(token)} className="p-2 rounded-xl bg-slate-800 text-slate-300">
                        <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                        onClick={() => { localStorage.removeItem(MERCHANT_TOKEN_KEY); setToken(null); setMerchant(null); }}
                        className="p-2 rounded-xl bg-slate-800 text-red-400"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </header>

            <main className="max-w-2xl mx-auto p-4 space-y-4">
                <div className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${freeOnlineRiders > 0 ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>
                    <span>{freeOnlineRiders > 0 ? `🟢 متاح الآن ${freeOnlineRiders} كباتن في أسوان` : '🔴 لا يوجد كباتن متاحون حالياً'}</span>
                    <span className="text-[11px] opacity-80">تحديث لحظي</span>
                </div>
                {errorMsg && <div className="p-3 rounded-xl bg-red-500/15 text-red-300 text-xs">{errorMsg}</div>}
                {successMsg && <div className="p-3 rounded-xl bg-emerald-500/15 text-emerald-300 text-xs">{successMsg}</div>}

                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                    <button onClick={() => setTab('orders')} className={`py-2.5 rounded-lg text-sm font-bold ${tab === 'orders' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'}`}>
                        الطلبات ({orders.length})
                    </button>
                    <button onClick={() => setTab('menu')} className={`py-2.5 rounded-lg text-sm font-bold ${tab === 'menu' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'}`}>
                        المنيو ({merchant.menu?.length || 0})
                    </button>
                </div>

                {tab === 'orders' && (
                    <div className="space-y-3">
                        {orders.length === 0 ? (
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400 text-sm">
                                لا توجد طلبات بعد — ستصلك رنة فورية مع أول طلب جديد!
                            </div>
                        ) : orders.map((o) => (
                            <div key={o._id} className={`bg-slate-900 rounded-2xl p-4 space-y-3 ${o.merchantStatus === 'pending_merchant' ? 'border-2 border-amber-500' : 'border border-slate-800'}`}>
                                <div className="flex items-center justify-between">
                                    <span className="font-mono text-xs px-2 py-1 rounded bg-slate-800 text-amber-400 font-bold">{o.orderCode}</span>
                                    <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-emerald-300 font-bold">
                                        {o.merchantStatus === 'pending_merchant' ? '🔔 طلب جديد بانتظارك' : o.merchantStatus === 'preparing' ? 'جاري التجهيز' : o.merchantStatus === 'ready' ? 'تم طلب طيّار 🏍️' : 'مرفوض'}
                                    </span>
                                </div>

                                {o.items && o.items.length > 0 && (
                                    <div className="bg-slate-950 rounded-xl p-3 space-y-1 text-xs">
                                        {o.items.map((it, idx) => (
                                            <div key={idx} className="flex justify-between">
                                                <span>{it.qty} × {it.name}</span>
                                                <span className="text-emerald-400 font-bold">{it.price * it.qty} ج.م</span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {o.freeTextOrder && (
                                    <div className="bg-slate-950 rounded-xl p-3 text-xs text-amber-200">
                                        <strong>طلب مكتوب:</strong> {o.freeTextOrder}
                                    </div>
                                )}

                                <div className="text-xs text-slate-300 flex items-center justify-between">
                                    <div>
                                        <div>العميل: <strong>{o.customerName}</strong> — {o.dropoffAddress}</div>
                                        <div className="text-emerald-400 font-bold">قيمة الطلب: {o.orderAmount} ج.م</div>
                                    </div>
                                    <a href={`tel:${o.customerPhone}`} className="px-3 py-1.5 rounded-lg bg-slate-800 text-emerald-300 flex items-center gap-1">
                                        <Phone className="w-3.5 h-3.5" /> اتصال
                                    </a>
                                </div>

                                {o.riderId && (
                                    <div className="text-xs text-blue-300 bg-blue-500/10 p-2 rounded-lg">
                                        🏍️ الطيّار في الطريق: <strong>{o.riderId.name}</strong> ({o.riderId.phone})
                                    </div>
                                )}

                                {o.merchantStatus === 'pending_merchant' && (
                                    <div className="space-y-2 pt-1">
                                        <div className="text-[11px] text-slate-400 font-bold">اختر وقت التجهيز للقبول (ينزل للطيّار قبل الجاهزية بـ 5 دقائق):</div>
                                        <div className="grid grid-cols-4 gap-1.5">
                                            {[10, 15, 20, 30].map((mins) => (
                                                <button
                                                    key={mins}
                                                    onClick={() => handleAction(o._id, 'accept_prepare', mins)}
                                                    className="py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs"
                                                >
                                                    {mins} د
                                                </button>
                                            ))}
                                        </div>
                                        <button onClick={() => handleAction(o._id, 'reject')} className="w-full py-2 rounded-xl bg-red-500/20 text-red-300 font-bold text-xs flex items-center justify-center gap-1">
                                            <XCircle className="w-4 h-4" /> رفض الطلب
                                        </button>
                                    </div>
                                )}

                                {o.merchantStatus === 'preparing' && (
                                    <button onClick={() => handleAction(o._id, 'ready_for_rider')} className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1">
                                        <Bike className="w-4 h-4" /> ✅ الأوردر جاهز للاستلام الآن
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'menu' && (
                    <div className="space-y-4">
                        <form onSubmit={handleAddMenuItem} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                            <div className="text-sm font-bold text-emerald-400">إضافة صنف جديد للمنيو</div>
                            <div className="grid grid-cols-2 gap-2">
                                <input required value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="اسم الصنف *" className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs" />
                                <input required type="number" min="0" value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} placeholder="السعر (ج.م) *" className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs" />
                            </div>
                            <input value={itemCategory} onChange={(e) => setItemCategory(e.target.value)} placeholder="القسم (مثال: ساندوتشات / مشروبات)" className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs" />
                            <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-1">
                                <Plus className="w-4 h-4" /> إضافة للمنيو
                            </button>
                        </form>

                        <div className="space-y-2">
                            {(merchant.menu || []).map((m, idx) => (
                                <div key={idx} className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-between text-xs">
                                    <div>
                                        <span className="font-bold text-white">{m.name}</span>
                                        <span className="text-slate-400 mx-2">({m.category})</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="text-emerald-400 font-bold">{m.price} ج.م</span>
                                        <button onClick={() => handleDeleteMenuItem(idx)} className="text-red-400"><Trash2 className="w-4 h-4" /></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}
