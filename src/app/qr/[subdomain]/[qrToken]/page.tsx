'use client';

import React, { useEffect, useState, use } from 'react';
import axios from 'axios';
import { Bell, Receipt, Gamepad2, Send, Plus, Minus, ShoppingBag, CheckCircle2, XCircle, Clock } from 'lucide-react';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

interface Product {
    _id: string;
    name: string;
    price: number;
    isCountable?: boolean;
    stock?: number;
}

export default function PublicRoomQrPage({
    params
}: {
    params: Promise<{ subdomain: string; qrToken: string }>;
}) {
    const { subdomain, qrToken } = use(params);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [tenant, setTenant] = useState<any>(null);
    const [room, setRoom] = useState<any>(null);
    const [hasActiveSession, setHasActiveSession] = useState(false);
    const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
    const [requiresSessionPin, setRequiresSessionPin] = useState(false);
    const [sessionPin, setSessionPin] = useState('');
    const [products, setProducts] = useState<Product[]>([]);
    const [cart, setCart] = useState<Record<string, number>>({});
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
    const [requestStatus, setRequestStatus] = useState<'pending' | 'accepted' | 'rejected' | null>(null);

    useEffect(() => {
        const load = async () => {
            try {
                const res = await axios.get(`${API_BASE_URL}/lounge/public/menu/${subdomain}/${qrToken}`);
                const d = res.data?.data;
                setTenant(d.tenant);
                setRoom(d.room);
                setHasActiveSession(Boolean(d.hasActiveSession));
                setActiveSessionId(d.activeSessionId || null);
                setRequiresSessionPin(Boolean(d.requiresSessionPin));
                if (d.activeSessionId && typeof window !== 'undefined') {
                    const savedPin = localStorage.getItem(`sarh_qr_pin_${qrToken}_${d.activeSessionId}`) || '';
                    if (savedPin) setSessionPin(savedPin);
                }
                setProducts(d.products || []);
            } catch (err: any) {
                setError(err?.response?.data?.error || 'تعذر فتح صفحة الغرفة');
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [subdomain, qrToken]);

    useEffect(() => {
        if (!activeRequestId || requestStatus !== 'pending') return;
        const interval = setInterval(async () => {
            try {
                const res = await axios.get(`${API_BASE_URL}/lounge/public/request-status/${activeRequestId}`);
                const st = res.data?.data?.status;
                if (st && st !== 'pending') {
                    setRequestStatus(st);
                }
            } catch {
                // ignore
            }
        }, 4000);
        return () => clearInterval(interval);
    }, [activeRequestId, requestStatus]);

    const sendRequest = async (type: 'order' | 'waiter' | 'bill' | 'controller' | 'message', extra: any = {}) => {
        if (requiresSessionPin && sessionPin.trim().length < 3) {
            setFeedback('⚠️ اكتب كود الجلسة (3 أرقام) من الكاشير أولاً');
            return;
        }
        setSending(true);
        setFeedback('');
        try {
            const res = await axios.post(`${API_BASE_URL}/lounge/public/request/${subdomain}/${qrToken}`, {
                type,
                sessionPin: sessionPin.trim(),
                ...extra
            });
            if (activeSessionId && sessionPin.trim() && typeof window !== 'undefined') {
                localStorage.setItem(`sarh_qr_pin_${qrToken}_${activeSessionId}`, sessionPin.trim());
            }
            const reqId = res.data?.data?.id;
            setActiveRequestId(reqId || null);
            setRequestStatus('pending');
            if (type === 'order') setCart({});
            if (type === 'message') setMessage('');
            setFeedback('✅ تم إرسال طلبك للكاشير فوراً!');
        } catch (err: any) {
            if (err?.response?.data?.code === 'INVALID_SESSION_PIN') {
                setSessionPin('');
                if (activeSessionId && typeof window !== 'undefined') {
                    localStorage.removeItem(`sarh_qr_pin_${qrToken}_${activeSessionId}`);
                }
            }
            setFeedback(`⚠️ ${err?.response?.data?.error || 'تعذر إرسال الطلب الآن'}`);
        } finally {
            setSending(false);
        }
    };

    const cartItems = Object.entries(cart)
        .filter(([, qty]) => qty > 0)
        .map(([productId, qty]) => {
            const p = products.find((x) => x._id === productId);
            return p ? { productId, name: p.name, price: p.price, qty } : null;
        })
        .filter(Boolean) as Array<{ productId: string; name: string; price: number; qty: number }>;

    const isOrdersOnlyTable = room?.billingMode === 'orders_only';
    const canInteract = hasActiveSession || isOrdersOnlyTable;

    const cartTotal = cartItems.reduce((sum, i) => sum + i.price * i.qty, 0);

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center p-6" dir="rtl">
                جاري تحميل المنيو وخدمة الغرفة...
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen bg-slate-950 text-rose-400 flex items-center justify-center p-6 text-center" dir="rtl">
                {error}
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 pb-24" dir="rtl">
            <div className="max-w-lg mx-auto p-4 space-y-5">
                {/* Header */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                        <div className="text-xs text-slate-400">{tenant?.name}</div>
                        <h1 className="text-lg font-black text-white flex items-center gap-2">
                            <span>{room?.icon || '🎮'}</span> {room?.name}
                        </h1>
                    </div>
                    <span
                        className={`text-xs font-bold px-3 py-1 rounded-full ${
                            canInteract
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                        }`}
                    >
                        {hasActiveSession ? 'جلسة نشطة' : isOrdersOnlyTable ? 'جاهزة للطلب' : 'الغرفة مغلقة'}
                    </span>
                </div>

                {!canInteract && (
                    <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 text-xs text-amber-200 leading-relaxed">
                        الغرفة غير مفتوحة حالياً على السيستم — اطلب من الكاشير فتح الجلسة أولاً لتفعيل الطلبات ونداء الخدمة.
                    </div>
                )}

                {requiresSessionPin && canInteract && (
                    <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                        <div className="text-xs">
                            <div className="font-bold text-amber-300">🔐 كود الجلسة (مرة واحدة)</div>
                            <div className="text-[11px] text-slate-400">اسأل الكاشير عن كود الـ 3 أرقام للغرفة</div>
                        </div>
                        <input
                            type="tel"
                            inputMode="numeric"
                            maxLength={4}
                            value={sessionPin}
                            onChange={(e) => setSessionPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            placeholder="مثلاً 482"
                            className="w-28 text-center font-mono text-base font-black tracking-widest bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl py-2 px-2 text-white outline-none"
                        />
                    </div>
                )}

                {/* Live Request Status */}
                {requestStatus && (
                    <div
                        className={`rounded-2xl p-3.5 text-xs font-bold flex items-center gap-2 border ${
                            requestStatus === 'accepted'
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                : requestStatus === 'rejected'
                                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                                    : 'bg-blue-500/15 border-blue-500/30 text-blue-200'
                        }`}
                    >
                        {requestStatus === 'accepted' && <CheckCircle2 size={16} />}
                        {requestStatus === 'rejected' && <XCircle size={16} />}
                        {requestStatus === 'pending' && <Clock size={16} className="animate-pulse" />}
                        <span>
                            {requestStatus === 'accepted'
                                ? 'تم قبول طلبك من الكاشير وجاري التنفيذ!'
                                : requestStatus === 'rejected'
                                    ? 'عذراً، تم رفض الطلب من الكاشير.'
                                    : 'طلبك وصل للكاشير وفي انتظار القبول...'}
                        </span>
                    </div>
                )}

                {feedback && (
                    <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 font-semibold">
                        {feedback}
                    </div>
                )}

                {/* Quick Actions */}
                <div className={`grid ${isOrdersOnlyTable ? 'grid-cols-2' : 'grid-cols-3'} gap-2.5`}>
                    <button
                        type="button"
                        disabled={!canInteract || sending}
                        onClick={() => sendRequest('waiter')}
                        className="bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 rounded-2xl p-3.5 flex flex-col items-center gap-2 text-xs font-bold text-white"
                    >
                        <Bell size={20} className="text-amber-400" />
                        نداء ويتر
                    </button>
                    <button
                        type="button"
                        disabled={!canInteract || sending}
                        onClick={() => sendRequest('bill')}
                        className="bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 rounded-2xl p-3.5 flex flex-col items-center gap-2 text-xs font-bold text-white"
                    >
                        <Receipt size={20} className="text-emerald-400" />
                        طلب الحساب
                    </button>
                    {!isOrdersOnlyTable && (
                        <button
                            type="button"
                            disabled={!canInteract || sending}
                            onClick={() => sendRequest('controller')}
                            className="bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-800 rounded-2xl p-3.5 flex flex-col items-center gap-2 text-xs font-bold text-white"
                        >
                            <Gamepad2 size={20} className="text-violet-400" />
                            دراع تاني
                        </button>
                    )}
                </div>

                {/* Free-text message */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                    <label className="text-xs font-bold text-slate-300 block">رسالة سريعة للكاشير</label>
                    <div className="flex gap-2">
                        <input
                            type="text"
                            maxLength={200}
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="مثلاً: عايزين شاحن أو تغيير لعبة..."
                            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                        />
                        <button
                            type="button"
                            disabled={!canInteract || sending || !message.trim()}
                            onClick={() => sendRequest('message', { message })}
                            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1"
                        >
                            <Send size={14} /> إرسال
                        </button>
                    </div>
                </div>

                {/* Interactive Menu */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                    <div className="p-4 border-b border-slate-800 font-black text-sm text-white flex items-center gap-2">
                        <ShoppingBag size={16} className="text-emerald-400" /> المنيو التفاعلي
                    </div>
                    {products.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400">لا توجد أصناف متاحة حالياً.</div>
                    ) : (
                        <div className="divide-y divide-slate-800/70">
                            {products.map((p) => {
                                const qty = cart[p._id] || 0;
                                const maxQty = p.isCountable && typeof p.stock === 'number' ? Math.max(0, p.stock) : 20;
                                return (
                                    <div key={p._id} className="p-3.5 flex items-center justify-between gap-3">
                                        <div>
                                            <div className="text-sm font-bold text-white">{p.name}</div>
                                            <div className="text-xs text-emerald-400 font-mono flex items-center gap-2">
                                                <span>{p.price} {tenant?.currency || 'ج.م'}</span>
                                                {p.isCountable && typeof p.stock === 'number' && (
                                                    <span className="text-[11px] text-slate-400 font-sans">• المتاح: {p.stock}</span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {qty > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setCart((c) => ({ ...c, [p._id]: Math.max(0, (c[p._id] || 0) - 1) }))}
                                                    className="w-7 h-7 rounded-lg bg-slate-800 text-white flex items-center justify-center"
                                                >
                                                    <Minus size={14} />
                                                </button>
                                            )}
                                            {qty > 0 && <span className="w-5 text-center font-mono text-xs font-bold">{qty}</span>}
                                            <button
                                                type="button"
                                                disabled={!canInteract || qty >= maxQty}
                                                onClick={() => setCart((c) => ({ ...c, [p._id]: Math.min(maxQty, (c[p._id] || 0) + 1) }))}
                                                className="w-7 h-7 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white flex items-center justify-center"
                                            >
                                                <Plus size={14} />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* Sticky Order Submit Bar */}
            {cartItems.length > 0 && (
                <div className="fixed bottom-0 inset-x-0 bg-slate-900/95 border-t border-slate-800 p-3 backdrop-blur">
                    <div className="max-w-lg mx-auto">
                        <button
                            type="button"
                            disabled={!canInteract || sending}
                            onClick={() => sendRequest('order', { items: cartItems })}
                            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-black text-sm flex items-center justify-between px-4"
                        >
                            <span>إرسال الطلب للكاشير ({cartItems.reduce((s, i) => s + i.qty, 0)} صنف)</span>
                            <span className="font-mono">{cartTotal} {tenant?.currency || 'ج.م'}</span>
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
