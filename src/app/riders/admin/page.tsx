'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
    Bike,
    CheckCircle2,
    PlusCircle,
    RefreshCw,
    ShieldAlert,
    Users,
    Package,
    XCircle,
    Copy,
    Download
} from 'lucide-react';
import { buildTelegramSurveySummary, downloadSurveyCsv, type SurveyExportData } from '@/lib/riderSurveyExport';
import { parseCoordsFromMapLink, searchLocalAswanPlaces, type AswanPlace } from '@/lib/aswanPlaces';

const API_BASE = '/api/v1';

interface RiderItem {
    _id: string;
    name: string;
    phone: string;
    city: string;
    zone: string;
    vehicleType: string;
    status: 'pending_approval' | 'active' | 'suspended';
    isOnline: boolean;
    completedOrdersCount: number;
    ratingAvg?: number;
    ratingCount?: number;
    docsStatus?: 'missing' | 'submitted' | 'approved' | 'rejected';
    docsDeadlineAt?: string | null;
}

interface OrderItem {
    _id: string;
    orderCode: string;
    merchantName: string;
    pickupAddress: string;
    dropoffAddress: string;
    customerName: string;
    customerPhone: string;
    orderAmount: number;
    deliveryFee: number;
    platformFee: number;
    paymentMethod: 'cash_on_delivery' | 'prepaid';
    paymentReference?: string;
    paymentProofImage?: string;
    status: string;
    riderId?: { _id: string; name: string; phone: string } | null;
    createdAt: string;
}

interface OverviewStats {
    totalRiders: number;
    pendingRiders: number;
    activeRiders: number;
    onlineRiders: number;
    totalCustomers?: number;
    pendingOrders: number;
    activeOrders: number;
    deliveredOrders: number;
}

interface CustomerItem {
    _id: string;
    name: string;
    phone: string;
    accountType: 'customer' | 'merchant';
    status: 'active' | 'blocked';
    ratingAvg?: number;
    ratingCount?: number;
    orderStats?: { total: number; delivered: number; cancelled: number };
}

interface DisputeItem {
    _id: string;
    orderId: string;
    orderCode: string;
    reportedByRole: 'customer' | 'rider';
    reporterName: string;
    reporterPhone: string;
    type: string;
    reason: string;
    status: 'open' | 'resolved';
    adminNote?: string;
    createdAt: string;
}

interface MerchantAdminItem {
    _id: string;
    name: string;
    category: string;
    phone: string;
    address: string;
    isOpen: boolean;
    isActive?: boolean;
    delayStrikes?: number;
    ratingAvg?: number;
    ratingCount?: number;
    menu?: Array<{ name: string; price: number }>;
}

