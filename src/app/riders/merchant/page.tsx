'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Store,
    Power,
    RefreshCw,
    LogOut,
    XCircle,
    Bike,
    Plus,
    Trash2,
    AlertCircle,
    Phone,
    Volume2,
    Clock,
    CheckCircle2,
    UtensilsCrossed,
    Banknote,
    MapPin
} from 'lucide-react';
import { playGoSfx } from '@/lib/sarhGoFeedback';
import AswanMapPicker, { type LatLng } from '@/components/AswanMapPicker';
import {
    POPULAR_ASWAN_CHIPS,
    parseCoordsFromMapLink,
    isShortGoogleMapsLink,
    resolveShortMapLink,
    searchLocalAswanPlaces,
    type AswanPlace
} from '@/lib/aswanPlaces';

const API_BASE = '/api/v1';
const MERCHANT_TOKEN_KEY = 'sarh_rider_merchant_token';

interface MenuItem {
    name: string;
    price: number;
    category: string;
    description?: string;
    imageUrl?: string;
    isAvailable: boolean;
}

interface MerchantProfile {
    _id: string;
    name: string;
    category: string;
    phone: string;
    address: string;
    coords?: { lat: number; lng: number };
    isOpen: boolean;
    instapayHandle?: string;
    walletPhone?: string;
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
    paymentMethod?: string;
    paymentReference?: string;
    paymentProofImage?: string;
    merchantStatus: 'none' | 'pending_merchant' | 'awaiting_customer_approval' | 'awaiting_payment' | 'payment_submitted' | 'preparing' | 'ready' | 'rejected';
    merchantRejectionReason?: string;
    merchantProposalNote?: string;
    proposedOrderAmount?: number | null;
    status: string;
    prepMinutes?: number;
    dispatchAt?: string | null;
    riderArrivedAt?: string | null;
    selfDeliveredByMerchant?: boolean;
    riderId?: { name: string; phone: string } | null;
    createdAt: string;
}

type MerchantTab = 'new' | 'active' | 'history' | 'menu';

