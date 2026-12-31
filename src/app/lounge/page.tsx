// src/app/lounge/page.tsx
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import {
    Gamepad2, Car, Clock, Coffee, Play,
    PowerOff, Printer, AlertTriangle,
    X, Check, Plus, Minus, VolumeX, ShieldAlert,
    RefreshCw, Trash2, ShieldCheck, KeyRound,
    RotateCcw, DollarSign, History, Layers, Edit3,
    HelpCircle, Lock, Unlock, Calculator, LogOut,
    Wifi, WifiOff, CloudUpload, Download, MessageCircle, Copy, FileText, Users
} from 'lucide-react';
import { buildZReportWhatsAppUrl, formatZReportWhatsAppText, exportZReportPdf } from '@/lib/zReportWhatsapp';
import LoungeStaffPanel from '@/components/LoungeStaffPanel';
import { LoungeQrAlerts, RoomQrGalleryButton } from '@/components/LoungeQrAlerts';
import { Button } from '@/components/ui/Button';
import { SarhIcon } from '@/components/ui/Logo';
import SubscriptionModal from '@/components/SubscriptionModal';
import Winter2027Overlay, { isWinter2027Active } from '@/components/Winter2027Overlay';
import {
    clearFailedOps,
    getCurrentTenantKey,
    getTenantQueue,
    loadLoungeSnapshot,
    LoungeSnapshot,
    resetFailedOpsToPending,
    saveLoungeSnapshot
} from '@/lib/offlineDb';
import {
    exportOfflineBackupJson,
    flushOfflineQueue,
    isCachedSubscriptionStillValid,
    isNetworkOfflineError,
    LocalLoungeState,
    runOfflineAddCharge,
    runOfflineCloseShift,
    runOfflineDirectOrder,
    runOfflineOpenShift,
    runOfflineRefundRequest,
    runOfflineRemoveCharge,
    runOfflineStartSession,
    runOfflineStopSession,
    runOfflineSwitchMode
} from '@/lib/loungeOfflineEngine';

interface Room {
    _id: string;
    name: string;
    category?: string;
    icon?: string;
    billingMode?: 'ps' | 'hourly' | 'orders_only';
    minBillableMinutes?: number;
    deviceType: 'PS' | 'SIM';
    supportsPS4?: boolean;
    supportsPS5?: boolean;
    rates: {
        ps4Single: number;
        ps4Multi: number;
        ps5Single: number;
        ps5Multi: number;
        simPrice: number;
    };
    session?: {
        sessionId: string;
        sessionPin?: string | null;
        startTime: string;
        consoleType: 'PS4' | 'PS5' | 'SIM';
        targetMinutes: number;
        playMode: 'single' | 'multi';
        status: string;
        chargesCount: number;
        chargesTotal?: number;
        intervals?: Array<{
            playMode: 'single' | 'multi';
            startTime: string;
            endTime?: string | null;
            actualMins?: number;
            billedMins?: number;
            cost?: number;
        }>;
        charges?: any[];
    } | null;
}

interface ProductItem {
    _id?: string;
    id?: number | string;
    name: string;
    price: number;
    type: 'order' | 'penalty';
    isCountable: boolean;
    stock: number;
}

