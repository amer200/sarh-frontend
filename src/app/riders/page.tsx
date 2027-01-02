'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
    Bike,
    CheckCircle2,
    MapPin,
    Navigation,
    Phone,
    Power,
    RefreshCw,
    WifiOff,
    LogOut,
    Package,
    Clock,
    Banknote,
    AlertCircle,
    UserPlus,
    LogIn,
    Volume2
} from 'lucide-react';
import { playGoSfx, triggerMiniConfetti } from '@/lib/sarhGoFeedback';

const AswanMapPicker = dynamic(() => import('@/components/AswanMapPicker'), { ssr: false });

const API_BASE = '/api/v1';
const RIDER_TOKEN_KEY = 'sarh_rider_token';
const RIDER_FCM_TOKEN_KEY = 'sarh_rider_fcm_token';
const LOUD_PUSH_CHANNEL_ID = 'sarh_go_orders_loud';

interface CapacitorPushPlugin {
    requestPermissions: () => Promise<{ receive?: string }>;
    register: () => Promise<void>;
    createChannel?: (channel: {
        id: string;
        name: string;
        description?: string;
        importance: number;
        sound?: string;
        vibration?: boolean;
        visibility?: number;
    }) => Promise<void>;
    addListener?: (
        eventName: string,
        listenerFunc: (payload: Record<string, unknown>) => void
    ) => Promise<{ remove?: () => Promise<void> }>;
}

interface CapacitorWindow extends Window {
    Capacitor?: {
        isNativePlatform?: () => boolean;
        getPlatform?: () => string;
        Plugins?: {
            PushNotifications?: CapacitorPushPlugin;
        };
    };
}

interface RiderProfile {
    _id: string;
    name: string;
    phone: string;
    city: string;
    zone: string;
    vehicleType: string;
    status: 'pending_approval' | 'active' | 'suspended';
    isOnline: boolean;
    availabilityCheckSentAt?: string | null;
    completedOrdersCount?: number;
    docsStatus?: 'missing' | 'submitted' | 'approved' | 'rejected';
    docsDeadlineAt?: string | null;
    docsExpired?: boolean;
}

interface DeliveryOrder {
    _id: string;
    orderCode: string;
    serviceType?: string;
    city: string;
    zone: string;
    merchantName: string;
    pickupAddress: string;
    pickupMapsUrl?: string;
    pickupCoords?: { lat: number | null; lng: number | null };
    dropoffAddress: string;
    dropoffMapsUrl?: string;
    dropoffCoords?: { lat: number | null; lng: number | null };
    customerName?: string;
    customerPhone: string;
    notes?: string;
    orderAmount: number;
    deliveryFee: number;
    platformFee: number;
    distanceKm?: number;
    boostCount?: number;
    merchantStatus?: string;
    riderArrivedAt?: string | null;
    customerId?: { ratingAvg?: number; ratingCount?: number } | string | null;
    riderRatingToCustomer?: { stars?: number | null; comment?: string; ratedAt?: string | null };
    paymentMethod: 'cash_on_delivery' | 'prepaid';
    status: 'pending' | 'accepted' | 'picked_up' | 'delivered' | 'cancelled';
    createdAt: string;
}

const buildMapsUrl = (address: string, explicitUrl?: string) => {
    if (explicitUrl && explicitUrl.startsWith('http')) return explicitUrl;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address}, Aswan, Egypt`)}`;
};

