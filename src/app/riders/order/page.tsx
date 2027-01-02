'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Bike,
    CheckCircle2,
    Flame,
    Phone,
    MessageCircle,
    RotateCcw,
    RefreshCw,
    Store,
    User,
    AlertCircle,
    PlusCircle,
    LogIn,
    UserPlus,
    LogOut,
    Bookmark,
    Trash2,
    Clock,
    XCircle
} from 'lucide-react';
import AswanMapPicker, { type LatLng } from '@/components/AswanMapPicker';
import {
    POPULAR_ASWAN_CHIPS,
    parseCoordsFromMapLink,
    isShortGoogleMapsLink,
    resolveShortMapLink,
    searchLocalAswanPlaces,
    searchPhotonAswan,
    setDynamicApprovedPlaces,
    type AswanPlace
} from '@/lib/aswanPlaces';
import { playGoSfx, triggerMiniConfetti } from '@/lib/sarhGoFeedback';
import { trackGoEvent } from '@/lib/sarhAnalytics';
import Winter2027Overlay from '@/components/Winter2027Overlay';

const API_BASE = '/api/v1';
const CUSTOMER_TOKEN_KEY = 'sarh_rider_customer_token';
// تبويب المطاعم يظهر تلقائياً للعملاء بمجرد وجود مطعم واحد على الأقل في النظام

interface SavedAddress {
    label: string;
    address: string;
    coords?: { lat: number | null; lng: number | null };
}

interface CustomerProfile {
    _id: string;
    name: string;
    phone: string;
    accountType: 'customer' | 'merchant';
    savedAddresses: SavedAddress[];
    status: 'active' | 'blocked';
}

interface FareEstimate {
    distanceKm: number;
    distanceSource: string;
    pricePerKm: number;
    baseMinDeliveryFee: number;
    surchargeAmount: number;
    surchargeZoneName: string;
    minDeliveryFee: number;
}

interface CustomerOrderItem {
    _id: string;
    orderCode: string;
    trackingToken: string;
    status: 'pending' | 'accepted' | 'picked_up' | 'delivered' | 'cancelled';
    serviceType: string;
    pickupAddress: string;
    dropoffAddress: string;
    distanceKm: number;
    minDeliveryFee: number;
    deliveryFee: number;
    orderAmount: number;
    boostCount: number;
    merchantStatus?: 'none' | 'pending_merchant' | 'awaiting_customer_approval' | 'awaiting_payment' | 'payment_submitted' | 'preparing' | 'ready' | 'rejected';
    merchantRejectionReason?: string;
    merchantProposalNote?: string;
    proposedOrderAmount?: number | null;
    items?: Array<{ name: string; price: number; qty: number }>;
    freeTextOrder?: string;
    prepMinutes?: number;
    riderArrivedAt?: string | null;
    selfDeliveredByMerchant?: boolean;
    cancelReason?: string;
    merchantId?: { _id?: string; name?: string; instapayHandle?: string; walletPhone?: string } | null;
    customerRatingToMerchant?: { stars?: number | null; comment?: string; ratedAt?: string | null };
    riderId?: { _id: string; name: string; phone: string; vehicleType?: string; ratingAvg?: number; ratingCount?: number; completedOrdersCount?: number } | null;
    customerRatingToRider?: { stars?: number | null; tags?: string[]; comment?: string; ratedAt?: string | null };
    createdAt: string;
}