export default function LoungePosPage() {
    const router = useRouter();
    const [rooms, setRooms] = useState<Room[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeShift, setActiveShift] = useState<any>(null);
    const [cashierNameInput, setCashierNameInput] = useState('');
    const [openingCashInput, setOpeningCashInput] = useState('0');
    const [loggedInUser, setLoggedInUser] = useState<{ name: string; role: string } | null>(null);
    const isCashierAccount = loggedInUser?.role === 'TENANT_STAFF';
    const [currentTime, setCurrentTime] = useState(Date.now());

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            const rawUser = localStorage.getItem('sarh_user');
            const storedRole = localStorage.getItem('sarh_role') || '';
            const parsed = rawUser ? JSON.parse(rawUser) : null;
            const role = parsed?.role || storedRole;
            const name = parsed?.name || '';
            if (role || name) {
                setLoggedInUser({ name, role });
                if (role === 'TENANT_STAFF' && name) {
                    setCashierNameInput(name);
                }
            }
        } catch {
            // ignore storage parse errors
        }
    }, []);

    // حالة الاشتراك
    const [isBlocked, setIsBlocked] = useState(false);
    const [subStatus, setSubStatus] = useState('trial');
    const [daysLeft, setDaysLeft] = useState(7);
    const [showSubModal, setShowSubModal] = useState(false);

    // تشغيل جهاز
    const [startModalRoom, setStartModalRoom] = useState<Room | null>(null);
    const [simTargetMins, setSimTargetMins] = useState(30);
    const [psTargetMins, setPsTargetMins] = useState(0);
    const [isStartingRoom, setIsStartingRoom] = useState(false);
    const [isMutatingCharge, setIsMutatingCharge] = useState(false);
    // قفل شاشة كامل لمنع أي نقرات متكررة أثناء انتظار استجابة السيرفر
    const [isGlobalLoading, setIsGlobalLoading] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState('جارٍ معالجة الطلب وتحديث السيرفر...');

    // إدارة الجلسة النشطة
    const [activeManageRoom, setActiveManageRoom] = useState<Room | null>(null);
    const [roomCharges, setRoomCharges] = useState<any[]>([]);
    const [customChargeDesc, setCustomChargeDesc] = useState('');
    const [customChargePrice, setCustomChargePrice] = useState('');

    // أصناف الكافيتريا والمنيو
    const [cafeProducts, setCafeProducts] = useState<ProductItem[]>([]);

    // الكافيتريا (البيع المباشر)
    const [showCafeModal, setShowCafeModal] = useState(false);
    const [cafeCart, setCafeCart] = useState<any[]>([]);
    const [customCafeDesc, setCustomCafeDesc] = useState('');
    const [customCafePrice, setCustomCafePrice] = useState('');

    // الفاتورة والتقارير
    const [currentBill, setCurrentBill] = useState<any>(null);
    const [shiftReport, setShiftReport] = useState<any>(null);

    // تقفيل الوردية وجرد النقدية
    const [showCloseShiftModal, setShowCloseShiftModal] = useState(false);
    const [actualCashInput, setActualCashInput] = useState('');
    const [shiftNotes, setShiftNotes] = useState('');
    const [closingShiftLoading, setClosingShiftLoading] = useState(false);

    // لوحة المدير (التحقق عبر السيرفر بتوكن مؤقت محمي)
    const [showAdminPinModal, setShowAdminPinModal] = useState(false);
    const [adminPinInput, setAdminPinInput] = useState('');
    const [verifyingPin, setVerifyingPin] = useState(false);
    const [showAdminModal, setShowAdminModal] = useState(false);
    const [adminActiveTab, setAdminActiveTab] = useState<'rooms' | 'products' | 'refunds' | 'shifts' | 'pin'>('rooms');
    const [newAdminPin, setNewAdminPin] = useState('');
    const [shiftsHistory, setShiftsHistory] = useState<any[]>([]);

    // استعادة الرقم السري عبر كلمة مرور حساب المالك
    const [showForgotPinModal, setShowForgotPinModal] = useState(false);
    const [ownerPasswordForReset, setOwnerPasswordForReset] = useState('');
    const [newRecoveredPin, setNewRecoveredPin] = useState('');
    const [graceHoursLeft, setGraceHoursLeft] = useState(0);
    const [isImpersonating, setIsImpersonating] = useState(false);
    const isImpersonatingRef = useRef(false);
    const [tenantName, setTenantName] = useState('صَرْح LOUNGE');

    // نموذج إضافة وتعديل الغرف
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
    const [roomForm, setRoomForm] = useState({
        name: '',
        category: 'بلايستيشن',
        icon: '🎮',
        billingMode: 'ps' as 'ps' | 'hourly' | 'orders_only',
        minBillableMinutes: 0,
        deviceType: 'PS' as 'PS' | 'SIM',
        supportsPS4: true,
        supportsPS5: true,
        ps4Single: 25,
        ps4Multi: 35,
        ps5Single: 45,
        ps5Multi: 60,
        simPrice: 60
    });

    // نموذج إضافة وتعديل الأصناف
    const [editingProdId, setEditingProdId] = useState<string | null>(null);
    const [prodForm, setProdForm] = useState({
        name: '',
        price: '',
        type: 'order' as 'order' | 'penalty',
        isCountable: false,
        stock: '20'
    });

    const [pendingRefunds, setPendingRefunds] = useState<any[]>([]);
    const [processingRefundId, setProcessingRefundId] = useState<string | null>(null);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToast({ message, type });
        toastTimerRef.current = setTimeout(() => {
            setToast(null);
            toastTimerRef.current = null;
        }, 4000);
    };

    // حالة وضع الأوفلاين و PWA والمزامنة
    const [isOnline, setIsOnline] = useState(true);
    const [pendingOpsCount, setPendingOpsCount] = useState(0);
    const [failedOpsCount, setFailedOpsCount] = useState(0);
    const [isSyncingQueue, setIsSyncingQueue] = useState(false);
    const [syncBannerMsg, setSyncBannerMsg] = useState<string | null>(null);
    const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
    const [cachedSubObj, setCachedSubObj] = useState<LoungeSnapshot['subscription']>(null);
    const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
    const tenantKeyRef = useRef<string>('default');
    const latestStateRef = useRef<LocalLoungeState>({
        rooms: [],
        activeShift: null,
        cafeProducts: [],
        pendingRefunds: [],
        subscription: null,
        lastSyncedAt: null
    });

    latestStateRef.current = {
        rooms,
        activeShift,
        cafeProducts,
        pendingRefunds,
        subscription: cachedSubObj,
        lastSyncedAt
    };

    const applyLocalState = (next: LocalLoungeState) => {
        latestStateRef.current = next;
        setRooms(next.rooms);
        setActiveShift(next.activeShift);
        setCafeProducts(next.cafeProducts);
        setPendingRefunds(next.pendingRefunds);
        setCachedSubObj(next.subscription);
        setLastSyncedAt(next.lastSyncedAt);
    };

    const refreshQueueCounts = async () => {
        const ops = await getTenantQueue(tenantKeyRef.current);
        const pending = ops.filter((o) => o.status === 'pending').length;
        const failed = ops.filter((o) => o.status === 'failed').length;
        setPendingOpsCount(pending);
        setFailedOpsCount(failed);
        return { pending, failed };
    };

    const isCurrentlyImpersonating = () =>
        isImpersonatingRef.current ||
        (typeof window !== 'undefined' && Boolean(sessionStorage.getItem('sarh_impersonate_token')));

    const shouldUseOfflineMode = () => {
        if (isCurrentlyImpersonating()) return false;
        if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
        return !isOnline || pendingOpsCount > 0;
    };

    const applyCachedSubStatus = (sub: LoungeSnapshot['subscription']) => {
        if (!sub) return;
        const evaluated = isCachedSubscriptionStillValid(sub);
        setIsBlocked(evaluated.isBlocked);
        setSubStatus(evaluated.status);
        setDaysLeft(evaluated.daysLeft);
        setGraceHoursLeft(evaluated.graceHoursLeft);
    };

    const hydrateFromOfflineSnapshot = async () => {
        const snap = await loadLoungeSnapshot(tenantKeyRef.current);
        if (!snap) return false;
        applyLocalState({
            rooms: snap.rooms || [],
            activeShift: snap.activeShift || null,
            cafeProducts: snap.cafeProducts || [],
            pendingRefunds: snap.pendingRefunds || [],
            subscription: snap.subscription || null,
            lastSyncedAt: snap.lastSyncedAt || null
        });
        if (snap.subscription) {
            applyCachedSubStatus(snap.subscription);
        }
        return true;
    };

    // محرك الصوت
    const audioCtxRef = useRef<AudioContext | null>(null);
    const alarmsIntervalRef = useRef<{ [roomId: string]: NodeJS.Timeout }>({});
    const [mutedRooms, setMutedRooms] = useState<{ [roomId: string]: boolean }>({});

    const initAudio = () => {
        if (!audioCtxRef.current) {
            audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        if (audioCtxRef.current.state === 'suspended') {
            audioCtxRef.current.resume();
        }
    };

    const startBuzzer = (roomId: string) => {
        if (alarmsIntervalRef.current[roomId] || mutedRooms[roomId]) return;
        initAudio();

        alarmsIntervalRef.current[roomId] = setInterval(() => {
            if (!audioCtxRef.current) return;
            const osc = audioCtxRef.current.createOscillator();
            const gain = audioCtxRef.current.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(800, audioCtxRef.current.currentTime);
            gain.gain.setValueAtTime(0.4, audioCtxRef.current.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtxRef.current.currentTime + 0.4);
            osc.connect(gain);
            gain.connect(audioCtxRef.current.destination);
            osc.start();
            osc.stop(audioCtxRef.current.currentTime + 0.4);
        }, 1000);
    };

    const stopBuzzer = (roomId: string) => {
        if (alarmsIntervalRef.current[roomId]) {
            clearInterval(alarmsIntervalRef.current[roomId]);
            delete alarmsIntervalRef.current[roomId];
        }
        setMutedRooms(prev => ({ ...prev, [roomId]: true }));
    };

    // جلب البيانات وتوحيد المعرفات (مع دعم التخزين المحلي ومنع مسح البيانات عند انقطاع النت)
    const fetchLoungeData = async (options?: { forceServer?: boolean }) => {
        try {
            const tenantKey = tenantKeyRef.current;

            const impersonatingNow = isCurrentlyImpersonating();

            // لا تستبدل الحالة المحلية من السيرفر طالما يوجد عمليات أوفلاين لم تُزامن بعد
            if (!impersonatingNow && !options?.forceServer) {
                const { pending } = await refreshQueueCounts();
                if (pending > 0 || (typeof navigator !== 'undefined' && !navigator.onLine)) {
                    if (latestStateRef.current.rooms.length === 0) {
                        await hydrateFromOfflineSnapshot();
                    }
                    if (typeof navigator !== 'undefined' && !navigator.onLine) {
                        setIsOnline(false);
                    }
                    return;
                }
            }

            const [roomsResult, shiftResult, menuResult, refundsResult, subResult] = await Promise.allSettled([
                api.get('/lounge/rooms'),
                api.get('/lounge/shifts/current'),
                api.get('/lounge/products'),
                api.get('/lounge/refunds/pending'),
                api.get('/subscriptions/status')
            ]);

            // معالجة حالة الاشتراك دائماً أولاً حتى لو رجعت مسارات /lounge/* برمز 403 بعد انتهاء التجربة
            let nextSubObj: LoungeSnapshot['subscription'] = latestStateRef.current.subscription;
            if (subResult.status === 'fulfilled' && subResult.value.data?.data?.lounge) {
                const loungeSub = subResult.value.data.data.lounge;
                nextSubObj = {
                    isBlocked: Boolean(loungeSub.isBlocked),
                    status: loungeSub.status || 'trial',
                    expiresAt: loungeSub.expiresAt || null,
                    trialEndsAt: loungeSub.trialEndsAt || null,
                    graceEndsAt: loungeSub.graceEndsAt || null,
                    graceHoursLeft: Number(loungeSub.graceHoursLeft || 0)
                };
                setIsBlocked(Boolean(loungeSub.isBlocked));
                setSubStatus(loungeSub.status || 'trial');
                setGraceHoursLeft(Number(loungeSub.graceHoursLeft || 0));
                const endTarget = loungeSub.expiresAt || loungeSub.trialEndsAt;
                if (endTarget) {
                    const diff = new Date(endTarget).getTime() - Date.now();
                    setDaysLeft(Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24))));
                }
            }

            const loungeResults = [roomsResult, shiftResult, menuResult, refundsResult];
            const isPaymentBlockError = (reason: any) => {
                const status = reason?.response?.status;
                const data = reason?.response?.data;
                return (
                    status === 403 &&
                    (Boolean(data?.requiresPayment) ||
                        data?.code === 'LOUNGE_MODULE_LOCKED' ||
                        data?.code === 'TENANT_SUSPENDED')
                );
            };

            const blockedFailure = loungeResults.find(
                (r): r is PromiseRejectedResult => r.status === 'rejected' && isPaymentBlockError(r.reason)
            );

            if (blockedFailure || nextSubObj?.isBlocked) {
                setIsOnline(true);
                const errCode = blockedFailure?.reason?.response?.data?.code;
                const resolvedStatus =
                    errCode === 'TENANT_SUSPENDED'
                        ? 'suspended'
                        : (nextSubObj?.status && nextSubObj.status !== 'trial' && nextSubObj.status !== 'active'
                            ? nextSubObj.status
                            : 'expired');

                const blockedSub: LoungeSnapshot['subscription'] = {
                    isBlocked: true,
                    status: resolvedStatus,
                    expiresAt: nextSubObj?.expiresAt || null,
                    trialEndsAt: nextSubObj?.trialEndsAt || null,
                    graceEndsAt: nextSubObj?.graceEndsAt || null,
                    graceHoursLeft: 0
                };
                setIsBlocked(true);
                setSubStatus(resolvedStatus);
                setGraceHoursLeft(0);
                setDaysLeft(0);
                setCachedSubObj(blockedSub);
                latestStateRef.current = {
                    ...latestStateRef.current,
                    subscription: blockedSub
                };
                if (!impersonatingNow) {
                    saveLoungeSnapshot(tenantKey, latestStateRef.current).catch(() => null);
                }
                return;
            }

            const firstFailure = loungeResults.find(
                (r): r is PromiseRejectedResult => r.status === 'rejected'
            );
            if (firstFailure) {
                throw firstFailure.reason;
            }

            const roomsRes = (roomsResult as PromiseFulfilledResult<any>).value;
            const shiftRes = (shiftResult as PromiseFulfilledResult<any>).value;
            const menuRes = (menuResult as PromiseFulfilledResult<any>).value;
            const refundsRes = (refundsResult as PromiseFulfilledResult<any>).value;

            setIsOnline(true);

            const nextRooms = roomsRes.data?.data || [];
            const nextShift = shiftRes.data?.data || null;
            const nextProducts = (menuRes.data?.data || []).map((p: any) => ({ ...p, id: p._id || p.id }));
            const nextRefunds = refundsRes.data?.data || [];
            const syncedAt = new Date().toISOString();

            const freshState: LocalLoungeState = {
                rooms: nextRooms,
                activeShift: nextShift,
                cafeProducts: nextProducts,
                pendingRefunds: nextRefunds,
                subscription: nextSubObj,
                lastSyncedAt: syncedAt
            };
            applyLocalState(freshState);

            if (!impersonatingNow) {
                saveLoungeSnapshot(tenantKey, freshState).catch(() => null);
            }
        } catch (err: any) {
            if (isNetworkOfflineError(err)) {
                setIsOnline(false);
                if (latestStateRef.current.rooms.length === 0) {
                    await hydrateFromOfflineSnapshot();
                }
            } else {
                console.error('Lounge fetch error:', err);
            }
        } finally {
            setLoading(false);
        }
    };

    // مزامنة الطابور الأوفلاين مع السيرفر ثم تحديث الشاشة
    const syncAndRefresh = async (showFeedback = false) => {
        if (isCurrentlyImpersonating()) {
            await fetchLoungeData({ forceServer: true });
            return;
        }
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            setIsOnline(false);
            if (showFeedback) {
                setSyncBannerMsg('لا يوجد اتصال بالإنترنت حالياً — العمليات محفوظة بأمان محلياً.');
            }
            return;
        }

        const tenantKey = tenantKeyRef.current;
        setIsSyncingQueue(true);
        try {
            const summary = await flushOfflineQueue(tenantKey);
            const counts = await refreshQueueCounts();

            if (summary.networkFailed) {
                setIsOnline(false);
                if (showFeedback) {
                    setSyncBannerMsg('تعذر الوصول للسيرفر حالياً — سيتم إعادة المزامنة تلقائياً فور استقرار الاتصال.');
                }
                return;
            }

            setIsOnline(true);

            if (summary.syncedCount > 0 || summary.duplicateCount > 0) {
                const warnSuffix = summary.warnings.length > 0 ? ` (${summary.warnings[0]})` : '';
                setSyncBannerMsg(
                    `تمت مزامنة ${summary.syncedCount + summary.duplicateCount} عملية مع السيرفر بنجاح${warnSuffix}`
                );
                setTimeout(() => setSyncBannerMsg(null), 6000);
            } else if (showFeedback && counts.pending === 0 && counts.failed === 0) {
                setSyncBannerMsg('كل البيانات متزامنة ومحدثة مع السيرفر.');
                setTimeout(() => setSyncBannerMsg(null), 4000);
            }

            if (counts.pending === 0) {
                await fetchLoungeData({ forceServer: true });
            }
        } catch (err: any) {
            if (isNetworkOfflineError(err)) {
                setIsOnline(false);
            } else {
                console.error('Sync queue error:', err);
            }
        } finally {
            setIsSyncingQueue(false);
        }
    };

    const handleRetryFailedOps = async () => {
        const count = await resetFailedOpsToPending(tenantKeyRef.current);
        if (count > 0) {
            await refreshQueueCounts();
            await syncAndRefresh(true);
        }
    };

    const handleClearFailedOps = async () => {
        if (!confirm('هل تريد مسح العمليات المتعثرة فقط من الطابور؟ (يفضل تحميل نسخة احتياطية JSON أولاً)')) return;
        await clearFailedOps(tenantKeyRef.current);
        await refreshQueueCounts();
        await fetchLoungeData();
    };

    const handleInstallPwa = async () => {
        if (!deferredInstallPrompt) return;
        try {
            deferredInstallPrompt.prompt();
            await deferredInstallPrompt.userChoice;
        } finally {
            setDeferredInstallPrompt(null);
        }
    };

    const fetchShiftsHistory = async () => {
        try {
            const res = await api.get('/lounge/shifts/history');
            setShiftsHistory(res.data?.data || []);
        } catch {
            setShiftsHistory([]);
        }
    };

    useEffect(() => {
        const token = sessionStorage.getItem('sarh_impersonate_token') || localStorage.getItem('sarh_token');
        if (!token) {
            router.push('/login');
            return;
        }

        const impersonating = Boolean(sessionStorage.getItem('sarh_impersonate_token'));
        isImpersonatingRef.current = impersonating;
        if (impersonating) {
            setIsImpersonating(true);
        }

        try {
            const rawUser = localStorage.getItem('sarh_user');
            if (rawUser) {
                const parsedUser = JSON.parse(rawUser);
                const resolvedName = parsedUser?.tenantId?.name || parsedUser?.tenantName;
                if (typeof resolvedName === 'string' && resolvedName.trim()) {
                    setTenantName(resolvedName.trim());
                }
            }
        } catch {
            // تجاهل أي خطأ في قراءة اسم الصالة المحلي
        }

        tenantKeyRef.current = getCurrentTenantKey();
        localStorage.removeItem('sarh_lounge_pin');
        setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);

        const initBoot = async () => {
            if (!impersonating) {
                await hydrateFromOfflineSnapshot();
                const counts = await refreshQueueCounts();
                if (typeof navigator !== 'undefined' && !navigator.onLine) {
                    setIsOnline(false);
                    setLoading(false);
                    return;
                }
                if (counts.pending > 0) {
                    await syncAndRefresh(false);
                    setLoading(false);
                    return;
                }
            }
            await fetchLoungeData();
        };

        initBoot();

        const handleOnline = () => {
            setIsOnline(true);
            syncAndRefresh(false);
        };

        const handleOffline = () => {
            setIsOnline(false);
        };

        const handleBeforeInstallPrompt = (e: Event) => {
            e.preventDefault();
            setDeferredInstallPrompt(e);
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

        const timer = setInterval(() => {
            setCurrentTime(Date.now());
        }, 1000);

        // مزامنة تلقائية كل 15 ثانية (ترفع أي طابور معلق أولاً ثم تجلب أحدث البيانات عند الاتصال)
        const syncInterval = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
                if (typeof navigator !== 'undefined' && navigator.onLine) {
                    syncAndRefresh(false);
                }
            }
        }, 15000);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
            clearInterval(timer);
            clearInterval(syncInterval);
            Object.values(alarmsIntervalRef.current).forEach(clearInterval);
            if (audioCtxRef.current) {
                audioCtxRef.current.close().catch(() => null);
                audioCtxRef.current = null;
            }
        };
    }, []);

    // تشغيل/إيقاف صافرة انتهاء الوقت عبر useEffect بدلاً من استدعائها أثناء الـ render
    useEffect(() => {
        const activeRoomIds = new Set<string>();

        rooms.forEach((room) => {
            const session = room.session;
            if (!session) {
                // تحرير حالة الكتم تلقائياً بمجرد فراغ الغرفة حتى تعمل الصافرة للجلسة التالية
                if (alarmsIntervalRef.current[room._id]) {
                    clearInterval(alarmsIntervalRef.current[room._id]);
                    delete alarmsIntervalRef.current[room._id];
                }
                return;
            }

            activeRoomIds.add(room._id);
            if (session.targetMinutes > 0) {
                const startMs = new Date(session.startTime).getTime();
                const diffSecs = Math.max(0, Math.floor((currentTime - startMs) / 1000));
                if (diffSecs >= session.targetMinutes * 60 && !mutedRooms[room._id]) {
                    startBuzzer(room._id);
                }
            }
        });

        setMutedRooms((prev) => {
            let changed = false;
            const next = { ...prev };
            Object.keys(next).forEach((rid) => {
                if (!activeRoomIds.has(rid) && next[rid]) {
                    delete next[rid];
                    changed = true;
                }
            });
            return changed ? next : prev;
        });
    }, [rooms, currentTime, mutedRooms]);

    // فتح الوردية (أونلاين + أوفلاين)
    const handleStartShift = async (e: React.FormEvent) => {
        e.preventDefault();
        const cashierName = isCashierAccount
            ? (loggedInUser?.name?.trim() || 'كاشير الصالة')
            : cashierNameInput.trim();
        if (!cashierName) return;
        const openingCash = Math.max(0, Number(openingCashInput) || 0);

        const executeOffline = async () => {
            const { nextState } = await runOfflineOpenShift(tenantKeyRef.current, latestStateRef.current, {
                cashierName,
                openingCash
            });
            applyLocalState(nextState);
            setCashierNameInput('');
            setOpeningCashInput('0');
            await refreshQueueCounts();
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                syncAndRefresh(false);
            }
        };

        if (shouldUseOfflineMode()) {
            try {
                await executeOffline();
            } catch (err: any) {
                alert(err?.message || 'فشل فتح وردية الصالة أوفلاين');
            }
            return;
        }

        try {
            const res = await api.post('/lounge/shifts/open', {
                cashierName,
                openingCash
            });
            if (res.data?.data) {
                setActiveShift(res.data.data);
                setCashierNameInput('');
                setOpeningCashInput('0');
                fetchLoungeData();
            }
        } catch (err: any) {
            if (!isImpersonating && isNetworkOfflineError(err)) {
                setIsOnline(false);
                await executeOffline();
                return;
            }
            const existing = err.response?.data?.data || err.response?.data?.shift;
            if (existing) {
                setActiveShift(existing);
                setCashierNameInput('');
                setOpeningCashInput('0');
                fetchLoungeData();
                return;
            }
            if (
                err.response?.status === 403 &&
                (err.response?.data?.requiresPayment ||
                    err.response?.data?.code === 'LOUNGE_MODULE_LOCKED' ||
                    err.response?.data?.code === 'TENANT_SUSPENDED')
            ) {
                setIsBlocked(true);
                setSubStatus(err.response?.data?.code === 'TENANT_SUSPENDED' ? 'suspended' : 'expired');
                setDaysLeft(0);
                setGraceHoursLeft(0);
                return;
            }
            alert(err.response?.data?.error || 'فشل فتح وردية الصالة');
        }
    };

    // تأكيد إغلاق الوردية وجرد النقدية (أونلاين + أوفلاين)
    const handleConfirmCloseShift = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeShift) return;
        setClosingShiftLoading(true);
        const actualCash = Number(actualCashInput) || 0;

        const executeOffline = async () => {
            const { nextState, report } = await runOfflineCloseShift(tenantKeyRef.current, latestStateRef.current, {
                actualCash,
                notes: shiftNotes
            });
            applyLocalState(nextState);
            setShowCloseShiftModal(false);
            setActualCashInput('');
            setShiftNotes('');
            setShiftReport(report);
            await refreshQueueCounts();
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                syncAndRefresh(false);
            }
        };

        try {
            if (shouldUseOfflineMode()) {
                await executeOffline();
                return;
            }

            const res = await api.post('/lounge/shifts/close', {
                shiftId: activeShift._id,
                actualCash,
                notes: shiftNotes
            });

            setShowCloseShiftModal(false);
            setActualCashInput('');
            setShiftNotes('');
            setShiftReport(res.data.data);
            setActiveShift(null);
            fetchLoungeData();
        } catch (err: any) {
            if (!isImpersonating && isNetworkOfflineError(err)) {
                setIsOnline(false);
                try {
                    await executeOffline();
                    return;
                } catch (offlineErr: any) {
                    alert(offlineErr?.message || 'فشل تقفيل الوردية أوفلاين');
                    return;
                }
            }
            alert(err.response?.data?.error || err?.message || 'فشل تقفيل وردية الصالة');
        } finally {
            setClosingShiftLoading(false);
        }
    };

    // تشغيل جهاز (نقطة صريحة ومستقلة للبدء فقط — أونلاين + أوفلاين)
    const executeStartRoom = async (consoleType: 'PS4' | 'PS5' | 'SIM', playMode: 'single' | 'multi', targetMinutes = 0, directRoom?: Room) => {
        const activeTargetRoom = directRoom || startModalRoom;
        if (!activeTargetRoom || isStartingRoom || isGlobalLoading) return;
        const targetRoomId = activeTargetRoom._id;
        setIsStartingRoom(true);
        setIsGlobalLoading(true);
        setLoadingMessage(`جارٍ بدء تشغيل ${activeTargetRoom.name}... يرجى الانتظار`);

        const executeOffline = async () => {
            const { nextState } = await runOfflineStartSession(tenantKeyRef.current, latestStateRef.current, {
                roomId: targetRoomId,
                consoleType,
                playMode,
                targetMinutes
            });
            applyLocalState(nextState);
            setMutedRooms(prev => {
                const next = { ...prev };
                delete next[targetRoomId];
                return next;
            });
            setStartModalRoom(null);
            setPsTargetMins(0);
            await refreshQueueCounts();
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                syncAndRefresh(false);
            }
        };

        try {
            if (shouldUseOfflineMode()) {
                await executeOffline();
                return;
            }

            await api.post('/lounge/sessions/start', {
                roomId: targetRoomId,
                consoleType,
                playMode,
                targetMinutes
            });
            setMutedRooms(prev => {
                const next = { ...prev };
                delete next[targetRoomId];
                return next;
            });
            setStartModalRoom(null);
            setPsTargetMins(0);
            await fetchLoungeData();
        } catch (err: any) {
            if (!isImpersonating && isNetworkOfflineError(err)) {
                setIsOnline(false);
                try {
                    await executeOffline();
                    return;
                } catch (offlineErr: any) {
                    alert(offlineErr?.message || 'فشل تشغيل الغرفة أوفلاين');
                    return;
                }
            }
            alert(err.response?.data?.error || err?.message || 'فشل تشغيل الغرفة');
        } finally {
            setIsStartingRoom(false);
            setIsGlobalLoading(false);
        }
    };

    // إنهاء الجلسة وإصدار الفاتورة (نقطة صريحة ومحصّنة ذرياً للإيقاف فقط — أونلاين + أوفلاين)
    const handleStopRoom = async (roomId: string) => {
        if (isGlobalLoading) return;
        if (!confirm('تأكيد إيقاف اللعب وإصدار الفاتورة؟')) return;
        stopBuzzer(roomId);

        setIsGlobalLoading(true);
        setLoadingMessage('جارٍ إيقاف اللعب واحتساب الفاتورة وترحيل الوردية...');

        const executeOffline = async () => {
            const { nextState, bill } = await runOfflineStopSession(tenantKeyRef.current, latestStateRef.current, {
                roomId
            });
            applyLocalState(nextState);
            setActiveManageRoom(null);
            setCurrentBill(bill);
            await refreshQueueCounts();
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                syncAndRefresh(false);
            }
        };

        try {
            if (shouldUseOfflineMode()) {
                await executeOffline();
                return;
            }

            const res = await api.post('/lounge/sessions/stop', { roomId });
            setActiveManageRoom(null);
            setCurrentBill(res.data.bill);
            await fetchLoungeData();
        } catch (err: any) {
            if (!isImpersonating && isNetworkOfflineError(err)) {
                setIsOnline(false);
                try {
                    await executeOffline();
                    return;
                } catch (offlineErr: any) {
                    alert(offlineErr?.message || 'فشل محاسبة الغرفة أوفلاين');
                    return;
                }
            }
            alert(err.response?.data?.error || err?.message || 'فشل محاسبة الغرفة');
        } finally {
            setIsGlobalLoading(false);
        }
    };

    // تحويل نمط اللعب الحي (أونلاين + أوفلاين)
    const handleSwitchMode = async (roomId: string, newMode: 'single' | 'multi') => {
        if (isGlobalLoading) return;
        if (!confirm(`تأكيد التحويل إلى وضع ${newMode === 'multi' ? 'Multi 👥' : 'فردي 👤'} واحتساب الوقت السابق؟`)) return;
        setIsGlobalLoading(true);
        setLoadingMessage('جارٍ تحويل نمط اللعب واحتساب فترات الوقت...');

        const executeOffline = async () => {
            const { nextState } = await runOfflineSwitchMode(tenantKeyRef.current, latestStateRef.current, {
                roomId,
                newMode
            });
            applyLocalState(nextState);
            const updatedRoom = nextState.rooms.find((r) => r._id === roomId) || null;
            setActiveManageRoom(updatedRoom);
            showToast(`تم التحويل إلى وضع ${newMode === 'multi' ? 'Multi 👥' : 'فردي 👤'} بنجاح`);
            await refreshQueueCounts();
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                syncAndRefresh(false);
            }
        };

        try {
            if (shouldUseOfflineMode()) {
                await executeOffline();
                return;
            }

            await api.post('/lounge/switch-mode', { roomId, newMode });
            setActiveManageRoom((prev) =>
                prev && prev._id === roomId && prev.session
                    ? { ...prev, session: { ...prev.session, playMode: newMode } }
                    : prev
            );
            showToast(`تم التحويل إلى وضع ${newMode === 'multi' ? 'Multi 👥' : 'فردي 👤'} بنجاح`);
            await fetchLoungeData();
        } catch (err: any) {
            if (!isImpersonating && isNetworkOfflineError(err)) {
                setIsOnline(false);
                try {
                    await executeOffline();
                    return;
                } catch (offlineErr: any) {
                    alert(offlineErr?.message || 'فشل تحويل نمط اللعب أوفلاين');
                    return;
                }
            }
            alert(err.response?.data?.error || err?.message || 'فشل تحويل نمط اللعب');
        } finally {
            setIsGlobalLoading(false);
        }
    };

    // إضافة طلب للغرفة (مع حماية ضد النقر المزدوج — أونلاين + أوفلاين)
    const handleAddProductToRoom = async (product: ProductItem) => {
        if (!activeManageRoom || isMutatingCharge) return;

        if (product.isCountable && product.stock <= 0) {
            alert(`نفذت كمية [${product.name}] من المخزن!`);
            return;
        }

        const targetProductId = product._id || product.id;
        setIsMutatingCharge(true);

        const executeOffline = async () => {
            const { nextState, charges } = await runOfflineAddCharge(tenantKeyRef.current, latestStateRef.current, {
                roomId: activeManageRoom._id,
                productId: targetProductId ? String(targetProductId) : null,
                description: product.name,
                price: Number(product.price),
                qty: 1,
                type: product.type
            });
            applyLocalState(nextState);
            setRoomCharges(charges);
            await refreshQueueCounts();
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                syncAndRefresh(false);
            }
        };

        try {
            if (shouldUseOfflineMode()) {
                await executeOffline();
                return;
            }

            const res = await api.post('/lounge/charges', {
                roomId: activeManageRoom._id,
                productId: targetProductId,
                description: product.name,
                price: Number(product.price),
                qty: 1,
                type: product.type
            });

            if (res.data?.data) {
                setRoomCharges(res.data.data);
            }

            if (product.isCountable) {
                setCafeProducts(prev => prev.map(p => (p._id === targetProductId || p.id === targetProductId) ? { ...p, stock: Math.max(0, p.stock - 1) } : p));
            }
            fetchLoungeData();
        } catch (err: any) {
            if (!isImpersonating && isNetworkOfflineError(err)) {
                setIsOnline(false);
                try {
                    await executeOffline();
                    return;
                } catch (offlineErr: any) {
                    alert(offlineErr?.message || 'فشل تسجيل الطلب محلياً');
                    return;
                }
            }
            alert(err.response?.data?.error || err?.message || 'فشل تسجيل الطلب بالسيرفر');
        } finally {
            setIsMutatingCharge(false);
        }
    };

    // إضافة طلب حر أو غرامة (أونلاين + أوفلاين)
    const handleAddCustomCharge = async (type: 'order' | 'penalty') => {
        if (!activeManageRoom || isMutatingCharge || !customChargeDesc.trim() || Number(customChargePrice) <= 0) return;
        setIsMutatingCharge(true);
        const desc = customChargeDesc.trim();
        const price = Number(customChargePrice);

        const executeOffline = async () => {
            const { nextState, charges } = await runOfflineAddCharge(tenantKeyRef.current, latestStateRef.current, {
                roomId: activeManageRoom._id,
                productId: null,
                description: desc,
                price,
                qty: 1,
                type
            });
            applyLocalState(nextState);
            setRoomCharges(charges);
            setCustomChargeDesc('');
            setCustomChargePrice('');
            await refreshQueueCounts();
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                syncAndRefresh(false);
            }
        };

        try {
            if (shouldUseOfflineMode()) {
                await executeOffline();
                return;
            }

            const res = await api.post('/lounge/charges', {
                roomId: activeManageRoom._id,
                description: desc,
                price,
                qty: 1,
                type
            });
            if (res.data?.data) {
                setRoomCharges(res.data.data);
            }
            setCustomChargeDesc('');
            setCustomChargePrice('');
            fetchLoungeData();
        } catch (err: any) {
            if (!isImpersonating && isNetworkOfflineError(err)) {
                setIsOnline(false);
                try {
                    await executeOffline();
                    return;
                } catch (offlineErr: any) {
                    alert(offlineErr?.message || 'فشل إضافة الطلب الحر محلياً');
                    return;
                }
            }
            alert(err.response?.data?.error || err?.message || 'فشل إضافة الطلب الحر');
        } finally {
            setIsMutatingCharge(false);
        }
    };

    // حذف صنف من الغرفة النشطة مع إرجاع المخزن (أونلاين + أوفلاين)
    const handleRemoveCharge = async (chargeId: string) => {
        if (!activeManageRoom || isMutatingCharge) return;
        setIsMutatingCharge(true);

        const executeOffline = async () => {
            const { nextState, charges } = await runOfflineRemoveCharge(tenantKeyRef.current, latestStateRef.current, {
                roomId: activeManageRoom._id,
                chargeId
            });
            applyLocalState(nextState);
            setRoomCharges(charges);
            await refreshQueueCounts();
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                syncAndRefresh(false);
            }
        };

        try {
            if (shouldUseOfflineMode()) {
                await executeOffline();
                return;
            }

            const res = await api.delete(`/lounge/charges/${activeManageRoom._id}/${chargeId}`);
            setRoomCharges(res.data.data || []);
            fetchLoungeData();
        } catch (err: any) {
            if (!isImpersonating && isNetworkOfflineError(err)) {
                setIsOnline(false);
                try {
                    await executeOffline();
                    return;
                } catch (offlineErr: any) {
                    alert(offlineErr?.message || 'فشل حذف الطلب محلياً');
                    return;
                }
            }
            alert(err.response?.data?.error || err?.message || 'فشل حذف الطلب');
        } finally {
            setIsMutatingCharge(false);
        }
    };

    // طلب الإلغاء أو التصفير (الأمر 2 والأمر 3 — أونلاين + أوفلاين)
    const handleVoidRoom = async (voidType: 'time' | 'all') => {
        if (!activeManageRoom || isGlobalLoading) return;
        const confirmMsg = voidType === 'time'
            ? 'تأكيد تصفير وقت العميل وإتاحة الغرفة فوراً؟\n(سيتم محاسبة العميل على المشاريب فقط، وتظل قيمة الوقت في عهدتك لحين قرار المدير)'
            : 'تأكيد إلغاء الغرفة بالكامل وإتاحتها فوراً؟\n(تظل قيمة الوقت والمشاريب في عهدتك ولن تعود المنتجات للمخزن إلا بعد موافقة المدير)';

        if (!confirm(confirmMsg)) return;

        stopBuzzer(activeManageRoom._id);

        const roomId = activeManageRoom._id;
        const roomName = activeManageRoom.name;
        const currentCharges = [...roomCharges];
        const ordersTotal = currentCharges.reduce(
            (sum, item) => sum + (Number(item.price) * (Number(item.qty) || 1)),
            0
        );

        setIsGlobalLoading(true);
        setLoadingMessage(voidType === 'time' ? 'جارٍ إتاحة الغرفة وإصدار فاتورة المشاريب...' : 'جارٍ إتاحة الغرفة ورفع طلب الإلغاء للمدير...');

        const executeOffline = async () => {
            const { nextState, bill } = await runOfflineRefundRequest(tenantKeyRef.current, latestStateRef.current, {
                roomId,
                voidType
            });
            applyLocalState(nextState);
            setActiveManageRoom(null);
            if (voidType === 'time' && bill && (bill.total > 0 || bill.chargesDetails?.length > 0)) {
                setCurrentBill(bill);
            }
            await refreshQueueCounts();
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                syncAndRefresh(false);
            }
        };

        try {
            if (shouldUseOfflineMode()) {
                await executeOffline();
                return;
            }

            const res = await api.post('/lounge/refunds/request', {
                roomId,
                voidType
            });

            // 1. إغلاق نافذة إدارة الغرفة
            setActiveManageRoom(null);

            // 2. إظهار الفاتورة الحرارية للمشاريب فقط في حالة تصفير الوقت
            if (voidType === 'time') {
                const finalBill = res.data?.bill || {
                    roomName: roomName,
                    actualMinutes: 0,
                    billedMinutes: 0,
                    timeCost: 0,
                    ordersCost: ordersTotal,
                    total: ordersTotal,
                    intervalsDetails: [{ mode: 'وقت مصفر (بانتظار اعتماد المدير)', billedMins: 0, cost: 0 }],
                    chargesDetails: currentCharges
                };

                if (finalBill.total > 0 || finalBill.chargesDetails?.length > 0) {
                    setCurrentBill(finalBill);
                }
            }

            // 3. تحديث قائمة الغرف والوردية وطلبات المرتجع فوراً
            await fetchLoungeData();
        } catch (err: any) {
            if (!isImpersonating && isNetworkOfflineError(err)) {
                setIsOnline(false);
                try {
                    await executeOffline();
                    return;
                } catch (offlineErr: any) {
                    alert(offlineErr?.message || 'فشل تنفيذ العملية محلياً');
                    return;
                }
            }
            alert(err.response?.data?.error || err?.message || 'فشل تنفيذ العملية');
        } finally {
            setIsGlobalLoading(false);
        }
    };

    // لوحة المدير — التحقق المركزي الآمن عبر السيرفر
    const handleVerifyAdminPin = async () => {
        if (!adminPinInput.trim()) return;
        setVerifyingPin(true);
        try {
            const res = await api.post('/lounge/verify-pin', { pin: adminPinInput.trim() });
            if (res.data?.managerToken) {
                sessionStorage.setItem('sarh_lounge_manager_token', res.data.managerToken);
                setShowAdminPinModal(false);
                setAdminPinInput('');
                setShowAdminModal(true);
                fetchShiftsHistory();
            }
        } catch (err: any) {
            alert(err.response?.data?.error || 'الرقم السري غير صحيح');
        } finally {
            setVerifyingPin(false);
        }
    };

    const handleCloseAdminModal = () => {
        sessionStorage.removeItem('sarh_lounge_manager_token');
        setShowAdminModal(false);
    };

    const handleRecoverPin = async () => {
        if (!ownerPasswordForReset || !/^\d{4,8}$/.test(newRecoveredPin.trim())) {
            alert('يرجى إدخال كلمة مرور حساب المالك ورقم سري جديد من 4 إلى 8 أرقام');
            return;
        }
        setVerifyingPin(true);
        try {
            const res = await api.post('/lounge/reset-pin', {
                accountPassword: ownerPasswordForReset,
                newPin: newRecoveredPin.trim()
            });
            if (res.data?.managerToken) {
                sessionStorage.setItem('sarh_lounge_manager_token', res.data.managerToken);
            }
            setShowForgotPinModal(false);
            setOwnerPasswordForReset('');
            setNewRecoveredPin('');
            alert(res.data?.message || 'تمت استعادة وتعيين الرقم السري الجديد بنجاح');
            setShowAdminModal(true);
            fetchShiftsHistory();
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل استعادة الرقم السري');
        } finally {
            setVerifyingPin(false);
        }
    };

    const handleChangePin = async () => {
        const cleanPin = newAdminPin.trim();
        if (!/^\d{4,8}$/.test(cleanPin)) {
            alert('يجب أن يتكون الرقم السري الجديد من 4 إلى 8 أرقام فقط');
            return;
        }
        setVerifyingPin(true);
        try {
            const res = await api.patch('/lounge/update-pin', { newPin: cleanPin });
            if (res.data?.managerToken) {
                sessionStorage.setItem('sarh_lounge_manager_token', res.data.managerToken);
            }
            setNewAdminPin('');
            alert(res.data?.message || 'تم حفظ وتشفير الرقم السري في قاعدة البيانات بنجاح!');
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل تحديث الرقم السري');
        } finally {
            setVerifyingPin(false);
        }
    };

    const handleLogout = () => {
        if (isImpersonating) {
            sessionStorage.removeItem('sarh_impersonate_token');
            sessionStorage.removeItem('sarh_impersonate_subdomain');
            sessionStorage.removeItem('sarh_lounge_manager_token');
            window.close();
            router.replace('/admin');
            return;
        }
        if (pendingOpsCount > 0 || failedOpsCount > 0) {
            const ok = confirm(
                `تنبيه: يوجد (${pendingOpsCount + failedOpsCount}) عملية أوفلاين لم تُزامن مع السيرفر بعد. هل تريد تسجيل الخروج رغم ذلك؟ (ستبقى محفوظة على هذا المتصفح حتى إعادة تسجيل الدخول والمزامنة)`
            );
            if (!ok) return;
        }
        sessionStorage.clear();
        localStorage.removeItem('sarh_token');
        localStorage.removeItem('sarh_user');
        localStorage.removeItem('sarh_role');
        localStorage.removeItem('sarh_tenant_subdomain');
        router.replace('/login');
    };

    // حفظ الغرفة في قاعدة البيانات
    const handleSaveRoom = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!roomForm.name.trim()) return;

        try {
            await api.post('/lounge/rooms', {
                id: editingRoomId,
                name: roomForm.name.trim(),
                category: roomForm.category.trim() || 'بلايستيشن',
                icon: roomForm.icon || '🎮',
                billingMode: roomForm.billingMode,
                minBillableMinutes: roomForm.billingMode === 'orders_only' ? 0 : Number(roomForm.minBillableMinutes || 0),
                deviceType: roomForm.deviceType,
                supportsPS4: roomForm.supportsPS4,
                supportsPS5: roomForm.supportsPS5,
                rates: {
                    ps4Single: Number(roomForm.ps4Single),
                    ps4Multi: Number(roomForm.ps4Multi),
                    ps5Single: Number(roomForm.ps5Single),
                    ps5Multi: Number(roomForm.ps5Multi),
                    simPrice: Number(roomForm.simPrice)
                }
            });

            setEditingRoomId(null);
            setRoomForm({
                name: '',
                category: 'بلايستيشن',
                icon: '🎮',
                billingMode: 'ps',
                minBillableMinutes: 0,
                deviceType: 'PS',
                supportsPS4: true,
                supportsPS5: true,
                ps4Single: 25,
                ps4Multi: 35,
                ps5Single: 45,
                ps5Multi: 60,
                simPrice: 60
            });
            fetchLoungeData();
            showToast('تم حفظ بيانات وأسعار الجهاز بنجاح!');
        } catch (err: any) {
            showToast(err.response?.data?.error || 'فشل حفظ الجهاز', 'error');
        }
    };

    const handleDeleteRoom = async (roomId: string) => {
        if (!confirm('هل أنت متأكد من حذف هذا الجهاز نهائياً من الصالة؟')) return;
        try {
            await api.delete(`/lounge/rooms/${roomId}`);
            fetchLoungeData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل حذف الجهاز');
        }
    };

    // حفظ صنف المنيو بالسيرفر
    const handleSaveProduct = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!prodForm.name.trim() || Number(prodForm.price) <= 0) return;

        try {
            await api.post('/lounge/products', {
                id: editingProdId,
                name: prodForm.name.trim(),
                price: Number(prodForm.price),
                type: prodForm.type,
                isCountable: prodForm.isCountable,
                stock: prodForm.isCountable ? Number(prodForm.stock) : 999
            });

            setEditingProdId(null);
            setProdForm({ name: '', price: '', type: 'order', isCountable: false, stock: '20' });
            fetchLoungeData();
            showToast('تم حفظ الصنف بنجاح في المنيو!');
        } catch (err: any) {
            showToast(err.response?.data?.error || 'فشل حفظ الصنف', 'error');
        }
    };

    const handleDeleteProduct = async (prodId: string) => {
        if (!confirm('تأكيد حذف هذا الصنف من المنيو؟')) return;
        try {
            await api.delete(`/lounge/products/${prodId}`);
            fetchLoungeData();
        } catch (err: any) {
            alert(err.response?.data?.error || 'فشل حذف الصنف');
        }
    };

    // اعتماد أو رفض طلب المرتجع
    const handleProcessRefund = async (refundId: string, action: 'approve' | 'reject') => {
        if (processingRefundId) return;
        setProcessingRefundId(refundId);
        try {
            const res = await api.post('/lounge/refunds/process', { refundId, action });
            setPendingRefunds(prev => prev.filter(r => r._id !== refundId));
            showToast(
                res.data?.message ||
                (action === 'approve'
                    ? 'تمت الموافقة وحذف المبلغ من عهدة الكاشير بنجاح.'
                    : 'تم رفض طلب المرتجع وإبقاء المبلغ في عهدة الكاشير.')
            );
            await Promise.all([fetchLoungeData(), fetchShiftsHistory()]);
        } catch (err: any) {
            showToast(err.response?.data?.error || 'فشل معالجة المرتجع', 'error');
        } finally {
            setProcessingRefundId(null);
        }
    };

    // الكافيتريا والترحيل (مع التحقق من المخزون + تحكم كامل في الكمية + منع ابتلاع الأخطاء)
    const addToCafeCart = (prod: ProductItem) => {
        const prodKey = prod._id || prod.id || prod.name;
        const existingInCart = cafeCart.find(i => (i._id === prodKey || i.id === prodKey || i.name === prod.name));
        const nextQty = (existingInCart?.qty || 0) + 1;

        if (prod.isCountable && nextQty > prod.stock) {
            alert(`الكمية المتاحة بالمخزن للصنف [${prod.name}] هي (${prod.stock}) فقط!`);
            return;
        }

        setCafeCart(prev => {
            const exists = prev.some(i => (i._id === prodKey || i.id === prodKey || i.name === prod.name));
            if (exists) {
                return prev.map(i => (i._id === prodKey || i.id === prodKey || i.name === prod.name) ? { ...i, qty: (i.qty || 1) + 1 } : i);
            }
            return [...prev, { ...prod, id: prodKey, qty: 1 }];
        });
    };

    const updateCafeCartQty = (itemKey: string | number, delta: number) => {
        setCafeCart(prev => prev.flatMap(item => {
            const key = item._id || item.id || item.name;
            if (key !== itemKey) return [item];
            const nextQty = (item.qty || 1) + delta;
            if (nextQty <= 0) return [];
            if (item.isCountable && nextQty > item.stock) {
                alert(`الرصيد المتاح للصنف [${item.name}] هو (${item.stock}) فقط!`);
                return [item];
            }
            return [{ ...item, qty: nextQty }];
        }));
    };

    const addCustomToCafe = (type: 'order' | 'penalty') => {
        if (!customCafeDesc.trim() || Number(customCafePrice) <= 0) return;
        addToCafeCart({
            id: 'custom_' + Date.now(),
            name: customCafeDesc.trim(),
            price: Number(customCafePrice),
            type,
            isCountable: false,
            stock: 999
        });
        setCustomCafeDesc('');
        setCustomCafePrice('');
    };

    const handleConfirmCafeSale = async () => {
        if (cafeCart.length === 0 || isGlobalLoading) return;

        setIsGlobalLoading(true);
        setLoadingMessage('جارٍ تسجيل مبيعات الكافيتريا وتحديث المخزون والدرج...');

        const cartPayload = cafeCart.map(c => ({
            productId: c._id || null,
            name: c.name,
            price: Number(c.price),
            qty: Number(c.qty || 1)
        }));

        const executeOffline = async () => {
            const { nextState, total, items } = await runOfflineDirectOrder(
                tenantKeyRef.current,
                latestStateRef.current,
                { items: cartPayload }
            );
            applyLocalState(nextState);
            setCurrentBill({
                roomName: 'كافيتريا (بيع مباشر)',
                actualMinutes: 0,
                billedMinutes: 0,
                timeCost: 0,
                ordersCost: total,
                total,
                intervalsDetails: [],
                chargesDetails: items.map((i: any) => ({
                    description: i.name,
                    price: Number(i.price),
                    qty: Number(i.qty || 1)
                }))
            });
            setCafeCart([]);
            setShowCafeModal(false);
            await refreshQueueCounts();
            if (typeof navigator !== 'undefined' && navigator.onLine) {
                syncAndRefresh(false);
            }
        };

        try {
            if (shouldUseOfflineMode()) {
                await executeOffline();
                return;
            }

            const res = await api.post('/lounge/direct-order', {
                items: cartPayload
            });

            const confirmedItems = res.data?.items || cafeCart;
            const confirmedTotal = Number(res.data?.total ?? cafeCart.reduce((sum, item) => sum + (item.price * item.qty), 0));

            setCurrentBill({
                roomName: 'كافيتريا (بيع مباشر)',
                actualMinutes: 0,
                billedMinutes: 0,
                timeCost: 0,
                ordersCost: confirmedTotal,
                total: confirmedTotal,
                intervalsDetails: [],
                chargesDetails: confirmedItems.map((i: any) => ({
                    description: i.name,
                    price: Number(i.price),
                    qty: Number(i.qty || 1)
                }))
            });
            setCafeCart([]);
            setShowCafeModal(false);
            await fetchLoungeData();
        } catch (err: any) {
            if (!isImpersonating && isNetworkOfflineError(err)) {
                setIsOnline(false);
                try {
                    await executeOffline();
                    return;
                } catch (offlineErr: any) {
                    alert(offlineErr?.message || 'فشل تسجيل مبيعات الكافيتريا محلياً');
                    return;
                }
            }
            alert(err.response?.data?.error || err?.message || 'فشل تسجيل مبيعات الكافيتريا في السيرفر — لم يتم إصدار الفاتورة');
        } finally {
            setIsGlobalLoading(false);
        }
    };

    const openManageModal = async (room: Room) => {
        setActiveManageRoom(room);
        const localCharges = Array.isArray(room.session?.charges) ? room.session!.charges! : [];
        if (shouldUseOfflineMode()) {
            setRoomCharges(localCharges);
            return;
        }
        try {
            const res = await api.get(`/lounge/rooms/${room._id}/charges`);
            setRoomCharges(res.data?.data || []);
        } catch (err: any) {
            if (isNetworkOfflineError(err)) {
                setIsOnline(false);
                setRoomCharges(localCharges);
            } else {
                setRoomCharges(localCharges);
            }
        }
    };

    const actualCashNum = Number(actualCashInput) || 0;
    const expectedCashNum = activeShift ? (activeShift.expectedCash || 0) : 0;
    const shiftDiff = actualCashNum - expectedCashNum;

    return (
        <div className={`min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none relative ${isWinter2027Active() ? 'winter-2027-active' : ''}`} dir="rtl">
            <Winter2027Overlay />

            {/* شاشة بدء الوردية الإلزامية */}
            {!activeShift && !loading && !isBlocked && !showAdminPinModal && !showAdminModal && (
                <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-md z-50 flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-sm w-full text-center space-y-5 shadow-2xl">
                        <div className="w-14 h-14 rounded-2xl bg-slate-950 border border-violet-500/35 flex items-center justify-center mx-auto shadow-lg shadow-violet-600/15">
                            <SarhIcon size={40} />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-white">صَرْح Lounge • بدء الوردية</h2>
                            <p className="text-xs text-slate-400 mt-1">
                                {isCashierAccount
                                    ? `أهلاً يا ${loggedInUser?.name || 'كاشير'} — أدخل رصيد الدرج لبدء ورديتك`
                                    : 'سجل اسم الكاشير لبدء تشغيل طاولات وأجهزة اللعب'}
                            </p>
                        </div>
                        <form onSubmit={handleStartShift} className="space-y-3 text-right">
                            {isCashierAccount ? (
                                <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-3 text-center">
                                    <span className="text-[11px] text-emerald-300/80 block">الكاشير المسجّل بالوردية</span>
                                    <span className="text-sm font-black text-emerald-300">{loggedInUser?.name || 'كاشير الصالة'}</span>
                                </div>
                            ) : (
                                <div>
                                    <label className="text-[11px] text-slate-400 block mb-1">اسم الكاشير المسؤول:</label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="اسم الكاشير المسؤول..."
                                        value={cashierNameInput}
                                        onChange={e => setCashierNameInput(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-center text-sm text-white focus:outline-none focus:border-violet-500"
                                    />
                                </div>
                            )}
                            <div>
                                <label className="text-[11px] text-slate-400 block mb-1">الرصيد الافتتاحي بالدرج (ج.م):</label>
                                <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    placeholder="0"
                                    value={openingCashInput}
                                    onChange={e => setOpeningCashInput(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-center text-sm font-mono text-white focus:outline-none focus:border-violet-500"
                                />
                            </div>
                            <Button type="submit" className="w-full py-3 bg-violet-600 hover:bg-violet-500 text-white font-black text-xs rounded-xl shadow-lg">
                                فتح الوردية وبدء العمل
                            </Button>
                        </form>

                        <div className="pt-2 border-t border-slate-800 space-y-2.5 text-xs">
                            {!isCashierAccount && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
                                            showToast('لوحة المدير تتطلب اتصالاً بالإنترنت — يمكنك فتح الوردية والعمل أوفلاين.', 'info');
                                            return;
                                        }
                                        setShowAdminPinModal(true);
                                    }}
                                    className="w-full py-2 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-rose-400 font-bold transition"
                                >
                                    🛠️ إعداد الغرف والأسعار (لوحة المدير)
                                </button>
                            )}
                            <div className="flex items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={async () => {
                                        if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
                                            const snap = await loadLoungeSnapshot(tenantKeyRef.current);
                                            if (snap?.activeShift) {
                                                setActiveShift(snap.activeShift);
                                            } else {
                                                showToast('لا توجد وردية محفوظة محلياً — يمكنك فتح وردية جديدة أوفلاين الآن', 'info');
                                            }
                                            return;
                                        }
                                        const res = await api.get('/lounge/shifts/current').catch(() => null);
                                        if (res?.data?.data) {
                                            setActiveShift(res.data.data);
                                        } else {
                                            showToast('لا توجد وردية مفتوحة حالياً — افتح وردية جديدة للبدء', 'info');
                                        }
                                    }}
                                    className="text-violet-400 hover:text-violet-300 font-bold py-1"
                                >
                                    🔄 استئناف وردية مفتوحة
                                </button>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    className="text-slate-400 hover:text-rose-400 font-bold py-1 inline-flex items-center gap-1 transition"
                                >
                                    <LogOut size={13} /> {isImpersonating ? 'إغلاق المعاينة' : 'تسجيل الخروج'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Header */}
            <header className="min-h-14 sm:min-h-16 py-2 border-b border-slate-800 bg-slate-900/60 px-3 sm:px-6 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 sm:gap-3">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-950 border border-violet-500/35 flex items-center justify-center shadow-md shadow-violet-600/15 shrink-0">
                        <SarhIcon size={24} />
                    </div>
                    <div>
                        <h1 className="text-xs sm:text-sm font-bold text-white leading-tight flex items-center gap-2">
                            صَرْح Lounge <span className="hidden sm:inline">— إدارة الألعاب والكافيه</span>
                            {isImpersonating && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px]">
                                    معاينة إدارة
                                </span>
                            )}
                        </h1>
                        <p className="hidden sm:block text-[11px] text-slate-400">البلايستيشن، المحاكيات، وجلسات الوقت المفتوح والمحدد</p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
                    <button
                        onClick={() => setShowCafeModal(true)}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl font-bold flex items-center gap-1.5 shadow-lg shadow-emerald-600/20 transition"
                    >
                        <Coffee size={14} /> <span className="sm:hidden">الكافيتريا</span><span className="hidden sm:inline">الكافيتريا والطلبات</span>
                    </button>

                    <button
                        onClick={() => {
                            if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
                                showToast('لوحة المدير تتطلب اتصالاً بالإنترنت — عمليات الكاشير اليومية متاحة بالكامل أوفلاين.', 'info');
                                return;
                            }
                            setShowAdminPinModal(true);
                        }}
                        className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-rose-400 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl font-bold flex items-center gap-1.5 transition"
                    >
                        🛠️ لوحة المدير
                    </button>

                    {/* مؤشر حالة الاتصال والمزامنة */}
                    <button
                        type="button"
                        onClick={() => syncAndRefresh(true)}
                        disabled={isSyncingQueue}
                        title={
                            isOnline
                                ? pendingOpsCount > 0
                                    ? `اضغط لمزامنة ${pendingOpsCount} عملية الآن`
                                    : 'متصل بالسيرفر — اضغط للتحديث والمزامنة'
                                : 'وضع الأوفلاين — يتم حفظ جميع العمليات محلياً'
                        }
                        className={`px-2.5 sm:px-3 py-1.5 rounded-xl border font-bold flex items-center gap-1.5 transition ${
                            !isOnline
                                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                                : pendingOpsCount > 0 || failedOpsCount > 0
                                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-300 hover:bg-sky-500/25'
                                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                        }`}
                    >
                        {isSyncingQueue ? (
                            <RefreshCw size={13} className="animate-spin" />
                        ) : isOnline ? (
                            <Wifi size={13} />
                        ) : (
                            <WifiOff size={13} />
                        )}
                        <span>
                            {isSyncingQueue
                                ? 'مزامنة...'
                                : !isOnline
                                    ? 'أوفلاين'
                                    : pendingOpsCount > 0
                                        ? `مزامنة (${pendingOpsCount})`
                                        : 'متصل'}
                        </span>
                    </button>

                    {deferredInstallPrompt && (
                        <button
                            type="button"
                            onClick={handleInstallPwa}
                            className="bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/40 text-violet-300 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition"
                            title="تثبيت صَرْح Lounge كتطبيق على الجهاز يعمل أوفلاين"
                        >
                            <Download size={13} /> <span className="hidden sm:inline">تثبيت التطبيق</span><span className="sm:hidden">تثبيت</span>
                        </button>
                    )}

                    {activeShift && (
                        <div className="bg-slate-950 px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-800 flex items-center gap-1.5 sm:gap-2">
                            <Clock size={13} className="text-violet-400 shrink-0" />
                            <span className="hidden sm:inline text-slate-400">الكاشير:</span>
                            <span className="font-bold text-white truncate max-w-[90px] sm:max-w-none">{activeShift.cashierName}</span>
                            <span className="text-emerald-400 font-bold">
                                (<span className="font-mono">{Number(activeShift.expectedCash || 0).toFixed(0)}</span> ج بالدرج)
                            </span>
                        </div>
                    )}

                    {subStatus === 'trial' && (
                        <button
                            onClick={() => setShowSubModal(true)}
                            className="bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-400 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5"
                        >
                            <ShieldAlert size={13} /> تجريبي ({daysLeft} يوم)
                        </button>
                    )}

                    {subStatus === 'pending_approval' && (
                        <span className="bg-sky-500/10 border border-sky-500/30 text-sky-400 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5">
                            <Clock size={13} /> قيد المراجعة ({graceHoursLeft} س)
                        </span>
                    )}

                    <button
                        onClick={() => {
                            if (activeShift) {
                                setActualCashInput('');
                                setShowCloseShiftModal(true);
                            }
                        }}
                        className="bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition"
                    >
                        <PowerOff size={13} /> تقفيل الوردية
                    </button>

                    <button
                        onClick={handleLogout}
                        className="p-1.5 sm:p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white transition"
                        title={isImpersonating ? 'إغلاق المعاينة' : 'تسجيل الخروج'}
                    >
                        <LogOut size={14} />
                    </button>
                </div>
            </header>

            {/* شريط حالة الأوفلاين والمزامنة */}
            {(!isOnline || pendingOpsCount > 0 || failedOpsCount > 0 || syncBannerMsg) && (
                <div
                    className={`px-3 sm:px-6 py-1.5 sm:py-2 text-[11px] sm:text-xs border-b flex flex-wrap items-center justify-between gap-2 ${
                        !isOnline
                            ? 'bg-amber-950/50 border-amber-500/30 text-amber-200'
                            : failedOpsCount > 0
                                ? 'bg-rose-950/50 border-rose-500/30 text-rose-200'
                                : pendingOpsCount > 0
                                    ? 'bg-sky-950/50 border-sky-500/30 text-sky-200'
                                    : 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
                    }`}
                >
                    <div className="flex items-center gap-2 flex-wrap">
                        {!isOnline ? (
                            <>
                                <WifiOff size={14} className="text-amber-400 shrink-0" />
                                <span className="font-bold">وضع الأوفلاين مفعّل:</span>
                                <span className="hidden sm:inline">
                                    يمكنك الاستمرار في تشغيل/إيقاف الغرف والكافيتريا وتقفيل الوردية بشكل طبيعي، وسيتم الترحيل تلقائياً فور عودة الإنترنت.
                                </span>
                                <span className="sm:hidden">العمليات تُحفظ محلياً وتُزامن تلقائياً عند عودة النت.</span>
                            </>
                        ) : syncBannerMsg ? (
                            <>
                                <CloudUpload size={14} className="text-emerald-400 shrink-0" />
                                <span className="font-bold">{syncBannerMsg}</span>
                            </>
                        ) : failedOpsCount > 0 ? (
                            <>
                                <AlertTriangle size={14} className="text-rose-400 shrink-0" />
                                <span className="font-bold">
                                    تعذر ترحيل ({failedOpsCount}) عملية أوفلاين (غالباً بسبب تغيير حالة الغرفة أو الوردية على جهاز آخر).
                                </span>
                            </>
                        ) : (
                            <>
                                <CloudUpload size={14} className="text-sky-400 shrink-0" />
                                <span className="font-bold">
                                    يوجد ({pendingOpsCount}) عملية محفوظة محلياً بانتظار المزامنة مع السيرفر.
                                </span>
                            </>
                        )}
                        {pendingOpsCount > 0 && !isOnline && (
                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold">
                                {pendingOpsCount} عملية محفوظة
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        {isOnline && (pendingOpsCount > 0 || failedOpsCount > 0) && (
                            <button
                                type="button"
                                onClick={() => (failedOpsCount > 0 ? handleRetryFailedOps() : syncAndRefresh(true))}
                                disabled={isSyncingQueue}
                                className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center gap-1 transition disabled:opacity-50"
                            >
                                <RefreshCw size={12} className={isSyncingQueue ? 'animate-spin' : ''} />
                                {failedOpsCount > 0 ? 'إعادة المحاولة' : 'مزامنة الآن'}
                            </button>
                        )}
                        {(pendingOpsCount > 0 || failedOpsCount > 0) && (
                            <button
                                type="button"
                                onClick={() => exportOfflineBackupJson(tenantKeyRef.current)}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold flex items-center gap-1 transition"
                                title="تنزيل نسخة احتياطية للعمليات المحفوظة محلياً"
                            >
                                <Download size={12} /> نسخة احتياطية
                            </button>
                        )}
                        {failedOpsCount > 0 && (
                            <button
                                type="button"
                                onClick={handleClearFailedOps}
                                className="px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 font-bold transition"
                            >
                                تجاهل المتعثرة
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Main Rooms Grid */}
            <main className="flex-1 p-6 overflow-y-auto">
                <div className="max-w-7xl mx-auto space-y-4">
                    <div className="flex justify-between items-center text-xs text-slate-400">
                        <span>إجمالي الأجهزة والغرف: <b className="text-white">{rooms.length}</b></span>
                        <div className="flex gap-4">
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> متاح</span>
                            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> مشغول</span>
                        </div>
                    </div>

                    {rooms.length === 0 && !loading && (
                        <div className="bg-slate-900 border border-violet-500/30 rounded-3xl p-8 text-center max-w-xl mx-auto my-8 space-y-4 shadow-2xl">
                            <div className="w-14 h-14 rounded-2xl bg-violet-600/15 border border-violet-500/30 flex items-center justify-center mx-auto">
                                <Layers size={28} className="text-violet-400" />
                            </div>
                            <div className="space-y-1.5">
                                <h3 className="text-base font-black text-white">أهلاً بك في صَرْح Lounge! 🎮</h3>
                                <p className="text-xs text-slate-400 leading-relaxed">
                                    لسه ما أضفتش غرف أو أجهزة اللعب — أضف غرفك ومنيو الكافيتريا الآن من لوحة المدير، أو ابعتلنا ورقة الأسعار على واتساب ونجهّزلك الصالة بالكامل مجاناً في 5 دقايق.
                                </p>
                            </div>
                            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                                {!isCashierAccount && (
                                    <button
                                        type="button"
                                        onClick={() => setShowAdminPinModal(true)}
                                        className="w-full sm:w-auto px-5 py-2.5 bg-violet-600 hover:bg-violet-500 text-white font-black text-xs rounded-xl transition"
                                    >
                                        🛠️ إضافة الغرف والمنيو الآن
                                    </button>
                                )}
                                <a
                                    href={`https://wa.me/201152306375?text=${encodeURIComponent('أهلاً، سجّلت صالتي على صَرْح Lounge ومحتاج تجهيز الغرف والمنيو مجاناً')}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl inline-flex items-center justify-center gap-1.5 transition"
                                >
                                    <MessageCircle size={15} /> تجهيز مجاني عبر واتساب (01152306375)
                                </a>
                            </div>
                        </div>
                    )}

                    {/* شريط فلتر الأقسام الديناميكي */}
                    {rooms.length > 0 && (() => {
                        const catCounts = new Map<string, number>();
                        rooms.forEach((r) => {
                            const cat = (r.category || (r.deviceType === 'SIM' ? 'محاكيات' : 'بلايستيشن')).trim();
                            catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
                        });
                        const categories = Array.from(catCounts.entries());
                        if (categories.length <= 1) return null;
                        return (
                            <div className="flex items-center gap-2 overflow-x-auto pb-1">
                                <button
                                    type="button"
                                    onClick={() => setSelectedCategory('all')}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition border ${
                                        selectedCategory === 'all'
                                            ? 'bg-violet-600 text-white border-violet-500'
                                            : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                                    }`}
                                >
                                    الكل ({rooms.length})
                                </button>
                                {categories.map(([cat, count]) => (
                                    <button
                                        key={cat}
                                        type="button"
                                        onClick={() => setSelectedCategory(cat)}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition border ${
                                            selectedCategory === cat
                                                ? 'bg-violet-600 text-white border-violet-500'
                                                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                                        }`}
                                    >
                                        {cat} ({count})
                                    </button>
                                ))}
                            </div>
                        );
                    })()}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {rooms
                            .filter((r) => {
                                if (selectedCategory === 'all') return true;
                                const cat = (r.category || (r.deviceType === 'SIM' ? 'محاكيات' : 'بلايستيشن')).trim();
                                return cat === selectedCategory;
                            })
                            .map((room, idx) => {
                            const isBusy = Boolean(room.session);
                            const session = room.session;

                            let diffSecs = 0;
                            let isOverdue = false;
                            let remainingText = '';

                            if (session) {
                                const startMs = new Date(session.startTime).getTime();
                                diffSecs = Math.max(0, Math.floor((currentTime - startMs) / 1000));

                                if (session.targetMinutes > 0) {
                                    const totalTargetSecs = session.targetMinutes * 60;
                                    const leftSecs = totalTargetSecs - diffSecs;
                                    if (leftSecs <= 0) {
                                        isOverdue = true;
                                    } else {
                                        const h = Math.floor(leftSecs / 3600).toString().padStart(2, '0');
                                        const m = Math.floor((leftSecs % 3600) / 60).toString().padStart(2, '0');
                                        const s = (leftSecs % 60).toString().padStart(2, '0');
                                        remainingText = `متبقي: ${h}:${m}:${s}`;
                                    }
                                }
                            }

                            const elapsedH = Math.floor(diffSecs / 3600).toString().padStart(2, '0');
                            const elapsedM = Math.floor((diffSecs % 3600) / 60).toString().padStart(2, '0');
                            const elapsedS = (diffSecs % 60).toString().padStart(2, '0');

                            return (
                                <div
                                    key={room._id || `room-${idx}`}
                                    onClick={() => {
                                        initAudio();
                                        if (isBusy) {
                                            openManageModal(room);
                                        } else if (room.billingMode === 'orders_only' || room.billingMode === 'hourly') {
                                            executeStartRoom('PS4', 'single', 0, room);
                                        } else {
                                            setPsTargetMins(0);
                                            setStartModalRoom(room);
                                        }
                                    }}
                                    className={`p-5 rounded-3xl border transition flex flex-col justify-between cursor-pointer active:scale-95 shadow-xl relative ${isOverdue
                                        ? 'bg-rose-950/80 border-rose-500 animate-pulse'
                                        : isBusy
                                            ? 'bg-slate-900 border-rose-500/40 hover:border-rose-500'
                                            : 'bg-slate-900 border-slate-800 hover:border-emerald-500/50'
                                        }`}
                                >
                                    <div>
                                        <div className="flex justify-between items-start">
                                            <div className="flex items-center gap-2">
                                                <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-base ${room.billingMode === 'orders_only' ? 'bg-emerald-500/10 text-emerald-400' : room.deviceType === 'SIM' ? 'bg-amber-500/10 text-amber-400' : 'bg-violet-500/10 text-violet-400'}`}>
                                                    {room.icon ? room.icon : (room.deviceType === 'SIM' ? <Car size={18} /> : <Gamepad2 size={18} />)}
                                                </div>
                                                <div>
                                                    <h3 className="font-black text-white text-sm">{room.name}</h3>
                                                    <span className="text-[10px] text-slate-400 block">
                                                        {isBusy
                                                            ? (room.billingMode === 'orders_only'
                                                                ? 'ترابيزة مفتوحة • طلبات'
                                                                : room.billingMode === 'hourly'
                                                                    ? `${room.category || 'بالساعة'}${session?.targetMinutes ? ` • ${session.targetMinutes} دقيقة` : ' • مفتوح'}`
                                                                    : `${session?.consoleType || (room.deviceType === 'SIM' ? 'SIM' : 'PS')}${session?.targetMinutes ? ` • ${session.targetMinutes} دقيقة` : ' • مفتوح'}`)
                                                            : (room.category || (room.deviceType === 'SIM' ? 'محاكي قيادة' : 'PlayStation'))}
                                                    </span>
                                                    {isBusy && session?.sessionPin && (
                                                        <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-mono font-black">
                                                            كود QR: {session.sessionPin}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${isBusy ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'}`}>
                                                {isBusy
                                                    ? (room.billingMode === 'orders_only'
                                                        ? 'طلبات ☕'
                                                        : room.billingMode === 'hourly'
                                                            ? 'بالساعة ⏱️'
                                                            : room.deviceType === 'SIM' ? 'محاكي 🏎️' : (session?.playMode === 'multi' ? 'Multi 👥' : 'فردي 👤'))
                                                    : 'متاح'}
                                            </span>
                                        </div>

                                        <div className="py-4 text-center">
                                            {isOverdue ? (
                                                <div className="space-y-1">
                                                    <span className="text-rose-400 font-black text-lg block">انتهى الوقت المحدد!</span>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            stopBuzzer(room._id);
                                                        }}
                                                        className="px-3 py-1 bg-slate-950 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-bold inline-flex items-center gap-1"
                                                    >
                                                        <VolumeX size={12} /> إسكات الصافرة
                                                    </button>
                                                </div>
                                            ) : (
                                                <div>
                                                    <div className="text-2xl font-black font-mono tracking-widest text-white">
                                                        {isBusy ? `${elapsedH}:${elapsedM}:${elapsedS}` : '00:00:00'}
                                                    </div>
                                                    {remainingText && (
                                                        <span className="text-[11px] font-mono text-amber-400 block mt-1 font-bold">
                                                            {remainingText}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="pt-3 border-t border-slate-800/80 text-[11px] text-slate-400 flex justify-between items-center gap-2">
                                        {room.billingMode === 'orders_only' ? (
                                            <span className="text-emerald-400 font-bold">طلبات فقط ☕</span>
                                        ) : room.billingMode === 'hourly' ? (
                                            <span>سعر الساعة: <b className="text-white font-mono">{room.rates?.ps4Single || room.rates?.simPrice || 0}</b> ج</span>
                                        ) : room.deviceType === 'SIM' ? (
                                            <span>سعر الساعة: <b className="text-white font-mono">{room.rates?.simPrice || 60}</b> ج</span>
                                        ) : (
                                            <div className="flex flex-wrap gap-2">
                                                {room.supportsPS4 !== false && (
                                                    <span dir="ltr" className="inline-flex items-center gap-1 font-mono text-[10px] bg-slate-950 px-1.5 py-0.5 rounded-md border border-slate-800">
                                                        <span className="text-violet-400 font-bold">PS4</span>
                                                        <b className="text-white">{room.rates?.ps4Single}/{room.rates?.ps4Multi}</b>
                                                    </span>
                                                )}
                                                {room.supportsPS5 !== false && (
                                                    <span dir="ltr" className="inline-flex items-center gap-1 font-mono text-[10px] bg-slate-950 px-1.5 py-0.5 rounded-md border border-slate-800">
                                                        <span className="text-rose-400 font-bold">PS5</span>
                                                        <b className="text-white">{room.rates?.ps5Single}/{room.rates?.ps5Multi}</b>
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                        {session?.chargesCount ? (
                                            <span className="text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-md shrink-0">
                                                <span className="font-mono">{session.chargesCount}</span> طلبات{session.chargesTotal ? <> (<span className="font-mono">{session.chargesTotal}</span> ج)</> : ''}
                                            </span>
                                        ) : null}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </main>

            {/* MODAL 1: تشغيل الجهاز */}
            {startModalRoom && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full text-center space-y-4 shadow-2xl text-xs">
                        <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                            <h3 className="font-black text-white text-sm">تشغيل {startModalRoom.name}</h3>
                            <button onClick={() => setStartModalRoom(null)}><X size={16} className="text-slate-400" /></button>
                        </div>

                        {startModalRoom.deviceType === 'SIM' ? (
                            <div className="space-y-3 pt-2">
                                <p className="text-slate-400">سعر الساعة للمحاكي: <b className="text-white font-mono">{startModalRoom.rates?.simPrice || 60} ج.م</b></p>
                                <Button
                                    disabled={isStartingRoom}
                                    onClick={() => executeStartRoom('SIM', 'single', 0)}
                                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl"
                                >
                                    {isStartingRoom ? 'جارٍ التشغيل...' : '♾️ تشغيل وقت مفتوح'}
                                </Button>
                                <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                                    <label className="text-slate-400 block text-right font-bold">أو تحديد وقت محدد بالدقائق:</label>
                                    <div className="grid grid-cols-2 gap-2">
                                        {[30, 60, 90, 120].map(m => (
                                            <button
                                                key={m}
                                                type="button"
                                                onClick={() => setSimTargetMins(m)}
                                                className={`py-2 rounded-xl font-mono font-bold border ${simTargetMins === m ? 'bg-violet-600 border-violet-500 text-white' : 'bg-slate-900 border-slate-800 text-slate-300'}`}
                                            >
                                                {m} دقيقة
                                            </button>
                                        ))}
                                    </div>
                                    <Button
                                        disabled={isStartingRoom}
                                        onClick={() => executeStartRoom('SIM', 'single', simTargetMins)}
                                        className="w-full py-2.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-black text-xs rounded-xl mt-2"
                                    >
                                        {isStartingRoom ? 'جارٍ البدء...' : `⏱️ بدء الجلسة (${simTargetMins} د)`}
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-3 pt-2">
                                <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                                    <label className="text-slate-400 block text-right font-bold">1. اختر مدة الجلسة (مفتوح أو وقت محدد بجرس):</label>
                                    <div className="grid grid-cols-5 gap-1.5">
                                        {[
                                            { m: 0, label: 'مفتوح ♾️' },
                                            { m: 30, label: '30 د' },
                                            { m: 60, label: 'ساعة' },
                                            { m: 90, label: 'ساعة ونص' },
                                            { m: 120, label: 'ساعتين' }
                                        ].map(opt => (
                                            <button
                                                key={opt.m}
                                                type="button"
                                                onClick={() => setPsTargetMins(opt.m)}
                                                className={`py-2 px-1 rounded-xl font-bold text-[10px] border transition ${psTargetMins === opt.m
                                                    ? 'bg-violet-600 border-violet-500 text-white shadow'
                                                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                                                    }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <p className="text-slate-400 text-right font-bold">2. حدد نوع الكونسول ونمط اللعب:</p>
                                <div className="grid grid-cols-2 gap-2.5">
                                    {startModalRoom.supportsPS4 !== false && (
                                        <>
                                            <button
                                                disabled={isStartingRoom}
                                                onClick={() => executeStartRoom('PS4', 'single', psTargetMins)}
                                                className={`p-3.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-violet-500 rounded-2xl text-center space-y-1 transition ${isStartingRoom ? 'opacity-50 cursor-not-allowed' : ''}`}
                                            >
                                                <span className="font-mono font-bold text-violet-400 block">PS4</span>
                                                <span className="font-bold text-white block">👤 فردي</span>
                                                <span className="text-[11px] text-slate-400 font-mono font-bold">{startModalRoom.rates?.ps4Single} ج/س</span>
                                            </button>

                                            <button
                                                disabled={isStartingRoom}
                                                onClick={() => executeStartRoom('PS4', 'multi', psTargetMins)}
                                                className={`p-3.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-violet-500 rounded-2xl text-center space-y-1 transition ${isStartingRoom ? 'opacity-50 cursor-not-allowed' : ''}`}
                                            >
                                                <span className="font-mono font-bold text-violet-400 block">PS4</span>
                                                <span className="font-bold text-white block">👥 Multi (زوجي)</span>
                                                <span className="text-[11px] text-slate-400 font-mono font-bold">{startModalRoom.rates?.ps4Multi} ج/س</span>
                                            </button>
                                        </>
                                    )}

                                    {startModalRoom.supportsPS5 !== false && (
                                        <>
                                            <button
                                                disabled={isStartingRoom}
                                                onClick={() => executeStartRoom('PS5', 'single', psTargetMins)}
                                                className={`p-3.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-rose-500 rounded-2xl text-center space-y-1 transition ${isStartingRoom ? 'opacity-50 cursor-not-allowed' : ''}`}
                                            >
                                                <span className="font-mono font-bold text-rose-400 block">PS5</span>
                                                <span className="font-bold text-white block">👤 فردي</span>
                                                <span className="text-[11px] text-slate-400 font-mono font-bold">{startModalRoom.rates?.ps5Single} ج/س</span>
                                            </button>

                                            <button
                                                disabled={isStartingRoom}
                                                onClick={() => executeStartRoom('PS5', 'multi', psTargetMins)}
                                                className={`p-3.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-rose-500 rounded-2xl text-center space-y-1 transition ${isStartingRoom ? 'opacity-50 cursor-not-allowed' : ''}`}
                                            >
                                                <span className="font-mono font-bold text-rose-400 block">PS5</span>
                                                <span className="font-bold text-white block">👥 Multi (زوجي)</span>
                                                <span className="text-[11px] text-slate-400 font-mono font-bold">{startModalRoom.rates?.ps5Multi} ج/س</span>
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* MODAL 2: إدارة الجلسة النشطة */}
            {activeManageRoom && activeManageRoom.session && (
                <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-2xl w-full text-xs space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                            <div>
                                <h3 className="font-black text-white text-sm">{activeManageRoom.name}</h3>
                                <span className="text-slate-400 text-[11px]">
                                    الوضع الحالي: {activeManageRoom.deviceType === 'SIM' ? 'محاكي قيادة 🏎️' : (activeManageRoom.session.playMode === 'multi' ? 'Multi 👥' : 'فردي 👤')}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                {activeManageRoom.deviceType === 'PS' && (
                                    <button
                                        onClick={() => handleSwitchMode(
                                            activeManageRoom._id,
                                            activeManageRoom.session?.playMode === 'single' ? 'multi' : 'single'
                                        )}
                                        className="px-3 py-1.5 bg-violet-600/20 text-violet-400 border border-violet-500/30 rounded-xl text-[11px] font-bold"
                                    >
                                        تحويل إلى {activeManageRoom.session.playMode === 'single' ? 'Multi 👥' : 'فردي 👤'}
                                    </button>
                                )}
                                <button 
                                    onClick={() => setActiveManageRoom(null)} 
                                    className="p-1 hover:text-white transition"
                                >
                                    <X size={16} className="text-slate-400" />
                                </button>
                            </div>
                        </div>

                        {/* المنيو السريع */}
                        <div className="space-y-2">
                            <label className="text-slate-300 font-bold block">1. اختر من منيو ومشروبات الصالة (إضافة سريعة):</label>
                            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 bg-slate-950 rounded-2xl border border-slate-800">
                                {[...cafeProducts].sort((a, b) => (a.type === 'penalty' ? 1 : 0) - (b.type === 'penalty' ? 1 : 0)).map((prod, idx) => {
                                    const prodKey = prod._id || prod.id || `menu-btn-${idx}`;
                                    const outOfStock = prod.isCountable && prod.stock <= 0;
                                    const isPenalty = prod.type === 'penalty';
                                    return (
                                        <button
                                            key={prodKey}
                                            disabled={isMutatingCharge || outOfStock}
                                            onClick={() => handleAddProductToRoom(prod)}
                                            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition active:scale-95 ${
                                                isPenalty
                                                    ? 'bg-rose-950/40 border-rose-500/40 text-rose-200 hover:bg-rose-950/70'
                                                    : 'bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800 hover:border-emerald-500/50'
                                            } ${outOfStock ? 'opacity-40 cursor-not-allowed' : ''}`}
                                        >
                                            {isPenalty && <AlertTriangle size={11} className="text-rose-400 shrink-0" />}
                                            <span>{prod.name}</span>
                                            <span className={`font-bold ${isPenalty ? 'text-rose-400' : 'text-emerald-400'}`}>
                                                (<span className="font-mono">{prod.price}</span> ج)
                                            </span>
                                            {prod.isCountable && (
                                                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${prod.stock <= 3 ? 'bg-rose-500/20 text-rose-400' : 'bg-slate-800 text-slate-400'}`}>
                                                    {prod.stock}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* صنف حر أو غرامة */}
                        <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                            <label className="text-slate-300 font-bold block">2. أو إضافة طلب حر / غرامة إتلاف غير مسجلة:</label>
                            <div className="grid grid-cols-2 gap-2">
                                <input
                                    type="text"
                                    placeholder="بيان الصنف الحر..."
                                    value={customChargeDesc}
                                    onChange={e => setCustomChargeDesc(e.target.value)}
                                    className="bg-slate-900 border border-slate-800 rounded-xl p-2 text-white text-xs focus:outline-none"
                                />
                                <input
                                    type="number"
                                    placeholder="السعر (ج.م)..."
                                    value={customChargePrice}
                                    onChange={e => setCustomChargePrice(e.target.value)}
                                    className="bg-slate-900 border border-slate-800 rounded-xl p-2 text-white font-mono text-xs focus:outline-none"
                                />
                            </div>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => handleAddCustomCharge('order')}
                                    className="flex-1 py-1.5 bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 rounded-xl font-bold"
                                >
                                    + إضافة طلب حر
                                </button>
                                <button
                                    onClick={() => handleAddCustomCharge('penalty')}
                                    className="flex-1 py-1.5 bg-rose-600/20 text-rose-400 border border-rose-500/30 rounded-xl font-bold"
                                >
                                    + غرامة / إتلاف
                                </button>
                            </div>
                        </div>

                        {/* قائمة الطلبات المسجلة مع إمكانية الحذف بالسيرفر */}
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                            <span className="text-slate-400 font-bold block">الطلبات المسجلة على حساب الغرفة ({roomCharges.length}):</span>
                            {roomCharges.length === 0 ? (
                                <p className="text-slate-600 text-center py-2">لا توجد طلبات مسجلة بعد</p>
                            ) : roomCharges.map((c, idx) => (
                                <div key={c._id || `charge-row-${idx}`} className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 flex justify-between items-center text-[11px]">
                                    <div className="flex items-center gap-2">
                                        <span className="text-white font-bold">{c.qty > 1 ? `${c.qty}x ` : ''}{c.description}</span>
                                        <span className={`px-1.5 py-0.2 text-[9px] rounded font-bold ${c.type === 'penalty' ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                                            {c.type === 'penalty' ? 'غرامة' : 'طلب'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono text-emerald-400 font-bold">{c.price * (c.qty || 1)} ج.م</span>
                                        <button
                                            onClick={() => handleRemoveCharge(c._id)}
                                            className="text-slate-500 hover:text-rose-400 transition p-1"
                                            title="حذف الطلب ورد المخزن"
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="pt-2 border-t border-slate-800 space-y-2">
                            <Button
                                onClick={() => handleStopRoom(activeManageRoom._id)}
                                className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-lg flex items-center justify-center gap-1.5"
                            >
                                <Printer size={15} /> إيقاف اللعب وإصدار الفاتورة 🖨️
                            </Button>

                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    onClick={() => handleVoidRoom('time')}
                                    className="py-2 bg-slate-950 hover:bg-slate-850 text-amber-400 border border-amber-500/30 rounded-xl font-bold text-[11px]"
                                >
                                    ⏳ تصفير وقت الجلسة
                                </button>
                                <button
                                    onClick={() => handleVoidRoom('all')}
                                    className="py-2 bg-slate-950 hover:bg-rose-950/40 text-rose-400 border border-rose-500/30 rounded-xl font-bold text-[11px]"
                                >
                                    🗑️ إلغاء الغرفة بالكامل
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 3: نافذة إدخال باسورد المدير */}
            {showAdminPinModal && (
                <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-xs w-full text-center space-y-4 shadow-2xl">
                        <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto">
                            <KeyRound size={24} />
                        </div>
                        <div>
                            <h3 className="text-sm font-black text-white">تأكيد صلاحية المدير</h3>
                            <p className="text-[11px] text-slate-400 mt-0.5">أدخل الرقم السري للوصول للأسعار والتقارير</p>
                        </div>
                        <input
                            type="password"
                            autoFocus
                            placeholder="أدخل الرقم السري للمدير..."
                            value={adminPinInput}
                            onChange={e => setAdminPinInput(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleVerifyAdminPin()}
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-center text-white text-sm font-mono tracking-widest focus:outline-none focus:border-rose-500"
                        />
                        <div className="flex gap-2">
                            <Button
                                disabled={verifyingPin}
                                onClick={handleVerifyAdminPin}
                                className="flex-1 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl"
                            >
                                {verifyingPin ? 'جارٍ التحقق...' : 'دخول'}
                            </Button>
                            <button
                                onClick={() => { setShowAdminPinModal(false); setAdminPinInput(''); }}
                                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl"
                            >
                                إلغاء
                            </button>
                        </div>

                        <div className="pt-2 border-t border-slate-800">
                            <button
                                onClick={() => {
                                    setShowAdminPinModal(false);
                                    setShowForgotPinModal(true);
                                }}
                                className="text-xs text-rose-400 hover:underline font-bold inline-flex items-center gap-1"
                            >
                                <HelpCircle size={13} /> نسيت كلمة السر؟ (لمالك الصالة)
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 3.1: استعادة كلمة السر بكلمة مرور حساب المالك */}
            {showForgotPinModal && (
                <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl text-xs">
                        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center mx-auto">
                            <Unlock size={24} />
                        </div>
                        <div>
                            <h3 className="text-sm font-black text-white">استعادة الرقم السري لمدير الصالة</h3>
                            <p className="text-[11px] text-slate-400 mt-1">
                                لحماية الصالة، يلزم إدخال <b className="text-white">كلمة مرور حساب المالك</b> لتعيين PIN جديد:
                            </p>
                        </div>

                        <div className="space-y-3 text-right">
                            <div>
                                <label className="text-slate-300 font-bold block text-[11px] mb-1">كلمة مرور حساب المالك:</label>
                                <input
                                    type="password"
                                    placeholder="••••••••"
                                    value={ownerPasswordForReset}
                                    onChange={e => setOwnerPasswordForReset(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white focus:outline-none focus:border-amber-500"
                                />
                            </div>
                            <div>
                                <label className="text-slate-300 font-bold block text-[11px] mb-1">الرقم السري الجديد (4 إلى 8 أرقام):</label>
                                <input
                                    type="password"
                                    inputMode="numeric"
                                    placeholder="مثال: 5588"
                                    value={newRecoveredPin}
                                    onChange={e => setNewRecoveredPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-mono text-center tracking-widest focus:outline-none focus:border-amber-500"
                                />
                            </div>
                        </div>

                        <div className="flex gap-2 pt-2">
                            <Button
                                disabled={verifyingPin}
                                onClick={handleRecoverPin}
                                className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs rounded-xl"
                            >
                                {verifyingPin ? 'جارٍ التحقق...' : 'تأكيد وتعيين الـ PIN'}
                            </Button>
                            <button
                                onClick={() => {
                                    setShowForgotPinModal(false);
                                    setOwnerPasswordForReset('');
                                    setNewRecoveredPin('');
                                }}
                                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl"
                            >
                                إلغاء
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 4: لوحة المدير الكاملة */}
            {showAdminModal && (
                <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-4xl w-full p-6 space-y-5 text-xs shadow-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                            <div className="flex items-center gap-2">
                                <ShieldCheck size={20} className="text-rose-400" />
                                <h2 className="text-base font-black text-white">لوحة مدير الصالة والأجهزة (Lounge Control)</h2>
                            </div>
                            <button
                                onClick={handleCloseAdminModal}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center gap-1"
                                title="إغلاق وقفل لوحة المدير"
                            >
                                <Lock size={13} /> قفل وإغلاق
                            </button>
                        </div>

                        <div className="flex bg-slate-950 p-1 rounded-2xl border border-slate-800 gap-1 overflow-x-auto">
                            {[
                                { id: 'rooms', label: 'الغرف والمحاكيات', icon: Gamepad2 },
                                { id: 'products', label: 'المنيو والمخزن', icon: Coffee },
                                { id: 'refunds', label: `المرتجعات (${pendingRefunds.length})`, icon: RotateCcw },
                                { id: 'shifts', label: 'سجل الورديات', icon: History },
                                { id: 'staff', label: 'الكاشيرية', icon: Users },
                                { id: 'pin', label: 'الرقم السري', icon: KeyRound }
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    onClick={() => {
                                        setAdminActiveTab(tab.id as any);
                                        if (tab.id === 'shifts') fetchShiftsHistory();
                                    }}
                                    className={`flex-1 shrink-0 whitespace-nowrap px-3 py-2 rounded-xl font-bold transition flex items-center justify-center gap-1.5 ${adminActiveTab === tab.id
                                        ? 'bg-rose-600 text-white shadow-lg'
                                        : 'text-slate-400 hover:text-white'
                                        }`}
                                >
                                    <tab.icon size={14} className="shrink-0" /> {tab.label}
                                </button>
                            ))}
                        </div>

                        {/* إدارة حسابات الكاشيرية */}
                        {(adminActiveTab as string) === 'staff' && (
                            <LoungeStaffPanel onNotify={showToast} />
                        )}

                        {/* الغرف: إضافة وتعديل وجدول حقيقي */}
                        {adminActiveTab === 'rooms' && (
                            <div className="space-y-4">
                                <form onSubmit={handleSaveRoom} className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                                    <div className="flex justify-between items-center">
                                        <h4 className="font-bold text-white text-xs">
                                            {editingRoomId ? 'تعديل بيانات وأسعار الجهاز بالسيرفر:' : 'إضافة جهاز أو غرفة جديدة:'}
                                        </h4>
                                        {editingRoomId && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditingRoomId(null);
                                                    setRoomForm({
                                                        name: '',
                                                        category: 'بلايستيشن',
                                                        icon: '🎮',
                                                        billingMode: 'ps',
                                                        minBillableMinutes: 0,
                                                        deviceType: 'PS',
                                                        supportsPS4: true,
                                                        supportsPS5: true,
                                                        ps4Single: 25,
                                                        ps4Multi: 35,
                                                        ps5Single: 45,
                                                        ps5Multi: 60,
                                                        simPrice: 60
                                                    });
                                                }}
                                                className="text-rose-400 hover:underline text-[11px]"
                                            >
                                                إلغاء التعديل والعودة للإضافة
                                            </button>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <label className="text-slate-400 block mb-1">نظام الحساب:</label>
                                            <select
                                                value={roomForm.billingMode}
                                                onChange={e => {
                                                    const mode = e.target.value as 'ps' | 'hourly' | 'orders_only';
                                                    setRoomForm({
                                                        ...roomForm,
                                                        billingMode: mode,
                                                        deviceType: mode === 'ps' ? roomForm.deviceType : 'PS',
                                                        category: mode === 'orders_only' ? 'كافيه' : mode === 'hourly' ? 'ألعاب' : roomForm.category,
                                                        icon: mode === 'orders_only' ? '☕' : mode === 'hourly' ? '🎱' : roomForm.icon
                                                    });
                                                }}
                                                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white"
                                            >
                                                <option value="ps">بلايستيشن / محاكي (Single/Multi)</option>
                                                <option value="hourly">سعر ساعة موحّد (بلياردو/بنج/سينما)</option>
                                                <option value="orders_only">ترابيزة كافيه (طلبات فقط بدون وقت)</option>
                                            </select>
                                        </div>

                                        <div>
                                            <label className="text-slate-400 block mb-1">اسم القسم (قابل للتخصيص):</label>
                                            <input
                                                type="text"
                                                list="sarh-unit-categories"
                                                placeholder="مثلاً: بلايستيشن، كافيه، بلياردو..."
                                                value={roomForm.category}
                                                onChange={e => setRoomForm({ ...roomForm, category: e.target.value })}
                                                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white"
                                            />
                                            <datalist id="sarh-unit-categories">
                                                <option value="بلايستيشن" />
                                                <option value="كافيه" />
                                                <option value="ألعاب" />
                                                <option value="بلياردو" />
                                                <option value="سنوكر" />
                                                <option value="بنج بونج" />
                                                <option value="سينما" />
                                                <option value="VIP" />
                                            </datalist>
                                        </div>

                                        <div>
                                            <label className="text-slate-400 block mb-1">الأيقونة:</label>
                                            <div className="flex items-center gap-1 flex-wrap bg-slate-900 border border-slate-800 rounded-xl p-1.5">
                                                {['🎮', '☕', '🎱', '🏓', '🎬', '👑', '🏎️', '💻'].map((ic) => (
                                                    <button
                                                        key={ic}
                                                        type="button"
                                                        onClick={() => setRoomForm({ ...roomForm, icon: ic })}
                                                        className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center transition ${
                                                            roomForm.icon === ic ? 'bg-violet-600 ring-1 ring-violet-400' : 'hover:bg-slate-800'
                                                        }`}
                                                    >
                                                        {ic}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        {roomForm.billingMode === 'ps' && (
                                            <div>
                                                <label className="text-slate-400 block mb-1">نوع الجهاز:</label>
                                                <select
                                                    value={roomForm.deviceType}
                                                    onChange={e => setRoomForm({ ...roomForm, deviceType: e.target.value as any })}
                                                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white"
                                                >
                                                    <option value="PS">بلايستيشن (PlayStation)</option>
                                                    <option value="SIM">محاكي سيارات (Simulator)</option>
                                                </select>
                                            </div>
                                        )}

                                        <div className={roomForm.billingMode === 'ps' ? '' : 'col-span-2'}>
                                            <label className="text-slate-400 block mb-1">اسم الوحدة / الغرفة / الترابيزة:</label>
                                            <input
                                                type="text"
                                                required
                                                placeholder="مثال: غرفة 1 VIP أو ترابيزة كافيه 5 أو بلياردو 1"
                                                value={roomForm.name}
                                                onChange={e => setRoomForm({ ...roomForm, name: e.target.value })}
                                                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white"
                                            />
                                        </div>
                                    </div>

                                    {roomForm.billingMode !== 'orders_only' && (
                                        <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div>
                                                <label className="text-slate-300 font-bold block text-[11px]">الحد الأدنى لوقت اللعب (Minimum Billable):</label>
                                                <span className="text-slate-500 text-[10px]">أقل مدة تُحسب على العميل في الجلسة المفتوحة (مع 5 دقايق سماحية)</span>
                                            </div>
                                            <select
                                                value={roomForm.minBillableMinutes}
                                                onChange={e => setRoomForm({ ...roomForm, minBillableMinutes: Number(e.target.value) })}
                                                className="bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs sm:w-56"
                                            >
                                                <option value={0}>الافتراضي (60د PS / 30د ألعاب)</option>
                                                <option value={15}>15 دقيقة كحد أدنى</option>
                                                <option value={30}>30 دقيقة (نصف ساعة) كحد أدنى</option>
                                                <option value={45}>45 دقيقة كحد أدنى</option>
                                                <option value={60}>60 دقيقة (ساعة كاملة) كحد أدنى</option>
                                            </select>
                                        </div>
                                    )}

                                    {roomForm.billingMode === 'orders_only' ? (
                                        <div className="p-3 bg-emerald-500/10 border border-emerald-500/25 rounded-xl text-emerald-300 text-[11px]">
                                            ☕ هذه الوحدة <b>طلبات فقط بدون عداد وقت</b> — تفتح بضغطة واحدة لتنزيل المشروبات والأكل مباشرة.
                                        </div>
                                    ) : roomForm.billingMode === 'hourly' ? (
                                        <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800/80">
                                            <label className="text-slate-400 block mb-1">سعر الساعة الموحّد (ج.م):</label>
                                            <input
                                                type="number"
                                                min="0"
                                                value={roomForm.ps4Single}
                                                onChange={e => setRoomForm({ ...roomForm, ps4Single: Number(e.target.value) })}
                                                className="w-full sm:w-48 bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-white font-mono"
                                            />
                                        </div>
                                    ) : roomForm.deviceType === 'PS' ? (
                                        <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800/80 space-y-3">
                                            <div className="flex gap-6">
                                                <label className="flex items-center gap-2 cursor-pointer text-white font-bold">
                                                    <input
                                                        type="checkbox"
                                                        checked={roomForm.supportsPS4}
                                                        onChange={e => setRoomForm({ ...roomForm, supportsPS4: e.target.checked })}
                                                        className="accent-violet-600 rounded"
                                                    />
                                                    <span>يدعم PS4</span>
                                                </label>

                                                <label className="flex items-center gap-2 cursor-pointer text-white font-bold">
                                                    <input
                                                        type="checkbox"
                                                        checked={roomForm.supportsPS5}
                                                        onChange={e => setRoomForm({ ...roomForm, supportsPS5: e.target.checked })}
                                                        className="accent-rose-600 rounded"
                                                    />
                                                    <span>يدعم PS5</span>
                                                </label>
                                            </div>

                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                                                {roomForm.supportsPS4 && (
                                                    <>
                                                        <div>
                                                            <span className="text-[10px] text-slate-400 block">سعر PS4 فردي:</span>
                                                            <input
                                                                type="number"
                                                                value={roomForm.ps4Single}
                                                                onChange={e => setRoomForm({ ...roomForm, ps4Single: Number(e.target.value) })}
                                                                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white font-mono"
                                                            />
                                                        </div>
                                                        <div>
                                                            <span className="text-[10px] text-slate-400 block">سعر PS4 زوجي:</span>
                                                            <input
                                                                type="number"
                                                                value={roomForm.ps4Multi}
                                                                onChange={e => setRoomForm({ ...roomForm, ps4Multi: Number(e.target.value) })}
                                                                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white font-mono"
                                                            />
                                                        </div>
                                                    </>
                                                )}

                                                {roomForm.supportsPS5 && (
                                                    <>
                                                        <div>
                                                            <span className="text-[10px] text-slate-400 block">سعر PS5 فردي:</span>
                                                            <input
                                                                type="number"
                                                                value={roomForm.ps5Single}
                                                                onChange={e => setRoomForm({ ...roomForm, ps5Single: Number(e.target.value) })}
                                                                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white font-mono"
                                                            />
                                                        </div>
                                                        <div>
                                                            <span className="text-[10px] text-slate-400 block">سعر PS5 زوجي:</span>
                                                            <input
                                                                type="number"
                                                                value={roomForm.ps5Multi}
                                                                onChange={e => setRoomForm({ ...roomForm, ps5Multi: Number(e.target.value) })}
                                                                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-white font-mono"
                                                            />
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        <div>
                                            <label className="text-slate-400 block mb-1">سعر ساعة المحاكي (ج.م):</label>
                                            <input
                                                type="number"
                                                value={roomForm.simPrice}
                                                onChange={e => setRoomForm({ ...roomForm, simPrice: Number(e.target.value) })}
                                                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white font-mono"
                                            />
                                        </div>
                                    )}

                                    <Button type="submit" className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl">
                                        {editingRoomId ? 'تحديث وحفظ التعديلات' : '+ حفظ وإضافة الجهاز'}
                                    </Button>
                                </form>

                                <div className="border border-slate-800 rounded-2xl overflow-x-auto">
                                    <table className="w-full min-w-[460px] text-right">
                                        <thead className="bg-slate-950 text-slate-400 p-2">
                                            <tr>
                                                <th className="p-3">اسم الجهاز</th>
                                                <th className="p-3">النوع والأنظمة المتاحة</th>
                                                <th className="p-3">الأسعار المسجلة</th>
                                                <th className="p-3 text-center">إجراءات</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-800/60 font-mono">
                                            {rooms.map((r, idx) => (
                                                <tr key={r._id || `admin-room-${idx}`} className="hover:bg-slate-800/30">
                                                    <td className="p-3 font-bold text-white font-sans">{r.name}</td>
                                                    <td className="p-3 font-sans">
                                                        {r.deviceType === 'SIM' ? '🏎️ محاكي قيادة' : (
                                                            <div className="flex gap-1 flex-wrap">
                                                                {r.supportsPS4 !== false && <span className="bg-violet-500/20 text-violet-400 px-1.5 py-0.5 rounded text-[10px]">PS4</span>}
                                                                {r.supportsPS5 !== false && <span className="bg-rose-500/20 text-rose-400 px-1.5 py-0.5 rounded text-[10px]">PS5</span>}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="p-3 text-slate-300 text-[11px]">
                                                        {r.deviceType === 'SIM'
                                                            ? `${r.rates?.simPrice || 60} ج/ساعة`
                                                            : `${r.supportsPS4 !== false ? `PS4: ${r.rates?.ps4Single}ف/${r.rates?.ps4Multi}م ` : ''}${r.supportsPS5 !== false ? `| PS5: ${r.rates?.ps5Single}ف/${r.rates?.ps5Multi}م` : ''}`}
                                                    </td>
                                                    <td className="p-3 text-center">
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            <button
                                                                onClick={() => {
                                                                    setEditingRoomId(r._id);
                                                                    setRoomForm({
                                                                        name: r.name,
                                                                        category: r.category || (r.deviceType === 'SIM' ? 'محاكيات' : 'بلايستيشن'),
                                                                        icon: r.icon || (r.billingMode === 'orders_only' ? '☕' : '🎮'),
                                                                        billingMode: r.billingMode || 'ps',
                                                                        minBillableMinutes: r.minBillableMinutes || 0,
                                                                        deviceType: r.deviceType,
                                                                        supportsPS4: r.supportsPS4 !== undefined ? r.supportsPS4 : true,
                                                                        supportsPS5: r.supportsPS5 !== undefined ? r.supportsPS5 : true,
                                                                        ps4Single: r.rates?.ps4Single ?? 25,
                                                                        ps4Multi: r.rates?.ps4Multi ?? 35,
                                                                        ps5Single: r.rates?.ps5Single ?? 45,
                                                                        ps5Multi: r.rates?.ps5Multi ?? 60,
                                                                        simPrice: r.rates?.simPrice || 60
                                                                    });
                                                                }}
                                                                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition"
                                                            >
                                                                <Edit3 size={13} />
                                                            </button>
                                                            <button
                                                                onClick={() => handleDeleteRoom(r._id)}
                                                                className="p-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 rounded-lg transition"
                                                            >
                                                                <Trash2 size={13} />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* المنيو والمخزن */}
                        {adminActiveTab === 'products' && (
                            <div className="space-y-4">
                                <form onSubmit={handleSaveProduct} className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                                    <div className="flex justify-between items-center">
                                        <h4 className="font-bold text-white text-xs">
                                            {editingProdId ? 'تعديل بيانات الصنف:' : 'إضافة صنف إلى منيو ومخزن الصالة:'}
                                        </h4>
                                        {editingProdId && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditingProdId(null);
                                                    setProdForm({ name: '', price: '', type: 'order', isCountable: false, stock: '20' });
                                                }}
                                                className="text-rose-400 hover:underline text-[11px]"
                                            >
                                                إلغاء التعديل والعودة للإضافة
                                            </button>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        <input
                                            type="text"
                                            required
                                            placeholder="اسم الصنف (شاي، كانز، مياه)..."
                                            value={prodForm.name}
                                            onChange={e => setProdForm({ ...prodForm, name: e.target.value })}
                                            className="bg-slate-900 border border-slate-800 rounded-xl p-2 text-white"
                                        />
                                        <input
                                            type="number"
                                            required
                                            placeholder="السعر (ج.م)..."
                                            value={prodForm.price}
                                            onChange={e => setProdForm({ ...prodForm, price: e.target.value })}
                                            className="bg-slate-900 border border-slate-800 rounded-xl p-2 text-white font-mono"
                                        />
                                        <select
                                            value={prodForm.type}
                                            onChange={e => setProdForm({ ...prodForm, type: e.target.value as any })}
                                            className="bg-slate-900 border border-slate-800 rounded-xl p-2 text-white"
                                        >
                                            <option value="order">مشروب / سناك</option>
                                            <option value="penalty">غرامة / إتلاف</option>
                                        </select>
                                        <div className="flex items-center gap-2">
                                            <label className="flex items-center gap-1.5 cursor-pointer text-slate-300">
                                                <input
                                                    type="checkbox"
                                                    checked={prodForm.isCountable}
                                                    onChange={e => setProdForm({ ...prodForm, isCountable: e.target.checked })}
                                                    className="accent-rose-600 rounded"
                                                />
                                                <span className="text-[11px] font-bold">صنف بمخزون معدود</span>
                                            </label>
                                        </div>
                                    </div>

                                    {prodForm.isCountable && (
                                        <div>
                                            <label className="text-slate-400 block mb-1">الكمية المتوفرة بالمخزن:</label>
                                            <input
                                                type="number"
                                                placeholder="الكمية بالقطع..."
                                                value={prodForm.stock}
                                                onChange={e => setProdForm({ ...prodForm, stock: e.target.value })}
                                                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2 text-white font-mono"
                                            />
                                        </div>
                                    )}

                                    <Button type="submit" className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl">
                                        {editingProdId ? 'تحديث بيانات الصنف' : '+ حفظ الصنف في المنيو'}
                                    </Button>
                                </form>

                                <div className="border border-slate-800 rounded-2xl overflow-x-auto max-h-56 overflow-y-auto">
                                    <table className="w-full min-w-[460px] text-right">
                                        <thead className="bg-slate-950 text-slate-400">
                                            <tr>
                                                <th className="p-3">الصنف</th>
                                                <th className="p-3">السعر</th>
                                                <th className="p-3">النوع</th>
                                                <th className="p-3">حالة المخزن</th>
                                                <th className="p-3 text-center">إجراءات</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-800/60 font-mono">
                                            {cafeProducts.map((p, idx) => {
                                                const prodId = String(p._id || p.id || `prod-row-${idx}`);
                                                return (
                                                    <tr key={prodId} className="hover:bg-slate-800/30">
                                                        <td className="p-3 font-bold text-white font-sans">{p.name}</td>
                                                        <td className="p-3 text-emerald-400 font-bold">{p.price} ج.م</td>
                                                        <td className="p-3 font-sans">{p.type === 'order' ? 'مشروب' : 'غرامة'}</td>
                                                        <td className="p-3">
                                                            {p.isCountable ? (
                                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${p.stock <= 5 ? 'bg-rose-500/20 text-rose-400' : 'bg-slate-800 text-slate-200'}`}>
                                                                    {p.stock} قطعة
                                                                </span>
                                                            ) : (
                                                                <span className="text-emerald-400 font-sans text-[11px] font-bold">♾️ غير محدود</span>
                                                            )}
                                                        </td>
                                                        <td className="p-3 text-center">
                                                            <div className="flex items-center justify-center gap-1.5">
                                                                <button
                                                                    onClick={() => {
                                                                        setEditingProdId(prodId);
                                                                        setProdForm({
                                                                            name: p.name,
                                                                            price: p.price.toString(),
                                                                            type: p.type,
                                                                            isCountable: p.isCountable,
                                                                            stock: p.stock ? p.stock.toString() : '0'
                                                                        });
                                                                    }}
                                                                    className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition"
                                                                >
                                                                    <Edit3 size={13} />
                                                                </button>
                                                                <button
                                                                    onClick={() => handleDeleteProduct(prodId)}
                                                                    className="p-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 rounded-lg transition"
                                                                >
                                                                    <Trash2 size={13} />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* المرتجعات المعلقة */}
                        {adminActiveTab === 'refunds' && (
                            <div className="space-y-3">
                                {pendingRefunds.length === 0 ? (
                                    <div className="text-center py-12 text-slate-500 bg-slate-950 rounded-2xl border border-slate-800">
                                        لا توجد طلبات مرتجعات أو إلغاء معلقة حالياً.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {pendingRefunds.map((r, idx) => (
                                            <div key={r._id || `pending-ref-${idx}`} className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800 flex justify-between items-center">
                                                <div>
                                                    <span className="font-bold text-rose-400 block text-xs">{r.description}</span>
                                                    <span className="text-[11px] text-slate-400">
                                                        المبلغ المعلّق بعهدة الكاشير: <b className="font-mono text-slate-200">{r.amount}</b> ج.م • الوقت: <span className="font-mono">{new Date(r.createdAt).toLocaleTimeString('ar-EG')}</span>
                                                    </span>
                                                </div>
                                                <div className="flex gap-1.5">
                                                    <button
                                                        disabled={Boolean(processingRefundId)}
                                                        onClick={() => handleProcessRefund(r._id, 'approve')}
                                                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-lg text-[11px]"
                                                    >
                                                        {processingRefundId === r._id ? 'جارٍ...' : 'قبول ✔️'}
                                                    </button>
                                                    <button
                                                        disabled={Boolean(processingRefundId)}
                                                        onClick={() => handleProcessRefund(r._id, 'reject')}
                                                        className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 font-bold rounded-lg text-[11px]"
                                                    >
                                                        رفض ✖️
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* سجل الورديات السابقة */}
                        {adminActiveTab === 'shifts' && (
                            <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                                        <span className="text-slate-400 block mb-1 font-bold">إجمالي مبيعات الشيفت المفتوح:</span>
                                        <span className="text-2xl font-black text-emerald-400 font-mono">
                                            {activeShift ? Number(activeShift.totalSales || 0).toFixed(2) : '0.00'} ج.م
                                        </span>
                                    </div>
                                    <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800">
                                        <span className="text-slate-400 block mb-1 font-bold">الكاش المتوقع بالدرج:</span>
                                        <span className="text-2xl font-black text-sky-400 font-mono">
                                            {activeShift ? Number(activeShift.expectedCash || 0).toFixed(2) : '0.00'} ج.م
                                        </span>
                                    </div>
                                </div>

                                <div className="border border-slate-800 rounded-2xl overflow-x-auto max-h-60 overflow-y-auto">
                                    <table className="w-full min-w-[520px] text-right text-xs">
                                        <thead className="bg-slate-950 text-slate-400">
                                            <tr>
                                                <th className="p-3">رقم الوردية</th>
                                                <th className="p-3">الكاشير</th>
                                                <th className="p-3">إجمالي المبيعات</th>
                                                <th className="p-3">الكاش المستلم</th>
                                                <th className="p-3">العجز / الزيادة</th>
                                                <th className="p-3">تاريخ الإغلاق</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-800/60 font-mono">
                                            {shiftsHistory.length === 0 ? (
                                                <tr>
                                                    <td colSpan={6} className="text-center py-6 text-slate-500 font-sans">
                                                        لا توجد ورديات سابقة مؤرشفة بعد
                                                    </td>
                                                </tr>
                                            ) : shiftsHistory.map((s, idx) => (
                                                <tr key={s._id || idx} className="hover:bg-slate-800/30">
                                                    <td className="p-3 font-bold text-white">{s.shiftNumber}</td>
                                                    <td className="p-3 font-sans text-slate-300">{s.cashierName}</td>
                                                    <td className="p-3 text-emerald-400 font-bold">{s.totalSales?.toFixed(2)} ج</td>
                                                    <td className="p-3 text-white">{s.actualCash?.toFixed(2)} ج</td>
                                                    <td className={`p-3 font-bold ${s.difference < 0 ? 'text-rose-400' : s.difference > 0 ? 'text-sky-400' : 'text-emerald-400'}`}>
                                                        {s.difference?.toFixed(2)} ج
                                                    </td>
                                                    <td className="p-3 text-slate-400">{new Date(s.closedAt).toLocaleDateString('ar-EG')}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* PIN */}
                        {adminActiveTab === 'pin' && (
                            <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 max-w-sm mx-auto space-y-3">
                                <h4 className="font-bold text-white text-xs">تغيير الرقم السري لمدير الصالة (يُحفظ مشفراً في قاعدة البيانات):</h4>
                                <input
                                    type="password"
                                    inputMode="numeric"
                                    placeholder="4 إلى 8 أرقام جديدة..."
                                    value={newAdminPin}
                                    onChange={e => setNewAdminPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
                                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white font-mono text-center text-sm tracking-widest"
                                />
                                <Button
                                    disabled={verifyingPin}
                                    onClick={handleChangePin}
                                    className="w-full py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl"
                                >
                                    {verifyingPin ? 'جارٍ الحفظ...' : 'حفظ وتشفير الرقم السري'}
                                </Button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* MODAL 5: الكافيتريا */}
            {showCafeModal && (
                <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center pb-2 border-b border-slate-800">
                            <h3 className="font-black text-white text-sm flex items-center gap-2">
                                <Coffee className="text-emerald-400" size={18} /> كافيتريا الصالة (بيع مباشر)
                            </h3>
                            <button onClick={() => setShowCafeModal(false)}><X size={16} className="text-slate-400" /></button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                            <div className="sm:col-span-7 space-y-3">
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        placeholder="طلب خارجي حر..."
                                        value={customCafeDesc}
                                        onChange={e => setCustomCafeDesc(e.target.value)}
                                        className="bg-slate-950 border border-slate-800 rounded-xl p-2 text-white text-xs"
                                    />
                                    <div className="flex gap-1">
                                        <input
                                            type="number"
                                            placeholder="السعر"
                                            value={customCafePrice}
                                            onChange={e => setCustomCafePrice(e.target.value)}
                                            className="w-20 bg-slate-950 border border-slate-800 rounded-xl p-2 text-white font-mono text-xs"
                                        />
                                        <button
                                            onClick={() => addCustomToCafe('order')}
                                            className="px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold"
                                        >
                                            +
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                                    {cafeProducts.filter(p => p.type === 'order').map((p, idx) => {
                                        const prodKey = p._id || p.id || `cafe-grid-${idx}`;
                                        const outOfStock = p.isCountable && p.stock <= 0;
                                        return (
                                            <button
                                                key={prodKey}
                                                disabled={outOfStock}
                                                onClick={() => addToCafeCart(p)}
                                                className={`p-3 bg-slate-950 border border-slate-800 rounded-xl text-right transition flex justify-between items-center ${outOfStock ? 'opacity-40 cursor-not-allowed' : 'hover:bg-slate-800 hover:border-emerald-500/40'}`}
                                            >
                                                <div>
                                                    <span className="font-bold text-white block">{p.name}</span>
                                                    {p.isCountable && (
                                                        <span className={`text-[10px] ${p.stock <= 3 ? 'text-rose-400' : 'text-slate-500'}`}>
                                                            متاح: <span className="font-mono">{p.stock}</span>
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="text-emerald-400 font-bold"><span className="font-mono">{p.price}</span> ج</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="sm:col-span-5 bg-slate-950 rounded-2xl border border-slate-800 p-3.5 flex flex-col justify-between space-y-2">
                                <div>
                                    <div className="flex justify-between items-center mb-2">
                                        <h4 className="font-bold text-white text-xs">سلة الطلبات:</h4>
                                        {cafeCart.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setCafeCart([])}
                                                className="text-[10px] text-rose-400 hover:underline font-bold"
                                            >
                                                تفريغ السلة
                                            </button>
                                        )}
                                    </div>
                                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                                        {cafeCart.length === 0 ? (
                                            <p className="text-slate-600 text-center py-4">السلة فارغة</p>
                                        ) : cafeCart.map((item, idx) => {
                                            const itemKey = item._id || item.id || item.name;
                                            return (
                                                <div key={itemKey || `cart-row-${idx}`} className="flex justify-between items-center gap-1.5 p-1.5 bg-slate-900 rounded-lg text-[11px]">
                                                    <span className="truncate flex-1 font-bold text-slate-200">{item.name}</span>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() => updateCafeCartQty(itemKey, -1)}
                                                            className="w-5 h-5 rounded bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 flex items-center justify-center"
                                                        >
                                                            <Minus size={10} />
                                                        </button>
                                                        <span className="font-mono w-5 text-center font-bold text-white">{item.qty}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => updateCafeCartQty(itemKey, 1)}
                                                            className="w-5 h-5 rounded bg-slate-800 hover:bg-emerald-500/20 text-slate-300 hover:text-emerald-400 flex items-center justify-center"
                                                        >
                                                            <Plus size={10} />
                                                        </button>
                                                    </div>
                                                    <span className="font-mono font-bold text-emerald-400 w-12 text-left shrink-0">
                                                        {(item.price * item.qty).toFixed(0)} ج
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="pt-2 border-t border-slate-800 space-y-2">
                                    <div className="flex justify-between font-black text-sm">
                                        <span>الإجمالي:</span>
                                        <span className="font-mono text-emerald-400">
                                            {cafeCart.reduce((s, i) => s + (i.price * i.qty), 0)} ج.م
                                        </span>
                                    </div>
                                    <Button
                                        onClick={handleConfirmCafeSale}
                                        disabled={cafeCart.length === 0}
                                        className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl"
                                    >
                                        دفع وترحيل للدرج 🖨️
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 6: الفاتورة الحرارية (80mm Ready) */}
            {currentBill && (
                <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4">
                    <div className="thermal-print-area bg-white text-slate-950 rounded-3xl p-6 max-w-xs w-full text-xs space-y-3 font-sans shadow-2xl">
                        <div className="text-center pb-2 border-b border-dashed border-slate-400">
                            <h3 className="font-black text-base">{tenantName}</h3>
                            <h4 className="font-bold text-slate-800">
                                {currentBill.roomName}{currentBill.consoleType ? ` (${currentBill.consoleType})` : ''}
                            </h4>
                            <p className="text-[10px] text-slate-500 font-mono mt-0.5">{new Date().toLocaleString('ar-EG')}</p>
                        </div>

                        {currentBill.intervalsDetails?.length > 0 && (
                            <div className="space-y-1 py-1 border-b border-dashed border-slate-400 text-[11px]">
                                <span className="font-bold block">تفاصيل الوقت:</span>
                                {currentBill.intervalsDetails.map((inv: any, idx: number) => (
                                    <div key={idx} className="flex justify-between text-slate-700">
                                        <span>{inv.mode} ({inv.billedMins} دقيقة)</span>
                                        <span className="font-mono font-bold text-slate-950">{Number(inv.cost || 0).toFixed(2)} ج</span>
                                    </div>
                                ))}
                                <div className="flex justify-between font-bold pt-1 text-slate-900">
                                    <span>إجمالي الوقت:</span>
                                    <span className="font-mono">{Number(currentBill.timeCost || 0).toFixed(2)} ج.م</span>
                                </div>
                            </div>
                        )}

                        {currentBill.chargesDetails?.length > 0 && (
                            <div className="space-y-1 py-1 border-b border-dashed border-slate-400 text-[11px]">
                                <span className="font-bold block">المشاريب والطلبات:</span>
                                {currentBill.chargesDetails.map((c: any, idx: number) => {
                                    const qty = Number(c.qty || 1);
                                    const lineTotal = Number(c.price || 0) * qty;
                                    return (
                                        <div key={idx} className="flex justify-between text-slate-700">
                                            <span>{qty > 1 ? `${qty}× ` : ''}{c.description}</span>
                                            <span className="font-mono font-bold text-slate-950">{lineTotal.toFixed(2)} ج</span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        <div className="pt-2 flex justify-between items-center text-sm font-black border-t-2 border-slate-950">
                            <span>الإجمالي المطلوب:</span>
                            <span className="text-base font-mono">{Number(currentBill.total || 0).toFixed(2)} ج.م</span>
                        </div>

                        <p className="text-center text-[10px] text-slate-500 pt-1">شكراً لزيارتكم — نرحب بكم دائماً</p>

                        <div className="no-print pt-3 flex gap-2">
                            <Button
                                onClick={() => window.print()}
                                className="flex-1 py-2.5 bg-slate-950 text-white font-bold text-xs rounded-xl"
                            >
                                <Printer size={14} className="ml-1" /> طباعة 80mm
                            </Button>
                            <button
                                onClick={() => setCurrentBill(null)}
                                className="px-4 py-2.5 bg-slate-200 text-slate-800 rounded-xl font-bold"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 7: تقفيل وردية الصالة وجرد النقدية بالدرج */}
            {showCloseShiftModal && activeShift && (
                <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl p-6 shadow-2xl text-xs space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                            <div className="flex items-center gap-2">
                                <Calculator size={18} className="text-rose-400" />
                                <h3 className="text-base font-bold text-white">إغلاق وردية الصالة ومطابقة الدرج</h3>
                            </div>
                            <span className="text-xs text-slate-400 font-mono">{activeShift.shiftNumber}</span>
                        </div>

                        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] leading-relaxed">
                            💡 <strong>تنبيه مزامنة:</strong> لو الإنترنت كان فاصل في الصالة، تأكد من عودة النت ومزامنة جهاز الكاشير أولاً قبل إغلاق الوردية من الموبايل عشان كل المرتجعات والطلبات الأوفلاين تتحسب بدقة.
                        </div>

                        <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800/80 space-y-2">
                            {Number(activeShift.openingCash || 0) > 0 && (
                                <div className="flex justify-between text-slate-400">
                                    <span>الرصيد الافتتاحي بالدرج:</span>
                                    <span className="text-slate-200 font-bold"><span className="font-mono">{Number(activeShift.openingCash || 0).toFixed(2)}</span> ج.م</span>
                                </div>
                            )}
                            <div className="flex justify-between text-slate-400">
                                <span>مبيعات ألعاب البلايستيشن:</span>
                                <span className="text-white font-bold"><span className="font-mono">{Number(activeShift.timeSales || 0).toFixed(2)}</span> ج.م</span>
                            </div>
                            <div className="flex justify-between text-slate-400">
                                <span>مبيعات طلبات الغرف:</span>
                                <span className="text-emerald-400 font-bold"><span className="font-mono">{Number(activeShift.ordersSales || 0).toFixed(2)}</span> ج.م</span>
                            </div>
                            <div className="flex justify-between text-slate-400">
                                <span>مبيعات الكافيتريا المباشرة:</span>
                                <span className="text-amber-400 font-bold"><span className="font-mono">{Number(activeShift.directCafeSales || 0).toFixed(2)}</span> ج.م</span>
                            </div>
                            <div className="flex justify-between text-slate-300 font-bold pt-2 border-t border-slate-800 text-sm">
                                <span>الكاش المتوقع في الدرج:</span>
                                <span className="text-sky-400"><span className="font-mono">{expectedCashNum.toFixed(2)}</span> ج.م</span>
                            </div>
                        </div>

                        <form onSubmit={handleConfirmCloseShift} className="space-y-3">
                            <div>
                                <label className="text-slate-400 block mb-1">المبلغ الفعلي المستلم في الدرج (ج.م):</label>
                                <input
                                    type="number"
                                    required
                                    step="0.01"
                                    value={actualCashInput}
                                    onChange={e => setActualCashInput(e.target.value)}
                                    placeholder="أدخل المبلغ الفعلي بعد عدّ الدرج..."
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-rose-500"
                                />
                            </div>

                            {actualCashInput !== '' && (
                                <div className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between border ${shiftDiff === 0
                                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                                    : shiftDiff > 0
                                        ? 'bg-sky-500/10 border-sky-500/20 text-sky-400'
                                        : 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                                    }`}>
                                    <span>حالة النقدية:</span>
                                    <span>
                                        {shiftDiff === 0 && <>مطابق تماماً (<span className="font-mono">0.00</span>)</>}
                                        {shiftDiff > 0 && <>زيادة في الدرج: <span dir="ltr" className="font-mono inline-block">+{shiftDiff.toFixed(2)}</span> ج.م</>}
                                        {shiftDiff < 0 && <>عجز في الدرج: <span dir="ltr" className="font-mono inline-block">{shiftDiff.toFixed(2)}</span> ج.م</>}
                                    </span>
                                </div>
                            )}

                            <div>
                                <label className="text-slate-400 block mb-1">ملاحظات التقفيل والتسليم:</label>
                                <textarea
                                    rows={2}
                                    value={shiftNotes}
                                    onChange={e => setShiftNotes(e.target.value)}
                                    placeholder="أي ملاحظات حول عهدة الدرج أو الشيفت..."
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500 resize-none"
                                />
                            </div>

                            <div className="flex gap-2 pt-2">
                                <Button
                                    type="submit"
                                    disabled={closingShiftLoading}
                                    className="flex-1 py-3 text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-xl"
                                >
                                    {closingShiftLoading ? 'جارٍ الإغلاق...' : 'تأكيد وإغلاق الوردية'}
                                </Button>
                                <button
                                    type="button"
                                    onClick={() => setShowCloseShiftModal(false)}
                                    className="px-4 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition"
                                >
                                    إلغاء
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* تقرير إغلاق الوردية Z-Report (80mm Ready) */}
            {shiftReport && (
                <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4">
                    <div className="thermal-print-area bg-white text-slate-950 rounded-3xl p-6 max-w-sm w-full text-xs space-y-3 font-sans shadow-2xl text-center">
                        <div className="space-y-0.5">
                            <p className="font-black text-sm text-slate-900">{tenantName}</p>
                            <h3 className="font-black text-base text-rose-600">تقرير تقفيل وردية الصالة (Z-Report)</h3>
                        </div>
                        <p className="text-slate-500 font-bold">
                            الكاشير: {shiftReport.shiftDetails?.cashierName || shiftReport.cashierName || 'كاشير الصالة'}
                        </p>

                        <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-right space-y-1.5">
                            <div className="flex justify-between">
                                <span>رقم الشيفت:</span>
                                <b className="font-mono">{shiftReport.shiftDetails?.shiftNumber || shiftReport.shiftNumber || 'LSH-0001'}</b>
                            </div>
                            {Number(shiftReport.financialSummary?.openingCash || 0) > 0 && (
                                <div className="flex justify-between">
                                    <span>رصيد افتتاحي:</span>
                                    <b><span className="font-mono">{Number(shiftReport.financialSummary.openingCash).toFixed(2)}</span> ج.م</b>
                                </div>
                            )}
                            <div className="flex justify-between">
                                <span>ساعات اللعب المفوترة:</span>
                                <b><span className="font-mono">{shiftReport.financialSummary?.totalHoursBilled ?? shiftReport.totalHoursBilled ?? 0}</span> ساعة</b>
                            </div>
                            <div className="flex justify-between">
                                <span>مبيعات الوقت:</span>
                                <b><span className="font-mono">{Number(shiftReport.financialSummary?.timeSales ?? shiftReport.timeSales ?? 0).toFixed(2)}</span> ج.م</b>
                            </div>
                            <div className="flex justify-between">
                                <span>طلبات الغرف:</span>
                                <b><span className="font-mono">{Number(shiftReport.financialSummary?.ordersSales ?? shiftReport.ordersSales ?? 0).toFixed(2)}</span> ج.م</b>
                            </div>
                            <div className="flex justify-between">
                                <span>كافيتريا مباشر:</span>
                                <b><span className="font-mono">{Number(shiftReport.financialSummary?.directCafeSales ?? shiftReport.directCafeSales ?? 0).toFixed(2)}</span> ج.م</b>
                            </div>
                            <div className="flex justify-between pt-1 border-t border-slate-200">
                                <span>الكاش المتوقع بالدرج:</span>
                                <b><span className="font-mono">{Number(shiftReport.financialSummary?.expectedCash ?? shiftReport.expectedCash ?? 0).toFixed(2)}</span> ج.م</b>
                            </div>
                            <div className="flex justify-between text-rose-600 font-black text-sm pt-1 border-t border-slate-200">
                                <span>الكاش الفعلي المستلم:</span>
                                <b><span className="font-mono">{Number(shiftReport.financialSummary?.actualCash ?? shiftReport.actualCash ?? 0).toFixed(2)}</span> ج.م</b>
                            </div>
                            <div className="flex justify-between text-[11px] font-bold">
                                <span>الفارق (عجز / زيادة):</span>
                                <b className={(shiftReport.financialSummary?.difference ?? shiftReport.difference ?? 0) < 0 ? 'text-rose-600' : 'text-emerald-600'}>
                                    <span dir="ltr" className="font-mono inline-block">{Number(shiftReport.financialSummary?.difference ?? shiftReport.difference ?? 0).toFixed(2)}</span> ج.م
                                </b>
                            </div>
                            {(shiftReport.carriedOverRoomsCount || shiftReport.shiftDetails?.carriedOverRoomsCount || 0) > 0 && (
                                <div className="pt-1.5 mt-1 border-t border-slate-200 text-center">
                                    <span className="inline-block text-[11px] font-bold text-sky-700 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1">
                                        🔄 تم ترحيل ({shiftReport.carriedOverRoomsCount || shiftReport.shiftDetails?.carriedOverRoomsCount}) غرفة شغالة تلقائياً للوردية التالية
                                    </span>
                                </div>
                            )}
                            {(shiftReport.notes || shiftReport.shiftDetails?.notes) && (
                                <div className="pt-2 mt-1 border-t border-slate-200 text-right">
                                    <span className="text-[11px] font-bold text-amber-700 block mb-0.5">ملاحظات الكاشير:</span>
                                    <p className="text-[11px] text-slate-700 whitespace-pre-wrap bg-amber-50 border border-amber-200 rounded-lg p-2">
                                        {shiftReport.notes || shiftReport.shiftDetails?.notes}
                                    </p>
                                </div>
                            )}
                        </div>

                        <div className="no-print space-y-2 pt-2">
                            <button
                                type="button"
                                onClick={async () => {
                                    try {
                                        const res = await exportZReportPdf(shiftReport, tenantName);
                                        showToast(
                                            res === 'shared'
                                                ? 'تم تجهيز ملف الـ PDF للمشاركة على واتساب'
                                                : 'تم تحميل ملف التقرير PDF بنجاح',
                                            'success'
                                        );
                                    } catch {
                                        showToast('تعذر إنشاء ملف الـ PDF، جرب مرة أخرى', 'error');
                                    }
                                }}
                                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs rounded-xl transition shadow-md"
                            >
                                <FileText size={15} /> تحميل / مشاركة التقرير PDF
                            </button>
                            <div className="flex gap-2">
                                <a
                                    href={buildZReportWhatsAppUrl(shiftReport, tenantName)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl transition shadow-md"
                                >
                                    <MessageCircle size={15} /> إرسال لواتساب المدير
                                </a>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const txt = formatZReportWhatsAppText(shiftReport, tenantName);
                                        navigator.clipboard?.writeText(txt);
                                        showToast('تم نسخ ملخص الـ Z-Report جاهز للصق في واتساب', 'success');
                                    }}
                                    className="inline-flex items-center justify-center gap-1 px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold text-xs transition"
                                    title="نسخ التقرير"
                                >
                                    <Copy size={14} /> نسخ
                                </button>
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    onClick={() => window.print()}
                                    className="flex-1 py-2.5 bg-slate-950 text-white font-bold text-xs rounded-xl"
                                >
                                    <Printer size={14} className="ml-1" /> طباعة الجرد 80mm
                                </Button>
                                <button
                                    onClick={() => setShiftReport(null)}
                                    className="px-4 py-2.5 bg-slate-200 text-slate-800 rounded-xl font-bold"
                                >
                                    إغلاق
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* نافذة الاشتراك */}
            {(isBlocked || showSubModal) && (
                <SubscriptionModal
                    appModule="lounge"
                    appName="صَرْح Lounge للألعاب والبلايستيشن"
                    price={250}
                    canClose={!isBlocked}
                    onClose={() => setShowSubModal(false)}
                    onSuccess={() => {
                        setShowSubModal(false);
                        setIsBlocked(false);
                        fetchLoungeData({ forceServer: true });
                    }}
                />
            )}
            {/* إشعار Toast عائم أنيق بدل رسائل المتصفح المزعجة */}
            {toast && (
                <div
                    role="status"
                    className={`no-print fixed bottom-4 left-1/2 -translate-x-1/2 z-[110] max-w-[92vw] px-4 py-2.5 rounded-2xl border text-xs font-bold shadow-2xl backdrop-blur-md flex items-center gap-2 ${
                        toast.type === 'error'
                            ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
                            : toast.type === 'info'
                                ? 'bg-slate-900/95 border-sky-500/40 text-sky-200'
                                : 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
                    }`}
                >
                    <span>{toast.message}</span>
                    <button
                        type="button"
                        onClick={() => setToast(null)}
                        className="text-slate-400 hover:text-white transition p-0.5"
                    >
                        <X size={13} />
                    </button>
                </div>
            )}

            {/* شاشة القفل التام ومنع التفاعل أثناء معالجة أي طلب (Full-Screen Action Blocker) */}
            {isGlobalLoading && (
                <div
                    className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[9999] flex flex-col items-center justify-center p-4 select-none cursor-wait animate-in fade-in duration-150"
                    style={{ pointerEvents: 'all' }}
                >
                    <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 flex flex-col items-center gap-4 shadow-2xl max-w-xs w-full text-center">
                        <div className="w-14 h-14 rounded-2xl bg-violet-600/15 border border-violet-500/30 text-violet-400 flex items-center justify-center shadow-inner">
                            <RefreshCw size={28} className="animate-spin text-violet-400" />
                        </div>
                        <div>
                            <h4 className="text-white font-black text-sm">جارٍ تنفيذ العملية...</h4>
                            <p className="text-slate-400 text-xs mt-1.5 leading-relaxed font-medium">{loadingMessage}</p>
                        </div>
                        <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden border border-slate-800">
                            <div className="bg-gradient-to-r from-violet-600 via-indigo-500 to-violet-600 h-full w-full animate-pulse rounded-full" />
                        </div>
                    </div>
                </div>
            )}
            <LoungeQrAlerts onAccepted={() => fetchLoungeData({ forceServer: true })} />
            <div className="fixed bottom-4 right-4 z-40">
                <RoomQrGalleryButton rooms={rooms} />
            </div>
        </div>
    );
}