export default function SarhGoMerchantPage() {
    const [token, setToken] = useState<string | null>(null);
    const [merchant, setMerchant] = useState<MerchantProfile | null>(null);
    const [orders, setOrders] = useState<MerchantOrder[]>([]);
    const [freeOnlineRiders, setFreeOnlineRiders] = useState<number>(0);
    const [tab, setTab] = useState<MerchantTab>('new');
    const [nowTick, setNowTick] = useState<number>(() => Date.now());

    const [phone, setPhone] = useState('');
    const [pin, setPin] = useState('');
    const [loading, setLoading] = useState(false);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    // Menu form
    const [itemName, setItemName] = useState('');
    const [itemPrice, setItemPrice] = useState('');
    const [itemCategory, setItemCategory] = useState('رئيسي');
    const [itemDescription, setItemDescription] = useState('');
    const [itemImageUrl, setItemImageUrl] = useState('');
    const [menuSearch, setMenuSearch] = useState('');
    const [menuCategoryFilter, setMenuCategoryFilter] = useState('الكل');
    const [instapayInput, setInstapayInput] = useState('');
    const [walletInput, setWalletInput] = useState('');
    const [zoomImage, setZoomImage] = useState<string | null>(null);
    const [mutedCallIds, setMutedCallIds] = useState<string[]>([]);
    const [rejectOrderTarget, setRejectOrderTarget] = useState<MerchantOrder | null>(null);
    const [rejectReasonInput, setRejectReasonInput] = useState('');
    const [proposeOrderTarget, setProposeOrderTarget] = useState<MerchantOrder | null>(null);
    const [proposeAmountInput, setProposeAmountInput] = useState('');
    const [proposeNoteInput, setProposeNoteInput] = useState('');
    const [showRequestRiderModal, setShowRequestRiderModal] = useState(false);
    const [rrCustomerName, setRrCustomerName] = useState('');
    const [rrCustomerPhone, setRrCustomerPhone] = useState('');
    const [rrDropoff, setRrDropoff] = useState('');
    const [rrDropoffCoords, setRrDropoffCoords] = useState<LatLng | null>(null);
    const [rrSuggestions, setRrSuggestions] = useState<AswanPlace[]>([]);
    const [rrDistanceKm, setRrDistanceKm] = useState<number>(0);
    const [rrMinFee, setRrMinFee] = useState<number>(30);
    const [rrOrderAmount, setRrOrderAmount] = useState('0');
    const [rrDeliveryFee, setRrDeliveryFee] = useState('30');
    const [rrNotes, setRrNotes] = useState('');
    const [rrSubmitting, setRrSubmitting] = useState(false);
    const paymentInitRef = useRef(false);

    useEffect(() => {
        if (!showRequestRiderModal || !merchant?.coords?.lat || !rrDropoffCoords) return;
        let cancelled = false;
        fetch(`${API_BASE}/riders/public/estimate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                city: 'aswan',
                pickupCoords: merchant.coords,
                dropoffCoords: rrDropoffCoords
            })
        })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (!cancelled && d?.estimate) {
                    const estMin = Math.max(30, Number(d.estimate.minDeliveryFee || 30));
                    setRrDistanceKm(Number(d.estimate.distanceKm || 0));
                    setRrMinFee(estMin);
                    setRrDeliveryFee(String(estMin));
                }
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [showRequestRiderModal, merchant?.coords, rrDropoffCoords]);

    const seenPendingRef = useRef<Set<string>>(new Set());
    const seenArrivedRef = useRef<Set<string>>(new Set());
    const initDoneRef = useRef(false);
    const audioCtxRef = useRef<AudioContext | null>(null);

    const playMerchantChime = useCallback((kind: 'new_order' | 'rider_arrived') => {
        if (typeof window === 'undefined') return;
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(kind === 'new_order' ? [300, 120, 300, 120, 400] : [200, 100, 200]);
            }
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;
            if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
            const ctx = audioCtxRef.current;
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            const notes = kind === 'new_order'
                ? [784, 1046, 1318, 0, 784, 1046, 1318]
                : [587, 880, 1175];
            notes.forEach((freq, idx) => {
                if (freq === 0) return;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = kind === 'new_order' ? 'sawtooth' : 'triangle';
                osc.frequency.value = freq;
                const start = ctx.currentTime + idx * 0.13;
                gain.gain.setValueAtTime(0.001, start);
                gain.gain.exponentialRampToValueAtTime(0.55, start + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(start);
                osc.stop(start + 0.13);
            });
        } catch {
            // ignore audio errors
        }
    }, []);

    // Unlock audio on first touch/click
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const unlock = () => {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (AudioCtx && !audioCtxRef.current) audioCtxRef.current = new AudioCtx();
            if (audioCtxRef.current?.state === 'suspended') audioCtxRef.current.resume().catch(() => {});
        };
        window.addEventListener('touchstart', unlock, { once: true, passive: true });
        window.addEventListener('click', unlock, { once: true });
        return () => {
            window.removeEventListener('touchstart', unlock);
            window.removeEventListener('click', unlock);
        };
    }, []);

    // Live 1s ticker when any active order has a waiting rider or is waiting for rider dispatch
    useEffect(() => {
        const needsTick = orders.some(
            (o) =>
                (Boolean(o.riderArrivedAt) && !['delivered', 'cancelled'].includes(o.status)) ||
                (o.merchantStatus === 'ready' && o.status === 'pending' && !o.riderId)
        );
        if (!needsTick) return;
        const t = setInterval(() => setNowTick(Date.now()), 1000);
        return () => clearInterval(t);
    }, [orders]);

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
            if (!paymentInitRef.current && data.merchant) {
                setInstapayInput(data.merchant.instapayHandle || '');
                setWalletInput(data.merchant.walletPhone || '');
                paymentInitRef.current = true;
            }
            setFreeOnlineRiders(Number(data.freeOnlineRiders || 0));
            const nextOrders: MerchantOrder[] = data.orders || [];
            if (initDoneRef.current) {
                const hasNewPending = nextOrders.some(
                    (o) => o.merchantStatus === 'pending_merchant' && o.status !== 'cancelled' && !seenPendingRef.current.has(o._id)
                );
                const hasNewArrived = nextOrders.some(
                    (o) => Boolean(o.riderArrivedAt) && !['delivered', 'cancelled'].includes(o.status) && !seenArrivedRef.current.has(o._id)
                );
                if (hasNewPending) {
                    playMerchantChime('new_order');
                } else if (hasNewArrived) {
                    playMerchantChime('rider_arrived');
                }
            }
            seenPendingRef.current = new Set(
                nextOrders.filter((o) => o.merchantStatus === 'pending_merchant').map((o) => o._id)
            );
            seenArrivedRef.current = new Set(
                nextOrders.filter((o) => Boolean(o.riderArrivedAt)).map((o) => o._id)
            );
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
    }, [mFetch, playMerchantChime]);

    useEffect(() => {
        if (!token) return;
        loadOrders(token);
        const timer = setInterval(() => loadOrders(token), 4000);
        return () => clearInterval(timer);
    }, [token, loadOrders]);

    // Register Capacitor FCM Push + Call Channel when running inside SARH-Go-Merchant APK
    useEffect(() => {
        if (!token || typeof window === 'undefined') return;
        const cap = (window as unknown as {
            Capacitor?: {
                isNativePlatform?: () => boolean;
                Plugins?: {
                    PushNotifications?: {
                        requestPermissions?: () => Promise<{ receive?: string }>;
                        register?: () => Promise<void>;
                        createChannel?: (opts: Record<string, unknown>) => Promise<void>;
                        addListener?: (event: string, cb: (data: { value?: string }) => void) => Promise<{ remove?: () => void }>;
                    };
                };
            };
        }).Capacitor;
        const push = cap?.Plugins?.PushNotifications;
        if (!cap?.isNativePlatform?.() || !push) return;

        let regHandle: { remove?: () => void } | null = null;
        (async () => {
            try {
                await push.createChannel?.({
                    id: 'sarh_merchant_call',
                    name: 'رنة طلبات مطاعم صَرْح Go',
                    description: 'رنة مكالمة كاملة متواصلة عند وصول طلب جديد للمطعم',
                    importance: 5,
                    visibility: 1,
                    vibration: true,
                    sound: 'sarh_merchant_call_ring'
                });
                const perm = await push.requestPermissions?.();
                if (perm?.receive !== 'granted') return;
                regHandle = (await push.addListener?.('registration', (t) => {
                    if (t?.value) {
                        mFetch('/merchant/fcm-token', {
                            method: 'PATCH',
                            body: JSON.stringify({ fcmToken: t.value })
                        }, token).catch(() => {});
                    }
                })) || null;
                await push.register?.();
            } catch {
                // ignore push init errors
            }
        })();
        return () => {
            regHandle?.remove?.();
        };
    }, [token, mFetch]);

    // Incoming Call Order: first pending_merchant order not muted
    const incomingCallOrder = useMemo(
        () =>
            orders.find(
                (o) =>
                    o.merchantStatus === 'pending_merchant' &&
                    !['delivered', 'cancelled'].includes(o.status) &&
                    !mutedCallIds.includes(o._id)
            ) || null,
        [orders, mutedCallIds]
    );

    // Continuous phone-call Ring-Ring loop while incomingCallOrder is active
    useEffect(() => {
        if (!incomingCallOrder) return;
        playMerchantChime('new_order');
        const ringTimer = setInterval(() => {
            playMerchantChime('new_order');
        }, 2400);
        return () => clearInterval(ringTimer);
    }, [incomingCallOrder, playMerchantChime]);

    const { newOrders, activeOrders, historyOrders, todayRevenue } = useMemo(() => {
        const n: MerchantOrder[] = [];
        const a: MerchantOrder[] = [];
        const h: MerchantOrder[] = [];
        let rev = 0;
        const todayStr = new Date().toDateString();

        for (const o of orders) {
            const isTerminal = ['delivered', 'cancelled'].includes(o.status) || o.merchantStatus === 'rejected';
            if (isTerminal) {
                h.push(o);
                if (o.status === 'delivered' && new Date(o.createdAt).toDateString() === todayStr) {
                    rev += Number(o.orderAmount || 0);
                }
            } else if (o.merchantStatus === 'pending_merchant' || o.merchantStatus === 'payment_submitted') {
                n.push(o);
            } else {
                a.push(o);
            }
        }
        return { newOrders: n, activeOrders: a, historyOrders: h, todayRevenue: rev };
    }, [orders]);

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
        action: 'accept_prepare' | 'request_payment' | 'confirm_payment_prepare' | 'ready_for_rider' | 'reject' | 'propose_change' | 'self_deliver' | 'self_delivered',
        prepMinutes?: number,
        extra?: { reason?: string; note?: string; proposedOrderAmount?: number }
    ) => {
        setBusyId(orderId);
        setErrorMsg(null);
        try {
            playGoSfx(action === 'reject' ? 'tap' : 'success');
            await mFetch(`/merchant/orders/${orderId}/action`, {
                method: 'PATCH',
                body: JSON.stringify({
                    action,
                    ...(prepMinutes ? { prepMinutes } : {}),
                    ...(extra || {})
                })
            });
            setSuccessMsg(
                action === 'ready_for_rider'
                    ? 'تم طرح الطلب لكل طيّاري أسوان بشارة «جاهز للاستلام فوراً»! 🏍️'
                    : action === 'propose_change'
                    ? 'تم إرسال تعديل السعر/الملاحظة للعميل وبانتظار موافقته 📩'
                    : action === 'request_payment'
                        ? 'تم إرسال طلب التحويل للعميل — سيصلك السكرين شوت خلال دقائق 💳'
                        : action === 'confirm_payment_prepare'
                            ? 'تم تأكيد وصول التحويل وبدء التجهيز ✅'
                            : action === 'accept_prepare'
                                ? `تم قبول الطلب (${prepMinutes || 15} د) وسينزل للطيّارين قبل الجاهزية بـ 5 دقائق ✅`
                                : action === 'self_deliver'
                                    ? 'تم تحويل الطلب لـ «في الطريق بدليفري المطعم الخاص» وسحبه من قائمة الكباتن 🏍️'
                                    : action === 'self_delivered'
                                        ? 'تم تأكيد تسليم الطلب للعميل بنجاح ✅'
                                        : 'تم رفض الطلب'
            );
            if (action === 'accept_prepare' || action === 'confirm_payment_prepare') setTab('active');
            if (token) await loadOrders(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث الطلب');
        } finally {
            setBusyId(null);
        }
    };

    const handleToggleOpen = async () => {
        if (!merchant) return;
        try {
            playGoSfx('tap');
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
            {
                name: itemName.trim(),
                price: Number(itemPrice) || 0,
                category: itemCategory || 'عام',
                description: itemDescription.trim(),
                imageUrl: itemImageUrl.trim(),
                isAvailable: true
            }
        ];
        try {
            playGoSfx('success');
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

    const handleSavePaymentSettings = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        try {
            playGoSfx('success');
            const data = await mFetch('/merchant/payment', {
                method: 'PATCH',
                body: JSON.stringify({ instapayHandle: instapayInput, walletPhone: walletInput })
            });
            setMerchant(data.merchant);
            setSuccessMsg(data.message || 'تم حفظ بيانات الدفع المسبق بنجاح ✅');
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ بيانات الدفع');
        }
    };

    const handleToggleMenuItem = async (idx: number) => {
        if (!merchant) return;
        const nextMenu = (merchant.menu || []).map((m, i) =>
            i === idx ? { ...m, isAvailable: m.isAvailable === false ? true : false } : m
        );
        try {
            playGoSfx('tap');
            const data = await mFetch('/merchant/menu', {
                method: 'PATCH',
                body: JSON.stringify({ menu: nextMenu })
            });
            setMerchant(data.merchant);
        } catch {
            // ignore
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
            <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-4">
                <div className="w-full max-w-md bg-white shadow-sm border border-slate-200 rounded-2xl p-6 space-y-5 shadow-2xl">
                    <div className="flex items-center justify-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                            <Store className="w-6 h-6 text-emerald-600" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold">شاشة المطاعم والمحلات — SARH Go</h1>
                            <p className="text-xs text-slate-500">استقبال طلبات أسوان بـ 0% عمولة</p>
                        </div>
                    </div>
                    {incomingCallOrder && (
                <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-white shadow-sm border-2 border-emerald-500/70 shadow-2xl p-6 space-y-5 text-center">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center animate-bounce shadow-lg shadow-emerald-500/30">
                                <Phone className="w-10 h-10 text-emerald-600" />
                            </div>
                            <div>
                                <div className="text-xs font-black uppercase tracking-wider text-emerald-600 animate-pulse">
                                    📞 مكالمة طلب جديد وارد الآن
                                </div>
                                <h2 className="text-2xl font-black text-slate-900 mt-1">
                                    طلب #{incomingCallOrder.orderCode || incomingCallOrder._id.slice(-4).toUpperCase()}
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {incomingCallOrder.customerName} • {incomingCallOrder.dropoffAddress}
                                </p>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-right space-y-1.5 max-h-40 overflow-y-auto">
                            {incomingCallOrder.items?.map((it, i) => (
                                <div key={i} className="flex items-center justify-between text-sm font-bold text-slate-900">
                                    <span>{it.qty}× {it.name}</span>
                                    <span className="text-emerald-600">{it.price * it.qty} ج.م</span>
                                </div>
                            ))}
                            {incomingCallOrder.freeTextOrder && (
                                <div className="text-sm font-bold text-orange-600">📝 {incomingCallOrder.freeTextOrder}</div>
                            )}
                            <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between text-sm font-black">
                                <span className="text-slate-500">
                                    {incomingCallOrder.paymentMethod === 'prepaid' ? '💳 دفع مسبق' : '💵 كاش المطعم'}
                                </span>
                                <span className="text-emerald-600 text-base">{incomingCallOrder.orderAmount} ج.م</span>
                            </div>
                        </div>

                        <div className="space-y-2.5">
                            {incomingCallOrder.paymentMethod === 'prepaid' ? (
                                <button
                                    type="button"
                                    disabled={busyId === incomingCallOrder._id}
                                    onClick={() => handleAction(incomingCallOrder._id, 'request_payment')}
                                    className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-base shadow-lg active:scale-95 transition"
                                >
                                    ✅ موافق — اطلب التحويل من العميل
                                </button>
                            ) : (
                                <div className="grid grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        disabled={busyId === incomingCallOrder._id}
                                        onClick={() => handleAction(incomingCallOrder._id, 'accept_prepare', 15)}
                                        className="py-3.5 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-sm shadow-lg active:scale-95 transition"
                                    >
                                        ✅ قبول (15 د)
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busyId === incomingCallOrder._id}
                                        onClick={() => handleAction(incomingCallOrder._id, 'accept_prepare', 30)}
                                        className="py-3.5 rounded-2xl bg-gradient-to-l from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-md shadow-orange-500/25 font-black text-sm shadow-lg active:scale-95 transition"
                                    >
                                        ✅ قبول (30 د)
                                    </button>
                                </div>
                            )}
                            <button
                                type="button"
                                disabled={busyId === incomingCallOrder._id}
                                onClick={() => {
                                    setMutedCallIds((prev) => [...prev, incomingCallOrder._id]);
                                    setProposeOrderTarget(incomingCallOrder);
                                    setProposeAmountInput(String(incomingCallOrder.orderAmount || ''));
                                    setProposeNoteInput('');
                                }}
                                className="w-full py-2.5 rounded-xl bg-blue-500/20 border border-blue-500/40 text-blue-700 font-bold text-xs active:scale-95 transition"
                            >
                                ✏️ تعديل السعر / إرسال ملاحظة للعميل
                            </button>
                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    disabled={busyId === incomingCallOrder._id}
                                    onClick={() => {
                                        setMutedCallIds((prev) => [...prev, incomingCallOrder._id]);
                                        setRejectOrderTarget(incomingCallOrder);
                                        setRejectReasonInput('');
                                    }}
                                    className="py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-600 font-bold text-xs active:scale-95 transition"
                                >
                                    ❌ اعتذار
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMutedCallIds((prev) => [...prev, incomingCallOrder._id])}
                                    className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs active:scale-95 transition"
                                >
                                    🔇 كتم الرنة
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {rejectOrderTarget && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-2xl bg-white shadow-sm border border-red-500/40 p-5 space-y-4">
                        <h3 className="text-base font-black text-red-600">❌ الاعتذار عن الطلب #{rejectOrderTarget.orderCode || rejectOrderTarget._id.slice(-4).toUpperCase()}</h3>
                        <p className="text-xs text-slate-500">اكتب سبب الاعتذار (اختياري) ليصل للعميل بوضوح:</p>
                        <div className="flex flex-wrap gap-1.5">
                            {['الصنف غير متوفر حالياً', 'ضغط شديد في المطبخ', 'المطعم يغلق الآن'].map((preset) => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setRejectReasonInput(preset)}
                                    className="px-2.5 py-1 rounded-full bg-slate-100 text-[11px] text-slate-800 hover:bg-slate-200"
                                >
                                    {preset}
                                </button>
                            ))}
                        </div>
                        <input
                            value={rejectReasonInput}
                            onChange={(e) => setRejectReasonInput(e.target.value)}
                            placeholder="سبب الاعتذار (اختياري)..."
                            className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                disabled={busyId === rejectOrderTarget._id}
                                onClick={async () => {
                                    const id = rejectOrderTarget._id;
                                    setRejectOrderTarget(null);
                                    await handleAction(id, 'reject', undefined, { reason: rejectReasonInput });
                                }}
                                className="py-2.5 rounded-xl bg-red-600 text-white font-black text-xs"
                            >
                                تأكيد الاعتذار
                            </button>
                            <button
                                type="button"
                                onClick={() => setRejectOrderTarget(null)}
                                className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
                            >
                                تراجع
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {proposeOrderTarget && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-2xl bg-white shadow-sm border border-blue-500/40 p-5 space-y-4">
                        <h3 className="text-base font-black text-blue-700">✏️ تعديل السعر / ملاحظة للعميل</h3>
                        <div className="space-y-2">
                            <label className="text-xs text-slate-500 block">السعر الجديد للطلب (ج.م)</label>
                            <input
                                type="number"
                                min={0}
                                value={proposeAmountInput}
                                onChange={(e) => setProposeAmountInput(e.target.value)}
                                placeholder="مثال: 95"
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm font-bold text-emerald-600"
                            />
                            <label className="text-xs text-slate-500 block">ملاحظة للعميل (مثال: تعديل سعر أو بديل متاح)</label>
                            <textarea
                                rows={2}
                                value={proposeNoteInput}
                                onChange={(e) => setProposeNoteInput(e.target.value)}
                                placeholder="اكتب رسالتك للعميل..."
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                disabled={busyId === proposeOrderTarget._id}
                                onClick={async () => {
                                    const id = proposeOrderTarget._id;
                                    setProposeOrderTarget(null);
                                    await handleAction(id, 'propose_change', 15, {
                                        proposedOrderAmount: proposeAmountInput !== '' ? Number(proposeAmountInput) : undefined,
                                        note: proposeNoteInput
                                    });
                                }}
                                className="py-2.5 rounded-xl bg-blue-500 text-slate-950 font-black text-xs"
                            >
                                إرسال للعميل
                            </button>
                            <button
                                type="button"
                                onClick={() => setProposeOrderTarget(null)}
                                className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showRequestRiderModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
                    <form
                        onSubmit={async (e) => {
                            e.preventDefault();
                            setRrSubmitting(true);
                            setErrorMsg(null);
                            try {
                                await mFetch('/merchant/request-rider', {
                                    method: 'POST',
                                    body: JSON.stringify({
                                        customerName: rrCustomerName,
                                        customerPhone: rrCustomerPhone,
                                        dropoffAddress: rrDropoff,
                                        dropoffCoords: rrDropoffCoords,
                                        orderAmount: Number(rrOrderAmount) || 0,
                                        deliveryFee: Number(rrDeliveryFee) || rrMinFee,
                                        notes: rrNotes
                                    })
                                });
                                setShowRequestRiderModal(false);
                                setRrCustomerName('');
                                setRrCustomerPhone('');
                                setRrDropoff('');
                                setRrDropoffCoords(null);
                                setRrSuggestions([]);
                                setRrDistanceKm(0);
                                setRrMinFee(30);
                                setRrOrderAmount('0');
                                setRrDeliveryFee('30');
                                setRrNotes('');
                                setTab('active');
                                setSuccessMsg('تم إرسال طلب الطيّار فوراً لكل كباتن أسوان! 🏍️');
                                if (token) await loadOrders(token);
                            } catch (err: unknown) {
                                setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال طلب الطيّار');
                            } finally {
                                setRrSubmitting(false);
                            }
                        }}
                        className="w-full max-w-md my-auto rounded-2xl bg-white border border-orange-200 shadow-2xl p-4 space-y-3 max-h-[92vh] overflow-y-auto"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-orange-600">🏍️ اطلب طيّار الآن</h3>
                            <button type="button" onClick={() => setShowRequestRiderModal(false)} className="text-slate-400 text-sm px-2">✕</button>
                        </div>

                        <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 text-[11px] font-bold text-orange-700">
                            📍 نقطة الاستلام (ثابتة): {merchant?.name} — {merchant?.address}
                        </div>

                        {/* Interactive Aswan Map (Pickup fixed on Merchant, Dropoff draggable) */}
                        <AswanMapPicker
                            pickupCoords={merchant?.coords || { lat: 24.0889, lng: 32.8998 }}
                            dropoffCoords={rrDropoffCoords}
                            activePin="dropoff"
                            onChangeActivePin={() => {}}
                            onChangePickup={() => {}}
                            onChangeDropoff={(coords, autoLabel) => {
                                setRrDropoffCoords(coords);
                                if (autoLabel) {
                                    setRrDropoff(autoLabel);
                                    setRrSuggestions([]);
                                }
                            }}
                        />

                        <div className="relative">
                            <input
                                required
                                value={rrDropoff}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    const parsed = parseCoordsFromMapLink(val);
                                    if (parsed) {
                                        setRrDropoff(parsed.label);
                                        setRrDropoffCoords({ lat: parsed.lat, lng: parsed.lng });
                                        setRrSuggestions([]);
                                    } else {
                                        setRrDropoff(val);
                                        setRrSuggestions(searchLocalAswanPlaces(val));
                                        if (isShortGoogleMapsLink(val)) {
                                            resolveShortMapLink(val, API_BASE).then((resolved) => {
                                                if (!resolved) return;
                                                setRrDropoff(resolved.label);
                                                setRrDropoffCoords({ lat: resolved.lat, lng: resolved.lng });
                                                setRrSuggestions([]);
                                            });
                                        }
                                    }
                                }}
                                placeholder="🏁 عنوان العميل (اكتب المنطقة أو الصق رابط خريطة) *"
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                            {rrSuggestions.length > 0 && (
                                <div className="mt-1 bg-white border border-emerald-400 rounded-xl overflow-hidden divide-y divide-slate-200 shadow-lg">
                                    {rrSuggestions.map((p, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => {
                                                setRrDropoff(p.name);
                                                setRrDropoffCoords({ lat: p.lat, lng: p.lng });
                                                setRrSuggestions([]);
                                            }}
                                            className="w-full text-right px-3 py-2 text-xs text-emerald-700 hover:bg-slate-50 font-bold"
                                        >
                                            🏁 {p.name}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Popular Aswan Quick Chips */}
                        <div className="flex flex-wrap gap-1.5">
                            {POPULAR_ASWAN_CHIPS.map((chip) => (
                                <button
                                    key={chip.name}
                                    type="button"
                                    onClick={() => {
                                        setRrDropoff(chip.name);
                                        setRrDropoffCoords({ lat: chip.lat, lng: chip.lng });
                                        setRrSuggestions([]);
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 hover:border-orange-400 text-[11px] text-slate-700 font-bold"
                                >
                                    {chip.name}
                                </button>
                            ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <input
                                required
                                value={rrCustomerPhone}
                                onChange={(e) => setRrCustomerPhone(e.target.value)}
                                placeholder="📞 رقم موبايل العميل *"
                                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                            <input
                                value={rrCustomerName}
                                onChange={(e) => setRrCustomerName(e.target.value)}
                                placeholder="👤 اسم العميل (اختياري)"
                                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="text-[11px] text-slate-500 block mb-1">💵 كاش الطلب للمطعم (ج.م)</label>
                                <input
                                    type="number"
                                    min={0}
                                    value={rrOrderAmount}
                                    onChange={(e) => setRrOrderAmount(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] text-slate-500 block mb-1">
                                    🏍️ أجر التوصيل {rrDistanceKm > 0 ? `(${rrDistanceKm} كم)` : `(الحد الأدنى ${rrMinFee})`}
                                </label>
                                <input
                                    required
                                    type="number"
                                    min={rrMinFee}
                                    value={rrDeliveryFee}
                                    onChange={(e) => setRrDeliveryFee(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-emerald-400 text-xs font-black text-emerald-700"
                                />
                            </div>
                        </div>
                        <input
                            value={rrNotes}
                            onChange={(e) => setRrNotes(e.target.value)}
                            placeholder="📝 ملاحظات للطيّار (اختياري)..."
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                        />
                        <button
                            type="submit"
                            disabled={rrSubmitting}
                            className="w-full py-3 rounded-xl bg-gradient-to-l from-orange-500 to-amber-500 text-white font-black text-sm shadow-md"
                        >
                            {rrSubmitting ? 'جارٍ إرسال الطلب...' : '🚀 اطلب أقرب طيّار الآن'}
                        </button>
                    </form>
                </div>
            )}

            {zoomImage && (
                <div
                    onClick={() => setZoomImage(null)}
                    className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
                >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={zoomImage} alt="سكرين شوت التحويل" className="max-w-full max-h-[90vh] rounded-2xl shadow-2xl" />
                </div>
            )}

            {errorMsg && (
                        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 text-xs flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
                        </div>
                    )}
                    <form onSubmit={handleLogin} className="space-y-3.5">
                        <input
                            required
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="رقم موبايل المحل *"
                            className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:border-emerald-500 outline-none"
                        />
                        <input
                            required
                            type="password"
                            inputMode="numeric"
                            value={pin}
                            onChange={(e) => setPin(e.target.value)}
                            placeholder="الرقم السري (PIN) *"
                            className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tracking-widest focus:border-emerald-500 outline-none"
                        />
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3.5 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-sm transition active:scale-95"
                        >
                            {loading ? 'جاري الدخول...' : 'دخول لشاشة المحل'}
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    const renderOrderCard = (o: MerchantOrder) => {
        const isPending = o.merchantStatus === 'pending_merchant' && o.status !== 'cancelled';
        const isArrived = Boolean(o.riderArrivedAt) && !['delivered', 'cancelled'].includes(o.status);
        const waitedSecs = isArrived
            ? Math.max(0, Math.floor((nowTick - new Date(o.riderArrivedAt as string).getTime()) / 1000))
            : 0;
        const wMins = String(Math.floor(waitedSecs / 60)).padStart(2, '0');
        const wSecs = String(waitedSecs % 60).padStart(2, '0');

        return (
            <div
                key={o._id}
                className={`bg-white shadow-sm rounded-2xl p-4 space-y-3.5 transition ${
                    isPending
                        ? 'border-2 border-red-500 shadow-lg shadow-red-500/15'
                        : isArrived
                            ? 'border-2 border-amber-400 shadow-lg shadow-amber-500/10'
                            : 'border border-slate-200'
                }`}
            >
                {/* Top Row: Big Order Code + Status Badge */}
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <span className="font-mono text-base px-3 py-1 rounded-xl bg-slate-50 border border-slate-300 text-orange-600 font-black tracking-wider">
                            {o.orderCode}
                        </span>
                        <span className="text-[11px] text-slate-500">
                            {new Date(o.createdAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                    </div>
                    <span
                        className={`text-xs px-3 py-1 rounded-full font-black ${
                            isPending
                                ? 'bg-red-500/20 text-red-600 animate-pulse'
                                : o.merchantStatus === 'preparing'
                                    ? 'bg-amber-500/20 text-orange-600'
                                    : o.merchantStatus === 'ready' && o.status !== 'delivered'
                                        ? 'bg-blue-500/20 text-blue-300'
                                        : o.status === 'delivered'
                                            ? 'bg-emerald-500/20 text-emerald-700'
                                            : 'bg-slate-100 text-slate-500'
                        }`}
                    >
                        {isPending
                            ? '🔔 طلب جديد'
                            : o.status === 'delivered'
                                ? '✅ تم التسليم'
                                : o.status === 'cancelled' || o.merchantStatus === 'rejected'
                                    ? '❌ ملغي / مرفوض'
                                    : o.merchantStatus === 'preparing'
                                        ? `👨‍🍳 تجهيز (${o.prepMinutes || 15} د)`
                                        : '🏍️ جاهز للاستلام'}
                    </span>
                </div>

                {/* Rider Arrived Alert Banner */}
                {isArrived && (
                    <div className="p-3 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-amber-200 font-black text-xs">
                            <MapPin className="w-4 h-4 text-orange-600 shrink-0 animate-bounce" />
                            <span>📍 الكابتن وصل المطعم ومنتظر الطلب!</span>
                        </div>
                        <span className="font-mono text-sm font-black text-slate-900 bg-slate-50 px-2.5 py-1 rounded-lg border border-amber-400/40">
                            ⏱️ {wMins}:{wSecs}
                        </span>
                    </div>
                )}

                {/* Items List — Large & Clear for Kitchen/Cashier */}
                {o.items && o.items.length > 0 && (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                        {o.items.map((it, idx) => (
                            <div key={idx} className="flex items-center justify-between text-sm">
                                <span className="font-bold text-slate-900">
                                    <span className="inline-block min-w-[26px] text-center px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 font-black ml-2">
                                        {it.qty}×
                                    </span>
                                    {it.name}
                                </span>
                                <span className="text-emerald-600 font-black">{it.price * it.qty} ج.م</span>
                            </div>
                        ))}
                    </div>
                )}

                {o.freeTextOrder && (
                    <div className="bg-slate-50 border border-amber-500/30 rounded-xl p-3.5 text-sm text-amber-200 font-medium">
                        <span className="text-xs text-orange-600 font-bold block mb-1">📝 طلب مكتوب:</span>
                        {o.freeTextOrder}
                    </div>
                )}

                {o.notes && (
                    <div className="text-xs text-orange-600 bg-amber-500/10 border border-amber-500/20 px-3 py-2 rounded-xl">
                        ملاحظات العميل: {o.notes}
                    </div>
                )}

                {/* Prepaid Verification Banner */}
                {o.paymentMethod === 'prepaid' && (
                    <div className="p-3 rounded-xl bg-blue-500/15 border border-blue-400/40 text-xs text-blue-700 space-y-2">
                        <div className="font-black text-blue-700">💳 مدفوع مسبقاً (InstaPay / محفظة)</div>
                        {o.paymentReference && (
                            <div>مرجع التحويل: <strong className="text-slate-900 font-mono">{o.paymentReference}</strong></div>
                        )}
                        {o.paymentProofImage && (
                            <div>
                                <button
                                    type="button"
                                    onClick={() => setZoomImage(o.paymentProofImage || null)}
                                    className="block rounded-xl overflow-hidden border border-blue-400/40 hover:opacity-90"
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={o.paymentProofImage} alt="إثبات التحويل" className="max-h-36 object-cover rounded-xl" />
                                </button>
                                <div className="text-[11px] text-blue-700 mt-1">اضغط على الصورة لتكبير سكرين شوت التحويل 🔍</div>
                            </div>
                        )}
                        <div className="text-[11px] text-slate-700">تأكد من وصول التحويل قبل بدء التجهيز.</div>
                    </div>
                )}

                {/* Money Box — Separated Food Cash vs Delivery */}
                <div className="grid grid-cols-2 gap-2">
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                        <div className="text-[11px] text-emerald-700 flex items-center gap-1">
                            <Banknote className="w-3.5 h-3.5" /> كاش المطعم (الأكل)
                        </div>
                        <div className="text-lg font-black text-emerald-600 mt-0.5">{o.orderAmount} ج.م</div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-[11px] text-slate-500">أجر التوصيل (للكابتن)</div>
                        <div className="text-base font-bold text-slate-700 mt-0.5">{o.deliveryFee} ج.م</div>
                    </div>
                </div>

                {/* Customer & Rider Info */}
                <div className="space-y-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                        <div className="text-slate-700 truncate">
                            العميل: <strong className="text-slate-900">{o.customerName}</strong> — {o.dropoffAddress}
                        </div>
                        <a
                            href={`tel:${o.customerPhone}`}
                            className="shrink-0 px-2.5 py-1.5 rounded-lg bg-slate-100 text-emerald-700 font-bold flex items-center gap-1"
                        >
                            <Phone className="w-3.5 h-3.5" /> اتصال
                        </a>
                    </div>

                    {o.riderId && (
                        <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-between gap-2 text-blue-700">
                            <div className="flex items-center gap-1.5">
                                <Bike className="w-4 h-4 text-blue-400 shrink-0" />
                                <span>الكابتن: <strong className="text-slate-900">{o.riderId.name}</strong></span>
                            </div>
                            <a
                                href={`tel:${o.riderId.phone}`}
                                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-blue-500/20 text-blue-700 font-bold flex items-center gap-1"
                            >
                                <Phone className="w-3.5 h-3.5" /> اتصال بالكابتن
                            </a>
                        </div>
                    )}
                </div>

                {/* Actions */}
                {isPending && (
                    <div className="space-y-2 pt-1">
                        <div className="text-xs text-slate-700 font-bold flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-emerald-600" />
                            {o.paymentMethod === 'prepaid'
                                ? 'طلب دفع مسبق — اختر وقت التجهيز ليقوم العميل بالتحويل أولاً:'
                                : 'اختر وقت التجهيز للقبول (ينزل للكابتن قبل الجاهزية بـ 5 دقائق):'}
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                            {[10, 15, 20, 30].map((mins) => (
                                <button
                                    key={mins}
                                    disabled={busyId === o._id}
                                    onClick={() => handleAction(o._id, o.paymentMethod === 'prepaid' ? 'request_payment' : 'accept_prepare', mins)}
                                    className={`py-3 rounded-xl disabled:opacity-50 font-black text-sm transition active:scale-95 ${o.paymentMethod === 'prepaid' ? 'bg-blue-500 hover:bg-blue-400 text-white' : 'bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25'}`}
                                >
                                    {mins} د
                                </button>
                            ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                disabled={busyId === o._id}
                                onClick={() => {
                                    setProposeOrderTarget(o);
                                    setProposeAmountInput(String(o.orderAmount || ''));
                                    setProposeNoteInput('');
                                }}
                                className="py-2.5 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-blue-700 font-bold text-xs flex items-center justify-center gap-1"
                            >
                                ✏️ تعديل السعر / ملاحظة
                            </button>
                            <button
                                disabled={busyId === o._id}
                                onClick={() => {
                                    setRejectOrderTarget(o);
                                    setRejectReasonInput('');
                                }}
                                className="py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-600 font-bold text-xs flex items-center justify-center gap-1.5"
                            >
                                <XCircle className="w-4 h-4" /> اعتذار عن الطلب
                            </button>
                        </div>
                    </div>
                )}

                {o.merchantStatus === 'awaiting_payment' && o.status === 'pending' && (
                    <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-400/30 text-xs text-blue-700 text-center font-bold">
                        ⏳ بانتظار العميل يحوّل ويرفع سكرين شوت التحويل...
                    </div>
                )}

                {o.merchantStatus === 'payment_submitted' && o.status === 'pending' && (
                    <div className="space-y-2 pt-1">
                        <button
                            disabled={busyId === o._id}
                            onClick={() => handleAction(o._id, 'confirm_payment_prepare', o.prepMinutes || 15)}
                            className="w-full py-3.5 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-sm flex items-center justify-center gap-1.5"
                        >
                            <CheckCircle2 className="w-5 h-5" /> ✅ وصل التحويل — بدأ التجهيز الآن
                        </button>
                        <button
                            disabled={busyId === o._id}
                            onClick={() => handleAction(o._id, 'reject')}
                            className="w-full py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 font-bold text-xs"
                        >
                            ❌ لم يصل التحويل — رفض الطلب
                        </button>
                    </div>
                )}

                {o.merchantStatus === 'preparing' && !['delivered', 'cancelled'].includes(o.status) && (
                    <button
                        disabled={busyId === o._id}
                        onClick={() => handleAction(o._id, 'ready_for_rider')}
                        className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition active:scale-95"
                    >
                        <CheckCircle2 className="w-5 h-5" /> الأوردر جاهز للاستلام الآن 🏍️
                    </button>
                )}

                {o.merchantStatus === 'ready' && o.status === 'pending' && !o.riderId && (() => {
                    const dispatchedMs = o.dispatchAt ? new Date(o.dispatchAt).getTime() : 0;
                    const elapsedSecs = dispatchedMs ? Math.max(0, Math.floor((nowTick - dispatchedMs) / 1000)) : 0;
                    const canSelfDeliver = dispatchedMs > 0 && elapsedSecs >= 600;
                    if (!canSelfDeliver) {
                        const remMins = Math.max(1, Math.ceil((600 - elapsedSecs) / 60));
                        return (
                            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500 text-center">
                                🏍️ معروض الآن على كباتن صَرْح — خيار دليفري المطعم الخاص يفتح بعد {remMins} د لو لم يقبل كابتن
                            </div>
                        );
                    }
                    return (
                        <button
                            disabled={busyId === o._id}
                            onClick={() => handleAction(o._id, 'self_deliver')}
                            className="w-full py-2.5 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/40 text-blue-700 font-bold text-xs flex items-center justify-center gap-1.5"
                        >
                            <Bike className="w-4 h-4" /> 🏍️ توصيل بدليفري المطعم الخاص (سحب من الكباتن)
                        </button>
                    );
                })()}

                {o.selfDeliveredByMerchant && o.status === 'picked_up' && (
                    <button
                        disabled={busyId === o._id}
                        onClick={() => handleAction(o._id, 'self_delivered')}
                        className="w-full py-3 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-sm flex items-center justify-center gap-1.5"
                    >
                        <CheckCircle2 className="w-4 h-4" /> ✅ تأكيد تسليم الطلب للعميل
                    </button>
                )}
            </div>
        );
    };

    return (
        <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 pb-20">
            {/* Sticky Tablet Header */}
            <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                        <Store className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div className="min-w-0">
                        <div className="font-black text-sm truncate">{merchant.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{merchant.address}</div>
                    </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        onClick={handleToggleOpen}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition active:scale-95 ${
                            merchant.isOpen
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20'
                                : 'bg-red-500/20 border border-red-500/40 text-red-600'
                        }`}
                    >
                        <Power className="w-4 h-4" /> {merchant.isOpen ? 'مفتوح' : 'مغلق'}
                    </button>
                    <button
                        onClick={() => {
                            playMerchantChime('new_order');
                            setSuccessMsg('🔊 تم تفعيل واختبار رنة الطلبات الجديدة');
                        }}
                        title="اختبار الصوت"
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-orange-600"
                    >
                        <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                        onClick={() => token && loadOrders(token)}
                        title="تحديث"
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                        <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                        onClick={() => { localStorage.removeItem(MERCHANT_TOKEN_KEY); setToken(null); setMerchant(null); }}
                        title="خروج"
                        className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-red-600"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </header>

            <main className="max-w-2xl mx-auto p-4 space-y-4">
                {/* Quick Request Rider + Today Sales Bar */}
                <div className="grid grid-cols-2 gap-2.5">
                    <button
                        type="button"
                        onClick={() => setShowRequestRiderModal(true)}
                        className="p-3 rounded-xl bg-gradient-to-l from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-md shadow-orange-500/25 text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition"
                    >
                        <Bike className="w-4 h-4" />
                        <span>🏍️ اطلب طيّار الآن</span>
                    </button>
                    <div className="p-3 rounded-xl border border-slate-200 bg-white shadow-sm text-xs font-bold flex items-center justify-between">
                        <span className="text-slate-500">مبيعات اليوم:</span>
                        <span className="text-emerald-600 font-black text-sm">{todayRevenue} ج.م</span>
                    </div>
                </div>

                {incomingCallOrder && (
                <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-white shadow-sm border-2 border-emerald-500/70 shadow-2xl p-6 space-y-5 text-center">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center animate-bounce shadow-lg shadow-emerald-500/30">
                                <Phone className="w-10 h-10 text-emerald-600" />
                            </div>
                            <div>
                                <div className="text-xs font-black uppercase tracking-wider text-emerald-600 animate-pulse">
                                    📞 مكالمة طلب جديد وارد الآن
                                </div>
                                <h2 className="text-2xl font-black text-slate-900 mt-1">
                                    طلب #{incomingCallOrder.orderCode || incomingCallOrder._id.slice(-4).toUpperCase()}
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {incomingCallOrder.customerName} • {incomingCallOrder.dropoffAddress}
                                </p>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-right space-y-1.5 max-h-40 overflow-y-auto">
                            {incomingCallOrder.items?.map((it, i) => (
                                <div key={i} className="flex items-center justify-between text-sm font-bold text-slate-900">
                                    <span>{it.qty}× {it.name}</span>
                                    <span className="text-emerald-600">{it.price * it.qty} ج.م</span>
                                </div>
                            ))}
                            {incomingCallOrder.freeTextOrder && (
                                <div className="text-sm font-bold text-orange-600">📝 {incomingCallOrder.freeTextOrder}</div>
                            )}
                            <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between text-sm font-black">
                                <span className="text-slate-500">
                                    {incomingCallOrder.paymentMethod === 'prepaid' ? '💳 دفع مسبق' : '💵 كاش المطعم'}
                                </span>
                                <span className="text-emerald-600 text-base">{incomingCallOrder.orderAmount} ج.م</span>
                            </div>
                        </div>

                        <div className="space-y-2.5">
                            {incomingCallOrder.paymentMethod === 'prepaid' ? (
                                <button
                                    type="button"
                                    disabled={busyId === incomingCallOrder._id}
                                    onClick={() => handleAction(incomingCallOrder._id, 'request_payment')}
                                    className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-base shadow-lg active:scale-95 transition"
                                >
                                    ✅ موافق — اطلب التحويل من العميل
                                </button>
                            ) : (
                                <div className="grid grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        disabled={busyId === incomingCallOrder._id}
                                        onClick={() => handleAction(incomingCallOrder._id, 'accept_prepare', 15)}
                                        className="py-3.5 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-sm shadow-lg active:scale-95 transition"
                                    >
                                        ✅ قبول (15 د)
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busyId === incomingCallOrder._id}
                                        onClick={() => handleAction(incomingCallOrder._id, 'accept_prepare', 30)}
                                        className="py-3.5 rounded-2xl bg-gradient-to-l from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-md shadow-orange-500/25 font-black text-sm shadow-lg active:scale-95 transition"
                                    >
                                        ✅ قبول (30 د)
                                    </button>
                                </div>
                            )}
                            <button
                                type="button"
                                disabled={busyId === incomingCallOrder._id}
                                onClick={() => {
                                    setMutedCallIds((prev) => [...prev, incomingCallOrder._id]);
                                    setProposeOrderTarget(incomingCallOrder);
                                    setProposeAmountInput(String(incomingCallOrder.orderAmount || ''));
                                    setProposeNoteInput('');
                                }}
                                className="w-full py-2.5 rounded-xl bg-blue-500/20 border border-blue-500/40 text-blue-700 font-bold text-xs active:scale-95 transition"
                            >
                                ✏️ تعديل السعر / إرسال ملاحظة للعميل
                            </button>
                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    disabled={busyId === incomingCallOrder._id}
                                    onClick={() => {
                                        setMutedCallIds((prev) => [...prev, incomingCallOrder._id]);
                                        setRejectOrderTarget(incomingCallOrder);
                                        setRejectReasonInput('');
                                    }}
                                    className="py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-600 font-bold text-xs active:scale-95 transition"
                                >
                                    ❌ اعتذار
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMutedCallIds((prev) => [...prev, incomingCallOrder._id])}
                                    className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs active:scale-95 transition"
                                >
                                    🔇 كتم الرنة
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {rejectOrderTarget && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-2xl bg-white shadow-sm border border-red-500/40 p-5 space-y-4">
                        <h3 className="text-base font-black text-red-600">❌ الاعتذار عن الطلب #{rejectOrderTarget.orderCode || rejectOrderTarget._id.slice(-4).toUpperCase()}</h3>
                        <p className="text-xs text-slate-500">اكتب سبب الاعتذار (اختياري) ليصل للعميل بوضوح:</p>
                        <div className="flex flex-wrap gap-1.5">
                            {['الصنف غير متوفر حالياً', 'ضغط شديد في المطبخ', 'المطعم يغلق الآن'].map((preset) => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setRejectReasonInput(preset)}
                                    className="px-2.5 py-1 rounded-full bg-slate-100 text-[11px] text-slate-800 hover:bg-slate-200"
                                >
                                    {preset}
                                </button>
                            ))}
                        </div>
                        <input
                            value={rejectReasonInput}
                            onChange={(e) => setRejectReasonInput(e.target.value)}
                            placeholder="سبب الاعتذار (اختياري)..."
                            className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                disabled={busyId === rejectOrderTarget._id}
                                onClick={async () => {
                                    const id = rejectOrderTarget._id;
                                    setRejectOrderTarget(null);
                                    await handleAction(id, 'reject', undefined, { reason: rejectReasonInput });
                                }}
                                className="py-2.5 rounded-xl bg-red-600 text-white font-black text-xs"
                            >
                                تأكيد الاعتذار
                            </button>
                            <button
                                type="button"
                                onClick={() => setRejectOrderTarget(null)}
                                className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
                            >
                                تراجع
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {proposeOrderTarget && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-2xl bg-white shadow-sm border border-blue-500/40 p-5 space-y-4">
                        <h3 className="text-base font-black text-blue-700">✏️ تعديل السعر / ملاحظة للعميل</h3>
                        <div className="space-y-2">
                            <label className="text-xs text-slate-500 block">السعر الجديد للطلب (ج.م)</label>
                            <input
                                type="number"
                                min={0}
                                value={proposeAmountInput}
                                onChange={(e) => setProposeAmountInput(e.target.value)}
                                placeholder="مثال: 95"
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm font-bold text-emerald-600"
                            />
                            <label className="text-xs text-slate-500 block">ملاحظة للعميل (مثال: تعديل سعر أو بديل متاح)</label>
                            <textarea
                                rows={2}
                                value={proposeNoteInput}
                                onChange={(e) => setProposeNoteInput(e.target.value)}
                                placeholder="اكتب رسالتك للعميل..."
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                disabled={busyId === proposeOrderTarget._id}
                                onClick={async () => {
                                    const id = proposeOrderTarget._id;
                                    setProposeOrderTarget(null);
                                    await handleAction(id, 'propose_change', 15, {
                                        proposedOrderAmount: proposeAmountInput !== '' ? Number(proposeAmountInput) : undefined,
                                        note: proposeNoteInput
                                    });
                                }}
                                className="py-2.5 rounded-xl bg-blue-500 text-slate-950 font-black text-xs"
                            >
                                إرسال للعميل
                            </button>
                            <button
                                type="button"
                                onClick={() => setProposeOrderTarget(null)}
                                className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showRequestRiderModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
                    <form
                        onSubmit={async (e) => {
                            e.preventDefault();
                            setRrSubmitting(true);
                            setErrorMsg(null);
                            try {
                                await mFetch('/merchant/request-rider', {
                                    method: 'POST',
                                    body: JSON.stringify({
                                        customerName: rrCustomerName,
                                        customerPhone: rrCustomerPhone,
                                        dropoffAddress: rrDropoff,
                                        dropoffCoords: rrDropoffCoords,
                                        orderAmount: Number(rrOrderAmount) || 0,
                                        deliveryFee: Number(rrDeliveryFee) || rrMinFee,
                                        notes: rrNotes
                                    })
                                });
                                setShowRequestRiderModal(false);
                                setRrCustomerName('');
                                setRrCustomerPhone('');
                                setRrDropoff('');
                                setRrDropoffCoords(null);
                                setRrSuggestions([]);
                                setRrDistanceKm(0);
                                setRrMinFee(30);
                                setRrOrderAmount('0');
                                setRrDeliveryFee('30');
                                setRrNotes('');
                                setTab('active');
                                setSuccessMsg('تم إرسال طلب الطيّار فوراً لكل كباتن أسوان! 🏍️');
                                if (token) await loadOrders(token);
                            } catch (err: unknown) {
                                setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال طلب الطيّار');
                            } finally {
                                setRrSubmitting(false);
                            }
                        }}
                        className="w-full max-w-md my-auto rounded-2xl bg-white border border-orange-200 shadow-2xl p-4 space-y-3 max-h-[92vh] overflow-y-auto"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-orange-600">🏍️ اطلب طيّار الآن</h3>
                            <button type="button" onClick={() => setShowRequestRiderModal(false)} className="text-slate-400 text-sm px-2">✕</button>
                        </div>

                        <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 text-[11px] font-bold text-orange-700">
                            📍 نقطة الاستلام (ثابتة): {merchant?.name} — {merchant?.address}
                        </div>

                        {/* Interactive Aswan Map (Pickup fixed on Merchant, Dropoff draggable) */}
                        <AswanMapPicker
                            pickupCoords={merchant?.coords || { lat: 24.0889, lng: 32.8998 }}
                            dropoffCoords={rrDropoffCoords}
                            activePin="dropoff"
                            onChangeActivePin={() => {}}
                            onChangePickup={() => {}}
                            onChangeDropoff={(coords, autoLabel) => {
                                setRrDropoffCoords(coords);
                                if (autoLabel) {
                                    setRrDropoff(autoLabel);
                                    setRrSuggestions([]);
                                }
                            }}
                        />

                        <div className="relative">
                            <input
                                required
                                value={rrDropoff}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    const parsed = parseCoordsFromMapLink(val);
                                    if (parsed) {
                                        setRrDropoff(parsed.label);
                                        setRrDropoffCoords({ lat: parsed.lat, lng: parsed.lng });
                                        setRrSuggestions([]);
                                    } else {
                                        setRrDropoff(val);
                                        setRrSuggestions(searchLocalAswanPlaces(val));
                                        if (isShortGoogleMapsLink(val)) {
                                            resolveShortMapLink(val, API_BASE).then((resolved) => {
                                                if (!resolved) return;
                                                setRrDropoff(resolved.label);
                                                setRrDropoffCoords({ lat: resolved.lat, lng: resolved.lng });
                                                setRrSuggestions([]);
                                            });
                                        }
                                    }
                                }}
                                placeholder="🏁 عنوان العميل (اكتب المنطقة أو الصق رابط خريطة) *"
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                            {rrSuggestions.length > 0 && (
                                <div className="mt-1 bg-white border border-emerald-400 rounded-xl overflow-hidden divide-y divide-slate-200 shadow-lg">
                                    {rrSuggestions.map((p, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => {
                                                setRrDropoff(p.name);
                                                setRrDropoffCoords({ lat: p.lat, lng: p.lng });
                                                setRrSuggestions([]);
                                            }}
                                            className="w-full text-right px-3 py-2 text-xs text-emerald-700 hover:bg-slate-50 font-bold"
                                        >
                                            🏁 {p.name}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Popular Aswan Quick Chips */}
                        <div className="flex flex-wrap gap-1.5">
                            {POPULAR_ASWAN_CHIPS.map((chip) => (
                                <button
                                    key={chip.name}
                                    type="button"
                                    onClick={() => {
                                        setRrDropoff(chip.name);
                                        setRrDropoffCoords({ lat: chip.lat, lng: chip.lng });
                                        setRrSuggestions([]);
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 hover:border-orange-400 text-[11px] text-slate-700 font-bold"
                                >
                                    {chip.name}
                                </button>
                            ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <input
                                required
                                value={rrCustomerPhone}
                                onChange={(e) => setRrCustomerPhone(e.target.value)}
                                placeholder="📞 رقم موبايل العميل *"
                                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                            <input
                                value={rrCustomerName}
                                onChange={(e) => setRrCustomerName(e.target.value)}
                                placeholder="👤 اسم العميل (اختياري)"
                                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="text-[11px] text-slate-500 block mb-1">💵 كاش الطلب للمطعم (ج.م)</label>
                                <input
                                    type="number"
                                    min={0}
                                    value={rrOrderAmount}
                                    onChange={(e) => setRrOrderAmount(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] text-slate-500 block mb-1">
                                    🏍️ أجر التوصيل {rrDistanceKm > 0 ? `(${rrDistanceKm} كم)` : `(الحد الأدنى ${rrMinFee})`}
                                </label>
                                <input
                                    required
                                    type="number"
                                    min={rrMinFee}
                                    value={rrDeliveryFee}
                                    onChange={(e) => setRrDeliveryFee(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-emerald-400 text-xs font-black text-emerald-700"
                                />
                            </div>
                        </div>
                        <input
                            value={rrNotes}
                            onChange={(e) => setRrNotes(e.target.value)}
                            placeholder="📝 ملاحظات للطيّار (اختياري)..."
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                        />
                        <button
                            type="submit"
                            disabled={rrSubmitting}
                            className="w-full py-3 rounded-xl bg-gradient-to-l from-orange-500 to-amber-500 text-white font-black text-sm shadow-md"
                        >
                            {rrSubmitting ? 'جارٍ إرسال الطلب...' : '🚀 اطلب أقرب طيّار الآن'}
                        </button>
                    </form>
                </div>
            )}

            {zoomImage && (
                <div
                    onClick={() => setZoomImage(null)}
                    className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
                >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={zoomImage} alt="سكرين شوت التحويل" className="max-w-full max-h-[90vh] rounded-2xl shadow-2xl" />
                </div>
            )}

            {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
                    </div>
                )}
                {successMsg && (
                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 text-xs">
                        {successMsg}
                    </div>
                )}

                {/* 4 Clear Tabs */}
                <div className="grid grid-cols-4 gap-1.5 p-1.5 bg-white shadow-sm border border-slate-200 rounded-2xl">
                    <button
                        onClick={() => setTab('new')}
                        className={`py-2.5 px-1 rounded-xl text-xs font-black transition ${
                            tab === 'new'
                                ? 'bg-red-500 text-white shadow'
                                : newOrders.length > 0
                                    ? 'text-red-600 bg-red-500/10 animate-pulse'
                                    : 'text-slate-500'
                        }`}
                    >
                        🔴 جديد ({newOrders.length})
                    </button>
                    <button
                        onClick={() => setTab('active')}
                        className={`py-2.5 px-1 rounded-xl text-xs font-black transition ${
                            tab === 'active' ? 'bg-orange-500 hover:bg-orange-600 text-white shadow' : 'text-slate-500'
                        }`}
                    >
                        🟠 التجهيز ({activeOrders.length})
                    </button>
                    <button
                        onClick={() => setTab('history')}
                        className={`py-2.5 px-1 rounded-xl text-xs font-black transition ${
                            tab === 'history' ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow' : 'text-slate-500'
                        }`}
                    >
                        ✅ السجل ({historyOrders.length})
                    </button>
                    <button
                        onClick={() => setTab('menu')}
                        className={`py-2.5 px-1 rounded-xl text-xs font-black transition ${
                            tab === 'menu' ? 'bg-blue-500 text-white shadow' : 'text-slate-500'
                        }`}
                    >
                        📋 المنيو ({merchant.menu?.length || 0})
                    </button>
                </div>

                {/* Tab: New Orders */}
                {tab === 'new' && (
                    <div className="space-y-3">
                        {newOrders.length === 0 ? (
                            <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-10 text-center text-slate-500 text-sm">
                                <UtensilsCrossed className="w-10 h-10 mx-auto mb-2 opacity-30" />
                                لا توجد طلبات جديدة حالياً — ستصلك رنة قوية فور وصول أي طلب!
                            </div>
                        ) : (
                            newOrders.map(renderOrderCard)
                        )}
                    </div>
                )}

                {/* Tab: Active / Preparing / Captain */}
                {tab === 'active' && (
                    <div className="space-y-3">
                        {activeOrders.length === 0 ? (
                            <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-10 text-center text-slate-500 text-sm">
                                لا توجد طلبات قيد التجهيز حالياً.
                            </div>
                        ) : (
                            activeOrders.map(renderOrderCard)
                        )}
                    </div>
                )}

                {/* Tab: History */}
                {tab === 'history' && (
                    <div className="space-y-3">
                        {historyOrders.length === 0 ? (
                            <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-10 text-center text-slate-500 text-sm">
                                لا توجد طلبات سابقة بعد.
                            </div>
                        ) : (
                            historyOrders.map(renderOrderCard)
                        )}
                    </div>
                )}

                {/* Tab: Smart Menu with Instant Toggle */}
                {tab === 'menu' && (
                    <div className="space-y-4">
                        <form onSubmit={handleSavePaymentSettings} className="bg-white shadow-sm border border-blue-500/30 rounded-2xl p-4 space-y-3">
                            <div className="text-sm font-bold text-blue-400">💳 بيانات الدفع المسبق (InstaPay / محفظة إلكترونية)</div>
                            <p className="text-[11px] text-slate-500">تظهر للعملاء كخيار دفع مباشر، وتصبح إجبارية تلقائياً للعميل الجديد فوق 300 ج.م.</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input value={instapayInput} onChange={(e) => setInstapayInput(e.target.value)} placeholder="عنوان InstaPay (مثال: restaurant@instapay)" className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
                                <input value={walletInput} onChange={(e) => setWalletInput(e.target.value)} placeholder="رقم المحفظة (فودافون كاش / إلخ)" className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
                            </div>
                            <button type="submit" className="w-full py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-black text-xs">
                                حفظ بيانات الدفع المسبق
                            </button>
                        </form>

                        <form onSubmit={handleAddMenuItem} className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-3">
                            <div className="text-sm font-bold text-emerald-600">إضافة صنف جديد للمنيو</div>
                            <div className="grid grid-cols-2 gap-2">
                                <input required value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="اسم الصنف *" className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
                                <input required type="number" min="0" value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} placeholder="السعر (ج.م) *" className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
                            </div>
                            <input value={itemCategory} onChange={(e) => setItemCategory(e.target.value)} placeholder="القسم (مثال: ساندوتشات / مشروبات)" className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
                            <input value={itemDescription} onChange={(e) => setItemDescription(e.target.value)} placeholder="وصف المكونات (اختياري)" className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
                            <input value={itemImageUrl} onChange={(e) => setItemImageUrl(e.target.value)} placeholder="رابط صورة الصنف (اختياري https://...)" dir="ltr" className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs" />
                            <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1">
                                <Plus className="w-4 h-4" /> إضافة للمنيو
                            </button>
                        </form>

                        {(() => {
                            const normAr = (s: string) =>
                                String(s || '').trim().toLowerCase()
                                    .replace(/[\u064B-\u065F\u0670]/g, '')
                                    .replace(/[أإآ]/g, 'ا')
                                    .replace(/ة/g, 'ه')
                                    .replace(/ى/g, 'ي');
                            const allIndexed = (merchant.menu || []).map((m, idx) => ({ m, idx }));
                            const cats = Array.from(new Set(allIndexed.map(({ m }) => m.category || 'عام')));
                            const q = normAr(menuSearch);
                            const filtered = allIndexed.filter(({ m }) => {
                                const catOk = menuCategoryFilter === 'الكل' || (m.category || 'عام') === menuCategoryFilter;
                                const qOk = !q || normAr(m.name).includes(q) || normAr(m.category || '').includes(q);
                                return catOk && qOk;
                            });
                            return (
                                <div className="space-y-3">
                                    <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-3 space-y-2.5">
                                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                                            <span>عرض <strong className="text-slate-900">{filtered.length}</strong> من {allIndexed.length} صنف</span>
                                            <span>الأقسام: {cats.length}</span>
                                        </div>
                                        <input
                                            value={menuSearch}
                                            onChange={(e) => setMenuSearch(e.target.value)}
                                            placeholder="🔍 ابحث عن صنف لإيقافه أو تفعيله بسرعة..."
                                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                                        />
                                        {cats.length > 1 && (
                                            <div className="flex gap-1.5 overflow-x-auto pb-1">
                                                <button
                                                    type="button"
                                                    onClick={() => setMenuCategoryFilter('الكل')}
                                                    className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                                                        menuCategoryFilter === 'الكل' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-50 border border-slate-200 text-slate-700'
                                                    }`}
                                                >
                                                    الكل
                                                </button>
                                                {cats.map((c) => (
                                                    <button
                                                        key={c}
                                                        type="button"
                                                        onClick={() => setMenuCategoryFilter(c)}
                                                        className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                                                            menuCategoryFilter === c ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-50 border border-slate-200 text-slate-700'
                                                        }`}
                                                    >
                                                        {c}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-2">
                                        {filtered.map(({ m, idx }) => {
                                            const avail = m.isAvailable !== false;
                                            return (
                                                <div
                                                    key={idx}
                                                    className={`bg-white shadow-sm border rounded-xl p-3 flex items-center justify-between gap-2 text-xs ${
                                                        avail ? 'border-slate-200' : 'border-red-500/30 opacity-70'
                                                    }`}
                                                >
                                                    <div className="flex items-start gap-2.5 min-w-0">
                                                        {m.imageUrl && (
                                                            <img src={m.imageUrl} alt={m.name} loading="lazy" className="w-11 h-11 rounded-lg object-cover shrink-0 border border-slate-200" />
                                                        )}
                                                        <div className="min-w-0">
                                                            <div className={`font-bold text-sm leading-snug break-words ${avail ? 'text-slate-900' : 'line-through text-slate-500'}`}>
                                                                {m.name}
                                                            </div>
                                                            {m.description && (
                                                                <div className="text-[11px] text-slate-500 leading-snug mt-0.5 break-words">{m.description}</div>
                                                            )}
                                                            <div className="text-[11px] text-slate-500 mt-0.5">
                                                                {m.category} • <span className="text-emerald-600 font-bold">{m.price} ج.م</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleToggleMenuItem(idx)}
                                                            className={`px-3 py-1.5 rounded-lg font-black text-[11px] transition ${
                                                                avail
                                                                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-700'
                                                                    : 'bg-red-500/20 border border-red-500/40 text-red-600'
                                                            }`}
                                                        >
                                                            {avail ? 'متاح ✅' : 'خلصان ❌'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteMenuItem(idx)}
                                                            className="p-1.5 rounded-lg bg-slate-100 text-red-600"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })()}
                    </div>
                )}
            </main>

            {incomingCallOrder && (
                <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-md rounded-3xl bg-white shadow-sm border-2 border-emerald-500/70 shadow-2xl p-6 space-y-5 text-center">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center animate-bounce shadow-lg shadow-emerald-500/30">
                                <Phone className="w-10 h-10 text-emerald-600" />
                            </div>
                            <div>
                                <div className="text-xs font-black uppercase tracking-wider text-emerald-600 animate-pulse">
                                    📞 مكالمة طلب جديد وارد الآن
                                </div>
                                <h2 className="text-2xl font-black text-slate-900 mt-1">
                                    طلب #{incomingCallOrder.orderCode || incomingCallOrder._id.slice(-4).toUpperCase()}
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {incomingCallOrder.customerName} • {incomingCallOrder.dropoffAddress}
                                </p>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-right space-y-1.5 max-h-40 overflow-y-auto">
                            {incomingCallOrder.items?.map((it, i) => (
                                <div key={i} className="flex items-center justify-between text-sm font-bold text-slate-900">
                                    <span>{it.qty}× {it.name}</span>
                                    <span className="text-emerald-600">{it.price * it.qty} ج.م</span>
                                </div>
                            ))}
                            {incomingCallOrder.freeTextOrder && (
                                <div className="text-sm font-bold text-orange-600">📝 {incomingCallOrder.freeTextOrder}</div>
                            )}
                            <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between text-sm font-black">
                                <span className="text-slate-500">
                                    {incomingCallOrder.paymentMethod === 'prepaid' ? '💳 دفع مسبق' : '💵 كاش المطعم'}
                                </span>
                                <span className="text-emerald-600 text-base">{incomingCallOrder.orderAmount} ج.م</span>
                            </div>
                        </div>

                        <div className="space-y-2.5">
                            {incomingCallOrder.paymentMethod === 'prepaid' ? (
                                <button
                                    type="button"
                                    disabled={busyId === incomingCallOrder._id}
                                    onClick={() => handleAction(incomingCallOrder._id, 'request_payment')}
                                    className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-base shadow-lg active:scale-95 transition"
                                >
                                    ✅ موافق — اطلب التحويل من العميل
                                </button>
                            ) : (
                                <div className="grid grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        disabled={busyId === incomingCallOrder._id}
                                        onClick={() => handleAction(incomingCallOrder._id, 'accept_prepare', 15)}
                                        className="py-3.5 rounded-2xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-sm shadow-lg active:scale-95 transition"
                                    >
                                        ✅ قبول (15 د)
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busyId === incomingCallOrder._id}
                                        onClick={() => handleAction(incomingCallOrder._id, 'accept_prepare', 30)}
                                        className="py-3.5 rounded-2xl bg-gradient-to-l from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-md shadow-orange-500/25 font-black text-sm shadow-lg active:scale-95 transition"
                                    >
                                        ✅ قبول (30 د)
                                    </button>
                                </div>
                            )}
                            <button
                                type="button"
                                disabled={busyId === incomingCallOrder._id}
                                onClick={() => {
                                    setMutedCallIds((prev) => [...prev, incomingCallOrder._id]);
                                    setProposeOrderTarget(incomingCallOrder);
                                    setProposeAmountInput(String(incomingCallOrder.orderAmount || ''));
                                    setProposeNoteInput('');
                                }}
                                className="w-full py-2.5 rounded-xl bg-blue-500/20 border border-blue-500/40 text-blue-700 font-bold text-xs active:scale-95 transition"
                            >
                                ✏️ تعديل السعر / إرسال ملاحظة للعميل
                            </button>
                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    disabled={busyId === incomingCallOrder._id}
                                    onClick={() => {
                                        setMutedCallIds((prev) => [...prev, incomingCallOrder._id]);
                                        setRejectOrderTarget(incomingCallOrder);
                                        setRejectReasonInput('');
                                    }}
                                    className="py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-600 font-bold text-xs active:scale-95 transition"
                                >
                                    ❌ اعتذار
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMutedCallIds((prev) => [...prev, incomingCallOrder._id])}
                                    className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs active:scale-95 transition"
                                >
                                    🔇 كتم الرنة
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {rejectOrderTarget && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-2xl bg-white shadow-sm border border-red-500/40 p-5 space-y-4">
                        <h3 className="text-base font-black text-red-600">❌ الاعتذار عن الطلب #{rejectOrderTarget.orderCode || rejectOrderTarget._id.slice(-4).toUpperCase()}</h3>
                        <p className="text-xs text-slate-500">اكتب سبب الاعتذار (اختياري) ليصل للعميل بوضوح:</p>
                        <div className="flex flex-wrap gap-1.5">
                            {['الصنف غير متوفر حالياً', 'ضغط شديد في المطبخ', 'المطعم يغلق الآن'].map((preset) => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setRejectReasonInput(preset)}
                                    className="px-2.5 py-1 rounded-full bg-slate-100 text-[11px] text-slate-800 hover:bg-slate-200"
                                >
                                    {preset}
                                </button>
                            ))}
                        </div>
                        <input
                            value={rejectReasonInput}
                            onChange={(e) => setRejectReasonInput(e.target.value)}
                            placeholder="سبب الاعتذار (اختياري)..."
                            className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                disabled={busyId === rejectOrderTarget._id}
                                onClick={async () => {
                                    const id = rejectOrderTarget._id;
                                    setRejectOrderTarget(null);
                                    await handleAction(id, 'reject', undefined, { reason: rejectReasonInput });
                                }}
                                className="py-2.5 rounded-xl bg-red-600 text-white font-black text-xs"
                            >
                                تأكيد الاعتذار
                            </button>
                            <button
                                type="button"
                                onClick={() => setRejectOrderTarget(null)}
                                className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
                            >
                                تراجع
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {proposeOrderTarget && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-2xl bg-white shadow-sm border border-blue-500/40 p-5 space-y-4">
                        <h3 className="text-base font-black text-blue-700">✏️ تعديل السعر / ملاحظة للعميل</h3>
                        <div className="space-y-2">
                            <label className="text-xs text-slate-500 block">السعر الجديد للطلب (ج.م)</label>
                            <input
                                type="number"
                                min={0}
                                value={proposeAmountInput}
                                onChange={(e) => setProposeAmountInput(e.target.value)}
                                placeholder="مثال: 95"
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm font-bold text-emerald-600"
                            />
                            <label className="text-xs text-slate-500 block">ملاحظة للعميل (مثال: تعديل سعر أو بديل متاح)</label>
                            <textarea
                                rows={2}
                                value={proposeNoteInput}
                                onChange={(e) => setProposeNoteInput(e.target.value)}
                                placeholder="اكتب رسالتك للعميل..."
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                disabled={busyId === proposeOrderTarget._id}
                                onClick={async () => {
                                    const id = proposeOrderTarget._id;
                                    setProposeOrderTarget(null);
                                    await handleAction(id, 'propose_change', 15, {
                                        proposedOrderAmount: proposeAmountInput !== '' ? Number(proposeAmountInput) : undefined,
                                        note: proposeNoteInput
                                    });
                                }}
                                className="py-2.5 rounded-xl bg-blue-500 text-slate-950 font-black text-xs"
                            >
                                إرسال للعميل
                            </button>
                            <button
                                type="button"
                                onClick={() => setProposeOrderTarget(null)}
                                className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showRequestRiderModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
                    <form
                        onSubmit={async (e) => {
                            e.preventDefault();
                            setRrSubmitting(true);
                            setErrorMsg(null);
                            try {
                                await mFetch('/merchant/request-rider', {
                                    method: 'POST',
                                    body: JSON.stringify({
                                        customerName: rrCustomerName,
                                        customerPhone: rrCustomerPhone,
                                        dropoffAddress: rrDropoff,
                                        dropoffCoords: rrDropoffCoords,
                                        orderAmount: Number(rrOrderAmount) || 0,
                                        deliveryFee: Number(rrDeliveryFee) || rrMinFee,
                                        notes: rrNotes
                                    })
                                });
                                setShowRequestRiderModal(false);
                                setRrCustomerName('');
                                setRrCustomerPhone('');
                                setRrDropoff('');
                                setRrDropoffCoords(null);
                                setRrSuggestions([]);
                                setRrDistanceKm(0);
                                setRrMinFee(30);
                                setRrOrderAmount('0');
                                setRrDeliveryFee('30');
                                setRrNotes('');
                                setTab('active');
                                setSuccessMsg('تم إرسال طلب الطيّار فوراً لكل كباتن أسوان! 🏍️');
                                if (token) await loadOrders(token);
                            } catch (err: unknown) {
                                setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال طلب الطيّار');
                            } finally {
                                setRrSubmitting(false);
                            }
                        }}
                        className="w-full max-w-md my-auto rounded-2xl bg-white border border-orange-200 shadow-2xl p-4 space-y-3 max-h-[92vh] overflow-y-auto"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-black text-orange-600">🏍️ اطلب طيّار الآن</h3>
                            <button type="button" onClick={() => setShowRequestRiderModal(false)} className="text-slate-400 text-sm px-2">✕</button>
                        </div>

                        <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 text-[11px] font-bold text-orange-700">
                            📍 نقطة الاستلام (ثابتة): {merchant?.name} — {merchant?.address}
                        </div>

                        {/* Interactive Aswan Map (Pickup fixed on Merchant, Dropoff draggable) */}
                        <AswanMapPicker
                            pickupCoords={merchant?.coords || { lat: 24.0889, lng: 32.8998 }}
                            dropoffCoords={rrDropoffCoords}
                            activePin="dropoff"
                            onChangeActivePin={() => {}}
                            onChangePickup={() => {}}
                            onChangeDropoff={(coords, autoLabel) => {
                                setRrDropoffCoords(coords);
                                if (autoLabel) {
                                    setRrDropoff(autoLabel);
                                    setRrSuggestions([]);
                                }
                            }}
                        />

                        <div className="relative">
                            <input
                                required
                                value={rrDropoff}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    const parsed = parseCoordsFromMapLink(val);
                                    if (parsed) {
                                        setRrDropoff(parsed.label);
                                        setRrDropoffCoords({ lat: parsed.lat, lng: parsed.lng });
                                        setRrSuggestions([]);
                                    } else {
                                        setRrDropoff(val);
                                        setRrSuggestions(searchLocalAswanPlaces(val));
                                        if (isShortGoogleMapsLink(val)) {
                                            resolveShortMapLink(val, API_BASE).then((resolved) => {
                                                if (!resolved) return;
                                                setRrDropoff(resolved.label);
                                                setRrDropoffCoords({ lat: resolved.lat, lng: resolved.lng });
                                                setRrSuggestions([]);
                                            });
                                        }
                                    }
                                }}
                                placeholder="🏁 عنوان العميل (اكتب المنطقة أو الصق رابط خريطة) *"
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                            {rrSuggestions.length > 0 && (
                                <div className="mt-1 bg-white border border-emerald-400 rounded-xl overflow-hidden divide-y divide-slate-200 shadow-lg">
                                    {rrSuggestions.map((p, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => {
                                                setRrDropoff(p.name);
                                                setRrDropoffCoords({ lat: p.lat, lng: p.lng });
                                                setRrSuggestions([]);
                                            }}
                                            className="w-full text-right px-3 py-2 text-xs text-emerald-700 hover:bg-slate-50 font-bold"
                                        >
                                            🏁 {p.name}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Popular Aswan Quick Chips */}
                        <div className="flex flex-wrap gap-1.5">
                            {POPULAR_ASWAN_CHIPS.map((chip) => (
                                <button
                                    key={chip.name}
                                    type="button"
                                    onClick={() => {
                                        setRrDropoff(chip.name);
                                        setRrDropoffCoords({ lat: chip.lat, lng: chip.lng });
                                        setRrSuggestions([]);
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 hover:border-orange-400 text-[11px] text-slate-700 font-bold"
                                >
                                    {chip.name}
                                </button>
                            ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <input
                                required
                                value={rrCustomerPhone}
                                onChange={(e) => setRrCustomerPhone(e.target.value)}
                                placeholder="📞 رقم موبايل العميل *"
                                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                            <input
                                value={rrCustomerName}
                                onChange={(e) => setRrCustomerName(e.target.value)}
                                placeholder="👤 اسم العميل (اختياري)"
                                className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="text-[11px] text-slate-500 block mb-1">💵 كاش الطلب للمطعم (ج.م)</label>
                                <input
                                    type="number"
                                    min={0}
                                    value={rrOrderAmount}
                                    onChange={(e) => setRrOrderAmount(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900"
                                />
                            </div>
                            <div>
                                <label className="text-[11px] text-slate-500 block mb-1">
                                    🏍️ أجر التوصيل {rrDistanceKm > 0 ? `(${rrDistanceKm} كم)` : `(الحد الأدنى ${rrMinFee})`}
                                </label>
                                <input
                                    required
                                    type="number"
                                    min={rrMinFee}
                                    value={rrDeliveryFee}
                                    onChange={(e) => setRrDeliveryFee(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-emerald-400 text-xs font-black text-emerald-700"
                                />
                            </div>
                        </div>
                        <input
                            value={rrNotes}
                            onChange={(e) => setRrNotes(e.target.value)}
                            placeholder="📝 ملاحظات للطيّار (اختياري)..."
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                        />
                        <button
                            type="submit"
                            disabled={rrSubmitting}
                            className="w-full py-3 rounded-xl bg-gradient-to-l from-orange-500 to-amber-500 text-white font-black text-sm shadow-md"
                        >
                            {rrSubmitting ? 'جارٍ إرسال الطلب...' : '🚀 اطلب أقرب طيّار الآن'}
                        </button>
                    </form>
                </div>
            )}

            {zoomImage && (
                <div
                    onClick={() => setZoomImage(null)}
                    className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
                >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={zoomImage} alt="سكرين شوت التحويل" className="max-w-full max-h-[90vh] rounded-2xl shadow-2xl" />
                </div>
            )}

            {errorMsg && (
                <div className="fixed bottom-5 inset-x-4 max-w-md mx-auto z-50 p-3.5 rounded-2xl bg-red-600 text-white shadow-2xl border border-red-400/50 flex items-center justify-between gap-2 text-xs font-bold">
                    <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{errorMsg}</span>
                    </div>
                    <button onClick={() => setErrorMsg(null)} className="px-2 py-0.5 rounded bg-black/20">✕</button>
                </div>
            )}
        </div>
    );
}