export default function SarhRidersAppPage() {
    const [token, setToken] = useState<string | null>(null);
    const [rider, setRider] = useState<RiderProfile | null>(null);
    const [isOffline, setIsOffline] = useState(false);
    const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
    const [activeTab, setActiveTab] = useState<'available' | 'mine' | 'wallet'>('available');

    // Auth form
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [pin, setPin] = useState('');
    const [vehicleType, setVehicleType] = useState('motorcycle');

    // Data & UI states
    const [availableOrders, setAvailableOrders] = useState<DeliveryOrder[]>([]);
    const [myOrders, setMyOrders] = useState<DeliveryOrder[]>([]);
    const [wallet, setWallet] = useState<{
        today: { dayKey: string; income: number; expenses: number; net: number; ordersCount: number };
        dailyBreakdown: Array<{ dayKey: string; income: number; expenses: number; net: number; ordersCount: number }>;
        recentExpenses: Array<{ _id: string; category: string; amount: number; note: string; dayKey: string }>;
    } | null>(null);
    const [expCategory, setExpCategory] = useState<'fuel' | 'maintenance' | 'oil' | 'other'>('fuel');
    const [expAmount, setExpAmount] = useState('');
    const [expNote, setExpNote] = useState('');
    const [disputeOrderId, setDisputeOrderId] = useState<string | null>(null);
    const [disputeReason, setDisputeReason] = useState('');
    const [custRatingDrafts, setCustRatingDrafts] = useState<Record<string, { stars: number; comment: string }>>({});
    const [loading, setLoading] = useState(false);
    const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
    const [mapPreviewOrderId, setMapPreviewOrderId] = useState<string | null>(null);
    const [showSuggestPlace, setShowSuggestPlace] = useState(false);
    const [suggestName, setSuggestName] = useState('');
    const [suggestNote, setSuggestNote] = useState('');
    const [suggestBusy, setSuggestBusy] = useState(false);
    const [showDocsModal, setShowDocsModal] = useState(false);
    const [docIdImg, setDocIdImg] = useState('');
    const [docVehicleImg, setDocVehicleImg] = useState('');
    const [uploadingDocs, setUploadingDocs] = useState(false);

    const compressDocImage = (file: File, setter: (v: string) => void) => {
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
                setter(canvas.toDataURL('image/jpeg', 0.7));
            };
            img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
    };

    const handleUploadDocs = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!docIdImg || !docVehicleImg) {
            setErrorMsg('يرجى رفع الصورتين (البطاقة/رخصة القيادة + رخصة الموتوسيكل)');
            return;
        }
        setUploadingDocs(true);
        setErrorMsg(null);
        try {
            const data = await riderFetch('/me/documents', {
                method: 'POST',
                body: JSON.stringify({ idOrLicenseImage: docIdImg, vehicleLicenseImage: docVehicleImg })
            });
            if (data.rider) setRider(data.rider);
            setSuccessMsg(data.message || 'تم رفع مستنداتك بنجاح ✅');
            setShowDocsModal(false);
            setDocIdImg('');
            setDocVehicleImg('');
            if (token) void loadRiderData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر رفع المستندات');
        } finally {
            setUploadingDocs(false);
        }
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
                        submittedByRole: 'rider',
                        submittedByPhone: rider?.phone || ''
                    })
                });
                const d = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(d.error || 'تعذر الإرسال');
                setSuccessMsg(d.message || 'تم إرسال ملاحظة المكان بنجاح ✅');
                setSuggestName('');
                setSuggestNote('');
                setShowSuggestPlace(false);
                setSuggestBusy(false);
            };
            if (typeof navigator !== 'undefined' && navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(
                    (pos) => sendReq(pos.coords.latitude, pos.coords.longitude),
                    () => sendReq(null, null),
                    { timeout: 3000 }
                );
            } else {
                await sendReq(null, null);
            }
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال الملاحظة');
            setSuggestBusy(false);
        }
    };
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);
    const [fcmToken, setFcmToken] = useState<string | null>(null);
    const [pushReady, setPushReady] = useState<boolean>(false);
    const [testingPush, setTestingPush] = useState<boolean>(false);
    const audioCtxRef = useRef<AudioContext | null>(null);
    const seenOrderMapRef = useRef<Map<string, number>>(new Map());
    const initialLoadDoneRef = useRef(false);
    const lastSyncedFcmKeyRef = useRef<string | null>(null);
    const tokenRef = useRef<string | null>(null);

    useEffect(() => {
        tokenRef.current = token;
    }, [token]);

    // Auto-unlock Web Audio on first touch/click anywhere in Android WebView
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const unlockAudio = () => {
            try {
                const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
                if (!AudioCtx) return;
                if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
                if (audioCtxRef.current.state === 'suspended') {
                    audioCtxRef.current.resume().catch(() => {});
                }
            } catch {
                // ignore
            }
        };
        window.addEventListener('touchstart', unlockAudio, { passive: true });
        window.addEventListener('click', unlockAudio, { passive: true });
        return () => {
            window.removeEventListener('touchstart', unlockAudio);
            window.removeEventListener('click', unlockAudio);
        };
    }, []);

    const playOrderAlertSound = useCallback((isBoost = false) => {
        if (typeof window === 'undefined') return;
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(isBoost ? [350, 120, 350, 120, 450] : [350, 120, 350]);
            }
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;
            if (!audioCtxRef.current) {
                audioCtxRef.current = new AudioCtx();
            }
            const ctx = audioCtxRef.current;
            if (ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
            }
            // Distinctive loud double-chime Captain ringtone
            const notes = isBoost
                ? [880, 1175, 1568, 0, 1046, 1318, 1760]
                : [784, 1046, 1318, 0, 784, 1046, 1318];
            notes.forEach((freq, idx) => {
                if (freq === 0) return;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sawtooth';
                osc.frequency.value = freq;
                const start = ctx.currentTime + idx * 0.14;
                gain.gain.setValueAtTime(0.001, start);
                gain.gain.exponentialRampToValueAtTime(0.65, start + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(start);
                osc.stop(start + 0.14);
            });
        } catch {
            // ignore audio errors
        }
    }, []);

    const [nowTick, setNowTick] = useState<number>(() => Date.now());

    useEffect(() => {
        const hasArrivedActive = myOrders.some((o) => o.status === 'accepted' && Boolean(o.riderArrivedAt));
        if (!hasArrivedActive) return;
        const timer = setInterval(() => setNowTick(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [myOrders]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        setIsOffline(!navigator.onLine);
        const onOnline = () => setIsOffline(false);
        const onOffline = () => setIsOffline(true);
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);

        const savedToken = localStorage.getItem(RIDER_TOKEN_KEY);
        if (savedToken) {
            setToken(savedToken);
            // Instant Cache boot (< 0.2s)
            try {
                const cached = JSON.parse(localStorage.getItem('sarh_rider_cache') || 'null');
                if (cached?.rider) setRider(cached.rider);
                if (Array.isArray(cached?.availableOrders)) setAvailableOrders(cached.availableOrders);
                if (Array.isArray(cached?.myOrders)) setMyOrders(cached.myOrders);
            } catch {
                // ignore cache parse errors
            }
        }

        return () => {
            window.removeEventListener('online', onOnline);
            window.removeEventListener('offline', onOffline);
        };
    }, []);

    const riderFetch = useCallback(async (path: string, options: RequestInit = {}, authToken?: string | null) => {
        const useToken = authToken ?? token;
        const res = await fetch(`${API_BASE}/riders${path}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(useToken ? { Authorization: `Bearer ${useToken}` } : {}),
                ...(options.headers || {})
            }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.error || 'حدث خطأ في الاتصال بالخادم');
        }
        return data;
    }, [token]);

    const processAvailableOrders = useCallback((nextAvailable: DeliveryOrder[]) => {
        if (initialLoadDoneRef.current) {
            let hasNewOrder = false;
            let hasBoost = false;
            for (const o of nextAvailable) {
                const prevBoost = seenOrderMapRef.current.get(o._id);
                const curBoost = o.boostCount || 0;
                if (prevBoost === undefined) {
                    hasNewOrder = true;
                } else if (curBoost > prevBoost) {
                    hasBoost = true;
                }
            }
            if (hasBoost) {
                playOrderAlertSound(true);
            } else if (hasNewOrder) {
                playOrderAlertSound(false);
            }
        }
        const nextMap = new Map<string, number>();
        for (const o of nextAvailable) {
            nextMap.set(o._id, o.boostCount || 0);
        }
        seenOrderMapRef.current = nextMap;
        initialLoadDoneRef.current = true;
        setAvailableOrders(nextAvailable);
    }, [playOrderAlertSound]);

    const loadRiderData = useCallback(async (currentToken: string) => {
        try {
            setErrorMsg(null);
            const [meRes, availRes, mineRes] = await Promise.all([
                riderFetch('/me', {}, currentToken),
                riderFetch('/orders/available', {}, currentToken),
                riderFetch('/orders/mine', {}, currentToken)
            ]);
            setRider(meRes.rider);
            const nextAvailable: DeliveryOrder[] = availRes.orders || [];
            processAvailableOrders(nextAvailable);
            setMyOrders(mineRes.orders || []);
            try {
                localStorage.setItem('sarh_rider_cache', JSON.stringify({
                    rider: meRes.rider,
                    availableOrders: nextAvailable,
                    myOrders: mineRes.orders || []
                }));
            } catch {
                // ignore storage quota
            }
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'تعذر تحميل البيانات';
            if (msg.includes('انتهت صلاحية') || msg.includes('غير صالح')) {
                localStorage.removeItem(RIDER_TOKEN_KEY);
                localStorage.removeItem('sarh_rider_cache');
                setToken(null);
                setRider(null);
            }
            setErrorMsg(msg);
        }
    }, [riderFetch, processAvailableOrders]);

    // Lightweight 4s polling for available orders only (75% less server load + 2.5x faster alerts)
    useEffect(() => {
        if (!token) return;
        loadRiderData(token);
        const interval = setInterval(async () => {
            if (!navigator.onLine) return;
            try {
                const availRes = await riderFetch('/orders/available', {}, token);
                processAvailableOrders(availRes.orders || []);
            } catch {
                // ignore transient poll tick
            }
        }, 4000);
        return () => clearInterval(interval);
    }, [token, loadRiderData, riderFetch, processAvailableOrders]);

    // Fetch wallet on-demand when switching to wallet tab
    useEffect(() => {
        if (!token || activeTab !== 'wallet') return;
        riderFetch('/me/wallet', {}, token)
            .then((res) => setWallet(res))
            .catch(() => {});
    }, [token, activeTab, riderFetch]);

    // Capacitor Native Push Notifications (FCM + Loud Android Channel)
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const cap = (window as CapacitorWindow).Capacitor;
        if (!cap?.isNativePlatform?.()) return;

        const savedFcm = localStorage.getItem(RIDER_FCM_TOKEN_KEY);
        if (savedFcm) {
            setFcmToken(savedFcm);
        }

        const pushPlugin = cap.Plugins?.PushNotifications;
        if (!pushPlugin) return;

        let cancelled = false;
        const listenerHandles: Array<{ remove?: () => Promise<void> }> = [];

        const initNativePush = async () => {
            try {
                if (typeof pushPlugin.createChannel === 'function') {
                    await pushPlugin.createChannel({
                        id: LOUD_PUSH_CHANNEL_ID,
                        name: 'أوردرات صَرْح Go العاجلة',
                        description: 'تنبيهات الأوردرات الجديدة ورفع الأسعار بصوت عالٍ ومميز',
                        importance: 5,
                        sound: 'sarh_order_ring',
                        vibration: true,
                        visibility: 1
                    }).catch(() => {});
                }

                if (typeof pushPlugin.addListener === 'function') {
                    const regHandle = await pushPlugin.addListener('registration', (payload) => {
                        const value = String(payload?.value || '').trim();
                        if (!value || cancelled) return;
                        try {
                            localStorage.setItem(RIDER_FCM_TOKEN_KEY, value);
                        } catch {
                            // ignore storage quota
                        }
                        setFcmToken(value);
                        setPushReady(true);
                    });
                    if (regHandle) listenerHandles.push(regHandle);

                    const errHandle = await pushPlugin.addListener('registrationError', () => {
                        if (!cancelled) setPushReady(false);
                    });
                    if (errHandle) listenerHandles.push(errHandle);

                    const recvHandle = await pushPlugin.addListener('pushNotificationReceived', (payload) => {
                        if (cancelled) return;
                        const dataObj = (payload?.data && typeof payload.data === 'object'
                            ? payload.data
                            : {}) as Record<string, unknown>;
                        playOrderAlertSound(dataObj.type === 'order_boost');
                        if (tokenRef.current) {
                            void loadRiderData(tokenRef.current);
                        }
                    });
                    if (recvHandle) listenerHandles.push(recvHandle);

                    const actHandle = await pushPlugin.addListener('pushNotificationActionPerformed', () => {
                        if (cancelled) return;
                        setActiveTab('available');
                        if (tokenRef.current) {
                            void loadRiderData(tokenRef.current);
                        }
                    });
                    if (actHandle) listenerHandles.push(actHandle);
                }

                const perm = await pushPlugin.requestPermissions();
                if (perm?.receive === 'granted') {
                    await pushPlugin.register();
                }
            } catch {
                // Safe fallback when FCM is not yet provisioned in APK
            }
        };

        void initNativePush();

        return () => {
            cancelled = true;
            for (const handle of listenerHandles) {
                handle?.remove?.().catch(() => {});
            }
        };
    }, [playOrderAlertSound, loadRiderData]);

    // Sync FCM token to backend immediately after login and whenever token updates
    useEffect(() => {
        if (!token || !fcmToken) return;
        const syncKey = `${token}:${fcmToken}`;
        if (lastSyncedFcmKeyRef.current === syncKey) return;

        let active = true;
        riderFetch('/me/fcm-token', {
            method: 'PATCH',
            body: JSON.stringify({ fcmToken })
        }, token)
            .then(() => {
                if (!active) return;
                lastSyncedFcmKeyRef.current = syncKey;
                setPushReady(true);
            })
            .catch(() => {
                // will retry on next render/login if transient network error
            });

        return () => {
            active = false;
        };
    }, [token, fcmToken, riderFetch]);

    const handleTestPushRing = async () => {
        if (testingPush) return;
        setTestingPush(true);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
            const res = await riderFetch('/me/test-push', { method: 'POST' });
            if (res?.sent) {
                setSuccessMsg(res.message || 'تم إرسال إشعار التجربة لجهازك بنجاح! 🔔');
                const isNative = Boolean((window as CapacitorWindow).Capacitor?.isNativePlatform?.());
                if (!isNative) {
                    playOrderAlertSound(true);
                }
            } else {
                playOrderAlertSound(true);
                setSuccessMsg(res?.message || 'تم تشغيل الرنة المحلية 🔔');
            }
        } catch {
            playOrderAlertSound(true);
            setSuccessMsg('تم تشغيل الرنة المحلية 🔔');
        } finally {
            setTestingPush(false);
        }
    };

    const handleAuthSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setSuccessMsg(null);
        setLoading(true);
        try {
            if (authMode === 'login') {
                const data = await riderFetch('/login', {
                    method: 'POST',
                    body: JSON.stringify({ phone, pin })
                }, null);
                localStorage.setItem(RIDER_TOKEN_KEY, data.token);
                setToken(data.token);
                setRider(data.rider);
            } else {
                const data = await riderFetch('/register', {
                    method: 'POST',
                    body: JSON.stringify({ name, phone, pin, city: 'aswan', zone: 'مركز أسوان (من صحاري لحد دراو)', vehicleType })
                }, null);
                if (data.token) {
                    localStorage.setItem(RIDER_TOKEN_KEY, data.token);
                    setToken(data.token);
                    setRider(data.rider);
                } else {
                    setSuccessMsg(data.message || 'تم تسجيل طلبك وهو الآن قيد المراجعة.');
                    setAuthMode('login');
                }
            }
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'حدث خطأ غير متوقع');
        } finally {
            setLoading(false);
        }
    };

    const handleToggleOnline = async () => {
        if (!rider) return;
        setErrorMsg(null);
        const nextOnline = !rider.isOnline;
        // Optimistic UI (0ms instant response) + unlock audio
        setRider({ ...rider, isOnline: nextOnline });
        if (nextOnline) {
            playOrderAlertSound(false);
        } else {
            playGoSfx('tap');
        }
        try {
            const data = await riderFetch('/me/online', {
                method: 'PATCH',
                body: JSON.stringify({ isOnline: nextOnline })
            });
            setRider(data.rider);
        } catch (err: unknown) {
            setRider(rider);
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تغيير الحالة');
        }
    };

    const handleAvailabilityResponse = async (available: boolean) => {
        if (!rider) return;
        try {
            const data = await riderFetch('/me/availability-check', {
                method: 'POST',
                body: JSON.stringify({ available })
            });
            setRider(data.rider);
            setSuccessMsg(available ? 'تم تأكيد توفرك لـ 6 ساعات إضافية ✅' : 'تم إغلاق حالة المتاح — هنفكرك بعد 8 ساعات 🔴');
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل الرد');
        }
    };

    const handleClaimOrder = async (orderId: string) => {
        setBusyOrderId(orderId);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
            const data = await riderFetch(`/orders/${orderId}/claim`, { method: 'POST' });
            playGoSfx('accept');
            setSuccessMsg(data.message || 'تم قبول الأوردر بنجاح!');
            setActiveTab('mine');
            if (token) await loadRiderData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر قبول الأوردر');
            if (token) await loadRiderData(token);
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleUpdateStatus = async (orderId: string, status: 'picked_up' | 'delivered') => {
        setBusyOrderId(orderId);
        setErrorMsg(null);
        try {
            await riderFetch(`/orders/${orderId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status })
            });
            if (status === 'delivered') {
                playGoSfx('success');
                triggerMiniConfetti();
            } else {
                playGoSfx('tap');
            }
            setSuccessMsg(status === 'picked_up' ? 'تم تأكيد استلام الأوردر!' : 'تم تسليم الأوردر بنجاح — عاش!');
            if (token) await loadRiderData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث الحالة');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleAddExpense = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        try {
            await riderFetch('/me/expenses', {
                method: 'POST',
                body: JSON.stringify({ category: expCategory, amount: Number(expAmount), note: expNote })
            });
            setExpAmount('');
            setExpNote('');
            setSuccessMsg('تم تسجيل المصروف في دفترك بنجاح');
            if (token) await loadRiderData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل المصروف');
        }
    };

    const handleDeleteExpense = async (expenseId: string) => {
        try {
            await riderFetch(`/me/expenses/${expenseId}`, { method: 'DELETE' });
            if (token) await loadRiderData(token);
        } catch {
            // ignore
        }
    };

    const handleRiderDispute = async (orderId: string) => {
        if (!disputeReason.trim()) return;
        setBusyOrderId(orderId);
        try {
            const data = await riderFetch('/disputes', {
                method: 'POST',
                body: JSON.stringify({ orderId, type: 'cancel_request', reason: disputeReason })
            });
            setSuccessMsg(data.message || 'تم رفع البلاغ للإدارة');
            setDisputeOrderId(null);
            setDisputeReason('');
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر رفع البلاغ');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleRiderArrived = async (orderId: string) => {
        setBusyOrderId(orderId);
        setErrorMsg(null);
        try {
            playGoSfx('tap');
            const data = await riderFetch(`/orders/${orderId}/arrived`, {
                method: 'PATCH',
                body: JSON.stringify({})
            });
            const arrivedIso = data?.order?.riderArrivedAt || new Date().toISOString();
            setMyOrders((prev) =>
                prev.map((o) => (o._id === orderId ? { ...o, riderArrivedAt: arrivedIso } : o))
            );
            setNowTick(Date.now());
            setSuccessMsg('تم تسجيل وصولك للمطعم — بدأ عدّاد الانتظار (10 دقائق) ✅');
            if (token) void loadRiderData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل الوصول');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleMerchantDelayRelease = async (orderId: string) => {
        setBusyOrderId(orderId);
        setErrorMsg(null);
        try {
            const data = await riderFetch(`/orders/${orderId}/merchant-delay`, { method: 'PATCH' });
            setSuccessMsg(data.message || 'تم الاعتذار بدون ضرر');
            if (token) await loadRiderData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تنفيذ الاعتذار');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleRateCustomer = async (orderId: string) => {
        const draft = custRatingDrafts[orderId] || { stars: 5, comment: '' };
        setBusyOrderId(orderId);
        try {
            const data = await riderFetch(`/orders/${orderId}/rate-customer`, {
                method: 'POST',
                body: JSON.stringify(draft)
            });
            setSuccessMsg(data.message || 'تم حفظ تقييم العميل');
            if (token) await loadRiderData(token);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ التقييم');
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem(RIDER_TOKEN_KEY);
        lastSyncedFcmKeyRef.current = null;
        setToken(null);
        setRider(null);
        setAvailableOrders([]);
        setMyOrders([]);
    };

    // Offline Fallback Banner
    if (isOffline) {
        return (
            <div dir="rtl" className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
                <WifiOff className="w-16 h-16 text-amber-400 mb-4" />
                <h1 className="text-2xl font-bold mb-2">لا يوجد اتصال بالإنترنت</h1>
                <p className="text-slate-400 mb-6 max-w-sm">
                    تأكد من تشغيل باقة البيانات أو الواي فاي في موبايلك ثم اضغط إعادة المحاولة لاستقبال أوردرات أسوان.
                </p>
                <button
                    onClick={() => window.location.reload()}
                    className="px-6 py-3 rounded-xl bg-amber-500 text-slate-950 font-bold flex items-center gap-2"
                >
                    <RefreshCw className="w-5 h-5" /> إعادة المحاولة
                </button>
            </div>
        );
    }

    // Auth Screen (Login / Register)
    if (!token || !rider) {
        return (
            <div dir="rtl" className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
                <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl">
                    <div className="flex items-center justify-center gap-3 mb-6">
                        <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                            <Bike className="w-7 h-7 text-amber-400" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-white">صَرْح Riders — أسوان</h1>
                            <p className="text-xs text-slate-400">تطبيق طيّاري التوصيل الذكي</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl mb-5">
                        <button
                            type="button"
                            onClick={() => { setAuthMode('login'); setErrorMsg(null); }}
                            className={`py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-1.5 transition ${authMode === 'login' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'}`}
                        >
                            <LogIn className="w-4 h-4" /> تسجيل الدخول
                        </button>
                        <button
                            type="button"
                            onClick={() => { setAuthMode('register'); setErrorMsg(null); }}
                            className={`py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-1.5 transition ${authMode === 'register' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'}`}
                        >
                            <UserPlus className="w-4 h-4" /> طيّار جديد
                        </button>
                    </div>

                    {errorMsg && (
                        <div className="mb-4 p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                            <span>{errorMsg}</span>
                        </div>
                    )}
                    {successMsg && (
                        <div className="mb-4 p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                            <span>{successMsg}</span>
                        </div>
                    )}

                    <form onSubmit={handleAuthSubmit} className="space-y-4">
                        {authMode === 'register' && (
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">الاسم بالكامل</label>
                                <input
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="مثال: أحمد محمود"
                                    className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-amber-500"
                                />
                            </div>
                        )}

                        <div>
                            <label className="block text-xs text-slate-400 mb-1">رقم الموبايل</label>
                            <input
                                type="tel"
                                required
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="01xxxxxxxxx"
                                className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-amber-500"
                            />
                        </div>

                        <div>
                            <label className="block text-xs text-slate-400 mb-1">الرقم السري (PIN من 4 إلى 6 أرقام)</label>
                            <input
                                type="password"
                                inputMode="numeric"
                                required
                                minLength={4}
                                maxLength={6}
                                value={pin}
                                onChange={(e) => setPin(e.target.value)}
                                placeholder="••••"
                                className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white tracking-widest focus:outline-none focus:border-amber-500"
                            />
                        </div>

                        {authMode === 'register' && (
                            <div>
                                <label className="block text-xs text-slate-400 mb-1">وسيلة التوصيل</label>
                                <select
                                    value={vehicleType}
                                    onChange={(e) => setVehicleType(e.target.value)}
                                    className="w-full px-3 py-3 rounded-xl bg-slate-950 border border-slate-800 text-white text-sm focus:outline-none focus:border-amber-500"
                                >
                                    <option value="motorcycle">موتوسيكل</option>
                                    <option value="scooter">سكوتر</option>
                                    <option value="bicycle">عجلة</option>
                                    <option value="car">عربية</option>
                                </select>
                                <p className="text-[11px] text-amber-400/90 mt-1.5">
                                    نطاق التوصيل: مركز أسوان بالكامل (من صحاري لحد دراو — منطقة مفتوحة)
                                </p>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-base transition"
                        >
                            {loading ? 'جاري التنفيذ...' : authMode === 'login' ? 'دخول للشيفت' : 'تسجيل طلب انضمام'}
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    const activeMyOrders = myOrders.filter((o) => ['accepted', 'picked_up'].includes(o.status));
    const historyMyOrders = myOrders.filter((o) => ['delivered', 'cancelled'].includes(o.status));

    return (
        <div dir="rtl" className="min-h-screen bg-slate-950 text-white pb-20">
            {/* Top Bar */}
            <header className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                        <Bike className="w-5 h-5 text-amber-400" />
                    </div>
                    <div>
                        <div className="font-bold text-sm leading-tight">{rider.name}</div>
                        <div className="text-[11px] text-slate-400">مركز أسوان بالكامل (صحاري – دراو)</div>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={handleToggleOnline}
                        className={`px-4 py-2 rounded-full text-xs font-black flex items-center gap-1.5 transition active:scale-95 ${
                            rider.isOnline
                                ? 'bg-emerald-500 text-slate-950 go-online-glow'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                    >
                        <Power className="w-3.5 h-3.5" />
                        {rider.isOnline ? 'متاح الآن 🟢' : 'غير متاح'}
                    </button>
                    <button
                        onClick={handleTestPushRing}
                        disabled={testingPush}
                        className="px-2.5 py-2 rounded-xl bg-slate-800 border border-amber-500/35 text-amber-300 hover:bg-amber-500/15 disabled:opacity-50 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
                        title="اختبار رنة الإشعارات والصوت العالي"
                    >
                        <Volume2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{testingPush ? 'جاري...' : '🔔 اختبار الرنة'}</span>
                    </button>
                    <button
                        onClick={() => token && loadRiderData(token)}
                        className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
                        title="تحديث"
                    >
                        <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                        onClick={handleLogout}
                        className="p-2 rounded-xl bg-slate-800 text-red-400 hover:bg-red-500/15"
                        title="خروج"
                    >
                        <LogOut className="w-4 h-4" />
                    </button>
                </div>
            </header>

            {rider.isOnline && rider.availabilityCheckSentAt && (
                <div className="mx-4 mt-3 p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-100 space-y-3">
                    <div className="text-sm font-black text-amber-300">🛵 بقالك 6 ساعات متاح — لسه متاح في الشارع؟</div>
                    <p className="text-xs text-slate-300">أكد تواجدك عشان تفضل تستلم أوردرات، أو اقفل متاح وهنفكرك تاني بعد 8 ساعات.</p>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => handleAvailabilityResponse(true)}
                            className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs"
                        >
                            ✅ أيوه متاح
                        </button>
                        <button
                            type="button"
                            onClick={() => handleAvailabilityResponse(false)}
                            className="flex-1 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300 font-black text-xs"
                        >
                            🔴 لأ — اقفل متاح
                        </button>
                    </div>
                </div>
            )}

            <main className="max-w-lg mx-auto p-4 space-y-4">
                {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{errorMsg}</span>
                    </div>
                )}
                {successMsg && (
                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{successMsg}</span>
                    </div>
                )}
                {pushReady && (
                    <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[11px] font-medium flex items-center justify-between">
                        <span>🔔 إشعارات الخلفية والرنة العالية مفعّلة على هذا الجهاز</span>
                    </div>
                )}

                {/* 24-Hour KYC Document Verification Banner / Mandatory Gate */}
                {rider.status === 'active' && (!rider.docsStatus || rider.docsStatus === 'missing' || rider.docsStatus === 'rejected') && (() => {
                    const deadlineMs = rider.docsDeadlineAt ? new Date(rider.docsDeadlineAt).getTime() : 0;
                    const remHrs = deadlineMs ? Math.max(0, Math.ceil((deadlineMs - Date.now()) / 3600000)) : 24;
                    const isLocked = Boolean(rider.docsExpired) || (deadlineMs > 0 && Date.now() > deadlineMs);
                    return (
                        <>
                            <div className={`p-3.5 rounded-2xl border space-y-2 ${isLocked ? 'bg-red-500/15 border-red-500/50 text-red-200' : 'bg-amber-500/15 border-amber-500/40 text-amber-200'}`}>
                                <div className="flex items-center justify-between gap-2 text-xs font-black">
                                    <span>{isLocked ? '🔒 انتهت مهلة التوثيق (24 ساعة) — الحساب متوقف مؤقتاً' : `🪪 وثّق حسابك خلال ${remHrs} ساعة`}</span>
                                    {!isLocked && (
                                        <button
                                            type="button"
                                            onClick={() => setShowDocsModal(true)}
                                            className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs shrink-0"
                                        >
                                            رفع المستندات
                                        </button>
                                    )}
                                </div>
                                <div className="text-[11px] opacity-90">
                                    مطلوب صورة <strong>رخصة القيادة أو بطاقة الرقم القومي</strong> + صورة <strong>رخصة الموتوسيكل</strong>.
                                </div>
                            </div>

                            {(isLocked || showDocsModal) && (
                                <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
                                    <form onSubmit={handleUploadDocs} className="w-full max-w-md bg-slate-900 border border-amber-500/40 rounded-3xl p-5 space-y-4 shadow-2xl">
                                        <div className="flex items-center justify-between">
                                            <h2 className="text-base font-black text-amber-400">🪪 توثيق حساب الكابتن</h2>
                                            {!isLocked && (
                                                <button type="button" onClick={() => setShowDocsModal(false)} className="text-xs text-slate-400 px-2 py-1 rounded bg-slate-800">
                                                    لاحقاً
                                                </button>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-300 leading-relaxed">
                                            {isLocked
                                                ? 'انتهت مهلة الـ 24 ساعة — ارفع الصورتين الآن لإعادة فتح استقبال الأوردرات فوراً:'
                                                : 'ارفع الصورتين الآن لتوثيق حسابك بشكل دائم (تُحفظ بسرية تامة للإدارة فقط):'}
                                        </p>
                                        <div className="space-y-3 text-xs">
                                            <label className="block p-3 rounded-xl bg-slate-950 border border-dashed border-amber-500/50 text-center cursor-pointer font-bold text-amber-200">
                                                📸 {docIdImg ? 'تم اختيار رخصة القيادة / البطاقة ✅' : '1) ارفع صورة رخصة القيادة أو البطاقة *'}
                                                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) compressDocImage(f, setDocIdImg); }} />
                                            </label>
                                            {docIdImg && (
                                                /* eslint-disable-next-line @next/next/no-img-element */
                                                <img src={docIdImg} alt="البطاقة أو رخصة القيادة" className="max-h-28 mx-auto rounded-xl border border-slate-700" />
                                            )}
                                            <label className="block p-3 rounded-xl bg-slate-950 border border-dashed border-emerald-500/50 text-center cursor-pointer font-bold text-emerald-200">
                                                🏍️ {docVehicleImg ? 'تم اختيار رخصة الموتوسيكل ✅' : '2) ارفع صورة رخصة الموتوسيكل *'}
                                                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) compressDocImage(f, setDocVehicleImg); }} />
                                            </label>
                                            {docVehicleImg && (
                                                /* eslint-disable-next-line @next/next/no-img-element */
                                                <img src={docVehicleImg} alt="رخصة الموتوسيكل" className="max-h-28 mx-auto rounded-xl border border-slate-700" />
                                            )}
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={uploadingDocs || !docIdImg || !docVehicleImg}
                                            className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-sm"
                                        >
                                            {uploadingDocs ? 'جاري الرفع...' : 'تأكيد ورفع المستندات ✅'}
                                        </button>
                                    </form>
                                </div>
                            )}
                        </>
                    );
                })()}

                {/* Native Bottom Navigation Bar (rendered at bottom of viewport) */}

                {/* Available Orders */}
                {activeTab === 'available' && (
                    <div className="space-y-3">
                        {availableOrders.length === 0 ? (
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400">
                                <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
                                <p className="font-medium">لا توجد أوردرات متاحة حالياً</p>
                                <p className="text-xs mt-1">خليك «متاح» وهتظهر الأوردرات الجديدة هنا فوراً.</p>
                            </div>
                        ) : (
                            availableOrders.map((order) => (
                                <div
                                    key={order._id}
                                    className={`go-card-in bg-slate-900 rounded-2xl p-4 space-y-3 transition ${
                                        (order.boostCount || 0) > 0
                                            ? 'border-2 border-amber-500 shadow-lg shadow-amber-500/15'
                                            : 'border border-slate-800 hover:border-slate-700'
                                    }`}
                                >
                                    {(order.boostCount || 0) > 0 && (
                                        <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold animate-pulse">
                                            🔥 العميل زوّد السعر إلى {order.deliveryFee} ج.م!
                                        </div>
                                    )}
                                    {order.merchantStatus === 'ready' && (
                                        <div className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-bold">
                                            ✅ الأوردر جاهز للاستلام فوراً من المطعم
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-800 text-amber-400 font-bold">
                                                {order.orderCode}
                                            </span>
                                            {(order.distanceKm || 0) > 0 && (
                                                <span className="text-xs px-2 py-0.5 rounded-lg bg-blue-500/15 text-blue-300 font-bold">
                                                    {order.distanceKm} كم
                                                </span>
                                            )}
                                            {order.customerId && typeof order.customerId === 'object' && (
                                                <span className="text-xs px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 font-bold">
                                                    ⭐ {(order.customerId.ratingAvg ?? 5).toFixed(1)}
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-base font-black text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-xl flex items-center gap-1">
                                            <Banknote className="w-4 h-4" />
                                            {order.deliveryFee} ج.م
                                        </span>
                                    </div>

                                    {order.merchantName && (
                                        <div className="text-sm font-bold text-white">{order.merchantName}</div>
                                    )}

                                    <div className="space-y-2 text-sm">
                                        {order.serviceType === 'ride' && (
                                            <span className="inline-block text-xs px-2.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-400/40 text-purple-300 font-bold">
                                                🏍️ مشوار راكب
                                            </span>
                                        )}
                                        <div className="flex items-start gap-2 text-slate-300">
                                            <MapPin className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                                            <span><strong>{order.serviceType === 'ride' ? 'نقطة الركوب:' : 'استلام:'}</strong> {order.pickupAddress}</span>
                                        </div>
                                        <div className="flex items-start gap-2 text-slate-300">
                                            <Navigation className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                                            <span><strong>{order.serviceType === 'ride' ? 'الوجهة:' : 'توصيل:'}</strong> {order.dropoffAddress}</span>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between text-xs text-slate-400 pt-1 border-t border-slate-800">
                                        {order.serviceType === 'ride' ? (
                                            <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-400/30 text-purple-200 font-bold w-full text-center">
                                                🏍️ مشوار راكب — الأجر: {order.deliveryFee} ج.م كاش
                                            </span>
                                        ) : order.paymentMethod === 'prepaid' ? (
                                            <span className="px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-400/30 text-blue-300 font-bold w-full text-center">
                                                ✅ الأكل مدفوع مسبقاً — حصّل أجر التوصيل فقط ({order.deliveryFee} ج.م)
                                            </span>
                                        ) : (
                                            <>
                                                <span>قيمة الطلب: <strong className="text-white">{order.orderAmount} ج.م</strong></span>
                                                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                                                    تحصيل كاش عند التسليم
                                                </span>
                                            </>
                                        )}
                                    </div>

                                    <div className="flex items-center justify-between gap-2 pt-1">
                                        {(order.pickupCoords?.lat || order.dropoffCoords?.lat) && (
                                            <button
                                                type="button"
                                                onClick={() => setMapPreviewOrderId((prev) => (prev === order._id ? null : order._id))}
                                                className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                                                    mapPreviewOrderId === order._id
                                                        ? 'bg-blue-500 text-white border-blue-400'
                                                        : 'bg-slate-950 border-slate-700 text-blue-300 hover:border-blue-400/50'
                                                }`}
                                            >
                                                {mapPreviewOrderId === order._id ? 'إخفاء الخريطة ✕' : '🗺️ عرض المسار على الخريطة'}
                                            </button>
                                        )}
                                        <a
                                            href={
                                                order.pickupCoords?.lat && order.dropoffCoords?.lat
                                                    ? `https://www.google.com/maps/dir/${order.pickupCoords.lat},${order.pickupCoords.lng}/${order.dropoffCoords.lat},${order.dropoffCoords.lng}`
                                                    : buildMapsUrl(order.pickupAddress, order.pickupMapsUrl)
                                            }
                                            target="_blank"
                                            rel="noreferrer"
                                            className="px-3 py-2 rounded-xl bg-slate-800 text-amber-300 text-xs font-bold shrink-0"
                                        >
                                            Google Maps ↗
                                        </a>
                                    </div>

                                    {mapPreviewOrderId === order._id && (
                                        <div className="rounded-xl overflow-hidden border border-blue-500/40">
                                            <AswanMapPicker
                                                pickupCoords={order.pickupCoords?.lat && order.pickupCoords?.lng ? { lat: order.pickupCoords.lat, lng: order.pickupCoords.lng } : null}
                                                dropoffCoords={order.dropoffCoords?.lat && order.dropoffCoords?.lng ? { lat: order.dropoffCoords.lat, lng: order.dropoffCoords.lng } : null}
                                                activePin="pickup"
                                                onChangeActivePin={() => {}}
                                                onChangePickup={() => {}}
                                                onChangeDropoff={() => {}}
                                            />
                                        </div>
                                    )}

                                    <button
                                        onClick={() => handleClaimOrder(order._id)}
                                        disabled={busyOrderId === order._id || activeMyOrders.length > 0}
                                        className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition"
                                    >
                                        {activeMyOrders.length > 0
                                            ? 'أنهِ الأوردر النشط معك أولاً'
                                            : busyOrderId === order._id
                                                ? 'جاري حجز الأوردر...'
                                                : 'قبول الأوردر الآن'}
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                )}

                {/* My Orders */}
                {activeTab === 'mine' && (
                    <div className="space-y-3">
                        {activeMyOrders.length === 0 && historyMyOrders.length === 0 && (
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400">
                                <p>لم تقبل أي أوردرات بعد.</p>
                            </div>
                        )}

                        {activeMyOrders.map((order) => (
                            <div key={order._id} className="bg-slate-900 border-2 border-amber-500/40 rounded-2xl p-4 space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-bold">
                                        {order.orderCode}
                                    </span>
                                    <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300">
                                        {order.status === 'accepted' ? 'في الطريق للاستلام' : 'تم الاستلام — جاري التوصيل'}
                                    </span>
                                </div>

                                <div className="space-y-2 text-sm">
                                    <div className="flex items-start justify-between gap-2">
                                        <span className="text-slate-300"><strong>{order.serviceType === 'ride' ? 'نقطة الركوب:' : 'استلام:'}</strong> {order.pickupAddress}</span>
                                        <a
                                            href={buildMapsUrl(order.pickupAddress, order.pickupMapsUrl)}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-800 text-amber-400 text-xs font-bold"
                                        >
                                            خريطة
                                        </a>
                                    </div>
                                    <div className="flex items-start justify-between gap-2">
                                        <span className="text-slate-300"><strong>{order.serviceType === 'ride' ? 'الوجهة:' : 'توصيل:'}</strong> {order.dropoffAddress}</span>
                                        <a
                                            href={buildMapsUrl(order.dropoffAddress, order.dropoffMapsUrl)}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-800 text-emerald-400 text-xs font-bold"
                                        >
                                            خريطة
                                        </a>
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                                    <div>
                                        <div className="text-slate-400">العميل: <strong className="text-white">{order.customerName || 'عميل'}</strong></div>
                                        {order.paymentMethod === 'prepaid' ? (
                                            <div className="text-blue-300 font-bold mt-0.5">
                                                ✅ الأكل مدفوع مسبقاً — حصّل أجر التوصيل فقط: {order.deliveryFee} ج.م
                                            </div>
                                        ) : (
                                            <div className="text-emerald-400 font-bold mt-0.5">
                                                تحصيل: {order.orderAmount + order.deliveryFee} ج.م
                                                {' '}(توصيل {order.deliveryFee} + طلب {order.orderAmount})
                                            </div>
                                        )}
                                    </div>
                                    <a
                                        href={`tel:${order.customerPhone}`}
                                        className="px-3 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 font-bold flex items-center gap-1"
                                    >
                                        <Phone className="w-4 h-4" /> اتصال
                                    </a>
                                </div>

                                {order.notes && (
                                    <div className="text-xs text-amber-300 bg-amber-500/10 p-2.5 rounded-lg">
                                        ملاحظات: {order.notes}
                                    </div>
                                )}

                                {order.status === 'accepted' ? (
                                    <div className="space-y-2">
                                        {!order.riderArrivedAt ? (
                                            <button
                                                onClick={() => handleRiderArrived(order._id)}
                                                disabled={busyOrderId === order._id}
                                                className="w-full py-2.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-xs"
                                            >
                                                {order.serviceType === 'ride' ? '📍 وصلت للراكب (بدء عدّاد الانتظار)' : '📍 وصلت المطعم (بدء عدّاد الانتظار)'}
                                            </button>
                                        ) : (() => {
                                            const waitedSecs = Math.max(0, Math.floor((nowTick - new Date(order.riderArrivedAt).getTime()) / 1000));
                                            const mins = String(Math.floor(waitedSecs / 60)).padStart(2, '0');
                                            const secs = String(waitedSecs % 60).padStart(2, '0');
                                            const remainingSecs = Math.max(0, 600 - waitedSecs);
                                            const remMins = Math.ceil(remainingSecs / 60);
                                            return (
                                                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-amber-300 font-bold">⏱️ عدّاد الانتظار:</span>
                                                        <span className="font-mono text-sm font-black text-white bg-slate-950 px-2 py-0.5 rounded-lg border border-amber-500/30">
                                                            {mins}:{secs}
                                                        </span>
                                                    </div>
                                                    {waitedSecs >= 600 ? (
                                                        <button
                                                            onClick={() => handleMerchantDelayRelease(order._id)}
                                                            disabled={busyOrderId === order._id}
                                                            className="px-2.5 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 font-bold"
                                                        >
                                                            ⚠️ تأخير المطعم — اعتذار بدون ضرر
                                                        </button>
                                                    ) : (
                                                        <span className="text-[11px] text-slate-400">
                                                            الاعتذار بدون ضرر بعد {remMins} د
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                        <button
                                            onClick={() => handleUpdateStatus(order._id, 'picked_up')}
                                            disabled={busyOrderId === order._id}
                                            className="w-full py-3 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-bold text-sm"
                                        >
                                            {order.serviceType === 'ride' ? 'بدء الرحلة مع الراكب 🏍️' : 'تأكيد استلام الأوردر من المحل'}
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => handleUpdateStatus(order._id, 'delivered')}
                                        disabled={busyOrderId === order._id}
                                        className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm"
                                    >
                                        {order.serviceType === 'ride' ? 'إنهاء الرحلة (تم الوصول) ✅' : 'تأكيد تسليم الأوردر للعميل ✅'}
                                    </button>
                                )}

                                {disputeOrderId === order._id ? (
                                    <div className="p-3 rounded-xl bg-slate-950 border border-red-500/30 space-y-2">
                                        <input
                                            value={disputeReason}
                                            onChange={(e) => setDisputeReason(e.target.value)}
                                            placeholder="اكتب سبب طلب الإلغاء أو الشكوى للإدارة..."
                                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs"
                                        />
                                        <div className="flex gap-2">
                                            <button
                                                disabled={busyOrderId === order._id}
                                                onClick={() => handleRiderDispute(order._id)}
                                                className="px-3 py-1.5 rounded-lg bg-red-500 text-white text-xs font-bold"
                                            >
                                                رفع للإدارة
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => { setDisputeOrderId(null); setDisputeReason(''); }}
                                                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs"
                                            >
                                                تراجع
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => setDisputeOrderId(order._id)}
                                        className="text-xs text-amber-400 hover:underline"
                                    >
                                        ⚠️ طلب إلغاء / شكوى للإدارة
                                    </button>
                                )}
                            </div>
                        ))}

                        {historyMyOrders.length > 0 && (
                            <div className="pt-2 space-y-2">
                                <h3 className="text-xs font-bold text-slate-400">الأوردرات السابقة</h3>
                                {historyMyOrders.map((order) => {
                                    const draft = custRatingDrafts[order._id] || { stars: 5, comment: '' };
                                    return (
                                    <div key={order._id} className="bg-slate-900/60 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <span className="font-mono text-slate-300">{order.orderCode}</span>
                                                <span className="text-slate-500 mx-2">•</span>
                                                <span className="text-slate-400">{order.dropoffAddress}</span>
                                            </div>
                                            <span className={`font-bold ${order.status === 'delivered' ? 'text-emerald-400' : 'text-red-400'}`}>
                                                {order.status === 'delivered' ? `تم (${order.deliveryFee} ج.م)` : 'ملغي'}
                                            </span>
                                        </div>
                                        {order.status === 'delivered' && !order.riderRatingToCustomer?.ratedAt && (
                                            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800">
                                                <span className="text-amber-300 font-bold">قيّم العميل:</span>
                                                <div className="flex gap-1">
                                                    {[1, 2, 3, 4, 5].map((s) => (
                                                        <button
                                                            key={s}
                                                            type="button"
                                                            onClick={() => setCustRatingDrafts((prev) => ({ ...prev, [order._id]: { ...draft, stars: s } }))}
                                                            className={s <= draft.stars ? 'opacity-100' : 'opacity-30'}
                                                        >
                                                            ⭐
                                                        </button>
                                                    ))}
                                                </div>
                                                <button
                                                    type="button"
                                                    disabled={busyOrderId === order._id}
                                                    onClick={() => handleRateCustomer(order._id)}
                                                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold"
                                                >
                                                    حفظ
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
                {/* Wallet & Bike Expenses */}
                {activeTab === 'wallet' && (() => {
                    const safeWallet = wallet || {
                        today: { dayKey: '', income: 0, expenses: 0, net: 0, ordersCount: 0 },
                        dailyBreakdown: [],
                        recentExpenses: []
                    };
                    return (
                    <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                                <div className="text-[11px] text-slate-400">دخل اليوم</div>
                                <div className="text-lg font-bold text-emerald-400">{safeWallet.today.income} ج.م</div>
                            </div>
                            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                                <div className="text-[11px] text-slate-400">مصاريف اليوم</div>
                                <div className="text-lg font-bold text-red-400">{safeWallet.today.expenses} ج.م</div>
                            </div>
                            <div className="bg-slate-900 border border-amber-500/40 rounded-xl p-3">
                                <div className="text-[11px] text-amber-300">صافي اليوم</div>
                                <div className="text-lg font-bold text-white">{safeWallet.today.net} ج.م</div>
                            </div>
                        </div>

                        <form onSubmit={handleAddExpense} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                            <div className="text-sm font-bold text-amber-400">سجّل مصروف موتوسيكل (اختياري)</div>
                            <div className="grid grid-cols-2 gap-2">
                                <select
                                    value={expCategory}
                                    onChange={(e) => setExpCategory(e.target.value as 'fuel' | 'maintenance' | 'oil' | 'other')}
                                    className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                                >
                                    <option value="fuel">⛽ بنزين</option>
                                    <option value="maintenance">🔧 صيانة</option>
                                    <option value="oil">🛢️ زيت</option>
                                    <option value="other">📌 أخرى</option>
                                </select>
                                <input
                                    type="number"
                                    min="1"
                                    required
                                    value={expAmount}
                                    onChange={(e) => setExpAmount(e.target.value)}
                                    placeholder="المبلغ (ج.م)"
                                    className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                                />
                            </div>
                            <input
                                value={expNote}
                                onChange={(e) => setExpNote(e.target.value)}
                                placeholder="ملاحظة (مثال: تغيير زيت / صيانة فرامل)"
                                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                            />
                            <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs">
                                إضافة للمصاريف
                            </button>
                        </form>

                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
                            <div className="text-xs font-bold text-slate-300">حسابك يوم بيوم</div>
                            {safeWallet.dailyBreakdown.length === 0 ? (
                                <div className="text-xs text-slate-500 py-2">لا توجد عمليات مسجّلة بعد — اضغط تحديث إذا كان السيرفر قيد التحميل.</div>
                            ) : safeWallet.dailyBreakdown.map((d) => (
                                <div key={d.dayKey} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-800 last:border-0">
                                    <span className="font-mono text-slate-400">{d.dayKey} ({d.ordersCount} أوردر)</span>
                                    <span>
                                        <span className="text-emerald-400">+{d.income}</span>
                                        {' / '}
                                        <span className="text-red-400">-{d.expenses}</span>
                                        {' = '}
                                        <strong className="text-white">{d.net} ج.م</strong>
                                    </span>
                                </div>
                            ))}
                        </div>

                        {safeWallet.recentExpenses.length > 0 && (
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
                                <div className="text-xs font-bold text-slate-300">آخر المصاريف</div>
                                {safeWallet.recentExpenses.map((ex) => (
                                    <div key={ex._id} className="flex items-center justify-between text-xs py-1 border-b border-slate-800 last:border-0">
                                        <span>{ex.category} {ex.note ? `• ${ex.note}` : ''} ({ex.dayKey})</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-red-400 font-bold">{ex.amount} ج.م</span>
                                            <button onClick={() => handleDeleteExpense(ex._id)} className="text-slate-500 hover:text-red-400">حذف</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    );
                })()}
                <div className="pt-2 text-center">
                    <button
                        type="button"
                        onClick={() => setShowSuggestPlace((v) => !v)}
                        className="text-xs text-slate-400 hover:text-amber-300 underline"
                    >
                        📍 اقترح مكان جديد أو بلّغ عن موقع غلط على خريطة أسوان
                    </button>
                    {showSuggestPlace && (
                        <form onSubmit={handleSuggestPlaceSubmit} className="mt-3 text-right bg-slate-900 border border-amber-500/30 rounded-2xl p-4 space-y-2.5">
                            <div className="text-xs font-bold text-amber-300">📍 ملاحظة كابتن على خريطة أسوان:</div>
                            <input
                                required
                                value={suggestName}
                                onChange={(e) => setSuggestName(e.target.value)}
                                placeholder="اسم المكان / الشارع / المعلم *"
                                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                            />
                            <input
                                value={suggestNote}
                                onChange={(e) => setSuggestNote(e.target.value)}
                                placeholder="ملاحظة التصحيح (سيتم التقاط موقعك الحالي GPS تلقائياً)"
                                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                            />
                            <button
                                type="submit"
                                disabled={suggestBusy}
                                className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs"
                            >
                                {suggestBusy ? 'جاري الإرسال...' : 'إرسال الملاحظة للإدارة ✅'}
                            </button>
                        </form>
                    )}
                </div>
            </main>

            {/* Native Frosted-Glass Bottom Navigation Bar */}
            <nav className="fixed bottom-0 inset-x-0 z-40 go-glass border-t border-slate-800/90 px-3 py-2 shadow-2xl">
                <div className="max-w-lg mx-auto grid grid-cols-3 gap-2">
                    <button
                        type="button"
                        onClick={() => { playGoSfx('tap'); setActiveTab('available'); }}
                        className={`relative py-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                            activeTab === 'available'
                                ? 'bg-amber-500/15 text-amber-400 font-black'
                                : 'text-slate-400 hover:text-slate-200 font-medium'
                        }`}
                    >
                        <Package className="w-5 h-5" />
                        <span className="text-[11px]">المتاحة</span>
                        {availableOrders.length > 0 && (
                            <span className="absolute top-1 left-1/4 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black flex items-center justify-center">
                                {availableOrders.length}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => { playGoSfx('tap'); setActiveTab('mine'); }}
                        className={`relative py-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                            activeTab === 'mine'
                                ? 'bg-amber-500/15 text-amber-400 font-black'
                                : 'text-slate-400 hover:text-slate-200 font-medium'
                        }`}
                    >
                        <Clock className="w-5 h-5" />
                        <span className="text-[11px]">أوردراتي</span>
                        {activeMyOrders.length > 0 && (
                            <span className="absolute top-1 left-1/4 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center">
                                {activeMyOrders.length}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => { playGoSfx('tap'); setActiveTab('wallet'); }}
                        className={`py-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                            activeTab === 'wallet'
                                ? 'bg-emerald-500/15 text-emerald-400 font-black'
                                : 'text-slate-400 hover:text-slate-200 font-medium'
                        }`}
                    >
                        <Banknote className="w-5 h-5" />
                        <span className="text-[11px]">المحفظة</span>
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