export default function SarhRidersAdminPage() {
    const [tab, setTab] = useState<'orders' | 'riders' | 'customers' | 'disputes' | 'merchants' | 'places' | 'analytics' | 'whatsapp'>('orders');
    const [waLogs, setWaLogs] = useState<Array<{
        _id: string;
        direction: 'in' | 'out';
        phone: string;
        contactName?: string;
        messageType: string;
        body: string;
        mediaId?: string;
        mediaMimeType?: string;
        createdAt: string;
    }>>([]);
    const [loadingWaLogs, setLoadingWaLogs] = useState(false);
    const [waSearch, setWaSearch] = useState('');
    const [waMediaUrls, setWaMediaUrls] = useState<Record<string, string>>({});
    const [loadingMediaId, setLoadingMediaId] = useState<string | null>(null);
    const [merchantSurveys, setMerchantSurveys] = useState<Array<{
        _id: string;
        businessName: string;
        phone: string;
        area?: string;
        mainPain?: string;
        hasOwnRiders?: string;
        topFeature?: string;
        wantFreeMenu?: string;
        notes?: string;
        createdAt: string;
    }>>([]);
    const [loadingSurveys, setLoadingSurveys] = useState(false);
    const [analyticsData, setAnalyticsData] = useState<{
        days: number;
        totalEvents: number;
        uniqueVisitors: number;
        funnel: Record<string, { uniqueSessions: number; hits: number }>;
        topPages: Array<{ page: string; views: number; uniqueVisitors: number }>;
        topSources: Array<{ source: string; visitors: number; views: number }>;
        topLabels: Array<{ event: string; label: string; count: number }>;
        recentEvents: Array<{ _id: string; sessionId: string; event: string; page: string; label: string; source: string; createdAt: string }>;
    } | null>(null);
    const [analyticsDays, setAnalyticsDays] = useState<number>(7);
    const [loadingAnalytics, setLoadingAnalytics] = useState(false);
    const [placeSearchLogs, setPlaceSearchLogs] = useState<Array<{ _id: string; query: string; hitsCount: number; foundInLocal: boolean; lastSearchedAt: string }>>([]);
    const [placeSuggestions, setPlaceSuggestions] = useState<Array<{ _id: string; name: string; note?: string; lat?: number | null; lng?: number | null; submittedByRole: string; submittedByPhone?: string; status: string }>>([]);
    const [stats, setStats] = useState<OverviewStats | null>(null);
    const [riders, setRiders] = useState<RiderItem[]>([]);
    const [orders, setOrders] = useState<OrderItem[]>([]);
    const [customers, setCustomers] = useState<CustomerItem[]>([]);
    const [disputes, setDisputes] = useState<DisputeItem[]>([]);
    const [merchants, setMerchants] = useState<MerchantAdminItem[]>([]);
    const [mName, setMName] = useState('');
    const [mCategory, setMCategory] = useState('restaurant');
    const [mPhone, setMPhone] = useState('');
    const [mPin, setMPin] = useState('1234');
    const [mAddress, setMAddress] = useState('');
    const [mCoords, setMCoords] = useState<{ lat: number; lng: number } | null>(null);
    const [mPlaceSuggestions, setMPlaceSuggestions] = useState<AswanPlace[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [pricePerKm, setPricePerKm] = useState('10');
    const [minDeliveryFee, setMinDeliveryFee] = useState('30');
    const [savingConfig, setSavingConfig] = useState(false);
    const [zoomImage, setZoomImage] = useState<string | null>(null);
    const [riderDocsModal, setRiderDocsModal] = useState<{ name: string; phone: string; idOrLicenseImage?: string; vehicleLicenseImage?: string } | null>(null);
    const [surveyCopied, setSurveyCopied] = useState(false);
    const [exportingSurvey, setExportingSurvey] = useState(false);

    const fetchSurveyData = async (): Promise<SurveyExportData | null> => {
        setExportingSurvey(true);
        setErrorMsg(null);
        try {
            const token = typeof window !== 'undefined' ? localStorage.getItem('sarh_token') : null;
            const res = await fetch(`${API_BASE}/admin/rider-surveys`, {
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {})
                }
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json.data) throw new Error(json.error || 'تعذر جلب نتائج الاستبيان');
            return json.data as SurveyExportData;
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر جلب نتائج الاستبيان');
            return null;
        } finally {
            setExportingSurvey(false);
        }
    };

    const handleCopySurveyTelegram = async () => {
        const surveyData = await fetchSurveyData();
        if (!surveyData) return;
        await navigator.clipboard.writeText(buildTelegramSurveySummary(surveyData));
        setSurveyCopied(true);
        setTimeout(() => setSurveyCopied(false), 2500);
    };

    const handleDownloadSurveyCsv = async () => {
        const surveyData = await fetchSurveyData();
        if (!surveyData) return;
        downloadSurveyCsv(surveyData);
    };

    // New Order Form
    const [merchantName, setMerchantName] = useState('');
    const [pickupAddress, setPickupAddress] = useState('');
    const [dropoffAddress, setDropoffAddress] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [orderAmount, setOrderAmount] = useState('0');
    const [deliveryFee, setDeliveryFee] = useState('25');
    const [paymentMethod, setPaymentMethod] = useState<'cash_on_delivery' | 'prepaid'>('cash_on_delivery');
    const [notes, setNotes] = useState('');
    const [creating, setCreating] = useState(false);
    const [editMerchantModal, setEditMerchantModal] = useState<MerchantAdminItem | null>(null);
    const [editMName, setEditMName] = useState('');
    const [editMPhone, setEditMPhone] = useState('');
    const [editMAddress, setEditMAddress] = useState('');
    const [deleteMerchantModal, setDeleteMerchantModal] = useState<MerchantAdminItem | null>(null);
    const [bulkMenuModal, setBulkMenuModal] = useState<MerchantAdminItem | null>(null);
    const [bulkMenuText, setBulkMenuText] = useState('');
    const [merchantActionBusy, setMerchantActionBusy] = useState(false);
    const [pushTitle, setPushTitle] = useState('');
    const [pushBody, setPushBody] = useState('');
    const [pushTarget, setPushTarget] = useState<'customers' | 'riders'>('customers');
    const [pushSending, setPushSending] = useState(false);
    const [pushResultMsg, setPushResultMsg] = useState<string | null>(null);
    const [waBroadcastMsg, setWaBroadcastMsg] = useState(
        'أهلاً بيك في «صَرْح جو — SARH Go» أسوان 👋🚀\nنورتنا! لو محتاج أكل من المطاعم أو أي مشوار في أسوان، اطلب في 10 ثواني أو حمّل تطبيق الأندرويد من موقعنا عشان توصلك عروضنا وإشعارات طلباتك لحظياً ببلاش:\nhttps://sarh-eg.vercel.app/go'
    );
    const [waBroadcastSending, setWaBroadcastSending] = useState(false);
    const [waBroadcastResult, setWaBroadcastResult] = useState<string | null>(null);
    const [simDuration, setSimDuration] = useState<5 | 10 | 15 | 30>(5);
    const [simMerchant, setSimMerchant] = useState('');
    const [simPickup, setSimPickup] = useState('');
    const [simDropoff, setSimDropoff] = useState('');
    const [simServiceType, setSimServiceType] = useState<'errand' | 'restaurant' | 'ride'>('errand');
    const [simFee, setSimFee] = useState('30');
    const [simAmount, setSimAmount] = useState('0');
    const [simDistance, setSimDistance] = useState('2.8');
    const [simNotes, setSimNotes] = useState('');
    const [simTargetRiderId, setSimTargetRiderId] = useState('');
    const [simBusy, setSimBusy] = useState(false);
    const [simResultMsg, setSimResultMsg] = useState<string | null>(null);
    const [simLogs, setSimLogs] = useState<Array<{
        id: string;
        orderCode: string;
        merchantName: string;
        startedAt: string;
        durationSeconds: number;
        notifiedCount: number;
        viewers: Array<{ riderId: string; name: string; phone: string; at: string }>;
        clickers: Array<{ riderId: string; name: string; phone: string; at: string }>;
    }>>([]);

    const adminFetch = useCallback(async (path: string, options: RequestInit = {}) => {
        const token = typeof window !== 'undefined' ? localStorage.getItem('sarh_token') : null;
        const res = await fetch(`${API_BASE}/riders/admin${path}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(options.headers || {})
            }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'تعذر تنفيذ الطلب');
        return data;
    }, []);

    const loadOverview = useCallback(async () => {
        try {
            setErrorMsg(null);
            const data = await adminFetch('/overview?city=aswan');
            setStats(data.stats);
            setRiders(data.riders || []);
            setOrders(data.orders || []);
            setCustomers(data.customers || []);
            setDisputes(data.disputes || []);
            setMerchants(data.merchants || []);
            if (data.config) {
                setPricePerKm(String(data.config.pricePerKm ?? 10));
                setMinDeliveryFee(String(data.config.minDeliveryFee ?? 30));
            }
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل لوحة التوزيع');
        } finally {
            setLoading(false);
        }
    }, [adminFetch]);

    useEffect(() => {
        loadOverview();
    }, [loadOverview]);

    const handleCreateOrder = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreating(true);
        setErrorMsg(null);
        try {
            await adminFetch('/orders', {
                method: 'POST',
                body: JSON.stringify({
                    city: 'aswan',
                    merchantName,
                    zone: 'مركز أسوان (من صحاري لحد دراو)',
                    pickupAddress,
                    dropoffAddress,
                    customerName,
                    customerPhone,
                    orderAmount: Number(orderAmount) || 0,
                    deliveryFee: Number(deliveryFee) || 25,
                    paymentMethod,
                    notes
                })
            });
            setMerchantName('');
            setPickupAddress('');
            setDropoffAddress('');
            setCustomerName('');
            setCustomerPhone('');
            setOrderAmount('0');
            setNotes('');
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر إنشاء الأوردر');
        } finally {
            setCreating(false);
        }
    };

    const handleRiderStatus = async (riderId: string, status: 'active' | 'suspended') => {
        try {
            await adminFetch(`/riders/${riderId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status })
            });
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث حالة الطيّار');
        }
    };

    const handleCancelOrder = async (orderId: string) => {
        try {
            await adminFetch(`/orders/${orderId}/cancel`, {
                method: 'PATCH',
                body: JSON.stringify({ cancelReason: 'إلغاء من لوحة التوزيع' })
            });
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر إلغاء الأوردر');
        }
    };

    const handleBlockPhone = async (phone: string) => {
        try {
            await adminFetch('/block-phone', {
                method: 'PATCH',
                body: JSON.stringify({ city: 'aswan', phone, block: true })
            });
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر حظر الرقم');
        }
    };

    const handleCustomerStatus = async (customerId: string, status: 'active' | 'blocked') => {
        try {
            await adminFetch(`/customers/${customerId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status })
            });
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث حالة العميل');
        }
    };

    const handleResolveDispute = async (disputeId: string, cancelOrder: boolean) => {
        try {
            await adminFetch(`/disputes/${disputeId}/resolve`, {
                method: 'PATCH',
                body: JSON.stringify({ cancelOrder, adminNote: cancelOrder ? 'تم إلغاء الأوردر وحل البلاغ' : 'تم الحل والمتابعة' })
            });
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث البلاغ');
        }
    };

    const handleCreateMerchant = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        try {
            await adminFetch('/merchants', {
                method: 'POST',
                body: JSON.stringify({
                    name: mName,
                    category: mCategory,
                    phone: mPhone,
                    pin: mPin,
                    address: mAddress,
                    ...(mCoords ? { coords: mCoords } : {})
                })
            });
            setMName('');
            setMPhone('');
            setMAddress('');
            setMCoords(null);
            setMPlaceSuggestions([]);
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر إضافة المحل');
        }
    };

    const handleReleaseOrder = async (orderId: string) => {
        try {
            await adminFetch(`/orders/${orderId}/release`, { method: 'PATCH' });
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر فك الأوردر');
        }
    };

    const handlePurgeAllOrders = async () => {
        const typed = window.prompt('⚠️ تحذير: سيتم مسح جميع الأوردرات والبلاغات نهائياً!\nاكتب كلمة «مسح» للتأكيد:');
        if (typed === null) return;
        if (typed.trim() !== 'مسح') {
            setErrorMsg('تم إلغاء العملية — يجب كتابة كلمة «مسح» بالضبط للتأكيد');
            return;
        }
        try {
            const data = await adminFetch('/orders/purge', {
                method: 'DELETE',
                body: JSON.stringify({ confirmText: 'DELETE_ALL' })
            });
            alert(data.message || 'تم مسح جميع الأوردرات بنجاح ✅');
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر مسح الأوردرات');
        }
    };

    const handleLoadPlacesIntel = async () => {
        try {
            const data = await adminFetch('/places-intel?city=aswan');
            setPlaceSearchLogs(data.searchLogs || []);
            setPlaceSuggestions(data.suggestions || []);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل بيانات الخريطة');
        }
    };

    const handleUpdatePlaceStatus = async (placeId: string, status: 'approved' | 'rejected') => {
        try {
            await adminFetch(`/places/${placeId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status })
            });
            await handleLoadPlacesIntel();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث حالة المكان');
        }
    };

    const handleViewRiderDocs = async (riderId: string) => {
        try {
            const data = await adminFetch(`/riders/${riderId}/documents`);
            if (data.rider) setRiderDocsModal(data.rider);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل مستندات الكابتن');
        }
    };

    const handleAssignOrder = async (orderId: string, riderId: string) => {
        if (!riderId) return;
        try {
            await adminFetch(`/orders/${orderId}/assign`, {
                method: 'PATCH',
                body: JSON.stringify({ riderId })
            });
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر توجيه الأوردر');
        }
    };

    const handleResetPin = async (targetType: 'rider' | 'merchant', targetId: string, label: string) => {
        const newPin = window.prompt(`أدخل الرقم السري الجديد (PIN من 4 إلى 6 أرقام) لـ ${label}:`);
        if (!newPin || !/^\d{4,6}$/.test(newPin.trim())) {
            if (newPin !== null) setErrorMsg('الرقم السري (PIN) يجب أن يتكون من 4 إلى 6 أرقام');
            return;
        }
        try {
            await adminFetch('/reset-pin', {
                method: 'PATCH',
                body: JSON.stringify({ targetType, targetId, newPin: newPin.trim() })
            });
            alert(`تم تغيير الـ PIN لـ ${label} بنجاح ✅`);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر تغيير الـ PIN');
        }
    };

    const handleSavePricing = async () => {
        setSavingConfig(true);
        try {
            await adminFetch('/config', {
                method: 'PATCH',
                body: JSON.stringify({
                    city: 'aswan',
                    pricePerKm: Number(pricePerKm) || 10,
                    minDeliveryFee: Number(minDeliveryFee) || 30
                })
            });
            await loadOverview();
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ التسعيرة');
        } finally {
            setSavingConfig(false);
        }
    };

    return (
        <div dir="rtl" className="min-h-screen bg-slate-950 text-white p-4 md:p-6">
            <div className="max-w-5xl mx-auto space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                            <Bike className="w-6 h-6 text-amber-400" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold">لوحة توزيع صَرْح Riders — أسوان</h1>
                            <p className="text-xs text-slate-400">نطاق مفتوح: مركز أسوان بالكامل (من صحاري لحد دراو)</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={handleCopySurveyTelegram}
                            disabled={exportingSurvey}
                            className="px-3 py-2 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 text-xs font-bold flex items-center gap-1.5"
                        >
                            <Copy className="w-3.5 h-3.5" /> {surveyCopied ? 'تم النسخ ✅' : 'نسخ الاستبيان لتليجرام'}
                        </button>
                        <button
                            onClick={handleDownloadSurveyCsv}
                            disabled={exportingSurvey}
                            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5"
                        >
                            <Download className="w-3.5 h-3.5" /> تصدير الاستبيان CSV
                        </button>
                        <button
                            onClick={loadOverview}
                            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-bold flex items-center gap-1.5"
                        >
                            <RefreshCw className="w-4 h-4" /> تحديث
                        </button>
                        <Link
                            href="/riders/order"
                            className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 text-sm font-bold"
                        >
                            صفحة العميل
                        </Link>
                        <Link
                            href="/riders"
                            className="px-3.5 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold"
                        >
                            شاشة الطيّار
                        </Link>
                    </div>
                </div>

                {errorMsg && (
                    <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm flex items-center justify-between">
                        <span className="flex items-center gap-2">
                            <ShieldAlert className="w-5 h-5" /> {errorMsg}
                        </span>
                        <Link href="/login" className="underline font-bold">تسجيل دخول Super Admin</Link>
                    </div>
                )}

                {stats && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                            <div className="text-xs text-slate-400">طيّارون أونلاين</div>
                            <div className="text-2xl font-bold text-emerald-400 mt-1">{stats.onlineRiders} / {stats.activeRiders}</div>
                        </div>
                        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                            <div className="text-xs text-slate-400">بانتظار الاعتماد</div>
                            <div className="text-2xl font-bold text-amber-400 mt-1">{stats.pendingRiders}</div>
                        </div>
                        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                            <div className="text-xs text-slate-400">أوردرات متاحة / جارية</div>
                            <div className="text-2xl font-bold text-blue-400 mt-1">{stats.pendingOrders} / {stats.activeOrders}</div>
                        </div>
                        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                            <div className="text-xs text-slate-400">أوردرات مكتملة</div>
                            <div className="text-2xl font-bold text-white mt-1">{stats.deliveredOrders}</div>
                        </div>
                    </div>
                )}

                {/* Quick Pricing Config */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-end gap-3">
                    <div>
                        <label className="block text-[11px] text-slate-400 mb-1">سعر الكيلو (ج.م)</label>
                        <input
                            type="number"
                            min="1"
                            value={pricePerKm}
                            onChange={(e) => setPricePerKm(e.target.value)}
                            className="w-28 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-bold"
                        />
                    </div>
                    <div>
                        <label className="block text-[11px] text-slate-400 mb-1">الحد الأدنى للمشوار (ج.م)</label>
                        <input
                            type="number"
                            min="5"
                            value={minDeliveryFee}
                            onChange={(e) => setMinDeliveryFee(e.target.value)}
                            className="w-32 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-bold"
                        />
                    </div>
                    <button
                        onClick={handleSavePricing}
                        disabled={savingConfig}
                        className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
                    >
                        {savingConfig ? 'جاري الحفظ...' : 'حفظ التسعيرة'}
                    </button>
                </div>

                <div className="flex gap-2">
                    <button
                        onClick={() => setTab('orders')}
                        className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 ${tab === 'orders' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-400 border border-slate-800'}`}
                    >
                        <Package className="w-4 h-4" /> الأوردرات والتوزيع ({orders.length})
                    </button>
                    <button
                        onClick={() => setTab('riders')}
                        className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 ${tab === 'riders' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-400 border border-slate-800'}`}
                    >
                        <Users className="w-4 h-4" /> الطيّارون ({riders.length})
                    </button>
                    <button
                        onClick={() => setTab('customers')}
                        className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 ${tab === 'customers' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-400 border border-slate-800'}`}
                    >
                        <Users className="w-4 h-4" /> العملاء ({customers.length})
                    </button>
                    <button
                        onClick={() => setTab('disputes')}
                        className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 ${tab === 'disputes' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-400 border border-slate-800'}`}
                    >
                        <ShieldAlert className="w-4 h-4" /> البلاغات ({disputes.filter((d) => d.status === 'open').length})
                    </button>
                    <button
                        onClick={() => setTab('merchants')}
                        className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 ${tab === 'merchants' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-400 border border-slate-800'}`}
                    >
                        🍔 المطاعم والمحلات ({merchants.length})
                    </button>
                    <button
                        onClick={() => { setTab('places'); void handleLoadPlacesIntel(); }}
                        className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 ${tab === 'places' ? 'bg-blue-500 text-white' : 'bg-slate-900 text-slate-400 border border-slate-800'}`}
                    >
                        📍 الخريطة والبحث
                    </button>
                    <button
                        onClick={() => {
                            setTab('analytics');
                            setLoadingAnalytics(true);
                            adminFetch(`/analytics?days=${analyticsDays}`)
                                .then((d) => setAnalyticsData(d))
                                .catch(() => {})
                                .finally(() => setLoadingAnalytics(false));
                        }}
                        className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 ${tab === 'analytics' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-400 border border-slate-800'}`}
                    >
                        📊 تحليلات العملاء
                    </button>
                    <button
                        onClick={() => {
                            setTab('whatsapp');
                            setLoadingWaLogs(true);
                            adminFetch(`/whatsapp-logs?q=${encodeURIComponent(waSearch)}`)
                                .then((d) => setWaLogs(Array.isArray(d?.logs) ? d.logs : []))
                                .catch(() => {})
                                .finally(() => setLoadingWaLogs(false));
                        }}
                        className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 ${tab === 'whatsapp' ? 'bg-green-500 text-slate-950' : 'bg-slate-900 text-slate-400 border border-slate-800'}`}
                    >
                        💬 رسائل البوت
                    </button>
                    {orders.length > 0 && (
                        <button
                            onClick={handlePurgeAllOrders}
                            className="px-3.5 py-2.5 rounded-xl text-xs font-black bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300"
                        >
                            🗑️ مسح كل الأوردرات
                        </button>
                    )}
                </div>

                {!loading && tab === 'orders' && (
                    <div className="grid md:grid-cols-3 gap-6">
                        <form onSubmit={handleCreateOrder} className="md:col-span-1 bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
                            <h2 className="font-bold text-base flex items-center gap-2 text-amber-400">
                                <PlusCircle className="w-5 h-5" /> طرح أوردر جديد
                            </h2>
                            <input
                                value={merchantName}
                                onChange={(e) => setMerchantName(e.target.value)}
                                placeholder="اسم المطعم / الصيدلية / المحل"
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                            />
                            <input
                                required
                                value={pickupAddress}
                                onChange={(e) => setPickupAddress(e.target.value)}
                                placeholder="عنوان الاستلام *"
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                            />
                            <input
                                required
                                value={dropoffAddress}
                                onChange={(e) => setDropoffAddress(e.target.value)}
                                placeholder="عنوان التوصيل للعميل *"
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                            />
                            <div className="grid grid-cols-2 gap-2">
                                <input
                                    value={customerName}
                                    onChange={(e) => setCustomerName(e.target.value)}
                                    placeholder="اسم العميل"
                                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                                />
                                <input
                                    required
                                    value={customerPhone}
                                    onChange={(e) => setCustomerPhone(e.target.value)}
                                    placeholder="موبايل العميل *"
                                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="text-[11px] text-slate-400">قيمة الطلب (ج.م)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={orderAmount}
                                        onChange={(e) => setOrderAmount(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                                    />
                                </div>
                                <div>
                                    <label className="text-[11px] text-slate-400">أجر التوصيل (ج.م)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        required
                                        value={deliveryFee}
                                        onChange={(e) => setDeliveryFee(e.target.value)}
                                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                                    />
                                </div>
                            </div>
                            <select
                                value={paymentMethod}
                                onChange={(e) => setPaymentMethod(e.target.value as 'cash_on_delivery' | 'prepaid')}
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                            >
                                <option value="cash_on_delivery">تحصيل كاش عند التسليم</option>
                                <option value="prepaid">مدفوع مسبقاً</option>
                            </select>
                            <textarea
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="ملاحظات للطيّار..."
                                rows={2}
                                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                            />
                            <button
                                type="submit"
                                disabled={creating}
                                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm"
                            >
                                {creating ? 'جاري الطرح...' : 'طرح الأوردر للطيّارين الآن'}
                            </button>
                        </form>

                        <div className="md:col-span-2 space-y-3">
                            {orders.map((order) => (
                                <div key={order._id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-xs px-2 py-1 rounded bg-slate-800 text-amber-400 font-bold">{order.orderCode}</span>
                                            <span className="font-bold text-sm">{order.merchantName || 'أوردر توصيل'}</span>
                                        </div>
                                        <span className="text-xs px-2.5 py-1 rounded-full bg-slate-800 text-slate-200 font-bold">
                                            {order.status}
                                        </span>
                                    </div>
                                    <div className="text-xs text-slate-300 space-y-1">
                                        <div><strong>من:</strong> {order.pickupAddress}</div>
                                        <div><strong>إلى:</strong> {order.dropoffAddress} ({order.customerPhone})</div>
                                        <div>
                                            <strong>الماليات:</strong> طلب {order.orderAmount} ج.م | توصيل {order.deliveryFee} ج.م | منصة {order.platformFee} ج.م
                                        </div>
                                        {order.riderId && (
                                            <div className="text-emerald-400"><strong>الطيّار:</strong> {order.riderId.name} ({order.riderId.phone})</div>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-4 pt-1">
                                        {['pending', 'accepted'].includes(order.status) && (
                                            <button
                                                onClick={() => handleCancelOrder(order._id)}
                                                className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1"
                                            >
                                                <XCircle className="w-3.5 h-3.5" /> إلغاء الأوردر
                                            </button>
                                        )}
                                        {order.status === 'accepted' && (
                                            <button
                                                onClick={() => handleReleaseOrder(order._id)}
                                                className="text-xs text-blue-400 hover:text-blue-300 font-bold"
                                            >
                                                🔓 فك وإعادة طرح الأوردر
                                            </button>
                                        )}
                                        {order.status === 'pending' && riders.some((r) => r.status === 'active') && (
                                            <div className="flex flex-wrap items-center gap-1.5 w-full pt-1">
                                                {riders.filter((r) => r.status === 'active' && r.isOnline).slice(0, 4).map((r) => (
                                                    <div key={r._id} className="inline-flex items-center gap-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-[11px]">
                                                        <button
                                                            onClick={() => handleAssignOrder(order._id, r._id)}
                                                            className="text-emerald-400 hover:text-emerald-300 font-bold"
                                                        >
                                                            📌 توجيه لـ {r.name}
                                                        </button>
                                                        <a href={`tel:${r.phone}`} className="text-blue-400" title="اتصال بالكابتن">📞</a>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                        {order.paymentProofImage && (
                                            <button
                                                type="button"
                                                onClick={() => setZoomImage(order.paymentProofImage || null)}
                                                className="text-xs text-blue-300 hover:text-blue-200 font-bold"
                                            >
                                                📸 عرض سكرين شوت التحويل
                                            </button>
                                        )}
                                        <button
                                            onClick={() => handleBlockPhone(order.customerPhone)}
                                            className="text-xs text-amber-400 hover:text-amber-300"
                                        >
                                            🚫 حظر رقم العميل ({order.customerPhone})
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 mt-6">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="font-black text-sm text-orange-400">📋 ردود استبيان مطاعم أسوان (/aswan-merchants)</h3>
                                    <p className="text-[11px] text-slate-400">إجمالي الردود المحملة: {merchantSurveys.length}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLoadingSurveys(true);
                                        adminFetch('/merchant-surveys')
                                            .then((d) => setMerchantSurveys(Array.isArray(d?.surveys) ? d.surveys : []))
                                            .catch(() => {})
                                            .finally(() => setLoadingSurveys(false));
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-black"
                                >
                                    {loadingSurveys ? 'جارٍ التحميل...' : '🔄 تحميل ردود الاستبيان'}
                                </button>
                            </div>
                            {merchantSurveys.length === 0 ? (
                                <p className="text-xs text-slate-400">اضغط «تحميل ردود الاستبيان» لعرض أحدث ردود أصحاب المطاعم.</p>
                            ) : (
                                <div className="space-y-2">
                                    {merchantSurveys.map((s) => (
                                        <div key={s._id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="font-black text-white text-sm">🏪 {s.businessName} {s.area ? `(${s.area})` : ''}</span>
                                                <span className="font-mono text-emerald-400 font-bold" dir="ltr">{s.phone}</span>
                                            </div>
                                            {s.mainPain && <div className="text-slate-300">💢 المشكلة: {s.mainPain}</div>}
                                            {s.hasOwnRiders && <div className="text-slate-300">🏍️ الطيّارين: {s.hasOwnRiders}</div>}
                                            {s.topFeature && <div className="text-slate-300">⭐ أهم ميزة: {s.topFeature}</div>}
                                            {s.wantFreeMenu && <div className="text-emerald-300 font-bold">📋 المنيو المجاني: {s.wantFreeMenu}</div>}
                                            {s.notes && <div className="text-amber-300">📝 ملاحظة: {s.notes}</div>}
                                            <div className="text-[10px] text-slate-500 font-mono">{new Date(s.createdAt).toLocaleString('ar-EG')}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {!loading && tab === 'riders' && (
                    <div className="space-y-3">
                        {riders.map((r) => (
                            <div key={r._id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold">{r.name}</span>
                                        <span className={`w-2.5 h-2.5 rounded-full ${r.isOnline ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                                        <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-300">{r.status}</span>
                                        {r.docsStatus === 'submitted' || r.docsStatus === 'approved' ? (
                                            <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">🪪 مستندات مرفوعة</span>
                                        ) : r.status === 'active' ? (
                                            <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">⏳ بانتظار المستندات</span>
                                        ) : null}
                                        <span className={`text-xs px-2 py-0.5 rounded font-bold ${(r.ratingCount || 0) > 0 && (r.ratingAvg ?? 5) < 3.5 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/15 text-amber-300'}`}>
                                            ⭐ {(r.ratingAvg ?? 5).toFixed(1)} ({r.ratingCount ?? 0})
                                            {(r.ratingCount || 0) > 0 && (r.ratingAvg ?? 5) < 3.5 ? ' ⚠️' : ''}
                                        </span>
                                        {r.completedOrdersCount >= 5 && (r.ratingAvg ?? 5) >= 4.6 && (
                                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 font-black">
                                                🏆 كابتن مميز
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-xs text-slate-400 mt-1">
                                        {r.phone} • مركز أسوان (صحاري – دراو) • {r.vehicleType} • مكتمل: {r.completedOrdersCount}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    {r.status !== 'active' && (
                                        <button
                                            onClick={() => handleRiderStatus(r._id, 'active')}
                                            className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center gap-1"
                                        >
                                            <CheckCircle2 className="w-4 h-4" /> تفعيل
                                        </button>
                                    )}
                                    {(r.docsStatus === 'submitted' || r.docsStatus === 'approved') && (
                                        <button
                                            onClick={() => handleViewRiderDocs(r._id)}
                                            className="px-3 py-1.5 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 text-xs font-bold"
                                        >
                                            🪪 عرض المستندات
                                        </button>
                                    )}
                                    <button
                                        onClick={() => handleResetPin('rider', r._id, r.name)}
                                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold"
                                    >
                                        🔑 تغيير PIN
                                    </button>
                                    {r.status !== 'suspended' && (
                                        <button
                                            onClick={() => handleRiderStatus(r._id, 'suspended')}
                                            className="px-3 py-1.5 rounded-xl bg-red-500/20 text-red-300 text-xs font-bold"
                                        >
                                            إيقاف
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
                {!loading && tab === 'customers' && (
                    <div className="space-y-3">
                        {customers.length === 0 ? (
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400">
                                لا يوجد عملاء مسجّلون بعد.
                            </div>
                        ) : (
                            customers.map((c) => (
                                <div key={c._id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="font-bold">{c.name}</span>
                                            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-amber-400">
                                                {c.accountType === 'merchant' ? 'محل/مطعم' : 'عميل'}
                                            </span>
                                            <span className={`text-xs px-2 py-0.5 rounded ${c.status === 'blocked' ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                                                {c.status === 'blocked' ? 'محظور' : 'نشط'}
                                            </span>
                                            <span className={`text-xs px-2 py-0.5 rounded font-bold ${(c.ratingCount || 0) > 0 && (c.ratingAvg ?? 5) < 3.5 ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/15 text-amber-300'}`}>
                                                ⭐ {(c.ratingAvg ?? 5).toFixed(1)} ({c.ratingCount ?? 0})
                                                {(c.ratingCount || 0) > 0 && (c.ratingAvg ?? 5) < 3.5 ? ' ⚠️' : ''}
                                            </span>
                                        </div>
                                        <div className="text-xs text-slate-400 mt-1">
                                            {c.phone} • إجمالي: {c.orderStats?.total ?? 0} • مكتمل: {c.orderStats?.delivered ?? 0} • ملغي: {c.orderStats?.cancelled ?? 0}
                                        </div>
                                    </div>
                                    <div>
                                        {c.status === 'active' ? (
                                            <button
                                                onClick={() => handleCustomerStatus(c._id, 'blocked')}
                                                className="px-3 py-1.5 rounded-xl bg-red-500/20 text-red-300 text-xs font-bold"
                                            >
                                                🚫 حظر الحساب
                                            </button>
                                        ) : (
                                            <button
                                                onClick={() => handleCustomerStatus(c._id, 'active')}
                                                className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
                                            >
                                                ✅ فك الحظر
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                )}
                {!loading && tab === 'disputes' && (
                    <div className="space-y-3">
                        {disputes.length === 0 ? (
                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-slate-400">
                                لا توجد بلاغات أو شكاوى حالياً ✅
                            </div>
                        ) : (
                            disputes.map((d) => (
                                <div key={d._id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-xs px-2 py-1 rounded bg-slate-800 text-amber-400 font-bold">{d.orderCode}</span>
                                            <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                                                {d.reportedByRole === 'rider' ? 'من طيّار' : 'من عميل'}: {d.reporterName} ({d.reporterPhone})
                                            </span>
                                        </div>
                                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${d.status === 'open' ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                                            {d.status === 'open' ? 'مفتوح' : 'تم الحل'}
                                        </span>
                                    </div>
                                    <div className="text-sm text-white">{d.reason}</div>
                                    {d.status === 'open' && (
                                        <div className="flex gap-2 pt-1">
                                            <button
                                                onClick={() => handleResolveDispute(d._id, false)}
                                                className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
                                            >
                                                ✅ تم الحل
                                            </button>
                                            <button
                                                onClick={() => handleResolveDispute(d._id, true)}
                                                className="px-3 py-1.5 rounded-xl bg-red-500/20 text-red-300 text-xs font-bold"
                                            >
                                                ❌ إلغاء الأوردر وحل البلاغ
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                )}
                {!loading && tab === 'merchants' && (
                    <div className="grid md:grid-cols-3 gap-6">
                        <form onSubmit={handleCreateMerchant} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
                            <h2 className="font-bold text-sm text-emerald-400">+ إضافة مطعم / صيدلية / محل</h2>
                            <input required value={mName} onChange={(e) => setMName(e.target.value)} placeholder="اسم المحل *" className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs" />
                            <select value={mCategory} onChange={(e) => setMCategory(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                                <option value="restaurant">مطعم</option>
                                <option value="pharmacy">صيدلية</option>
                                <option value="supermarket">سوبر ماركت</option>
                                <option value="cafe">كافيه</option>
                            </select>
                            <input required value={mPhone} onChange={(e) => setMPhone(e.target.value)} placeholder="موبايل المحل (للدخول) *" className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs" />
                            <input required value={mPin} onChange={(e) => setMPin(e.target.value)} placeholder="PIN المحل (مثال: 1234) *" className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs" />
                            <input
                                required
                                value={mAddress}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    const parsed = parseCoordsFromMapLink(val);
                                    if (parsed) {
                                        setMAddress(parsed.label);
                                        setMCoords({ lat: parsed.lat, lng: parsed.lng });
                                        setMPlaceSuggestions([]);
                                    } else {
                                        setMAddress(val);
                                        setMPlaceSuggestions(searchLocalAswanPlaces(val));
                                    }
                                }}
                                placeholder="عنوان المحل أو الصق رابط Google Maps *"
                                className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                            />
                            {mPlaceSuggestions.length > 0 && (
                                <div className="bg-slate-950 border border-emerald-500/40 rounded-xl overflow-hidden divide-y divide-slate-800">
                                    {mPlaceSuggestions.map((p, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => {
                                                setMAddress(p.name);
                                                setMCoords({ lat: p.lat, lng: p.lng });
                                                setMPlaceSuggestions([]);
                                            }}
                                            className="w-full text-right px-3 py-1.5 text-xs text-emerald-300 hover:bg-slate-800"
                                        >
                                            📍 {p.name}
                                        </button>
                                    ))}
                                </div>
                            )}
                            {mCoords && (
                                <div className="text-[11px] text-emerald-400 font-mono">
                                    ✅ لوكيشن المحل محدد بدقة ({mCoords.lat}, {mCoords.lng})
                                </div>
                            )}
                            <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs">حفظ وإضافة المحل</button>
                        </form>
                        <div className="md:col-span-2 space-y-3">
                            <div className="flex items-center justify-between bg-slate-900 border border-emerald-500/30 rounded-2xl p-3">
                                <div className="text-xs text-slate-300 font-bold">
                                    🔔 تذكير يومي تلقائي الساعة 11:00 ص (أو إرسال فوري الآن):
                                </div>
                                <button
                                    type="button"
                                    disabled={merchantActionBusy}
                                    onClick={async () => {
                                        setMerchantActionBusy(true);
                                        try {
                                            const res = await adminFetch('/merchants/remind-open', { method: 'POST' });
                                            setErrorMsg(null);
                                            window.alert(res.message || 'تم إرسال التذكير للمطاعم ✅');
                                        } catch (err: unknown) {
                                            setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال التذكير');
                                        } finally {
                                            setMerchantActionBusy(false);
                                        }
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shrink-0"
                                >
                                    🔔 تذكير كل المطاعم الآن
                                </button>
                            </div>
                            <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-4 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="text-xs font-black text-amber-400">📣 إرسال إشعار جماعي (FCM Push)</div>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setPushTarget('customers')}
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                                pushTarget === 'customers'
                                                    ? 'bg-amber-500 text-slate-950'
                                                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                            }`}
                                        >
                                            👥 العملاء
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPushTarget('riders')}
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                                pushTarget === 'riders'
                                                    ? 'bg-amber-500 text-slate-950'
                                                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                            }`}
                                        >
                                            🏍️ الكباتن
                                        </button>
                                    </div>
                                </div>
                                <div className="grid sm:grid-cols-2 gap-2">
                                    <input
                                        value={pushTitle}
                                        onChange={(e) => setPushTitle(e.target.value)}
                                        placeholder={pushTarget === 'riders' ? 'عنوان إشعار الكباتن (مثال: خلّي بالك على نفسك يا كابتن 🌧️)' : 'عنوان الإشعار (مثال: 🧇 سويت علي فاتح الآن في أسوان!)'}
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    />
                                    <input
                                        value={pushBody}
                                        onChange={(e) => setPushBody(e.target.value)}
                                        placeholder={pushTarget === 'riders' ? 'نص الإشعار للكباتن...' : 'نص الإشعار (مثال: كريب ووافل وسموزي يوصلك في دقايق)'}
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    />
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    {pushResultMsg ? (
                                        <span className="text-[11px] text-emerald-400 font-bold">{pushResultMsg}</span>
                                    ) : (
                                        <span className="text-[11px] text-slate-400">
                                            {pushTarget === 'riders'
                                                ? 'يُرسل فوراً لكل الكباتن المثبّتين تطبيق SARH Go Captain ومفعّلين الإشعارات'
                                                : 'يُرسل فقط للعملاء المثبّتين تطبيق SARH Go ومفعّلين الإشعارات'}
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        disabled={pushSending || !pushTitle.trim() || !pushBody.trim()}
                                        onClick={async () => {
                                            setPushSending(true);
                                            setPushResultMsg(null);
                                            try {
                                                const res = await adminFetch('/broadcast-push', {
                                                    method: 'POST',
                                                    body: JSON.stringify({ title: pushTitle, body: pushBody, target: pushTarget })
                                                });
                                                setPushResultMsg(res.message || 'تم الإرسال ✅');
                                                setPushTitle('');
                                                setPushBody('');
                                            } catch (err: unknown) {
                                                setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال الإشعار');
                                            } finally {
                                                setPushSending(false);
                                            }
                                        }}
                                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs disabled:opacity-50"
                                    >
                                        {pushSending ? 'جارٍ الإرسال...' : '🚀 إرسال الإشعار الآن'}
                                    </button>
                                </div>
                            </div>

                            <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="font-bold text-sm text-emerald-300">💬 إرسال ترحيب واتساب مجاني من البوت (نافذة 24 ساعة — 0 ج.م)</div>
                                </div>
                                <textarea
                                    rows={4}
                                    value={waBroadcastMsg}
                                    onChange={(e) => setWaBroadcastMsg(e.target.value)}
                                    placeholder="اكتب رسالة الترحيب للعملاء داخل نافذة الـ 24 ساعة..."
                                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                />
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    {waBroadcastResult ? (
                                        <span className="text-[11px] text-emerald-400 font-bold">{waBroadcastResult}</span>
                                    ) : (
                                        <span className="text-[11px] text-slate-400">يُرسل مجاناً فقط للعملاء الذين تواصلوا مع البوت خلال آخر 24 ساعة</span>
                                    )}
                                    <button
                                        type="button"
                                        disabled={waBroadcastSending || !waBroadcastMsg.trim()}
                                        onClick={async () => {
                                            setWaBroadcastSending(true);
                                            setWaBroadcastResult(null);
                                            try {
                                                const res = await adminFetch('/broadcast-whatsapp', {
                                                    method: 'POST',
                                                    body: JSON.stringify({ message: waBroadcastMsg })
                                                });
                                                setWaBroadcastResult(res.message || 'تم الإرسال ✅');
                                            } catch (err: unknown) {
                                                setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال رسالة الواتساب');
                                            } finally {
                                                setWaBroadcastSending(false);
                                            }
                                        }}
                                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs disabled:opacity-50"
                                    >
                                        {waBroadcastSending ? 'جارٍ الإرسال...' : '💬 إرسال ترحيب واتساب مجاني'}
                                    </button>
                                </div>
                            </div>

                            <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="font-bold text-sm text-indigo-300">⚡ إطلاق رحلة محاكاة للكباتن (معزولة عن الإحصائيات)</div>
                                    <div className="flex items-center gap-1.5">
                                        {([5, 10, 15, 30] as const).map((sec) => (
                                            <button
                                                key={sec}
                                                type="button"
                                                onClick={() => setSimDuration(sec)}
                                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                                                    simDuration === sec
                                                        ? 'bg-indigo-500 text-white'
                                                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                                }`}
                                            >
                                                {sec} ثواني
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="grid sm:grid-cols-3 gap-2">
                                    <input
                                        value={simMerchant}
                                        onChange={(e) => setSimMerchant(e.target.value)}
                                        placeholder="اسم المحل / الطلب (اختياري)"
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    />
                                    <input
                                        value={simPickup}
                                        onChange={(e) => setSimPickup(e.target.value)}
                                        placeholder="عنوان الاستلام (اختياري)"
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    />
                                    <input
                                        value={simDropoff}
                                        onChange={(e) => setSimDropoff(e.target.value)}
                                        placeholder="عنوان التسليم (اختياري)"
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    />
                                    <select
                                        value={simServiceType}
                                        onChange={(e) => setSimServiceType(e.target.value as 'errand' | 'restaurant' | 'ride')}
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    >
                                        <option value="errand">طلب خاص</option>
                                        <option value="restaurant">مطعم</option>
                                        <option value="ride">مشوار</option>
                                    </select>
                                    <input
                                        type="number"
                                        value={simFee}
                                        onChange={(e) => setSimFee(e.target.value)}
                                        placeholder="أجر التوصيل (30 ج.م)"
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    />
                                    <input
                                        type="number"
                                        value={simAmount}
                                        onChange={(e) => setSimAmount(e.target.value)}
                                        placeholder="قيمة الأوردر (0 ج.م)"
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    />
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={simDistance}
                                        onChange={(e) => setSimDistance(e.target.value)}
                                        placeholder="المسافة كم (2.8)"
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    />
                                    <input
                                        value={simNotes}
                                        onChange={(e) => setSimNotes(e.target.value)}
                                        placeholder="ملاحظات للطلب (اختياري)"
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    />
                                    <select
                                        value={simTargetRiderId}
                                        onChange={(e) => setSimTargetRiderId(e.target.value)}
                                        className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                                    >
                                        <option value="">🎯 كل الكباتن المتاحين</option>
                                        {riders.map((r) => (
                                            <option key={r._id} value={r._id}>
                                                كابتن: {r.name} ({r.phone})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    {simResultMsg ? (
                                        <span className="text-[11px] text-emerald-400 font-bold">{simResultMsg}</span>
                                    ) : (
                                        <span className="text-[11px] text-slate-400">تظهر كرحلة حقيقية وعند القبول تكتب «تم القبول من كابتن آخر» مع تسجيل المشاهدات</span>
                                    )}
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                try {
                                                    const res = await adminFetch('/simulated-order-logs');
                                                    setSimLogs(res.logs || []);
                                                } catch {}
                                            }}
                                            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
                                        >
                                            🔄 تحديث المشاهدات
                                        </button>
                                        <button
                                            type="button"
                                            disabled={simBusy}
                                            onClick={async () => {
                                                setSimBusy(true);
                                                setSimResultMsg(null);
                                                try {
                                                    const res = await adminFetch('/simulated-order', {
                                                        method: 'POST',
                                                        body: JSON.stringify({
                                                            durationSeconds: simDuration,
                                                            merchantName: simMerchant,
                                                            pickupAddress: simPickup,
                                                            dropoffAddress: simDropoff,
                                                            serviceType: simServiceType,
                                                            deliveryFee: Number(simFee) || 30,
                                                            orderAmount: Number(simAmount) || 0,
                                                            distanceKm: Number(simDistance) || 2.8,
                                                            notes: simNotes,
                                                            targetRiderId: simTargetRiderId || undefined
                                                        })
                                                    });
                                                    setSimResultMsg(res.message || 'تم الإطلاق ✅');
                                                    const logsRes = await adminFetch('/simulated-order-logs');
                                                    setSimLogs(logsRes.logs || []);
                                                } catch (err: unknown) {
                                                    setErrorMsg(err instanceof Error ? err.message : 'تعذر إطلاق الرحلة');
                                                } finally {
                                                    setSimBusy(false);
                                                }
                                            }}
                                            className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs disabled:opacity-50"
                                        >
                                            {simBusy ? 'جارٍ الإطلاق...' : `⚡ إطلاق (${simDuration}ث)`}
                                        </button>
                                    </div>
                                </div>
                                {simLogs.length > 0 && (
                                    <div className="space-y-1.5 pt-2 border-t border-slate-800">
                                        {simLogs.slice(0, 5).map((l) => (
                                            <div key={l.id} className="text-[11px] bg-slate-950/70 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                                                <span className="font-bold text-slate-200">
                                                    {l.orderCode} ({l.durationSeconds}ث) • رنّ: {l.notifiedCount}
                                                </span>
                                                <span className="text-emerald-400 font-bold">
                                                    👁️ شافوها: {l.viewers.length} {l.viewers.length > 0 ? `(${l.viewers.map((v) => v.name).join('، ')})` : ''}
                                                    {l.clickers.length > 0 ? ` | 👆 ضغطوا قبول: ${l.clickers.map((c) => c.name).join('، ')}` : ''}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {merchants.map((m) => (
                                <div key={m._id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
                                    <div>
                                        <div className="font-bold text-sm flex flex-wrap items-center gap-2">
                                            <span>{m.name} <span className="text-xs text-slate-400">({m.category})</span></span>
                                            <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">
                                                ⭐ {(m.ratingAvg ?? 5).toFixed(1)} ({m.ratingCount ?? 0})
                                            </span>
                                            {(m.delayStrikes || 0) > 0 && (
                                                <span className="text-[11px] px-2 py-0.5 rounded bg-red-500/20 text-red-300 font-bold">
                                                    ⚠️ تأخيرات: {m.delayStrikes}
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-xs text-slate-400 mt-1">{m.phone} • {m.address} • {m.menu?.length || 0} صنف</div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            disabled={merchantActionBusy}
                                            onClick={async () => {
                                                setMerchantActionBusy(true);
                                                try {
                                                    await adminFetch(`/merchants/${m._id}`, {
                                                        method: 'PATCH',
                                                        body: JSON.stringify({ isActive: m.isActive === false ? true : false })
                                                    });
                                                    await loadOverview();
                                                } catch (err: unknown) {
                                                    setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث حالة المحل');
                                                } finally {
                                                    setMerchantActionBusy(false);
                                                }
                                            }}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                                                m.isActive === false
                                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                            }`}
                                        >
                                            {m.isActive === false ? '▶️ تشغيل' : '⏸️ إيقاف'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditMerchantModal(m);
                                                setEditMName(m.name);
                                                setEditMPhone(m.phone);
                                                setEditMAddress(m.address);
                                            }}
                                            className="px-3 py-1.5 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 text-xs font-bold"
                                        >
                                            ✏️ تعديل
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setBulkMenuModal(m);
                                                setBulkMenuText(m.menu && m.menu.length > 0 ? JSON.stringify(m.menu, null, 2) : '');
                                            }}
                                            className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-bold"
                                        >
                                            📋 استيراد منيو
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleResetPin('merchant', m._id, m.name)}
                                            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold"
                                        >
                                            🔑 PIN
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setDeleteMerchantModal(m)}
                                            className="px-3 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-bold"
                                        >
                                            🗑️ حذف
                                        </button>
                                        <Link href="/riders/merchant" className="px-3 py-1.5 rounded-xl bg-slate-800 text-emerald-400 text-xs font-bold">
                                            شاشة المحل
                                        </Link>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 mt-6">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="font-black text-sm text-orange-400">📋 ردود استبيان مطاعم أسوان (/aswan-merchants)</h3>
                                    <p className="text-[11px] text-slate-400">إجمالي الردود المحملة: {merchantSurveys.length}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLoadingSurveys(true);
                                        adminFetch('/merchant-surveys')
                                            .then((d) => setMerchantSurveys(Array.isArray(d?.surveys) ? d.surveys : []))
                                            .catch(() => {})
                                            .finally(() => setLoadingSurveys(false));
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-black"
                                >
                                    {loadingSurveys ? 'جارٍ التحميل...' : '🔄 تحميل ردود الاستبيان'}
                                </button>
                            </div>
                            {merchantSurveys.length === 0 ? (
                                <p className="text-xs text-slate-400">اضغط «تحميل ردود الاستبيان» لعرض أحدث ردود أصحاب المطاعم.</p>
                            ) : (
                                <div className="space-y-2">
                                    {merchantSurveys.map((s) => (
                                        <div key={s._id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="font-black text-white text-sm">🏪 {s.businessName} {s.area ? `(${s.area})` : ''}</span>
                                                <span className="font-mono text-emerald-400 font-bold" dir="ltr">{s.phone}</span>
                                            </div>
                                            {s.mainPain && <div className="text-slate-300">💢 المشكلة: {s.mainPain}</div>}
                                            {s.hasOwnRiders && <div className="text-slate-300">🏍️ الطيّارين: {s.hasOwnRiders}</div>}
                                            {s.topFeature && <div className="text-slate-300">⭐ أهم ميزة: {s.topFeature}</div>}
                                            {s.wantFreeMenu && <div className="text-emerald-300 font-bold">📋 المنيو المجاني: {s.wantFreeMenu}</div>}
                                            {s.notes && <div className="text-amber-300">📝 ملاحظة: {s.notes}</div>}
                                            <div className="text-[10px] text-slate-500 font-mono">{new Date(s.createdAt).toLocaleString('ar-EG')}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
            {!loading && tab === 'analytics' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-2xl p-4">
                        <div>
                            <h2 className="font-black text-base text-emerald-400">📊 تحليلات سلوك العملاء (SARH Go Funnel)</h2>
                            <p className="text-xs text-slate-400">متابعة الزيارات والنقرات وأماكن التوقف بدون أي تتبع خارجي (حذف تلقائي بعد 30 يوم)</p>
                        </div>
                        <div className="flex items-center gap-2">
                            {[1, 7, 30].map((d) => (
                                <button
                                    key={d}
                                    type="button"
                                    onClick={() => {
                                        setAnalyticsDays(d);
                                        setLoadingAnalytics(true);
                                        adminFetch(`/analytics?days=${d}`)
                                            .then((res) => setAnalyticsData(res))
                                            .catch(() => {})
                                            .finally(() => setLoadingAnalytics(false));
                                    }}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${analyticsDays === d ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
                                >
                                    {d === 1 ? 'آخر 24 ساعة' : `آخر ${d} أيام`}
                                </button>
                            ))}
                        </div>
                    </div>

                    {loadingAnalytics && <div className="text-center py-8 text-slate-400 text-sm">جارٍ تحميل التحليلات...</div>}

                    {!loadingAnalytics && analyticsData && (
                        <>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                                    <div className="text-xs text-slate-400">زوار فريدون (Sessions)</div>
                                    <div className="text-2xl font-black text-white mt-1">{analyticsData.uniqueVisitors}</div>
                                </div>
                                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                                    <div className="text-xs text-slate-400">إجمالي الحركات والنقرات</div>
                                    <div className="text-2xl font-black text-emerald-400 mt-1">{analyticsData.totalEvents}</div>
                                </div>
                                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                                    <div className="text-xs text-slate-400">فتحوا منيو مطعم</div>
                                    <div className="text-2xl font-black text-amber-400 mt-1">{analyticsData.funnel?.merchant_open?.uniqueSessions || 0}</div>
                                </div>
                                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                                    <div className="text-xs text-slate-400">أضافوا أصناف للسلة</div>
                                    <div className="text-2xl font-black text-blue-400 mt-1">{analyticsData.funnel?.cart_add?.uniqueSessions || 0}</div>
                                </div>
                            </div>

                            <div className="grid md:grid-cols-2 gap-4">
                                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                                    <h3 className="text-sm font-black text-amber-400">📄 أكثر الصفحات زيارة</h3>
                                    {analyticsData.topPages.length === 0 ? (
                                        <div className="text-xs text-slate-500">لا توجد زيارات مسجلة بعد</div>
                                    ) : (
                                        analyticsData.topPages.map((p) => (
                                            <div key={p.page} className="flex items-center justify-between text-xs p-2 rounded-xl bg-slate-950 border border-slate-800">
                                                <span className="font-mono text-slate-200">{p.page}</span>
                                                <span className="text-emerald-400 font-bold">{p.views} زيارة ({p.uniqueVisitors} زائر)</span>
                                            </div>
                                        ))
                                    )}
                                </div>

                                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2.5">
                                    <h3 className="text-sm font-black text-blue-400">🌐 مصادر الزوار</h3>
                                    {analyticsData.topSources.length === 0 ? (
                                        <div className="text-xs text-slate-500">لا توجد بيانات بعد</div>
                                    ) : (
                                        analyticsData.topSources.map((s) => (
                                            <div key={s.source} className="flex items-center justify-between text-xs p-2 rounded-xl bg-slate-950 border border-slate-800">
                                                <span className="font-bold text-slate-200">{s.source}</span>
                                                <span className="text-amber-400 font-bold">{s.visitors} زائر ({s.views} مشاهدة)</span>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-2">
                                <h3 className="text-sm font-black text-emerald-400">⚡ آخر 30 حركة حية للعملاء</h3>
                                <div className="max-h-72 overflow-y-auto space-y-1.5">
                                    {analyticsData.recentEvents.map((ev) => (
                                        <div key={ev._id} className="flex flex-wrap items-center justify-between gap-2 text-[11px] p-2 rounded-xl bg-slate-950 border border-slate-800">
                                            <div className="flex items-center gap-2">
                                                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold">{ev.event}</span>
                                                <span className="text-white font-bold">{ev.label || ev.page}</span>
                                                <span className="text-slate-500">({ev.source})</span>
                                            </div>
                                            <span className="text-slate-400 font-mono">{new Date(ev.createdAt).toLocaleTimeString('ar-EG')}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}
                </div>
            )}

            {!loading && tab === 'whatsapp' && (
                <div className="max-w-5xl mx-auto mt-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-4">
                        <div>
                            <h2 className="font-black text-base text-green-400">💬 سجل رسائل وصور بوت الواتساب (آخر 30 يوم)</h2>
                            <p className="text-xs text-slate-400 mt-0.5">يعرض كل الرسائل الواردة من العملاء/المطاعم والصادرة من البوت تلقائياً.</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                value={waSearch}
                                onChange={(e) => setWaSearch(e.target.value)}
                                placeholder="بحث بالرقم أو الاسم أو النص..."
                                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white w-52"
                            />
                            <button
                                onClick={() => {
                                    setLoadingWaLogs(true);
                                    adminFetch(`/whatsapp-logs?q=${encodeURIComponent(waSearch)}`)
                                        .then((d) => setWaLogs(Array.isArray(d?.logs) ? d.logs : []))
                                        .catch(() => {})
                                        .finally(() => setLoadingWaLogs(false));
                                }}
                                className="px-3.5 py-2 rounded-xl bg-green-500 hover:bg-green-400 text-slate-950 text-xs font-black"
                            >
                                🔄 تحديث
                            </button>
                        </div>
                    </div>

                    {loadingWaLogs ? (
                        <div className="text-center py-12 text-slate-400 text-sm">جارٍ تحميل سجل رسائل البوت...</div>
                    ) : waLogs.length === 0 ? (
                        <div className="text-center py-12 bg-slate-900 border border-slate-800 rounded-2xl text-slate-400 text-sm">
                            لا توجد رسائل مسجلة بعد — أي رسالة جديدة واردة أو صادرة ستظهر هنا فوراً.
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {waLogs.map((m) => (
                                <div
                                    key={m._id}
                                    className={`rounded-2xl p-4 border ${
                                        m.direction === 'in'
                                            ? 'bg-emerald-950/30 border-emerald-500/30'
                                            : 'bg-amber-950/20 border-amber-500/30'
                                    }`}
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                        <div className="flex items-center gap-2 text-xs">
                                            <span
                                                className={`px-2 py-0.5 rounded-lg font-black ${
                                                    m.direction === 'in'
                                                        ? 'bg-emerald-500/20 text-emerald-300'
                                                        : 'bg-amber-500/20 text-amber-300'
                                                }`}
                                            >
                                                {m.direction === 'in' ? '📥 وارد' : '📤 صادر من البوت'}
                                            </span>
                                            <span className="font-mono font-bold text-white" dir="ltr">{m.phone || '—'}</span>
                                            {m.contactName && <span className="text-slate-300 font-bold">({m.contactName})</span>}
                                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-mono">{m.messageType}</span>
                                        </div>
                                        <span className="text-[11px] text-slate-400 font-mono">
                                            {new Date(m.createdAt).toLocaleString('ar-EG')}
                                        </span>
                                    </div>
                                    <p className="text-sm text-slate-100 whitespace-pre-wrap leading-relaxed">{m.body || '(بدون نص)'}</p>
                                    {m.mediaId && (
                                        <div className="mt-3">
                                            {waMediaUrls[m.mediaId] ? (
                                                m.messageType === 'image' ? (
                                                    <img
                                                        src={waMediaUrls[m.mediaId]}
                                                        alt="صورة واتساب"
                                                        className="max-w-xs max-h-72 rounded-xl border border-slate-700 object-contain bg-slate-950"
                                                    />
                                                ) : (
                                                    <a
                                                        href={waMediaUrls[m.mediaId]}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-500/20 text-blue-300 text-xs font-bold"
                                                    >
                                                        📎 فتح المرفق
                                                    </a>
                                                )
                                            ) : (
                                                <button
                                                    disabled={loadingMediaId === m.mediaId}
                                                    onClick={async () => {
                                                        if (!m.mediaId) return;
                                                        setLoadingMediaId(m.mediaId);
                                                        try {
                                                            const token = localStorage.getItem('sarh_token') || '';
                                                            const res = await fetch(`${API_BASE}/riders/admin/whatsapp-media/${m.mediaId}`, {
                                                                headers: { Authorization: `Bearer ${token}` }
                                                            });
                                                            if (!res.ok) throw new Error('failed');
                                                            const blob = await res.blob();
                                                            const url = URL.createObjectURL(blob);
                                                            setWaMediaUrls((prev) => ({ ...prev, [m.mediaId!]: url }));
                                                        } catch {
                                                            window.alert('تعذر تحميل الصورة من Meta (قد تكون منتهية الصلاحية)');
                                                        } finally {
                                                            setLoadingMediaId(null);
                                                        }
                                                    }}
                                                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-bold border border-slate-700"
                                                >
                                                    {loadingMediaId === m.mediaId ? 'جارٍ التحميل...' : '🖼️ عرض الصورة / المرفق'}
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {!loading && tab === 'places' && (
                <div className="max-w-5xl mx-auto mt-6 grid md:grid-cols-2 gap-6">
                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                        <h2 className="font-bold text-sm text-amber-400">📍 اقتراحات وملاحظات العملاء والكباتن ({placeSuggestions.length})</h2>
                        {placeSuggestions.length === 0 ? (
                            <p className="text-xs text-slate-400">لا توجد اقتراحات أماكن بعد.</p>
                        ) : placeSuggestions.map((p) => (
                            <div key={p._id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-white">{p.name}</span>
                                    <span className={`px-2 py-0.5 rounded font-bold ${p.status === 'approved' ? 'bg-emerald-500/20 text-emerald-300' : p.status === 'rejected' ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'}`}>
                                        {p.status === 'approved' ? 'معتمد ✅' : p.status === 'rejected' ? 'مرفوض' : 'بانتظار المراجعة'}
                                    </span>
                                </div>
                                {p.note && <div className="text-slate-300">{p.note}</div>}
                                <div className="text-[11px] text-slate-400">
                                    {p.submittedByRole === 'rider' ? 'كابتن' : 'عميل'} {p.submittedByPhone ? `(${p.submittedByPhone})` : ''}
                                    {p.lat && p.lng ? ` • (${p.lat.toFixed(4)}, ${p.lng.toFixed(4)})` : ''}
                                </div>
                                {p.status === 'pending' && (
                                    <div className="flex gap-2 pt-1">
                                        <button onClick={() => handleUpdatePlaceStatus(p._id, 'approved')} className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold">
                                            ✅ اعتماد وإضافة للخريطة
                                        </button>
                                        <button onClick={() => handleUpdatePlaceStatus(p._id, 'rejected')} className="px-3 py-1 rounded-lg bg-red-500/20 text-red-300 font-bold">
                                            رفض
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
                        <h2 className="font-bold text-sm text-blue-400">🔍 أكتر الأماكن اللي الناس بتبحث عنها ({placeSearchLogs.length})</h2>
                        {placeSearchLogs.length === 0 ? (
                            <p className="text-xs text-slate-400">لم تُسجّل عمليات بحث بعد.</p>
                        ) : placeSearchLogs.map((l) => (
                            <div key={l._id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs">
                                <div>
                                    <span className="font-bold text-white">{l.query}</span>
                                    <span className={`mx-2 text-[10px] px-2 py-0.5 rounded font-bold ${l.foundInLocal ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/20 text-red-300'}`}>
                                        {l.foundInLocal ? 'موجود ✅' : 'مفقود ❌'}
                                    </span>
                                </div>
                                <span className="font-mono text-amber-400 font-bold">×{l.hitsCount}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            {riderDocsModal && (
                <div
                    onClick={() => setRiderDocsModal(null)}
                    className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 overflow-y-auto"
                >
                    <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-3xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="font-black text-amber-400 text-sm">🪪 مستندات الكابتن: {riderDocsModal.name} ({riderDocsModal.phone})</h3>
                            <button onClick={() => setRiderDocsModal(null)} className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs">✕</button>
                        </div>
                        <div className="space-y-3 text-xs">
                            <div>
                                <div className="text-slate-400 mb-1">1) رخصة القيادة / بطاقة الرقم القومي:</div>
                                {riderDocsModal.idOrLicenseImage ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img src={riderDocsModal.idOrLicenseImage} alt="البطاقة" className="w-full max-h-60 object-contain rounded-xl border border-slate-700 bg-slate-950" />
                                ) : <div className="text-red-300">غير مرفوعة</div>}
                            </div>
                            <div>
                                <div className="text-slate-400 mb-1">2) رخصة الموتوسيكل:</div>
                                {riderDocsModal.vehicleLicenseImage ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img src={riderDocsModal.vehicleLicenseImage} alt="رخصة الموتوسيكل" className="w-full max-h-60 object-contain rounded-xl border border-slate-700 bg-slate-950" />
                                ) : <div className="text-red-300">غير مرفوعة</div>}
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {editMerchantModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-blue-500/40 p-5 space-y-3">
                        <h3 className="text-sm font-black text-blue-300">✏️ تعديل بيانات «{editMerchantModal.name}»</h3>
                        <input
                            value={editMName}
                            onChange={(e) => setEditMName(e.target.value)}
                            placeholder="اسم المحل"
                            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                        />
                        <input
                            value={editMPhone}
                            onChange={(e) => setEditMPhone(e.target.value)}
                            placeholder="رقم الموبايل"
                            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                        />
                        <input
                            value={editMAddress}
                            onChange={(e) => setEditMAddress(e.target.value)}
                            placeholder="العنوان"
                            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                        />
                        <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                                type="button"
                                disabled={merchantActionBusy}
                                onClick={async () => {
                                    setMerchantActionBusy(true);
                                    try {
                                        await adminFetch(`/merchants/${editMerchantModal._id}`, {
                                            method: 'PATCH',
                                            body: JSON.stringify({ name: editMName, phone: editMPhone, address: editMAddress })
                                        });
                                        setEditMerchantModal(null);
                                        await loadOverview();
                                    } catch (err: unknown) {
                                        setErrorMsg(err instanceof Error ? err.message : 'تعذر تعديل المحل');
                                    } finally {
                                        setMerchantActionBusy(false);
                                    }
                                }}
                                className="py-2.5 rounded-xl bg-blue-500 text-slate-950 font-black text-xs"
                            >
                                حفظ التعديلات
                            </button>
                            <button
                                type="button"
                                onClick={() => setEditMerchantModal(null)}
                                className="py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {bulkMenuModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-emerald-500/40 p-5 space-y-3">
                        <h3 className="text-sm font-black text-emerald-300">📋 استيراد منيو جماعي — «{bulkMenuModal.name}»</h3>
                        <p className="text-[11px] text-slate-400">
                            الصق مصفوفة JSON للأصناف (مثال: <code>[{`{"name":"بيتزا مارجريتا","price":170,"category":"بيتزا","description":"صوص طماطم وريحان وموزاريلا","imageUrl":"https://..."}`}]</code>) واضغط حفظ:
                        </p>
                        <textarea
                            rows={10}
                            dir="ltr"
                            value={bulkMenuText}
                            onChange={(e) => setBulkMenuText(e.target.value)}
                            placeholder='[{"name": "صنف", "price": 50, "category": "القسم"}]'
                            className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-emerald-200"
                        />
                        <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                                type="button"
                                disabled={merchantActionBusy}
                                onClick={async () => {
                                    setMerchantActionBusy(true);
                                    try {
                                        const parsed = JSON.parse(bulkMenuText);
                                        if (!Array.isArray(parsed)) throw new Error('يرجى لصق مصفوفة JSON صحيحة تبدأ بـ [ وتنتهي بـ ]');
                                        await adminFetch(`/merchants/${bulkMenuModal._id}`, {
                                            method: 'PATCH',
                                            body: JSON.stringify({ menu: parsed })
                                        });
                                        setBulkMenuModal(null);
                                        await loadOverview();
                                    } catch (err: unknown) {
                                        setErrorMsg(err instanceof Error ? err.message : 'صيغة JSON غير صالحة');
                                    } finally {
                                        setMerchantActionBusy(false);
                                    }
                                }}
                                className="py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
                            >
                                حفظ المنيو بالكامل
                            </button>
                            <button
                                type="button"
                                onClick={() => setBulkMenuModal(null)}
                                className="py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {deleteMerchantModal && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-red-500/40 p-5 space-y-4">
                        <h3 className="text-sm font-black text-red-300">🗑️ تأكيد حذف المحل</h3>
                        <p className="text-xs text-slate-300">
                            هل أنت متأكد من حذف «<strong>{deleteMerchantModal.name}</strong>» نهائياً؟
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                disabled={merchantActionBusy}
                                onClick={async () => {
                                    setMerchantActionBusy(true);
                                    try {
                                        await adminFetch(`/merchants/${deleteMerchantModal._id}`, { method: 'DELETE' });
                                        setDeleteMerchantModal(null);
                                        await loadOverview();
                                    } catch (err: unknown) {
                                        setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف المحل');
                                    } finally {
                                        setMerchantActionBusy(false);
                                    }
                                }}
                                className="py-2.5 rounded-xl bg-red-600 text-white font-black text-xs"
                            >
                                نعم، احذف نهائياً
                            </button>
                            <button
                                type="button"
                                onClick={() => setDeleteMerchantModal(null)}
                                className="py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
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
        </div>
    );
}