export default function SarhRidersOrderPage() {
    const [token, setToken] = useState<string | null>(null);
    const [customer, setCustomer] = useState<CustomerProfile | null>(null);
    const [initializing, setInitializing] = useState(true);
    const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
    const [otpSession, setOtpSession] = useState<{
        sessionId: string;
        verificationCode: string;
        whatsappUrl: string;
        purpose: 'register' | 'reset_pin';
        resetToken?: string;
    } | null>(null);
    const [newResetPin, setNewResetPin] = useState('');
    const [activeTab, setActiveTab] = useState<'home' | 'new' | 'merchants' | 'orders'>('home');
    const [showMerchantCheckout, setShowMerchantCheckout] = useState(false);
    const [editOrderModal, setEditOrderModal] = useState<CustomerOrderItem | null>(null);
    const [editCart, setEditCart] = useState<Record<string, { name: string; price: number; qty: number }>>({});
    const [editFreeText, setEditFreeText] = useState('');
    const [editSearch, setEditSearch] = useState('');
    const [webPushReady, setWebPushReady] = useState(false);
    const [webPushBusy, setWebPushBusy] = useState(false);

    const subscribeAndSaveWebPush = useCallback(async (tk: string, interactive: boolean) => {
        if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
        try {
            if (interactive) {
                const perm = await Notification.requestPermission();
                if (perm !== 'granted') {
                    setErrorMsg('يرجى السماح بالإشعارات من إعدادات المتصفح');
                    return;
                }
            } else if (Notification.permission !== 'granted') {
                return;
            }
            const reg = await navigator.serviceWorker.register('/sw.js');
            await reg.update().catch(() => {});
            const readyReg = await navigator.serviceWorker.ready;
            const keyRes: { publicKey?: string } = await fetch(`${API_BASE}/riders/public/vapid-key`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
            const publicKey = String(
                keyRes?.publicKey ||
                process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
                'BMDlB3-O_5D1Ez-tMdrtMdK9Ob02i1Nc0cekHDalQ3658fgnOpqysdMwjPEu9MiCLgb5MirJhAjt6foKQNH6d28'
            );

            const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
            const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
            const rawData = window.atob(base64);
            const appServerKey = new Uint8Array(rawData.length);
            for (let i = 0; i < rawData.length; i += 1) appServerKey[i] = rawData.charCodeAt(i);

            let sub = await readyReg.pushManager.getSubscription();
            if (!sub) {
                sub = await readyReg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: appServerKey
                });
            }
            if (sub) {
                const saveResp = await fetch(`${API_BASE}/riders/customer/web-push`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${tk}`
                    },
                    body: JSON.stringify({ subscription: sub.toJSON() })
                });
                if (!saveResp.ok) throw new Error('تعذر حفظ الاشتراك على السيرفر');
                setWebPushReady(true);
                if (interactive) {
                    setSuccessMsg('تم تفعيل الإشعارات بنجاح 🔔 هتوصلك أحدث عروض المطاعم وحالة طلبك فوراً!');
                }
            }
        } catch (err: unknown) {
            if (interactive) {
                setErrorMsg(err instanceof Error ? `تعذر تفعيل الإشعارات: ${err.message}` : 'تعذر تفعيل الإشعارات');
            }
        }
    }, []);

    useEffect(() => {
        if (!token) return;
        void subscribeAndSaveWebPush(token, false);
    }, [token, subscribeAndSaveWebPush]);

    const handleEnableWebPush = async () => {
        if (!token) return;
        setWebPushBusy(true);
        try {
            await subscribeAndSaveWebPush(token, true);
        } finally {
            setWebPushBusy(false);
        }
    };
    const [merchants, setMerchants] = useState<Array<{
        _id: string;
        name: string;
        category: string;
        address: string;
        coords?: { lat: number; lng: number };
        instapayHandle?: string;
        walletPhone?: string;
        ratingAvg?: number;
        ratingCount?: number;
        isOpen: boolean;
        menu: Array<{ name: string; price: number; category: string; description?: string; imageUrl?: string; isAvailable: boolean }>;
    }>>([]);
    const [selectedMerchantId, setSelectedMerchantId] = useState<string | null>(null);
    const [menuSearch, setMenuSearch] = useState('');
    const [menuCategory, setMenuCategory] = useState('الكل');
    const [freeOnlineRiders, setFreeOnlineRiders] = useState<number | null>(null);
    const [inOperatingWindow, setInOperatingWindow] = useState<boolean>(true);
    const [cart, setCart] = useState<Record<string, { name: string; price: number; qty: number }>>({});
    const [freeTextOrder, setFreeTextOrder] = useState('');
    const [merchantDropoff, setMerchantDropoff] = useState('');
    const [merchantDropoffCoords, setMerchantDropoffCoords] = useState<LatLng | null>(null);
    const [merchantDropoffSuggestions, setMerchantDropoffSuggestions] = useState<AswanPlace[]>([]);
    const [merchantDeliveryFee, setMerchantDeliveryFee] = useState<number>(30);
    const [merchantPaymentMethod, setMerchantPaymentMethod] = useState<'cash_on_delivery' | 'prepaid'>('cash_on_delivery');
    const [merchantPaymentRef, setMerchantPaymentRef] = useState('');
    const [merchantPaymentProof, setMerchantPaymentProof] = useState('');
    const [showMerchantMap, setShowMerchantMap] = useState(false);
    const [showSuggestPlace, setShowSuggestPlace] = useState(false);
    const [suggestName, setSuggestName] = useState('');
    const [suggestNote, setSuggestNote] = useState('');
    const [suggestBusy, setSuggestBusy] = useState(false);

    // Load approved crowdsourced Aswan places on mount
    useEffect(() => {
        fetch(`${API_BASE}/riders/public/places?city=aswan`)
            .then((r) => r.json())
            .then((d) => {
                if (Array.isArray(d?.places)) setDynamicApprovedPlaces(d.places);
            })
            .catch(() => {});
    }, []);

    const logSearchQuietly = (q: string, foundInLocal: boolean) => {
        if (q.trim().length < 3) return;
        fetch(`${API_BASE}/riders/public/places/search-log`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ city: 'aswan', query: q.trim(), foundInLocal })
        }).catch(() => {});
    };

    const handleSuggestPlaceSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!suggestName.trim()) return;
        setSuggestBusy(true);
        try {
            const sendReq = async (lat: number | null, lng: number | null) => {
                const res = await fetch(`${API_BASE}/riders/public/places/suggest`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        city: 'aswan',
                        name: suggestName.trim(),
                        note: suggestNote.trim(),
                        lat,
                        lng,
                        submittedByRole: 'customer',
                        submittedByPhone: customer?.phone || ''
                    })
                });
                const d = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(d.error || 'تعذر الإرسال');
                setSuccessMsg(d.message || 'تم إرسال اقتراح المكان بنجاح ✅');
                setSuggestName('');
                setSuggestNote('');
                setShowSuggestPlace(false);
                setSuggestBusy(false);
            };
            if (typeof navigator !== 'undefined' && navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(
                    (pos) => sendReq(pos.coords.latitude, pos.coords.longitude),
                    () => sendReq(pickupCoords?.lat ?? null, pickupCoords?.lng ?? null),
                    { timeout: 3000 }
                );
            } else {
                await sendReq(pickupCoords?.lat ?? null, pickupCoords?.lng ?? null);
            }
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال الاقتراح');
            setSuggestBusy(false);
        }
    };

    const handleCompressProofImage = (file: File) => {
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                const maxW = 900;
                const scale = img.width > maxW ? maxW / img.width : 1;
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext('2d');
                if (!ctx) return;
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const compressed = canvas.toDataURL('image/jpeg', 0.7);
                setMerchantPaymentProof(compressed);
            };
            img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
    };
    const suppressPickupSuggestRef = useRef(false);
    const suppressDropoffSuggestRef = useRef(false);
    const prevOrderStatusesRef = useRef<Map<string, string>>(new Map());

    // Auth fields
    const [authName, setAuthName] = useState('');
    const [authPhone, setAuthPhone] = useState('');
    const [authPin, setAuthPin] = useState('');
    const [authAccountType, setAuthAccountType] = useState<'customer' | 'merchant'>('customer');
    const [authLoading, setAuthLoading] = useState(false);

    // Order form fields
    const [serviceType, setServiceType] = useState<'delivery' | 'ride'>('delivery');
    const [merchantName, setMerchantName] = useState('');
    const [pickupAddress, setPickupAddress] = useState('');
    const [dropoffAddress, setDropoffAddress] = useState('');
    const [pickupCoords, setPickupCoords] = useState<LatLng | null>(null);
    const [dropoffCoords, setDropoffCoords] = useState<LatLng | null>(null);
    const [activeMapPin, setActiveMapPin] = useState<'pickup' | 'dropoff'>('pickup');
    const [showExtras, setShowExtras] = useState(false);
    const [orderAmount, setOrderAmount] = useState('0');
    const [deliveryFee, setDeliveryFee] = useState('30');
    const [notes, setNotes] = useState('');
    const [newAddressLabel, setNewAddressLabel] = useState('');

    // Data & UI states
    const [estimate, setEstimate] = useState<FareEstimate | null>(null);
    const [estimating, setEstimating] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [orders, setOrders] = useState<CustomerOrderItem[]>([]);
    const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);
    const [liveToast, setLiveToast] = useState<string | null>(null);

    const notifyCustomerLive = useCallback((message: string, sfx: 'accept' | 'success' | 'tap' = 'accept') => {
        playGoSfx(sfx);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([220, 100, 220]);
        }
        setLiveToast(message);
        setTimeout(() => setLiveToast((cur) => (cur === message ? null : cur)), 7000);
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
                new Notification('صَرْح جو — SARH Go', { body: message, icon: '/icon.png' });
            } catch {
                // ignore
            }
        }
    }, []);

    // Aswan place autocomplete suggestions
    const [pickupSuggestions, setPickupSuggestions] = useState<AswanPlace[]>([]);
    const [dropoffSuggestions, setDropoffSuggestions] = useState<AswanPlace[]>([]);
    // Dispute inline form
    const [disputeOrderId, setDisputeOrderId] = useState<string | null>(null);
    const [disputeReason, setDisputeReason] = useState('');
    // Rating inline state
    const [ratingDrafts, setRatingDrafts] = useState<Record<string, { stars: number; tags: string[]; comment: string }>>({});
    const [merchantRatingDrafts, setMerchantRatingDrafts] = useState<Record<string, { stars: number; comment: string }>>({});
    const [nowMs, setNowMs] = useState(() => Date.now());

    useEffect(() => {
        trackGoEvent('page_view', '/riders/order', '/riders/order');
        const tick = setInterval(() => setNowMs(Date.now()), 30000);
        return () => clearInterval(tick);
    }, []);

    // Debounced search for pickup (Local 150+ -> Photon + Google Maps/WhatsApp link parser)
    useEffect(() => {
        if (suppressPickupSuggestRef.current) {
            suppressPickupSuggestRef.current = false;
            setPickupSuggestions([]);
            return;
        }
        const parsedLink = parseCoordsFromMapLink(pickupAddress);
        if (parsedLink) {
            suppressPickupSuggestRef.current = true;
            setPickupAddress(parsedLink.label);
            setPickupCoords({ lat: parsedLink.lat, lng: parsedLink.lng });
            setActiveMapPin('dropoff');
            setPickupSuggestions([]);
            return;
        }
        if (isShortGoogleMapsLink(pickupAddress)) {
            let cancelled = false;
            resolveShortMapLink(pickupAddress, API_BASE).then((resolved) => {
                if (cancelled || !resolved) return;
                suppressPickupSuggestRef.current = true;
                setPickupAddress(resolved.label);
                setPickupCoords({ lat: resolved.lat, lng: resolved.lng });
                setActiveMapPin('dropoff');
                setPickupSuggestions([]);
            });
            return () => { cancelled = true; };
        }
        const local = searchLocalAswanPlaces(pickupAddress);
        setPickupSuggestions(local);
        if (pickupAddress.trim().length < 3 || local.length >= 3) return;
        const t = setTimeout(async () => {
            logSearchQuietly(pickupAddress, local.length > 0);
            const remote = await searchPhotonAswan(pickupAddress);
            if (remote.length > 0) setPickupSuggestions([...local, ...remote].slice(0, 6));
        }, 350);
        return () => clearTimeout(t);
    }, [pickupAddress]);

    // Debounced search for dropoff (Local 150+ -> Photon + Google Maps/WhatsApp link parser)
    useEffect(() => {
        if (suppressDropoffSuggestRef.current) {
            suppressDropoffSuggestRef.current = false;
            setDropoffSuggestions([]);
            return;
        }
        const parsedLink = parseCoordsFromMapLink(dropoffAddress);
        if (parsedLink) {
            suppressDropoffSuggestRef.current = true;
            setDropoffAddress(parsedLink.label);
            setDropoffCoords({ lat: parsedLink.lat, lng: parsedLink.lng });
            setDropoffSuggestions([]);
            return;
        }
        if (isShortGoogleMapsLink(dropoffAddress)) {
            let cancelled = false;
            resolveShortMapLink(dropoffAddress, API_BASE).then((resolved) => {
                if (cancelled || !resolved) return;
                suppressDropoffSuggestRef.current = true;
                setDropoffAddress(resolved.label);
                setDropoffCoords({ lat: resolved.lat, lng: resolved.lng });
                setDropoffSuggestions([]);
            });
            return () => { cancelled = true; };
        }
        const local = searchLocalAswanPlaces(dropoffAddress);
        setDropoffSuggestions(local);
        if (dropoffAddress.trim().length < 3 || local.length >= 3) return;
        const t = setTimeout(async () => {
            logSearchQuietly(dropoffAddress, local.length > 0);
            const remote = await searchPhotonAswan(dropoffAddress);
            if (remote.length > 0) setDropoffSuggestions([...local, ...remote].slice(0, 6));
        }, 350);
        return () => clearTimeout(t);
    }, [dropoffAddress]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const saved = localStorage.getItem(CUSTOMER_TOKEN_KEY);
        if (saved) {
            setToken(saved);
            // Instant Cache boot (< 0.2s, skips skeleton for returning users)
            try {
                const cached = JSON.parse(localStorage.getItem('sarh_customer_cache') || 'null');
                if (cached?.customer) {
                    setCustomer(cached.customer);
                    setInitializing(false);
                }
                if (Array.isArray(cached?.orders)) setOrders(cached.orders);
            } catch {
                // ignore
            }
        } else {
            setInitializing(false);
        }
    }, []);

    const customerFetch = useCallback(async (path: string, options: RequestInit = {}, overrideToken?: string | null) => {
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

    const loadCustomerData = useCallback(async (tk: string) => {
        try {
            const [meRes, ordersRes] = await Promise.all([
                customerFetch('/customer/me', {}, tk),
                customerFetch('/customer/orders', {}, tk)
            ]);
            setCustomer(meRes.customer);
            const nextOrders: CustomerOrderItem[] = ordersRes.orders || [];
            if (prevOrderStatusesRef.current.size > 0) {
                for (const o of nextOrders) {
                    const nextKey = `${o.status}|${o.merchantStatus || ''}|${o.riderArrivedAt ? 'arrived' : ''}`;
                    const prevKey = prevOrderStatusesRef.current.get(o._id);
                    if (prevKey && prevKey !== nextKey) {
                        const mName = o.merchantId?.name || 'المطعم';
                        if (o.merchantStatus === 'rejected') {
                            notifyCustomerLive(`❌ اعتذر مطعم ${mName} عن طلبك${o.merchantRejectionReason ? `: ${o.merchantRejectionReason}` : ''}`, 'tap');
                        } else if (o.merchantStatus === 'awaiting_customer_approval') {
                            notifyCustomerLive(`✏️ رد من مطعم ${mName}: يرجى مراجعة تعديل السعر أو الملاحظة والموافقة`, 'accept');
                        } else if (o.merchantStatus === 'awaiting_payment') {
                            notifyCustomerLive(`💳 وافق مطعم ${mName} على طلبك! يرجى التحويل ورفع السكرين شوت`, 'accept');
                        } else if (o.merchantStatus === 'preparing' && !prevKey.includes('|preparing|')) {
                            notifyCustomerLive(`👨‍🍳 وافق مطعم ${mName} وبدأ تجهيز طلبك الآن!`, 'accept');
                        } else if (o.status === 'accepted' && !prevKey.startsWith('accepted|')) {
                            notifyCustomerLive(`🏍️ الكابتن ${o.riderId?.name || ''} قبل طلبك وفي طريقه الآن!`, 'accept');
                        } else if (o.riderArrivedAt && !prevKey.endsWith('|arrived')) {
                            notifyCustomerLive(`📍 الكابتن وصل لنقطة الاستلام الآن!`, 'accept');
                        } else if (o.status === 'picked_up' && !prevKey.startsWith('picked_up|')) {
                            notifyCustomerLive(`🚀 طلبك في الطريق إليك الآن!`, 'accept');
                        } else if (o.status === 'delivered' && !prevKey.startsWith('delivered|')) {
                            notifyCustomerLive(`✅ تم التوصيل بنجاح! شكراً لاستخدامك صَرْح Go`, 'success');
                            triggerMiniConfetti();
                        }
                    }
                }
            }
            const nextMap = new Map<string, string>();
            for (const o of nextOrders) {
                nextMap.set(o._id, `${o.status}|${o.merchantStatus || ''}|${o.riderArrivedAt ? 'arrived' : ''}`);
            }
            prevOrderStatusesRef.current = nextMap;
            setOrders(nextOrders);
            try {
                localStorage.setItem('sarh_customer_cache', JSON.stringify({
                    customer: meRes.customer,
                    orders: nextOrders
                }));
            } catch {
                // ignore
            }
            if (meRes.customer?.accountType === 'merchant' && !merchantName) {
                setMerchantName(meRes.customer.name);
            }
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : '';
            if (msg.includes('انتهت صلاحية') || msg.includes('غير صالح')) {
                localStorage.removeItem(CUSTOMER_TOKEN_KEY);
                setToken(null);
                setCustomer(null);
            }
        } finally {
            setInitializing(false);
        }
    }, [customerFetch, merchantName]);

    useEffect(() => {
        if (!token) return;
        loadCustomerData(token);
        const timer = setInterval(() => loadCustomerData(token), 8000);
        return () => clearInterval(timer);
    }, [token, loadCustomerData]);

    // Register Capacitor FCM token for customer push notifications inside SARH-Go APK
    useEffect(() => {
        if (!token || typeof window === 'undefined') return;
        const cap = (window as unknown as {
            Capacitor?: {
                isNativePlatform?: () => boolean;
                Plugins?: {
                    PushNotifications?: {
                        requestPermissions?: () => Promise<{ receive?: string }>;
                        register?: () => Promise<void>;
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
                const perm = await push.requestPermissions?.();
                if (perm?.receive !== 'granted') return;
                regHandle = (await push.addListener?.('registration', (t) => {
                    if (t?.value) {
                        customerFetch('/customer/fcm-token', {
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
        return () => { regHandle?.remove?.(); };
    }, [token, customerFetch]);

    // Instant 0ms local fare estimate (Haversine x 1.25) + background OSRM server refinement
    useEffect(() => {
        if (!pickupCoords || !dropoffCoords) return;
        let cancelled = false;

        // 0ms instant local estimate so customer never waits
        const toRad = (v: number) => (v * Math.PI) / 180;
        const dLat = toRad(dropoffCoords.lat - pickupCoords.lat);
        const dLng = toRad(dropoffCoords.lng - pickupCoords.lng);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(pickupCoords.lat)) * Math.cos(toRad(dropoffCoords.lat)) * Math.sin(dLng / 2) ** 2;
        const approxKm = Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.25 * 10) / 10;
        const instantMin = Math.ceil(Math.max(30, approxKm * 10) / 5) * 5;
        setEstimate({
            distanceKm: approxKm,
            distanceSource: 'instant',
            pricePerKm: 10,
            baseMinDeliveryFee: 30,
            surchargeAmount: 0,
            surchargeZoneName: '',
            minDeliveryFee: instantMin
        });
        setDeliveryFee(String(instantMin));

        const runEstimate = async () => {
            setEstimating(true);
            try {
                const data = await customerFetch('/public/estimate', {
                    method: 'POST',
                    body: JSON.stringify({ city: 'aswan', pickupCoords, dropoffCoords })
                });
                if (!cancelled && data.estimate) {
                    setEstimate(data.estimate);
                    setDeliveryFee(String(data.estimate.minDeliveryFee));
                }
            } catch {
                // keep instant local estimate
            } finally {
                if (!cancelled) setEstimating(false);
            }
        };
        runEstimate();
        return () => { cancelled = true; };
    }, [pickupCoords, dropoffCoords, customerFetch]);

    // Poll WhatsApp OTP verification status every 3s
    useEffect(() => {
        if (!otpSession || otpSession.resetToken) return;
        const timer = setInterval(async () => {
            try {
                const data = await customerFetch(`/customer/otp/status/${otpSession.sessionId}`, {}, null);
                if (data.status === 'verified') {
                    if (otpSession.purpose === 'register' && data.token) {
                        localStorage.setItem(CUSTOMER_TOKEN_KEY, data.token);
                        setToken(data.token);
                        setCustomer(data.customer);
                        setOtpSession(null);
                    } else if (otpSession.purpose === 'reset_pin' && data.resetToken) {
                        setOtpSession((prev) => prev ? { ...prev, resetToken: data.resetToken } : null);
                    }
                }
            } catch {
                // keep polling
            }
        }, 3000);
        return () => clearInterval(timer);
    }, [otpSession, customerFetch]);

    const handleAuthSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setAuthLoading(true);
        try {
            if (authMode === 'login') {
                const data = await customerFetch('/customer/login', {
                    method: 'POST',
                    body: JSON.stringify({ phone: authPhone, pin: authPin })
                }, null);
                localStorage.setItem(CUSTOMER_TOKEN_KEY, data.token);
                setToken(data.token);
                setCustomer(data.customer);
            } else if (authMode === 'register') {
                const data = await customerFetch('/customer/register/request-otp', {
                    method: 'POST',
                    body: JSON.stringify({ name: authName, phone: authPhone, pin: authPin, accountType: authAccountType, city: 'aswan' })
                }, null);
                setOtpSession({
                    sessionId: data.sessionId,
                    verificationCode: data.verificationCode,
                    whatsappUrl: data.whatsappUrl,
                    purpose: 'register'
                });
            } else if (authMode === 'reset') {
                const data = await customerFetch('/customer/reset-pin/request-otp', {
                    method: 'POST',
                    body: JSON.stringify({ phone: authPhone })
                }, null);
                setOtpSession({
                    sessionId: data.sessionId,
                    verificationCode: data.verificationCode,
                    whatsappUrl: data.whatsappUrl,
                    purpose: 'reset_pin'
                });
            }
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تنفيذ الطلب');
        } finally {
            setAuthLoading(false);
        }
    };

    const handleConfirmResetPin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!otpSession?.resetToken) return;
        setErrorMsg(null);
        setAuthLoading(true);
        try {
            const data = await customerFetch('/customer/reset-pin/confirm', {
                method: 'POST',
                body: JSON.stringify({
                    sessionId: otpSession.sessionId,
                    resetToken: otpSession.resetToken,
                    newPin: newResetPin
                })
            }, null);
            localStorage.setItem(CUSTOMER_TOKEN_KEY, data.token);
            setToken(data.token);
            setCustomer(data.customer);
            setOtpSession(null);
            setNewResetPin('');
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تغيير الـ PIN');
        } finally {
            setAuthLoading(false);
        }
    };

    const handleSaveAddress = async (target: 'pickup' | 'dropoff') => {
        const addr = target === 'pickup' ? pickupAddress : dropoffAddress;
        const coords = target === 'pickup' ? pickupCoords : dropoffCoords;
        const label = newAddressLabel.trim() || (target === 'pickup' ? 'عنوان استلام' : 'عنوان توصيل');
        if (!addr.trim()) {
            setErrorMsg('اكتب العنوان أولاً قبل حفظه');
            return;
        }
        try {
            const data = await customerFetch('/customer/addresses', {
                method: 'POST',
                body: JSON.stringify({ label, address: addr, coords })
            });
            setCustomer((prev) => prev ? { ...prev, savedAddresses: data.savedAddresses } : prev);
            setNewAddressLabel('');
            setSuccessMsg(`تم حفظ العنوان «${label}»!`);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ العنوان');
        }
    };

    const handleDeleteAddress = async (idx: number) => {
        try {
            const data = await customerFetch(`/customer/addresses/${idx}`, { method: 'DELETE' });
            setCustomer((prev) => prev ? { ...prev, savedAddresses: data.savedAddresses } : prev);
        } catch {
            // ignore
        }
    };

    // Load public merchants on mount and whenever switching to merchants tab
    useEffect(() => {
        if (activeTab !== 'merchants' && merchants.length > 0) return;
        customerFetch('/public/merchants', {}, null)
            .then((d) => {
                setMerchants(d.merchants || []);
                if (typeof d.freeOnlineRiders === 'number') setFreeOnlineRiders(d.freeOnlineRiders);
                if (typeof d.inOperatingWindow === 'boolean') setInOperatingWindow(d.inOperatingWindow);
            })
            .catch(() => {});
    }, [activeTab, customerFetch, merchants.length]);

    // Estimate delivery fee from selected merchant coords to customer dropoff coords
    useEffect(() => {
        if (!selectedMerchantId || !merchantDropoffCoords) return;
        const m = merchants.find((x) => x._id === selectedMerchantId);
        if (!m?.coords?.lat || !m?.coords?.lng) return;

        // Instant 0ms local estimate
        const toRad = (v: number) => (v * Math.PI) / 180;
        const dLat = toRad(merchantDropoffCoords.lat - m.coords.lat);
        const dLng = toRad(merchantDropoffCoords.lng - m.coords.lng);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(m.coords.lat)) * Math.cos(toRad(merchantDropoffCoords.lat)) * Math.sin(dLng / 2) ** 2;
        const approxKm = Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.25 * 10) / 10;
        const instantMin = Math.ceil(Math.max(30, approxKm * 10) / 5) * 5;
        setMerchantDeliveryFee(instantMin);

        let cancelled = false;
        customerFetch('/public/estimate', {
            method: 'POST',
            body: JSON.stringify({ city: 'aswan', pickupCoords: m.coords, dropoffCoords: merchantDropoffCoords })
        })
            .then((d) => {
                if (!cancelled && d.estimate?.minDeliveryFee) {
                    setMerchantDeliveryFee(d.estimate.minDeliveryFee);
                }
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [selectedMerchantId, merchantDropoffCoords, merchants, customerFetch]);

    const handleSubmitMerchantOrder = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedMerchantId) return;
        setErrorMsg(null);
        setSubmitting(true);
        try {
            const items = Object.values(cart).filter((i) => i.qty > 0);
            const data = await customerFetch('/customer/merchant-orders', {
                method: 'POST',
                body: JSON.stringify({
                    merchantId: selectedMerchantId,
                    items,
                    freeTextOrder,
                    dropoffAddress: merchantDropoff,
                    dropoffCoords: merchantDropoffCoords,
                    deliveryFee: merchantDeliveryFee,
                    paymentMethod: merchantPaymentMethod,
                    paymentReference: merchantPaymentMethod === 'prepaid' ? merchantPaymentRef : '',
                    paymentProofImage: merchantPaymentMethod === 'prepaid' ? merchantPaymentProof : ''
                })
            });
            playGoSfx('accept');
            setSuccessMsg(data.message || 'تم إرسال طلبك للمطعم بنجاح!');
            setCart({});
            setFreeTextOrder('');
            setMerchantDropoff('');
            setMerchantDropoffCoords(null);
            setSelectedMerchantId(null);
            setActiveTab('orders');
            if (token) await loadCustomerData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال الطلب للمطعم');
        } finally {
            setSubmitting(false);
        }
    };

    const handleSubmitOrder = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!customer) return;
        setErrorMsg(null);
        setSuccessMsg(null);
        setSubmitting(true);
        try {
            await customerFetch('/public/orders', {
                method: 'POST',
                body: JSON.stringify({
                    city: 'aswan',
                    requesterType: customer.accountType,
                    serviceType,
                    merchantName: customer.accountType === 'merchant' ? (merchantName || customer.name) : '',
                    customerName: customer.name,
                    customerPhone: customer.phone,
                    pickupAddress,
                    pickupCoords,
                    dropoffAddress,
                    dropoffCoords,
                    orderAmount: Number(orderAmount) || 0,
                    deliveryFee: Number(deliveryFee) || 30,
                    notes
                })
            });
            setSuccessMsg('تم إرسال طلبك لكل طيّاري أسوان المتاحين!');
            playGoSfx('accept');
            suppressPickupSuggestRef.current = true;
            suppressDropoffSuggestRef.current = true;
            setPickupAddress('');
            setDropoffAddress('');
            setPickupCoords(null);
            setDropoffCoords(null);
            setEstimate(null);
            setDeliveryFee('30');
            setNotes('');
            setActiveTab('orders');
            if (token) await loadCustomerData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال الطلب');
        } finally {
            setSubmitting(false);
        }
    };

    const handleBoost = async (trackingToken: string, newFee: number, orderId: string) => {
        setBusyOrderId(orderId);
        setErrorMsg(null);
        setSuccessMsg(null);
        // Optimistic UI (0ms)
        playGoSfx('boost');
        setOrders((prev) => prev.map((o) => (o._id === orderId ? { ...o, deliveryFee: newFee } : o)));
        try {
            const data = await customerFetch(`/public/orders/${trackingToken}/boost`, {
                method: 'PATCH',
                body: JSON.stringify({ newDeliveryFee: newFee })
            });
            setSuccessMsg(data.message);
            if (token) await loadCustomerData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر رفع السعر');
            if (token) await loadCustomerData(token);
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleCancelOrder = async (orderId: string) => {
        setBusyOrderId(orderId);
        setErrorMsg(null);
        try {
            await customerFetch(`/customer/orders/${orderId}/cancel`, {
                method: 'POST',
                body: JSON.stringify({})
            });
            setSuccessMsg('تم إلغاء الطلب بنجاح');
            if (token) await loadCustomerData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر إلغاء الطلب');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleSubmitOrderPaymentProof = async (orderId: string) => {
        if (!merchantPaymentProof && !merchantPaymentRef.trim()) {
            setErrorMsg('ارفع سكرين شوت التحويل أو أدخل رقم المرجع أولاً');
            return;
        }
        setBusyOrderId(orderId);
        setErrorMsg(null);
        try {
            playGoSfx('success');
            const data = await customerFetch(`/customer/orders/${orderId}/payment-proof`, {
                method: 'PATCH',
                body: JSON.stringify({
                    paymentProofImage: merchantPaymentProof,
                    paymentReference: merchantPaymentRef
                })
            });
            setMerchantPaymentProof('');
            setMerchantPaymentRef('');
            setSuccessMsg(data.message || 'تم إرسال إثبات التحويل للمطعم ✅');
            if (token) await loadCustomerData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال إثبات التحويل');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleSubmitDispute = async (orderId: string) => {
        if (!disputeReason.trim()) {
            setErrorMsg('اكتب سبب طلب الإلغاء أو الشكوى أولاً');
            return;
        }
        setBusyOrderId(orderId);
        setErrorMsg(null);
        try {
            const data = await customerFetch('/customer/disputes', {
                method: 'POST',
                body: JSON.stringify({ orderId, type: 'cancel_request', reason: disputeReason })
            });
            setSuccessMsg(data.message || 'تم إرسال طلبك للإدارة بنجاح');
            setDisputeOrderId(null);
            setDisputeReason('');
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال البلاغ');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleRateRider = async (orderId: string) => {
        const draft = ratingDrafts[orderId] || { stars: 5, tags: [], comment: '' };
        setBusyOrderId(orderId);
        setErrorMsg(null);
        try {
            const data = await customerFetch(`/customer/orders/${orderId}/rate`, {
                method: 'POST',
                body: JSON.stringify(draft)
            });
            setSuccessMsg(data.message || 'شكراً لتقييمك!');
            playGoSfx('success');
            if (draft.stars === 5) triggerMiniConfetti();
            if (token) await loadCustomerData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ التقييم');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleRateMerchant = async (orderId: string) => {
        const draft = merchantRatingDrafts[orderId] || { stars: 5, comment: '' };
        setBusyOrderId(orderId);
        setErrorMsg(null);
        try {
            const data = await customerFetch(`/customer/orders/${orderId}/rate-merchant`, {
                method: 'POST',
                body: JSON.stringify(draft)
            });
            setSuccessMsg(data.message || 'شكراً لتقييمك للمطعم! ⭐');
            playGoSfx('success');
            if (draft.stars === 5) triggerMiniConfetti();
            if (token) await loadCustomerData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ تقييم المطعم');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleReorder = (order: CustomerOrderItem) => {
        suppressPickupSuggestRef.current = true;
        suppressDropoffSuggestRef.current = true;
        setPickupAddress(order.pickupAddress);
        setDropoffAddress(order.dropoffAddress);
        setServiceType(order.serviceType === 'ride' ? 'ride' : 'delivery');
        setDeliveryFee(String(order.minDeliveryFee || 30));
        setActiveTab('new');
        setSuccessMsg('تم نسخ بيانات الطلب السابق — راجعها واضغط اطلب طيّار الآن!');
    };

    const handleLogout = () => {
        localStorage.removeItem(CUSTOMER_TOKEN_KEY);
        setToken(null);
        setCustomer(null);
        setOrders([]);
    };

    // Branded SARH Go Loading Screen
    if (initializing) {
        return (
            <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 p-6 flex flex-col items-center justify-center gap-4">
                <div className="relative w-16 h-16 flex items-center justify-center">
                    <span className="go-radar-ring absolute inset-0 rounded-2xl bg-amber-500/35" />
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center shadow-xl shadow-amber-500/30 relative z-10">
                        <Bike className="w-9 h-9 text-slate-950" />
                    </div>
                </div>
                <div className="text-center">
                    <div className="text-lg font-black tracking-tight text-slate-900">صَرْح جو — SARH Go</div>
                    <div className="text-xs text-orange-600/90 mt-0.5">جاري تجهيز خريطة أسوان...</div>
                </div>
            </div>
        );
    }

    // Auth Screen (10-second Login / Register)
    if (!token || !customer) {
        return (
            <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-4">
                <div className="w-full max-w-md bg-white shadow-sm border border-slate-200 rounded-2xl p-6 shadow-2xl">
                    <div className="flex items-center justify-center gap-3 mb-6">
                        <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                            <Bike className="w-7 h-7 text-orange-600" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900">اطلب طيّار — صَرْح أسوان</h1>
                            <p className="text-xs text-slate-500">سجّل في 10 ثواني واطلب طيّارك بضغطة</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-1 bg-slate-50 rounded-xl mb-5">
                        <button
                            type="button"
                            onClick={() => { setAuthMode('login'); setErrorMsg(null); }}
                            className={`py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-1.5 ${authMode === 'login' ? 'bg-orange-500 hover:bg-orange-600 text-white' : 'text-slate-500'}`}
                        >
                            <LogIn className="w-4 h-4" /> تسجيل دخول
                        </button>
                        <button
                            type="button"
                            onClick={() => { setAuthMode('register'); setErrorMsg(null); }}
                            className={`py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-1.5 ${authMode === 'register' ? 'bg-orange-500 hover:bg-orange-600 text-white' : 'text-slate-500'}`}
                        >
                            <UserPlus className="w-4 h-4" /> حساب جديد
                        </button>
                    </div>

                    {errorMsg && (
                        <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 text-sm flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
                        </div>
                    )}

                    {otpSession ? (
                        <div className="space-y-4 text-center">
                            {otpSession.purpose === 'reset_pin' && otpSession.resetToken ? (
                                <form onSubmit={handleConfirmResetPin} className="space-y-4">
                                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 text-xs font-bold">
                                        ✅ تم تأكيد رقمك بنجاح! اكتب الـ PIN الجديد الآن
                                    </div>
                                    <input
                                        required
                                        type="password"
                                        inputMode="numeric"
                                        minLength={4}
                                        maxLength={6}
                                        value={newResetPin}
                                        onChange={(e) => setNewResetPin(e.target.value)}
                                        placeholder="الرقم السري الجديد PIN (4–6 أرقام)"
                                        className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tracking-widest text-center"
                                    />
                                    <button
                                        type="submit"
                                        disabled={authLoading}
                                        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm"
                                    >
                                        {authLoading ? 'جاري الحفظ...' : 'حفظ الـ PIN والدخول'}
                                    </button>
                                </form>
                            ) : (
                                <>
                                    <div className="p-4 rounded-xl bg-slate-50 border border-emerald-500/30 space-y-2">
                                        <div className="text-xs text-slate-500">كود التفعيل عبر واتساب</div>
                                        <div className="font-mono text-2xl font-black text-orange-600 tracking-wider">
                                            {otpSession.verificationCode}
                                        </div>
                                        <p className="text-xs text-slate-500">
                                            اضغط الزر تحت لإرسال الكود من رقم واتسابك المسجّل — وهتدخل الصفحة أوتوماتيك خلال ثواني!
                                        </p>
                                    </div>
                                    <a
                                        href={otpSession.whatsappUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="w-full py-3.5 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-sm flex items-center justify-center gap-2"
                                    >
                                        <MessageCircle className="w-4 h-4" />
                                        إرسال كود التفعيل على واتساب
                                    </a>
                                    <div className="text-xs text-orange-600 animate-pulse">
                                        ⏳ في انتظار وصول رسالة التفعيل...
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setOtpSession(null)}
                                        className="text-xs text-slate-500 underline"
                                    >
                                        تعديل البيانات / رجوع
                                    </button>
                                </>
                            )}
                        </div>
                    ) : (
                    <form onSubmit={handleAuthSubmit} className="space-y-4">
                        {authMode === 'register' && (
                            <>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setAuthAccountType('customer')}
                                        className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${authAccountType === 'customer' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-50 text-slate-500 border border-slate-200'}`}
                                    >
                                        <User className="w-4 h-4" /> عميل
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAuthAccountType('merchant')}
                                        className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${authAccountType === 'merchant' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-50 text-slate-500 border border-slate-200'}`}
                                    >
                                        <Store className="w-4 h-4" /> محل / مطعم / صيدلية
                                    </button>
                                </div>
                                <input
                                    required
                                    value={authName}
                                    onChange={(e) => setAuthName(e.target.value)}
                                    placeholder={authAccountType === 'merchant' ? 'اسم المحل أو المطعم *' : 'اسمك بالكامل *'}
                                    className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
                                />
                            </>
                        )}

                        <input
                            required
                            type="tel"
                            value={authPhone}
                            onChange={(e) => setAuthPhone(e.target.value)}
                            placeholder="رقم الموبايل (01xxxxxxxxx) *"
                            className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm"
                        />

                        {authMode !== 'reset' && (
                            <input
                                required
                                type="password"
                                inputMode="numeric"
                                minLength={4}
                                maxLength={6}
                                value={authPin}
                                onChange={(e) => setAuthPin(e.target.value)}
                                placeholder="الرقم السري PIN (4 إلى 6 أرقام) *"
                                className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm tracking-widest"
                            />
                        )}

                        <button
                            type="submit"
                            disabled={authLoading}
                            className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-base"
                        >
                            {authLoading
                                ? 'جاري التنفيذ...'
                                : authMode === 'login'
                                    ? 'دخول'
                                    : authMode === 'register'
                                        ? 'متابعة للتفعيل عبر واتساب'
                                        : 'إرسال كود استعادة الـ PIN'}
                        </button>

                        {authMode === 'login' && (
                            <div className="text-center pt-1">
                                <button
                                    type="button"
                                    onClick={() => { setAuthMode('reset'); setErrorMsg(null); }}
                                    className="text-xs text-slate-500 hover:text-orange-600 underline"
                                >
                                    نسيت الـ PIN؟ استعده فوراً بواتساب OTP
                                </button>
                            </div>
                        )}
                        {authMode === 'reset' && (
                            <div className="text-center pt-1">
                                <button
                                    type="button"
                                    onClick={() => { setAuthMode('login'); setErrorMsg(null); }}
                                    className="text-xs text-slate-500 hover:text-orange-600 underline"
                                >
                                    رجوع لتسجيل الدخول
                                </button>
                            </div>
                        )}
                    </form>
                    )}
                </div>
            </div>
        );
    }

    const minAllowed = estimate?.minDeliveryFee ?? 30;
    const statusLabels: Record<string, { label: string; cls: string }> = {
        pending: { label: 'جاري البحث عن طيّار...', cls: 'bg-amber-500/20 text-orange-600' },
        accepted: { label: 'الطيّار في الطريق للاستلام 🏍️', cls: 'bg-blue-500/20 text-blue-300' },
        picked_up: { label: 'تم الاستلام — جاري التوصيل 🚀', cls: 'bg-emerald-500/20 text-emerald-700' },
        delivered: { label: 'تم التسليم ✅', cls: 'bg-emerald-500/15 text-emerald-600' },
        cancelled: { label: 'ملغي', cls: 'bg-red-500/15 text-red-400' }
    };

    const getCategoryEmoji = (cat: string) => {
        const c = String(cat || '');
        if (c.includes('كريب')) return '🌯';
        if (c.includes('وافل')) return '🧇';
        if (c.includes('بطاطس') || c.includes('فرايز') || c.includes('فريت')) return '🍟';
        if (c.includes('زلابية')) return '🍩';
        if (c.includes('ايس كريم')) return '🍨';
        if (c.includes('حلويات') || c.includes('طواجن')) return '🍰';
        if (c.includes('ساخنة') || c.includes('كوفي')) return '☕';
        if (c.includes('سموزي') || c.includes('عصائر') || c.includes('ميلك') || c.includes('موخيتو') || c.includes('بوبا') || c.includes('غازية')) return '🥤';
        if (c.includes('إضافات')) return '🧀';
        return '🍽️';
    };

    return (
        <div dir="rtl" className="min-h-screen bg-[#FAF8F5] text-slate-900 pb-28 relative">
            <Winter2027Overlay variant="light" />
            {/* Compact Top Header (hidden on Home where the big warm hero header is shown) */}
            {activeTab !== 'home' && (
                <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-500/30 flex items-center justify-center">
                            <Bike className="w-5 h-5 text-orange-600" />
                        </div>
                        <div>
                            <div className="font-bold text-sm leading-tight">{customer.name}</div>
                            <div className="text-[11px] text-slate-500">
                                {customer.accountType === 'merchant' ? 'حساب محل / مطعم' : 'صَرْح جو'} • أسوان
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => token && loadCustomerData(token)}
                            className="p-2 rounded-xl bg-slate-100 text-slate-700"
                            title="تحديث"
                        >
                            <RefreshCw className="w-4 h-4" />
                        </button>
                        <button
                            onClick={handleLogout}
                            className="p-2 rounded-xl bg-slate-100 text-red-600"
                            title="خروج"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    </div>
                </header>
            )}

            {/* Screen 1: Vibrant Home Screen (Talabat-Style) */}
            {activeTab === 'home' && (
                <div>
                    <div className="bg-gradient-to-l from-orange-500 to-amber-500 text-white rounded-b-[28px] px-4 pt-5 pb-8 shadow-md">
                        <div className="max-w-lg mx-auto space-y-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <div className="text-xs text-white/90 font-medium">أهلاً بيك في صَرْح جو 👋</div>
                                    <div className="text-lg font-black flex items-center gap-1 mt-0.5">
                                        <span>📍 أسوان</span>
                                        <span className="text-xs font-bold bg-white/20 px-2 py-0.5 rounded-full">{customer.name}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => token && loadCustomerData(token)}
                                        className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white"
                                        title="تحديث"
                                    >
                                        <RefreshCw className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleLogout}
                                        className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white"
                                        title="خروج"
                                    >
                                        <LogOut className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setActiveTab(merchants.length > 0 ? 'merchants' : 'new')}
                                className="w-full px-4 py-3 rounded-2xl bg-white text-slate-400 text-xs font-bold text-right shadow-sm flex items-center gap-2"
                            >
                                <span>🔍</span>
                                <span>بتدور على مطعم، أكلة، أو مشوار في أسوان؟</span>
                            </button>
                        </div>
                    </div>

                    <div className="max-w-lg mx-auto px-4 -mt-4 space-y-5">
                        {/* Two Primary Action Cards */}
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    playGoSfx('tap');
                                    setActiveTab(merchants.length > 0 ? 'merchants' : 'new');
                                }}
                                className="bg-white rounded-2xl p-4 text-right shadow-md border border-orange-100 active:scale-95 transition space-y-2"
                            >
                                <div className="w-11 h-11 rounded-2xl bg-orange-50 flex items-center justify-center text-2xl">
                                    🍔
                                </div>
                                <div>
                                    <div className="font-black text-sm text-slate-900">اطلب أكل ومطاعم</div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">منيو المطاعم وتوصيل سريع</div>
                                </div>
                                <div className="text-xs font-black text-orange-600 pt-1">تصفّح المطاعم ←</div>
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    playGoSfx('tap');
                                    setActiveTab('new');
                                }}
                                className="bg-white rounded-2xl p-4 text-right shadow-md border border-emerald-100 active:scale-95 transition space-y-2"
                            >
                                <div className="w-11 h-11 rounded-2xl bg-emerald-50 flex items-center justify-center text-2xl">
                                    🏍️
                                </div>
                                <div>
                                    <div className="font-black text-sm text-slate-900">مشوار أو طلب حر</div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">طيّار يوصّلك أو يجيبلك أي طلب</div>
                                </div>
                                <div className="text-xs font-black text-emerald-600 pt-1">اطلب طيّار الآن ←</div>
                            </button>
                        </div>

                        {/* Featured Open Restaurants on Home */}
                        {merchants.length > 0 && (
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <h2 className="font-black text-sm text-slate-900">🔥 مطاعم متاحة الآن في أسوان</h2>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('merchants')}
                                        className="text-xs font-bold text-orange-600"
                                    >
                                        عرض الكل
                                    </button>
                                </div>
                                {merchants.slice(0, 3).map((m) => (
                                    <div
                                        key={m._id}
                                        className="bg-white rounded-2xl overflow-hidden shadow-md border border-orange-100"
                                    >
                                        <div className="bg-gradient-to-l from-amber-50 to-orange-50 p-4 flex items-center justify-between gap-3">
                                            <div className="space-y-1">
                                                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black ${m.isOpen ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-600'}`}>
                                                    {m.isOpen ? '🟢 مفتوح الآن' : '🔴 مغلق حالياً'}
                                                </span>
                                                <div className="font-black text-base text-slate-900">{m.name}</div>
                                                <div className="text-[11px] text-slate-600">{m.address}</div>
                                            </div>
                                            <div className="w-14 h-14 rounded-2xl bg-white shadow-sm flex items-center justify-center text-3xl shrink-0">
                                                🧇
                                            </div>
                                        </div>
                                        <div className="px-4 py-3 flex items-center justify-between bg-white">
                                            <div className="text-xs font-bold text-slate-600 flex items-center gap-2">
                                                <span className="text-amber-500">⭐ {(m.ratingAvg ?? 5).toFixed(1)}</span>
                                                <span>•</span>
                                                <span>{m.menu?.length || 0} صنف</span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    playGoSfx('tap');
                                                    trackGoEvent('merchant_open', m.name);
                                                    setSelectedMerchantId(m._id);
                                                    setMenuSearch('');
                                                    setMenuCategory('الكل');
                                                    setShowMerchantCheckout(false);
                                                    setActiveTab('merchants');
                                                }}
                                                className="px-4 py-2 rounded-full bg-gradient-to-l from-orange-500 to-amber-500 text-white font-black text-xs shadow-sm active:scale-95 transition"
                                            >
                                                افتح المنيو ←
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Enable Web Push Banner (Works on Browser & Existing APK without reinstalling) */}
                        {!webPushReady && typeof window !== 'undefined' && 'PushManager' in window && (
                            <button
                                type="button"
                                disabled={webPushBusy}
                                onClick={handleEnableWebPush}
                                className="w-full p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-right active:scale-95 transition"
                            >
                                <div>
                                    <div className="font-black text-xs text-emerald-800">🔔 فعّل إشعارات عروض المطاعم وحالة طلبك</div>
                                    <div className="text-[11px] text-emerald-700/80 mt-0.5">بضغطة واحدة — بدون تحميل أي تطبيق</div>
                                </div>
                                <span className="px-3 py-1.5 rounded-full bg-emerald-600 text-white font-black text-[11px] shrink-0">
                                    {webPushBusy ? '...' : 'تفعيل'}
                                </span>
                            </button>
                        )}

                        {/* Quick Errand Banner */}
                        <button
                            type="button"
                            onClick={() => {
                                playGoSfx('tap');
                                setServiceType('delivery');
                                setActiveTab('new');
                            }}
                            className="w-full p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between text-right active:scale-95 transition"
                        >
                            <div>
                                <div className="font-black text-xs text-slate-900">🚀 عايز تجيب حاجة من صيدلية أو محل؟</div>
                                <div className="text-[11px] text-slate-600 mt-0.5">كباتن أسوان جاهزين يشتروها ويوصّلوهالك في ثواني</div>
                            </div>
                            <span className="text-2xl">🛍️</span>
                        </button>
                    </div>
                </div>
            )}

            <main className={`max-w-lg mx-auto p-4 space-y-4 ${activeTab === 'home' ? 'hidden' : ''}`}>
                {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 text-sm flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
                    </div>
                )}
                {successMsg && (
                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 text-sm flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
                    </div>
                )}

                {/* Native Bottom Navigation Bar (rendered at bottom of viewport) */}

                {/* Merchants Directory Tab */}
                {merchants.length > 0 && activeTab === 'merchants' && (
                    <div className="space-y-3">
                        {selectedMerchantId ? (() => {
                            const m = merchants.find((x) => x._id === selectedMerchantId);
                            if (!m) return null;
                            const cartTotal = Object.values(cart).reduce((s, i) => s + i.price * i.qty, 0);
                            return (
                                <form onSubmit={handleSubmitMerchantOrder} className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-4">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <div className="font-bold text-base text-slate-900">{m.name}</div>
                                            <div className="text-xs text-slate-500">{m.address}</div>
                                        </div>
                                        <button type="button" onClick={() => setSelectedMerchantId(null)} className="text-xs text-orange-600 underline">
                                            رجوع
                                        </button>
                                    </div>

                                    {m.menu && m.menu.length > 0 && (() => {
                                        const normAr = (s: string) =>
                                            String(s || '').trim().toLowerCase()
                                                .replace(/[\u064B-\u065F\u0670]/g, '')
                                                .replace(/[أإآ]/g, 'ا')
                                                .replace(/ة/g, 'ه')
                                                .replace(/ى/g, 'ي');
                                        const availItems = m.menu.filter((it) => it.isAvailable !== false);
                                        const categories = Array.from(new Set(availItems.map((it) => it.category || 'عام')));
                                        const q = normAr(menuSearch);
                                        const filtered = availItems.filter((it) => {
                                            const catMatch = menuCategory === 'الكل' || (it.category || 'عام') === menuCategory;
                                            const qMatch = !q || normAr(it.name).includes(q) || normAr(it.category || '').includes(q) || normAr(it.description || '').includes(q);
                                            return catMatch && qMatch;
                                        });
                                        const grouped = filtered.reduce<Record<string, typeof filtered>>((acc, it) => {
                                            const c = it.category || 'عام';
                                            if (!acc[c]) acc[c] = [];
                                            acc[c].push(it);
                                            return acc;
                                        }, {});
                                        return (
                                            <div className="space-y-3">
                                                <div className="sticky top-0 z-10 bg-white/95 backdrop-blur py-2 space-y-2 border-b border-slate-200/80">
                                                    <div className="relative">
                                                        <input
                                                            value={menuSearch}
                                                            onChange={(e) => setMenuSearch(e.target.value)}
                                                            placeholder={`🔍 ابحث في منيو ${m.name} (${availItems.length} صنف)...`}
                                                            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 focus:border-emerald-500 text-xs text-slate-900 focus:outline-none"
                                                        />
                                                        {menuSearch && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setMenuSearch('')}
                                                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 text-xs px-1.5"
                                                            >
                                                                ✕
                                                            </button>
                                                        )}
                                                    </div>
                                                    {categories.length > 1 && (
                                                        <div className="flex gap-1.5 overflow-x-auto pb-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => setMenuCategory('الكل')}
                                                                className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 transition ${
                                                                    menuCategory === 'الكل'
                                                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                                                        : 'bg-slate-50 border border-slate-200 text-slate-700'
                                                                }`}
                                                            >
                                                                الكل ({availItems.length})
                                                            </button>
                                                            {categories.map((cat) => (
                                                                <button
                                                                    key={cat}
                                                                    type="button"
                                                                    onClick={() => setMenuCategory(cat)}
                                                                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 transition ${
                                                                        menuCategory === cat
                                                                            ? 'bg-orange-500 text-white shadow-sm'
                                                                            : 'bg-white border border-slate-200 text-slate-700'
                                                                    }`}
                                                                >
                                                                    {getCategoryEmoji(cat)} {cat}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                {filtered.length === 0 ? (
                                                    <div className="text-center py-6 text-xs text-slate-500">
                                                        لا توجد أصناف مطابقة لبحثك — جرّب كلمة أخرى.
                                                    </div>
                                                ) : (
                                                    <div className="space-y-4 max-h-[55vh] overflow-y-auto pl-0.5">
                                                        {Object.entries(grouped).map(([catName, items]) => (
                                                            <div key={catName} className="space-y-1.5">
                                                                <div className="text-[11px] font-black text-orange-600 px-1 flex items-center justify-between">
                                                                    <span>🍽️ {catName}</span>
                                                                    <span className="text-slate-500 font-normal">{items.length} صنف</span>
                                                                </div>
                                                                {items.map((it, idx) => {
                                                                    const qty = cart[it.name]?.qty || 0;
                                                                    return (
                                                                        <div
                                                                            key={`${catName}-${idx}`}
                                                                            className={`flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border text-xs transition ${
                                                                                qty > 0 ? 'border-emerald-500/60 bg-emerald-500/5' : 'border-slate-200'
                                                                            }`}
                                                                        >
                                                                            <div className="flex items-start gap-2.5 min-w-0 pl-2">
                                                                                {it.imageUrl ? (
                                                                                    <img
                                                                                        src={it.imageUrl}
                                                                                        alt={it.name}
                                                                                        loading="lazy"
                                                                                        className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-200 bg-white"
                                                                                    />
                                                                                ) : (
                                                                                    <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-lg shrink-0">
                                                                                        {getCategoryEmoji(it.category || catName)}
                                                                                    </div>
                                                                                )}
                                                                                <div className="min-w-0">
                                                                                    <div className="font-bold text-slate-900 leading-snug break-words">{it.name}</div>
                                                                                    {it.description && (
                                                                                        <div className="text-[11px] text-slate-500 leading-snug mt-0.5 break-words">{it.description}</div>
                                                                                    )}
                                                                                    <div className="text-emerald-600 font-black mt-1">{it.price} ج.م</div>
                                                                                </div>
                                                                            </div>
                                                                            <div className="flex items-center gap-2 shrink-0">
                                                                                {qty > 0 && (
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => setCart((prev) => ({ ...prev, [it.name]: { name: it.name, price: it.price, qty: Math.max(0, qty - 1) } }))}
                                                                                        className="w-7 h-7 rounded-lg bg-slate-100 text-slate-900 font-bold"
                                                                                    >
                                                                                        -
                                                                                    </button>
                                                                                )}
                                                                                {qty > 0 && <span className="font-black w-4 text-center text-emerald-700">{qty}</span>}
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        playGoSfx('tap');
                                                                                        trackGoEvent('cart_add', it.name);
                                                                                        setCart((prev) => ({ ...prev, [it.name]: { name: it.name, price: it.price, qty: qty + 1 } }));
                                                                                    }}
                                                                                    className="w-7 h-7 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black"
                                                                                >
                                                                                    +
                                                                                </button>
                                                                            </div>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })()}

                                    <textarea
                                        id="merchant-checkout-section"
                                        value={freeTextOrder}
                                        onChange={(e) => setFreeTextOrder(e.target.value)}
                                        placeholder="أو اكتب طلبك هنا بحرية (مثال: 2 شاورما فراخ + 1 بيبسي / أو اسم الدواء)..."
                                        rows={2}
                                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                                    />

                                    <div className="space-y-2">
                                        <div className="flex gap-2">
                                            <input
                                                required
                                                value={merchantDropoff}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    const parsed = parseCoordsFromMapLink(val);
                                                    if (parsed) {
                                                        setMerchantDropoff(parsed.label);
                                                        setMerchantDropoffCoords({ lat: parsed.lat, lng: parsed.lng });
                                                        setMerchantDropoffSuggestions([]);
                                                    } else {
                                                        setMerchantDropoff(val);
                                                        setMerchantDropoffSuggestions(searchLocalAswanPlaces(val));
                                                    }
                                                }}
                                                placeholder="عنوانك أو الصق رابط خريطة لحساب التوصيل بدقة *"
                                                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (typeof navigator !== 'undefined' && navigator.geolocation) {
                                                        navigator.geolocation.getCurrentPosition((pos) => {
                                                            setMerchantDropoffCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                                                            if (!merchantDropoff) setMerchantDropoff('موقعي الحالي (GPS)');
                                                        });
                                                    }
                                                }}
                                                className="px-2.5 py-2 rounded-xl bg-blue-500/20 text-blue-700 text-xs font-bold shrink-0"
                                            >
                                                📍 موقعي
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setShowMerchantMap((v) => !v)}
                                                className={`px-2.5 py-2 rounded-xl text-xs font-bold shrink-0 ${showMerchantMap ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-100 text-emerald-700'}`}
                                            >
                                                🗺️ خريطة
                                            </button>
                                        </div>
                                        {showMerchantMap && (
                                            <div className="rounded-xl overflow-hidden border border-emerald-500/40">
                                                <AswanMapPicker
                                                    pickupCoords={m.coords || null}
                                                    dropoffCoords={merchantDropoffCoords}
                                                    activePin="dropoff"
                                                    onChangeActivePin={() => {}}
                                                    onChangePickup={() => {}}
                                                    onChangeDropoff={(coords, autoLabel) => {
                                                        setMerchantDropoffCoords(coords);
                                                        if (autoLabel) {
                                                            setMerchantDropoff(autoLabel);
                                                        } else if (!merchantDropoff || merchantDropoff.startsWith('موقع على الخريطة')) {
                                                            setMerchantDropoff(`موقع على الخريطة (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`);
                                                        }
                                                    }}
                                                />
                                            </div>
                                        )}
                                        {merchantDropoffSuggestions.length > 0 && (
                                            <div className="bg-slate-50 border border-emerald-500/40 rounded-xl overflow-hidden divide-y divide-slate-200">
                                                {merchantDropoffSuggestions.map((p, i) => (
                                                    <button
                                                        key={i}
                                                        type="button"
                                                        onClick={() => {
                                                            setMerchantDropoff(p.name);
                                                            setMerchantDropoffCoords({ lat: p.lat, lng: p.lng });
                                                            setMerchantDropoffSuggestions([]);
                                                        }}
                                                        className="w-full text-right px-3 py-1.5 text-xs text-emerald-700 hover:bg-slate-100"
                                                    >
                                                        📍 {p.name}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                                            <span className="text-slate-500">
                                                الأكل: <strong className="text-slate-900">{cartTotal} ج.م</strong> + التوصيل: <strong className="text-emerald-600">{merchantDeliveryFee} ج.م</strong>
                                            </span>
                                            <strong className="text-orange-600">الإجمالي: {cartTotal + merchantDeliveryFee} ج.م</strong>
                                        </div>

                                        {(m.instapayHandle || m.walletPhone) && (
                                            <div className="p-3 rounded-xl bg-slate-50 border border-blue-500/30 space-y-2.5">
                                                <div className="text-xs font-bold text-blue-700">طريقة دفع قيمة الأكل للمطعم:</div>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setMerchantPaymentMethod('cash_on_delivery')}
                                                        className={`py-2 rounded-xl text-xs font-bold border ${merchantPaymentMethod === 'cash_on_delivery' ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700' : 'bg-white shadow-sm border-slate-200 text-slate-500'}`}
                                                    >
                                                        💵 كاش عند الاستلام
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setMerchantPaymentMethod('prepaid')}
                                                        className={`py-2 rounded-xl text-xs font-bold border ${merchantPaymentMethod === 'prepaid' ? 'bg-blue-500/20 border-blue-400 text-blue-200' : 'bg-white shadow-sm border-slate-200 text-slate-500'}`}
                                                    >
                                                        💳 InstaPay / محفظة
                                                    </button>
                                                </div>
                                                {cartTotal > 300 && merchantPaymentMethod === 'cash_on_delivery' && (
                                                    <div className="text-[11px] text-orange-600">
                                                        💡 ملاحظة: الطلبات فوق 300 ج.م للعميل الجديد تتطلب الدفع المسبق عبر InstaPay أو المحفظة.
                                                    </div>
                                                )}
                                                {merchantPaymentMethod === 'prepaid' && (
                                                    <div className="p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-700 text-xs space-y-1">
                                                        <div className="font-bold text-blue-700">✅ لن تحوّل شيئاً الآن!</div>
                                                        <div className="text-[11px] text-slate-700">
                                                            بمجرد موافقة المطعم على طلبك، سيظهر لك رقم التحويل وزر رفع السكرين شوت داخل «طلباتي» فوراً (لضمان عدم تحويل أي مبلغ لمطعم غير متاح).
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={submitting || (freeOnlineRiders === 0 && !inOperatingWindow)}
                                        className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-sm"
                                    >
                                        {freeOnlineRiders === 0 && !inOperatingWindow
                                            ? 'كل الكباتن في مشاوير حالياً'
                                            : submitting
                                                ? 'جاري الإرسال...'
                                                : `إرسال الطلب لـ ${m.name} (${cartTotal + merchantDeliveryFee} ج.م)`}
                                    </button>
                                </form>
                            );
                        })() : merchants.length === 0 ? (
                            <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-6 text-center space-y-4">
                                <div className="text-slate-700 text-sm font-bold">
                                    جاري إضافة منيوهات مطاعم وصيدليات أسوان قريباً!
                                </div>
                                <p className="text-xs text-slate-500">
                                    تقدر دلوقتي تطلب من أي مطعم أو صيدلية أو سوبرماركت في أسوان وهنجيبهولك لحد باب البيت فوراً.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        playGoSfx('tap');
                                        setServiceType('delivery');
                                        setActiveTab('new');
                                    }}
                                    className="w-full py-3.5 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-500/25 font-black text-sm transition active:scale-95"
                                >
                                    🍔 اطلب من أي مطعم في أسوان الآن (طلب حر) ←
                                </button>
                            </div>
                        ) : (
                            merchants.map((m) => (
                                <button
                                    key={m._id}
                                    type="button"
                                    onClick={() => { playGoSfx('tap'); setSelectedMerchantId(m._id); }}
                                    className="w-full text-right bg-white shadow-sm border border-slate-200 hover:border-emerald-500/40 rounded-2xl p-4 flex items-center justify-between transition"
                                >
                                    <div>
                                        <div className="font-bold text-slate-900 flex items-center gap-2">
                                            <span>{m.name}</span>
                                            <span className={`text-[10px] px-2 py-0.5 rounded-full ${m.isOpen ? 'bg-emerald-500/20 text-emerald-700' : 'bg-red-500/20 text-red-600'}`}>
                                                {m.isOpen ? 'مفتوح' : 'مغلق'}
                                            </span>
                                        </div>
                                        <div className="text-xs text-slate-500 mt-1">{m.address} • {m.menu?.length || 0} صنف</div>
                                    </div>
                                    <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-700 text-xs font-bold">اطلب ←</span>
                                </button>
                            ))
                        )}
                    </div>
                )}

                {activeTab === 'new' && (
                    <form onSubmit={handleSubmitOrder} className="space-y-3">
                        {/* Full-width Interactive Center-Pin Map */}
                        <AswanMapPicker
                            pickupCoords={pickupCoords}
                            dropoffCoords={dropoffCoords}
                            activePin={activeMapPin}
                            onChangeActivePin={setActiveMapPin}
                            onChangePickup={(coords, autoLabel) => {
                                setPickupCoords(coords);
                                if (autoLabel) {
                                    suppressPickupSuggestRef.current = true;
                                    setPickupAddress(autoLabel);
                                }
                            }}
                            onChangeDropoff={(coords, autoLabel) => {
                                setDropoffCoords(coords);
                                if (autoLabel) {
                                    suppressDropoffSuggestRef.current = true;
                                    setDropoffAddress(autoLabel);
                                }
                            }}
                        />

                        {/* Clean Uber/InDrive Bottom Card (2 Steps) */}
                        <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-3.5 shadow-xl">
                            {/* Service Type */}
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => { playGoSfx('tap'); setServiceType('delivery'); }}
                                    className={`py-2 rounded-xl text-xs font-bold active:scale-95 transition ${serviceType === 'delivery' ? 'bg-slate-100 text-orange-600 border border-amber-500/40' : 'bg-slate-50 text-slate-500 border border-slate-200'}`}
                                >
                                    📦 توصيل طلب / أكل / دواء
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { playGoSfx('tap'); setServiceType('ride'); }}
                                    className={`py-2 rounded-xl text-xs font-bold active:scale-95 transition ${serviceType === 'ride' ? 'bg-slate-100 text-orange-600 border border-amber-500/40' : 'bg-slate-50 text-slate-500 border border-slate-200'}`}
                                >
                                    🏍️ مشوار راكب موتوسيكل
                                </button>
                            </div>

                            {/* Step 1: From -> To */}
                            <div className="space-y-2.5">
                                <div className="relative">
                                    <input
                                        required
                                        value={pickupAddress}
                                        onFocus={() => setActiveMapPin('pickup')}
                                        onChange={(e) => setPickupAddress(e.target.value)}
                                        placeholder="📍 من فين؟ (اكتب المكان أو الصق رابط خريطة) *"
                                        className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:border-amber-500/60 focus:outline-none"
                                    />
                                    {pickupSuggestions.length > 0 && (
                                        <div className="mt-1 bg-slate-50 border border-amber-500/40 rounded-xl overflow-hidden divide-y divide-slate-200">
                                            {pickupSuggestions.map((p, i) => (
                                                <button
                                                    key={i}
                                                    type="button"
                                                    onClick={() => {
                                                        playGoSfx('tap');
                                                        suppressPickupSuggestRef.current = true;
                                                        setPickupAddress(p.name);
                                                        setPickupCoords({ lat: p.lat, lng: p.lng });
                                                        setActiveMapPin('dropoff');
                                                        setPickupSuggestions([]);
                                                    }}
                                                    className="w-full text-right px-3 py-2 text-xs text-orange-600 hover:bg-slate-100"
                                                >
                                                    📍 {p.name}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="relative">
                                    <input
                                        required
                                        value={dropoffAddress}
                                        onFocus={() => setActiveMapPin('dropoff')}
                                        onChange={(e) => setDropoffAddress(e.target.value)}
                                        placeholder="🏁 رايح فين؟ (اكتب المكان أو الصق رابط خريطة) *"
                                        className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:border-emerald-500/60 focus:outline-none"
                                    />
                                    {dropoffSuggestions.length > 0 && (
                                        <div className="mt-1 bg-slate-50 border border-emerald-500/40 rounded-xl overflow-hidden divide-y divide-slate-200">
                                            {dropoffSuggestions.map((p, i) => (
                                                <button
                                                    key={i}
                                                    type="button"
                                                    onClick={() => {
                                                        playGoSfx('tap');
                                                        suppressDropoffSuggestRef.current = true;
                                                        setDropoffAddress(p.name);
                                                        setDropoffCoords({ lat: p.lat, lng: p.lng });
                                                        setDropoffSuggestions([]);
                                                    }}
                                                    className="w-full text-right px-3 py-2 text-xs text-emerald-700 hover:bg-slate-100"
                                                >
                                                    🏁 {p.name}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Popular Aswan Quick-Pick Chips */}
                                <div className="flex flex-wrap gap-1.5">
                                    {POPULAR_ASWAN_CHIPS.map((chip) => (
                                        <button
                                            key={chip.name}
                                            type="button"
                                            onClick={() => {
                                                playGoSfx('tap');
                                                if (activeMapPin === 'pickup' && !pickupAddress) {
                                                    suppressPickupSuggestRef.current = true;
                                                    setPickupAddress(chip.name);
                                                    setPickupCoords({ lat: chip.lat, lng: chip.lng });
                                                    setActiveMapPin('dropoff');
                                                } else {
                                                    suppressDropoffSuggestRef.current = true;
                                                    setDropoffAddress(chip.name);
                                                    setDropoffCoords({ lat: chip.lat, lng: chip.lng });
                                                }
                                            }}
                                            className="px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 hover:border-amber-500/50 text-[11px] text-slate-700 font-bold active:scale-95 transition"
                                        >
                                            {chip.name}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Step 2: Suggested Fare + Big CTA */}
                            <div className="p-3 rounded-xl bg-slate-50 border border-emerald-500/30 flex items-center justify-between gap-3">
                                <div>
                                    <div className="text-xs font-bold text-slate-800">
                                        {estimating ? 'جاري ضبط السعر...' : `سعرك للتوصيل (الحد الأدنى ${minAllowed} ج.م)`}
                                    </div>
                                    <div className="text-[11px] text-slate-500">تقدر تزوّد السعر لو مستعجل</div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <input
                                        required
                                        type="number"
                                        min={minAllowed}
                                        max={1000}
                                        value={deliveryFee}
                                        onChange={(e) => setDeliveryFee(e.target.value)}
                                        className="w-20 px-2.5 py-2 rounded-xl bg-white shadow-sm border border-emerald-500/50 text-emerald-600 font-black text-base text-center"
                                    />
                                    <span className="text-xs text-slate-500 font-bold">ج.م</span>
                                </div>
                            </div>

                            {/* Collapsible Optional Details (Notes, Cash-on-Delivery, Saved Addresses) */}
                            <button
                                type="button"
                                onClick={() => setShowExtras((v) => !v)}
                                className="w-full text-right text-xs text-slate-500 hover:text-orange-600 font-bold py-1"
                            >
                                {showExtras ? '▲ إخفاء التفاصيل الإضافية' : '▼ + ملاحظات / تحصيل طلب / عناوين محفوظة (اختياري)'}
                            </button>

                            {showExtras && (
                                <div className="space-y-3 pt-1 border-t border-slate-200">
                                    {customer.accountType === 'merchant' && (
                                        <input
                                            value={merchantName}
                                            onChange={(e) => setMerchantName(e.target.value)}
                                            placeholder="اسم المحل / المطعم"
                                            className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                                        />
                                    )}
                                    {serviceType === 'delivery' && (
                                        <div>
                                            <label className="block text-[11px] text-slate-500 mb-1">قيمة الطلب للتحصيل من العميل (ج.م)</label>
                                            <input
                                                type="number"
                                                min="0"
                                                value={orderAmount}
                                                onChange={(e) => setOrderAmount(e.target.value)}
                                                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                                            />
                                        </div>
                                    )}
                                    <textarea
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                        placeholder="ملاحظات أو علامة مميزة للطيّار..."
                                        rows={2}
                                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                                    />
                                    {customer.savedAddresses && customer.savedAddresses.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {customer.savedAddresses.map((addr, idx) => (
                                                <div key={idx} className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-[11px]">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            suppressPickupSuggestRef.current = true;
                                                            setPickupAddress(addr.address);
                                                            if (addr.coords?.lat && addr.coords?.lng) setPickupCoords({ lat: addr.coords.lat, lng: addr.coords.lng });
                                                        }}
                                                        className="text-orange-600 font-bold"
                                                    >
                                                        {addr.label} (استلام)
                                                    </button>
                                                    <span className="text-slate-600">|</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            suppressDropoffSuggestRef.current = true;
                                                            setDropoffAddress(addr.address);
                                                            if (addr.coords?.lat && addr.coords?.lng) setDropoffCoords({ lat: addr.coords.lat, lng: addr.coords.lng });
                                                        }}
                                                        className="text-emerald-600 font-bold"
                                                    >
                                                        توصيل
                                                    </button>
                                                    <button type="button" onClick={() => handleDeleteAddress(idx)} className="text-slate-500 hover:text-red-600 mr-1">
                                                        <Trash2 className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    <div className="flex gap-2">
                                        <input
                                            value={newAddressLabel}
                                            onChange={(e) => setNewAddressLabel(e.target.value)}
                                            placeholder="احفظ عنوان الاستلام باسم (البيت / المحل)"
                                            className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => handleSaveAddress('pickup')}
                                            className="px-3 py-2 rounded-xl bg-slate-100 text-orange-600 text-xs font-bold flex items-center gap-1"
                                        >
                                            <Bookmark className="w-3 h-3" /> حفظ
                                        </button>
                                    </div>
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={submitting}
                                className="w-full py-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-base active:scale-95 transition-transform shadow-lg shadow-amber-500/20"
                            >
                                {submitting ? 'جاري إرسال الطلب...' : `اطلب طيّار الآن (${deliveryFee} ج.م) 🏍️`}
                            </button>
                        </div>
                    </form>
                )}

                {activeTab === 'orders' && (
                    <div className="space-y-3">
                        {orders.length === 0 ? (
                            <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-8 text-center text-slate-500">
                                لا توجد طلبات بعد — ابدأ أول طلب من تاب «طلب جديد».
                            </div>
                        ) : (
                            orders.map((order) => {
                                const st = statusLabels[order.status] || statusLabels.pending;
                                const isRide = order.serviceType === 'ride';
                                const isMerchantOrder = !isRide && Boolean(order.merchantStatus && order.merchantStatus !== 'none');
                                const detailedBanner = (() => {
                                    if (order.status === 'cancelled') {
                                        if (order.merchantStatus === 'rejected') {
                                            const mName = order.merchantId?.name || 'المطعم';
                                            return {
                                                text: `❌ اعتذر مطعم ${mName} عن تنفيذ الطلب${order.merchantRejectionReason ? ` (${order.merchantRejectionReason})` : ''}`,
                                                cls: 'bg-red-500/15 border-red-500/35 text-red-600'
                                            };
                                        }
                                        return { text: `❌ تم إلغاء ${isRide ? 'المشوار' : 'الطلب'}${order.cancelReason ? ` — ${order.cancelReason}` : ''}`, cls: 'bg-red-500/15 border-red-500/35 text-red-600' };
                                    }
                                    if (order.status === 'delivered') {
                                        return { text: isRide ? '✅ وصلت بالسلامة — رحلة سعيدة!' : '✅ تم توصيل طلبك بنجاح — بالهنا والشفا!', cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700' };
                                    }
                                    if (order.status === 'picked_up') {
                                        if (isRide) {
                                            return { text: `🚀 رحلتك بدأت الآن مع الكابتن ${order.riderId?.name || ''}`, cls: 'bg-blue-500/15 border-blue-400/40 text-blue-200' };
                                        }
                                        return {
                                            text: order.selfDeliveredByMerchant
                                                ? '🚀 طلبك في الطريق إليك الآن بدليفري المطعم الخاص'
                                                : `🚀 الكابتن ${order.riderId?.name || ''} استلم طلبك وفي الطريق إليك الآن`,
                                            cls: 'bg-blue-500/15 border-blue-400/40 text-blue-200'
                                        };
                                    }
                                    if (order.status === 'accepted') {
                                        if (isRide) {
                                            return {
                                                text: order.riderArrivedAt
                                                    ? `📍 الكابتن ${order.riderId?.name || ''} وصل لنقطة الركوب`
                                                    : `🏍️ الكابتن ${order.riderId?.name || ''} في طريقه لنقطة الركوب`,
                                                cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                                            };
                                        }
                                        return {
                                            text: order.riderArrivedAt
                                                ? `📍 الكابتن ${order.riderId?.name || ''} وصل المطعم لاستلام طلبك`
                                                : `🏍️ الكابتن ${order.riderId?.name || ''} في طريقه للاستلام`,
                                            cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                                        };
                                    }
                                    if (order.merchantStatus === 'pending_merchant') {
                                        return { text: '⏳ بانتظار موافقة المطعم على طلبك...', cls: 'bg-amber-500/15 border-amber-500/35 text-amber-200' };
                                    }
                                    if (order.merchantStatus === 'awaiting_customer_approval') {
                                        return { text: '✏️ رد من المطعم: بانتظار موافقتك على التعديل', cls: 'bg-blue-500/20 border-blue-500/50 text-blue-200 animate-pulse' };
                                    }
                                    if (order.merchantStatus === 'awaiting_payment') {
                                        return { text: '💳 المطعم وافق على طلبك! حوّل الآن وارفع سكرين شوت التحويل لبدء التجهيز', cls: 'bg-blue-500/20 border-blue-400/50 text-blue-200' };
                                    }
                                    if (order.merchantStatus === 'payment_submitted') {
                                        return { text: '⏳ تم إرسال إثبات التحويل — بانتظار تأكيد المطعم وبدء التجهيز...', cls: 'bg-amber-500/15 border-amber-500/35 text-amber-200' };
                                    }
                                    if (order.merchantStatus === 'preparing') {
                                        return { text: `👨‍🍳 المطعم وافق وبيجهّز طلبك الآن (~${order.prepMinutes || 15} دقيقة)`, cls: 'bg-amber-500/15 border-amber-500/35 text-amber-200' };
                                    }
                                    if (order.merchantStatus === 'ready') {
                                        return { text: '📦 طلبك جاهز في المطعم وبانتظار كابتن للاستلام...', cls: 'bg-blue-500/15 border-blue-500/35 text-blue-200' };
                                    }
                                    return { text: isRide ? '🔍 جاري البحث عن أقرب كابتن موتوسيكل لك في أسوان...' : '🔍 جاري البحث عن أقرب طيّار في أسوان...', cls: 'bg-amber-500/10 border-amber-500/25 text-amber-200' };
                                })();
                                return (
                                    <div key={order._id} className="go-slide-up bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-3">
                                        <div className={`flex items-center gap-3 p-2.5 rounded-xl border ${detailedBanner.cls}`}>
                                            {order.status === 'pending' && (
                                                <div className="relative w-7 h-7 flex items-center justify-center shrink-0">
                                                    <span className="go-radar-ring absolute inset-0 rounded-full bg-amber-400/40" />
                                                    <Bike className="w-4 h-4 text-orange-600 relative z-10" />
                                                </div>
                                            )}
                                            <div className="text-xs font-bold leading-relaxed">
                                                {detailedBanner.text}
                                            </div>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-slate-100 text-orange-600 font-bold">
                                                {order.orderCode}
                                            </span>
                                            <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${st.cls}`}>
                                                {st.label}
                                            </span>
                                        </div>

                                        <div className="text-xs text-slate-700 space-y-1">
                                            <div><strong>{isRide ? 'نقطة الركوب:' : 'من:'}</strong> {order.pickupAddress}</div>
                                            <div><strong>{isRide ? 'الوجهة:' : 'إلى:'}</strong> {order.dropoffAddress}</div>
                                            <div className="text-emerald-600 font-bold">
                                                {isRide ? 'أجر المشوار:' : 'أجر التوصيل:'} {order.deliveryFee} ج.م
                                            </div>
                                        </div>

                                        {order.merchantStatus === 'awaiting_customer_approval' && order.status === 'pending' && (
                                            <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/40 space-y-2.5 text-xs">
                                                <div className="font-black text-blue-700">
                                                    ✏️ رسالة من مطعم {order.merchantId?.name || ''} بانتظار موافقتك:
                                                </div>
                                                {order.merchantProposalNote && (
                                                    <div className="p-2.5 rounded-lg bg-slate-50 text-slate-800 font-bold">
                                                        «{order.merchantProposalNote}»
                                                    </div>
                                                )}
                                                {typeof order.proposedOrderAmount === 'number' && (
                                                    <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-emerald-500/30">
                                                        <span className="text-slate-500">السعر المقترح للطلب:</span>
                                                        <span className="text-emerald-600 font-black text-sm">{order.proposedOrderAmount} ج.م</span>
                                                    </div>
                                                )}
                                                <button
                                                    type="button"
                                                    disabled={busyOrderId === order._id}
                                                    onClick={() => {
                                                        const initial: Record<string, { name: string; price: number; qty: number }> = {};
                                                        for (const it of order.items || []) {
                                                            initial[it.name] = { name: it.name, price: it.price, qty: it.qty };
                                                        }
                                                        setEditCart(initial);
                                                        setEditFreeText(order.freeTextOrder || '');
                                                        setEditSearch('');
                                                        setEditOrderModal(order);
                                                    }}
                                                    className="w-full py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-black text-xs shadow-sm"
                                                >
                                                    ✏️ تعديل الأصناف (حذف / إضافة من المنيو)
                                                </button>
                                                <div className="grid grid-cols-2 gap-2 pt-1">
                                                    <button
                                                        type="button"
                                                        disabled={busyOrderId === order._id}
                                                        onClick={async () => {
                                                            setBusyOrderId(order._id);
                                                            try {
                                                                await customerFetch(`/customer/orders/${order._id}/respond-proposal`, {
                                                                    method: 'PATCH',
                                                                    body: JSON.stringify({ decision: 'approve' })
                                                                });
                                                                notifyCustomerLive('تمت موافقتك وجارٍ تجهيز طلبك ✅', 'success');
                                                                if (token) await loadCustomerData(token);
                                                            } catch (err: unknown) {
                                                                setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال الموافقة');
                                                            } finally {
                                                                setBusyOrderId(null);
                                                            }
                                                        }}
                                                        className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs"
                                                    >
                                                        ✅ موافق — كمّل الطلب
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busyOrderId === order._id}
                                                        onClick={async () => {
                                                            setBusyOrderId(order._id);
                                                            try {
                                                                await customerFetch(`/customer/orders/${order._id}/respond-proposal`, {
                                                                    method: 'PATCH',
                                                                    body: JSON.stringify({ decision: 'cancel' })
                                                                });
                                                                if (token) await loadCustomerData(token);
                                                            } catch (err: unknown) {
                                                                setErrorMsg(err instanceof Error ? err.message : 'تعذر الإلغاء');
                                                            } finally {
                                                                setBusyOrderId(null);
                                                            }
                                                        }}
                                                        className="py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-600 font-bold text-xs"
                                                    >
                                                        ❌ إلغاء الطلب
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        {order.merchantStatus === 'awaiting_payment' && order.status === 'pending' && (
                                            <div className="p-3.5 rounded-xl bg-blue-500/15 border-2 border-blue-400/50 space-y-2.5 text-xs">
                                                <div className="p-2.5 rounded-xl bg-slate-50 border border-blue-400/40 flex items-center justify-between">
                                                    <span className="text-blue-700 font-bold">المبلغ المطلوب تحويله للمطعم:</span>
                                                    <span className="text-base font-black text-emerald-600">{order.orderAmount} ج.م</span>
                                                </div>
                                                <div className="text-[11px] text-slate-700">
                                                    (أجر التوصيل <strong>{order.deliveryFee} ج.م</strong> يُدفع كاش للكابتن عند الاستلام)
                                                </div>
                                                {order.merchantId?.instapayHandle && (
                                                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <div className="text-[10px] text-slate-500">عنوان InstaPay</div>
                                                            <div className="font-mono text-sm font-black text-slate-900 truncate">{order.merchantId.instapayHandle}</div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                navigator.clipboard?.writeText(order.merchantId?.instapayHandle || '');
                                                                setSuccessMsg('تم نسخ عنوان InstaPay ✅');
                                                            }}
                                                            className="shrink-0 px-3 py-1.5 rounded-lg bg-blue-500/25 hover:bg-blue-500/35 text-blue-700 font-bold"
                                                        >
                                                            📋 نسخ
                                                        </button>
                                                    </div>
                                                )}
                                                {order.merchantId?.walletPhone && (
                                                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <div className="text-[10px] text-slate-500">رقم المحفظة الإلكترونية</div>
                                                            <div className="font-mono text-sm font-black text-slate-900 truncate">{order.merchantId.walletPhone}</div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                navigator.clipboard?.writeText(order.merchantId?.walletPhone || '');
                                                                setSuccessMsg('تم نسخ رقم المحفظة ✅');
                                                            }}
                                                            className="shrink-0 px-3 py-1.5 rounded-lg bg-blue-500/25 hover:bg-blue-500/35 text-blue-700 font-bold"
                                                        >
                                                            📋 نسخ
                                                        </button>
                                                    </div>
                                                )}
                                                <label className="block w-full py-2.5 px-3 rounded-xl bg-blue-500/25 hover:bg-blue-500/35 border border-dashed border-blue-300/60 text-center font-bold text-white cursor-pointer">
                                                    📸 {merchantPaymentProof ? 'تم إرفاق سكرين شوت التحويل ✅ (اضغط للتغيير)' : 'ارفع سكرين شوت التحويل *'}
                                                    <input
                                                        type="file"
                                                        accept="image/*"
                                                        className="hidden"
                                                        onChange={(e) => {
                                                            const f = e.target.files?.[0];
                                                            if (f) handleCompressProofImage(f);
                                                        }}
                                                    />
                                                </label>
                                                {merchantPaymentProof && (
                                                    <div className="rounded-xl overflow-hidden border border-blue-400/40">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img src={merchantPaymentProof} alt="معاينة التحويل" className="max-h-36 mx-auto object-contain" />
                                                    </div>
                                                )}
                                                <input
                                                    value={merchantPaymentRef}
                                                    onChange={(e) => setMerchantPaymentRef(e.target.value)}
                                                    placeholder="رقم المرجع (اختياري مع السكرين شوت)"
                                                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-blue-400/40 text-xs"
                                                />
                                                <button
                                                    type="button"
                                                    disabled={busyOrderId === order._id}
                                                    onClick={() => handleSubmitOrderPaymentProof(order._id)}
                                                    className="w-full py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-black text-xs"
                                                >
                                                    {busyOrderId === order._id ? 'جاري الإرسال...' : '✅ إرسال إثبات التحويل للمطعم'}
                                                </button>
                                            </div>
                                        )}

                                        {order.status === 'pending' && nowMs - new Date(order.createdAt).getTime() >= 5 * 60 * 1000 && (
                                            <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-orange-600 text-xs font-bold animate-pulse">
                                                ⏰ مرّ أكثر من 5 دقائق ولم يقبل طيّار بعد — ارفع السعر شوية بالـ Boost تحت عشان تلاقي طيّار أسرع!
                                            </div>
                                        )}

                                        {/* 4-Step Visual Progress Bar */}
                                        {order.status !== 'cancelled' && (() => {
                                            const stepIdx = isMerchantOrder
                                                ? (order.status === 'delivered' ? 3 : order.status === 'picked_up' ? 2 : (order.merchantStatus === 'preparing' || order.merchantStatus === 'ready' || order.status === 'accepted') ? 1 : 0)
                                                : (order.status === 'pending' ? 0 : order.status === 'accepted' ? 1 : order.status === 'picked_up' ? 2 : 3);
                                            const steps = isMerchantOrder
                                                ? ['بانتظار المطعم', 'تجهيز / كابتن', 'في الطريق إليك', 'وصل']
                                                : isRide
                                                    ? ['بحث', 'في الطريق إليك', 'الرحلة بدأت', 'وصلت بالسلامة']
                                                    : ['بحث', 'في الطريق', 'استلم', 'وصل'];
                                            return (
                                                <div className="grid grid-cols-4 gap-1 pt-1">
                                                    {steps.map((label, idx) => (
                                                        <div key={label} className="text-center">
                                                            <div className={`h-1.5 rounded-full mb-1 ${idx <= stepIdx ? 'bg-emerald-400' : 'bg-slate-100'}`} />
                                                            <span className={`text-[10px] font-bold ${idx <= stepIdx ? 'text-emerald-700' : 'text-slate-500'}`}>{label}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            );
                                        })()}

                                        {order.status === 'delivered' && order.merchantId && !order.customerRatingToMerchant?.ratedAt && (() => {
                                            const mDraft = merchantRatingDrafts[order._id] || { stars: 5, comment: '' };
                                            return (
                                                <div className="p-3 rounded-xl bg-slate-50 border border-emerald-500/30 space-y-2 text-xs">
                                                    <div className="font-bold text-emerald-700">🍔 قيّم جودة المطعم ({order.merchantId?.name || 'المطعم'}):</div>
                                                    <div className="flex gap-1.5">
                                                        {[1, 2, 3, 4, 5].map((s) => (
                                                            <button
                                                                key={s}
                                                                type="button"
                                                                onClick={() => setMerchantRatingDrafts((prev) => ({ ...prev, [order._id]: { ...mDraft, stars: s } }))}
                                                                className={`px-2.5 py-1 rounded-lg font-bold ${mDraft.stars >= s ? 'bg-orange-500 hover:bg-orange-600 text-white' : 'bg-slate-100 text-slate-500'}`}
                                                            >
                                                                ⭐ {s}
                                                            </button>
                                                        ))}
                                                    </div>
                                                    <input
                                                        value={mDraft.comment}
                                                        onChange={(e) => setMerchantRatingDrafts((prev) => ({ ...prev, [order._id]: { ...mDraft, comment: e.target.value } }))}
                                                        placeholder="تعليق اختياري على الأكل والتجهيز..."
                                                        className="w-full px-3 py-1.5 rounded-lg bg-white shadow-sm border border-slate-200 text-xs"
                                                    />
                                                    <button
                                                        type="button"
                                                        disabled={busyOrderId === order._id}
                                                        onClick={() => handleRateMerchant(order._id)}
                                                        className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs"
                                                    >
                                                        حفظ تقييم المطعم ⭐
                                                    </button>
                                                </div>
                                            );
                                        })()}

                                        {order.riderId && ['accepted', 'picked_up', 'delivered'].includes(order.status) && (
                                            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
                                                <div>
                                                    <div className="text-[11px] text-emerald-700 flex flex-wrap items-center gap-1.5">
                                                        <span>
                                                            الطيّار • {(order.riderId.ratingCount ?? 0) === 0
                                                                ? 'جديد ✨'
                                                                : `⭐ ${(order.riderId.ratingAvg ?? 5).toFixed(1)} (${order.riderId.ratingCount})`}
                                                        </span>
                                                        {(order.riderId.completedOrdersCount ?? 0) >= 5 && (order.riderId.ratingAvg ?? 5) >= 4.6 && (
                                                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-orange-600 font-black text-[10px]">
                                                                🏆 كابتن مميز
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="font-bold text-sm">{order.riderId.name}</div>
                                                    <div className="text-xs text-slate-700">{order.riderId.phone}</div>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <a
                                                        href={`https://wa.me/2${order.riderId.phone.replace(/^0/, '0')}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="px-2.5 py-2 rounded-xl bg-emerald-500/20 text-emerald-700 font-bold text-xs flex items-center gap-1"
                                                    >
                                                        <MessageCircle className="w-3.5 h-3.5" /> واتساب
                                                    </a>
                                                    <a
                                                        href={`tel:${order.riderId.phone}`}
                                                        className="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1"
                                                    >
                                                        <Phone className="w-3.5 h-3.5" /> اتصال
                                                    </a>
                                                </div>
                                            </div>
                                        )}

                                        {['delivered', 'cancelled'].includes(order.status) && (
                                            <button
                                                type="button"
                                                onClick={() => handleReorder(order)}
                                                className="text-xs text-orange-600 hover:underline flex items-center gap-1 font-bold"
                                            >
                                                <RotateCcw className="w-3.5 h-3.5" /> اطلب نفس المشوار تاني
                                            </button>
                                        )}

                                        {order.status === 'delivered' && !order.customerRatingToRider?.ratedAt && (() => {
                                            const draft = ratingDrafts[order._id] || { stars: 5, tags: [], comment: '' };
                                            const quickTags = ['سريع', 'محترم', 'ملتزم بالسعر'];
                                            return (
                                                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                                                    <div className="text-xs font-bold text-orange-600">قيّم الطيّار:</div>
                                                    <div className="flex gap-1.5">
                                                        {[1, 2, 3, 4, 5].map((s) => (
                                                            <button
                                                                key={s}
                                                                type="button"
                                                                onClick={() => setRatingDrafts((prev) => ({ ...prev, [order._id]: { ...draft, stars: s } }))}
                                                                className={`text-lg ${s <= draft.stars ? 'opacity-100' : 'opacity-30'}`}
                                                            >
                                                                ⭐
                                                            </button>
                                                        ))}
                                                    </div>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {quickTags.map((tg) => {
                                                            const active = draft.tags.includes(tg);
                                                            return (
                                                                <button
                                                                    key={tg}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        const nextTags = active ? draft.tags.filter((x) => x !== tg) : [...draft.tags, tg];
                                                                        setRatingDrafts((prev) => ({ ...prev, [order._id]: { ...draft, tags: nextTags } }));
                                                                    }}
                                                                    className={`px-2 py-1 rounded-lg text-[11px] font-bold ${active ? 'bg-orange-500 hover:bg-orange-600 text-white' : 'bg-slate-100 text-slate-700'}`}
                                                                >
                                                                    {tg}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                    <input
                                                        value={draft.comment}
                                                        onChange={(e) => setRatingDrafts((prev) => ({ ...prev, [order._id]: { ...draft, comment: e.target.value } }))}
                                                        placeholder="تعليق اختياري..."
                                                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                                                    />
                                                    <button
                                                        type="button"
                                                        disabled={busyOrderId === order._id}
                                                        onClick={() => handleRateRider(order._id)}
                                                        className="w-full py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs"
                                                    >
                                                        إرسال التقييم
                                                    </button>
                                                </div>
                                            );
                                        })()}

                                        {order.status === 'delivered' && order.customerRatingToRider?.ratedAt && (
                                            <div className="text-xs text-orange-600">
                                                تقييمك للطيّار: {'⭐'.repeat(order.customerRatingToRider.stars || 5)}
                                            </div>
                                        )}

                                        {['accepted', 'picked_up'].includes(order.status) && (
                                            <div className="pt-1">
                                                {disputeOrderId === order._id ? (
                                                    <div className="p-3 rounded-xl bg-slate-50 border border-red-500/30 space-y-2">
                                                        <input
                                                            value={disputeReason}
                                                            onChange={(e) => setDisputeReason(e.target.value)}
                                                            placeholder="اكتب سبب طلب الإلغاء أو الشكوى للإدارة..."
                                                            className="w-full px-3 py-2 rounded-lg bg-white shadow-sm border border-slate-300 text-xs"
                                                        />
                                                        <div className="flex gap-2">
                                                            <button
                                                                disabled={busyOrderId === order._id}
                                                                onClick={() => handleSubmitDispute(order._id)}
                                                                className="px-3 py-1.5 rounded-lg bg-red-500 text-white text-xs font-bold"
                                                            >
                                                                إرسال للإدارة
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => { setDisputeOrderId(null); setDisputeReason(''); }}
                                                                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs"
                                                            >
                                                                تراجع
                                                            </button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <button
                                                        onClick={() => setDisputeOrderId(order._id)}
                                                        className="text-xs text-orange-600 hover:underline"
                                                    >
                                                        ⚠️ طلب إلغاء أو رفع شكوى للإدارة
                                                    </button>
                                                )}
                                            </div>
                                        )}

                                        {order.status === 'pending' && (
                                            <div className="pt-1 space-y-2">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs text-orange-600 font-bold flex items-center gap-1">
                                                        <Flame className="w-3.5 h-3.5" /> Boost:
                                                    </span>
                                                    {[5, 10, 20].map((inc) => (
                                                        <button
                                                            key={inc}
                                                            disabled={busyOrderId === order._id}
                                                            onClick={() => handleBoost(order.trackingToken, order.deliveryFee + inc, order._id)}
                                                            className="px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold"
                                                        >
                                                            +{inc} ج.م
                                                        </button>
                                                    ))}
                                                </div>
                                                <button
                                                    disabled={busyOrderId === order._id}
                                                    onClick={() => handleCancelOrder(order._id)}
                                                    className="text-xs text-red-600 hover:text-red-600 flex items-center gap-1"
                                                >
                                                    <XCircle className="w-3.5 h-3.5" /> إلغاء الطلب
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}
                <div className="pt-2 text-center">
                    <button
                        type="button"
                        onClick={() => setShowSuggestPlace((v) => !v)}
                        className="text-xs text-slate-500 hover:text-orange-600 underline"
                    >
                        📍 اقترح مكان جديد أو بلّغ عن موقع غلط على خريطة أسوان
                    </button>
                    {showSuggestPlace && (
                        <form onSubmit={handleSuggestPlaceSubmit} className="mt-3 text-right bg-white shadow-sm border border-amber-500/30 rounded-2xl p-4 space-y-2.5">
                            <div className="text-xs font-bold text-orange-600">📍 ساعدنا نطوّر خريطة أسوان:</div>
                            <input
                                required
                                value={suggestName}
                                onChange={(e) => setSuggestName(e.target.value)}
                                placeholder="اسم المكان / الشارع / المحل *"
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                            />
                            <input
                                value={suggestNote}
                                onChange={(e) => setSuggestNote(e.target.value)}
                                placeholder="ملاحظة أو وصف قريب (أو الصق رابط خرائط)"
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                            />
                            <button
                                type="submit"
                                disabled={suggestBusy}
                                className="w-full py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-black text-xs"
                            >
                                {suggestBusy ? 'جاري الإرسال...' : 'إرسال الاقتراح / الملاحظة ✅'}
                            </button>
                        </form>
                    )}
                </div>
            </main>

            {liveToast && (
                <div className="fixed top-4 inset-x-4 max-w-md mx-auto z-50 p-3.5 rounded-2xl bg-emerald-600 text-white shadow-2xl border border-emerald-400/60 flex items-center justify-between gap-2 text-xs font-black animate-bounce">
                    <span>🔔 {liveToast}</span>
                    <button type="button" onClick={() => setLiveToast(null)} className="px-2 py-0.5 rounded bg-black/20">✕</button>
                </div>
            )}

            {/* Edit Order Items Modal (when restaurant sends a note/unavailable item) */}
            {editOrderModal && (() => {
                const mObj = merchants.find((x) => x._id === editOrderModal.merchantId?._id);
                const availMenu = (mObj?.menu || []).filter((it) => it.isAvailable !== false);
                const normAr = (s: string) =>
                    String(s || '').trim().toLowerCase()
                        .replace(/[\u064B-\u065F\u0670]/g, '')
                        .replace(/[أإآ]/g, 'ا')
                        .replace(/ة/g, 'ه')
                        .replace(/ى/g, 'ي');
                const q = normAr(editSearch);
                const filteredMenu = availMenu
                    .filter((it) => !q || normAr(it.name).includes(q) || normAr(it.category || '').includes(q))
                    .slice(0, 30);
                const selectedList = Object.values(editCart).filter((i) => i.qty > 0);
                const newTotal = selectedList.reduce((s, i) => s + i.price * i.qty, 0);
                return (
                    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
                        <div className="w-full max-w-md my-auto rounded-2xl bg-white border border-orange-200 shadow-2xl p-4 space-y-3 max-h-[90vh] overflow-y-auto">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-black text-orange-600">
                                    ✏️ تعديل طلبك من {editOrderModal.merchantId?.name || 'المطعم'}
                                </h3>
                                <button type="button" onClick={() => setEditOrderModal(null)} className="text-slate-400 px-2">✕</button>
                            </div>
                            {editOrderModal.merchantProposalNote && (
                                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 font-bold">
                                    💬 ملاحظة المطعم: «{editOrderModal.merchantProposalNote}»
                                </div>
                            )}

                            {/* Current Selected Items */}
                            <div className="space-y-1.5">
                                <div className="text-[11px] font-black text-slate-600">الأصناف الحالية في طلبك ({selectedList.length}):</div>
                                {selectedList.length === 0 ? (
                                    <div className="text-xs text-slate-400 p-2 bg-slate-50 rounded-xl">لا توجد أصناف مختارة — أضف من المنيو بالأسفل</div>
                                ) : (
                                    selectedList.map((it) => (
                                        <div key={it.name} className="flex items-center justify-between p-2 rounded-xl bg-orange-50/70 border border-orange-200 text-xs">
                                            <div>
                                                <div className="font-bold text-slate-900">{it.name}</div>
                                                <div className="text-emerald-700 font-bold">{it.price * it.qty} ج.م</div>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => setEditCart((prev) => ({ ...prev, [it.name]: { ...it, qty: Math.max(0, it.qty - 1) } }))}
                                                    className="w-7 h-7 rounded-lg bg-white border border-slate-300 font-bold text-slate-700"
                                                >
                                                    -
                                                </button>
                                                <span className="font-black w-5 text-center">{it.qty}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setEditCart((prev) => ({ ...prev, [it.name]: { ...it, qty: it.qty + 1 } }))}
                                                    className="w-7 h-7 rounded-lg bg-orange-500 text-white font-black"
                                                >
                                                    +
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* Quick Search to Add Replacement Items */}
                            {availMenu.length > 0 && (
                                <div className="space-y-2 pt-1 border-t border-slate-200">
                                    <div className="text-[11px] font-black text-slate-600">➕ أضف صنف بديل من المنيو:</div>
                                    <input
                                        value={editSearch}
                                        onChange={(e) => setEditSearch(e.target.value)}
                                        placeholder="🔍 ابحث في المنيو (مثال: كريب، وافل، سموزي)..."
                                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                                    />
                                    <div className="max-h-40 overflow-y-auto space-y-1.5">
                                        {filteredMenu.map((it, idx) => (
                                            <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                                                <div className="min-w-0 pl-2">
                                                    <div className="font-bold text-slate-900 leading-snug break-words">{it.name}</div>
                                                    <div className="text-[11px] text-emerald-700 font-bold">{it.price} ج.م</div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setEditCart((prev) => ({
                                                            ...prev,
                                                            [it.name]: { name: it.name, price: it.price, qty: (prev[it.name]?.qty || 0) + 1 }
                                                        }))
                                                    }
                                                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-black text-[11px] shrink-0"
                                                >
                                                    + إضافة
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <textarea
                                rows={2}
                                value={editFreeText}
                                onChange={(e) => setEditFreeText(e.target.value)}
                                placeholder="ملاحظة إضافية للمطعم (اختياري)..."
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900"
                            />

                            <div className="flex items-center justify-between text-sm font-black p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                                <span className="text-slate-700">الإجمالي الجديد للأصناف:</span>
                                <span className="text-emerald-700">{newTotal} ج.م</span>
                            </div>

                            <button
                                type="button"
                                disabled={busyOrderId === editOrderModal._id}
                                onClick={async () => {
                                    setBusyOrderId(editOrderModal._id);
                                    try {
                                        await customerFetch(`/customer/orders/${editOrderModal._id}/respond-proposal`, {
                                            method: 'PATCH',
                                            body: JSON.stringify({
                                                decision: 'edit_items',
                                                items: selectedList,
                                                freeTextOrder: editFreeText
                                            })
                                        });
                                        setEditOrderModal(null);
                                        notifyCustomerLive('تم إرسال طلبك المعدّل للمطعم بنجاح ✅', 'success');
                                        if (token) await loadCustomerData(token);
                                    } catch (err: unknown) {
                                        setErrorMsg(err instanceof Error ? err.message : 'تعذر تعديل الطلب');
                                    } finally {
                                        setBusyOrderId(null);
                                    }
                                }}
                                className="w-full py-3 rounded-xl bg-gradient-to-l from-orange-500 to-amber-500 text-white font-black text-xs shadow-md"
                            >
                                📩 إرسال الطلب المعدّل للمطعم
                            </button>
                        </div>
                    </div>
                );
            })()}

            {/* Floating Emerald Cart Bar (Talabat-Style) */}
            {activeTab === 'merchants' && selectedMerchantId && (() => {
                const selectedM = merchants.find((x) => x._id === selectedMerchantId);
                const itemsCount = Object.values(cart).reduce((s, i) => s + (i.qty || 0), 0);
                const itemsTotal = Object.values(cart).reduce((s, i) => s + (i.price || 0) * (i.qty || 0), 0);
                if (itemsCount <= 0) return null;
                return (
                    <div className="fixed bottom-20 inset-x-4 max-w-lg mx-auto z-30">
                        <button
                            type="button"
                            onClick={() => {
                                setShowMerchantCheckout(true);
                                const el = document.getElementById('merchant-checkout-section');
                                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }}
                            className="w-full p-3.5 rounded-2xl bg-gradient-to-l from-emerald-600 to-teal-500 text-white shadow-xl shadow-emerald-600/30 flex items-center justify-between active:scale-95 transition"
                        >
                            <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-white/20 font-black text-sm flex items-center justify-center">
                                    {itemsCount}
                                </span>
                                <div className="text-right">
                                    <div className="font-black text-sm leading-tight">عرض السلة وإتمام الطلب</div>
                                    <div className="text-[11px] text-white/90">
                                        {selectedM?.name || ''} • الإجمالي {itemsTotal} ج.م
                                    </div>
                                </div>
                            </div>
                            <span className="px-3.5 py-1.5 rounded-full bg-white text-emerald-700 font-black text-xs">
                                تأكيد ←
                            </span>
                        </button>
                    </div>
                );
            })()}

            {/* Native Frosted-Glass Bottom Navigation Bar */}
            <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2 shadow-2xl">
                <div className="max-w-lg mx-auto grid grid-cols-3 gap-2">
                    <button
                        type="button"
                        onClick={() => { playGoSfx('tap'); setActiveTab('home'); }}
                        className={`py-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                            activeTab === 'home' || activeTab === 'new'
                                ? 'bg-orange-50 text-orange-600 font-black'
                                : 'text-slate-500 hover:text-slate-800 font-medium'
                        }`}
                    >
                        <PlusCircle className="w-5 h-5" />
                        <span className="text-[11px]">الرئيسية</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => { playGoSfx('tap'); setActiveTab(merchants.length > 0 ? 'merchants' : 'new'); }}
                        className={`py-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                            activeTab === 'merchants'
                                ? 'bg-orange-50 text-orange-600 font-black'
                                : 'text-slate-500 hover:text-slate-800 font-medium'
                        }`}
                    >
                        <Store className="w-5 h-5" />
                        <span className="text-[11px]">المطاعم</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => { playGoSfx('tap'); setActiveTab('orders'); }}
                        className={`relative py-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                            activeTab === 'orders'
                                ? 'bg-amber-500/15 text-orange-600 font-black'
                                : 'text-slate-500 hover:text-slate-800 font-medium'
                        }`}
                    >
                        <Clock className="w-5 h-5" />
                        <span className="text-[11px]">طلباتي</span>
                        {orders.length > 0 && (
                            <span className="absolute top-1 left-1/4 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-[10px] font-black flex items-center justify-center">
                                {orders.length}
                            </span>
                        )}
                    </button>
                </div>
            </nav>

            {errorMsg && (
                <div className="fixed bottom-20 inset-x-4 max-w-md mx-auto z-50 p-3.5 rounded-2xl bg-red-600 text-white shadow-2xl border border-red-400/50 flex items-center justify-between gap-2 text-xs font-bold">
                    <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{errorMsg}</span>
                    </div>
                    <button type="button" onClick={() => setErrorMsg(null)} className="px-2 py-0.5 rounded bg-black/20">✕</button>
                </div>
            )}
        </div>
    );
}
