'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
    Bike,
    CheckCircle2,
    Flame,
    Phone,
    RefreshCw,
    Store,
    User,
    AlertCircle,
    PlusCircle
} from 'lucide-react';
import AswanMapPicker, { type LatLng } from '@/components/AswanMapPicker';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
const TRACKING_STORAGE_KEY = 'sarh_rider_active_tracking';

interface FareEstimate {
    distanceKm: number;
    distanceSource: string;
    pricePerKm: number;
    baseMinDeliveryFee: number;
    surchargeAmount: number;
    surchargeZoneName: string;
    minDeliveryFee: number;
}

interface TrackedOrder {
    orderCode: string;
    trackingToken: string;
    status: 'pending' | 'accepted' | 'picked_up' | 'delivered' | 'cancelled';
    serviceType: string;
    distanceKm: number;
    minDeliveryFee: number;
    deliveryFee: number;
    orderAmount: number;
    surchargeAmount: number;
    surchargeZoneName: string;
    boostCount: number;
    rider: { name: string; phone: string; vehicleType: string } | null;
}

export default function SarhRidersOrderPage() {
    const [requesterType, setRequesterType] = useState<'customer' | 'merchant'>('customer');
    const [serviceType, setServiceType] = useState<'delivery' | 'ride'>('delivery');
    const [merchantName, setMerchantName] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [pickupAddress, setPickupAddress] = useState('');
    const [dropoffAddress, setDropoffAddress] = useState('');
    const [pickupCoords, setPickupCoords] = useState<LatLng | null>(null);
    const [dropoffCoords, setDropoffCoords] = useState<LatLng | null>(null);
    const [orderAmount, setOrderAmount] = useState('0');
    const [deliveryFee, setDeliveryFee] = useState('35');
    const [notes, setNotes] = useState('');

    const [estimate, setEstimate] = useState<FareEstimate | null>(null);
    const [estimating, setEstimating] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    // Tracking state
    const [trackingToken, setTrackingToken] = useState<string | null>(null);
    const [trackedOrder, setTrackedOrder] = useState<TrackedOrder | null>(null);
    const [customBoost, setCustomBoost] = useState('');
    const [boosting, setBoosting] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const saved = localStorage.getItem(TRACKING_STORAGE_KEY);
        if (saved) setTrackingToken(saved);
    }, []);

    // Auto-estimate when both map pins are set
    useEffect(() => {
        if (!pickupCoords || !dropoffCoords) return;
        let cancelled = false;
        const runEstimate = async () => {
            setEstimating(true);
            try {
                const res = await fetch(`${API_BASE}/riders/public/estimate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ city: 'aswan', pickupCoords, dropoffCoords })
                });
                const data = await res.json();
                if (!cancelled && res.ok && data.estimate) {
                    setEstimate(data.estimate);
                    setDeliveryFee((prev) => {
                        const prevNum = Number(prev) || 0;
                        return String(Math.max(prevNum, data.estimate.minDeliveryFee));
                    });
                }
            } catch {
                // ignore transient error
            } finally {
                if (!cancelled) setEstimating(false);
            }
        };
        runEstimate();
        return () => { cancelled = true; };
    }, [pickupCoords, dropoffCoords]);

    const fetchTracking = useCallback(async (tk: string) => {
        try {
            const res = await fetch(`${API_BASE}/riders/public/orders/${tk}`);
            const data = await res.json();
            if (res.ok && data.order) {
                setTrackedOrder(data.order);
            } else {
                localStorage.removeItem(TRACKING_STORAGE_KEY);
                setTrackingToken(null);
            }
        } catch {
            // ignore offline tick
        }
    }, []);

    useEffect(() => {
        if (!trackingToken) return;
        fetchTracking(trackingToken);
        const timer = setInterval(() => fetchTracking(trackingToken), 8000);
        return () => clearInterval(timer);
    }, [trackingToken, fetchTracking]);

    const handleSubmitOrder = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setSuccessMsg(null);
        setSubmitting(true);
        try {
            const res = await fetch(`${API_BASE}/riders/public/orders`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    city: 'aswan',
                    requesterType,
                    serviceType,
                    merchantName: requesterType === 'merchant' ? merchantName : '',
                    customerName,
                    customerPhone,
                    pickupAddress,
                    pickupCoords,
                    dropoffAddress,
                    dropoffCoords,
                    orderAmount: Number(orderAmount) || 0,
                    deliveryFee: Number(deliveryFee) || 35,
                    notes
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'تعذر إرسال الطلب');

            localStorage.setItem(TRACKING_STORAGE_KEY, data.trackingToken);
            setTrackingToken(data.trackingToken);
            setSuccessMsg('تم إرسال طلبك لكل طيّاري أسوان المتاحين!');
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'حدث خطأ غير متوقع');
        } finally {
            setSubmitting(false);
        }
    };

    const handleBoost = async (targetFee: number) => {
        if (!trackingToken) return;
        setBoosting(true);
        setErrorMsg(null);
        setSuccessMsg(null);
        try {
            const res = await fetch(`${API_BASE}/riders/public/orders/${trackingToken}/boost`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newDeliveryFee: targetFee })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'تعذر رفع السعر');
            setSuccessMsg(data.message);
            setCustomBoost('');
            await fetchTracking(trackingToken);
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'تعذر رفع السعر');
        } finally {
            setBoosting(false);
        }
    };

    const handleNewOrder = () => {
        localStorage.removeItem(TRACKING_STORAGE_KEY);
        setTrackingToken(null);
        setTrackedOrder(null);
        setErrorMsg(null);
        setSuccessMsg(null);
    };

    // Live Tracking Screen
    if (trackingToken && trackedOrder) {
        const statusMap: Record<string, { label: string; color: string }> = {
            pending: { label: 'جاري البحث عن طيّار في أسوان...', color: 'text-amber-400' },
            accepted: { label: 'طيّار قبل طلبك وفي الطريق للاستلام 🏍️', color: 'text-blue-400' },
            picked_up: { label: 'تم الاستلام — الطيّار في طريقه إليك 🚀', color: 'text-emerald-400' },
            delivered: { label: 'تم التسليم بنجاح ✅', color: 'text-emerald-400' },
            cancelled: { label: 'تم إلغاء الطلب', color: 'text-red-400' }
        };
        const st = statusMap[trackedOrder.status] || statusMap.pending;

        return (
            <div dir="rtl" className="min-h-screen bg-slate-950 text-white p-4 flex items-center justify-center">
                <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
                    <div className="flex items-center justify-between">
                        <div>
                            <div className="text-xs text-slate-400">كود المتابعة</div>
                            <div className="font-mono text-lg font-bold text-amber-400">{trackedOrder.orderCode}</div>
                        </div>
                        <button
                            onClick={() => fetchTracking(trackingToken)}
                            className="p-2 rounded-xl bg-slate-800 text-slate-300"
                            title="تحديث"
                        >
                            <RefreshCw className="w-4 h-4" />
                        </button>
                    </div>

                    <div className={`p-4 rounded-xl bg-slate-950 border border-slate-800 text-center font-bold ${st.color}`}>
                        {st.label}
                    </div>

                    {errorMsg && (
                        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
                        </div>
                    )}
                    {successMsg && (
                        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-3 text-center">
                        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                            <div className="text-xs text-slate-400">أجر التوصيل الحالي</div>
                            <div className="text-xl font-bold text-emerald-400">{trackedOrder.deliveryFee} ج.م</div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                            <div className="text-xs text-slate-400">المسافة</div>
                            <div className="text-xl font-bold text-white">
                                {trackedOrder.distanceKm > 0 ? `${trackedOrder.distanceKm} كم` : 'أسوان'}
                            </div>
                        </div>
                    </div>

                    {/* Rider Info Card once accepted */}
                    {trackedOrder.rider && (
                        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                            <div>
                                <div className="text-xs text-emerald-300">الطيّار المسؤول عن طلبك</div>
                                <div className="font-bold text-base text-white mt-0.5">{trackedOrder.rider.name}</div>
                                <div className="text-xs text-slate-300">{trackedOrder.rider.phone}</div>
                            </div>
                            <a
                                href={`tel:${trackedOrder.rider.phone}`}
                                className="px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm flex items-center gap-1.5"
                            >
                                <Phone className="w-4 h-4" /> اتصال
                            </a>
                        </div>
                    )}

                    {/* Boost Fare while pending */}
                    {trackedOrder.status === 'pending' && (
                        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                            <div className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
                                <Flame className="w-4 h-4" /> عايز طيّار يقبل أسرع؟ زوّد السعر (Boost)
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                                {[5, 10, 20].map((inc) => (
                                    <button
                                        key={inc}
                                        disabled={boosting}
                                        onClick={() => handleBoost(trackedOrder.deliveryFee + inc)}
                                        className="py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm"
                                    >
                                        +{inc} ج.م
                                    </button>
                                ))}
                            </div>
                            <div className="flex gap-2">
                                <input
                                    type="number"
                                    min={trackedOrder.deliveryFee + 5}
                                    max={1000}
                                    value={customBoost}
                                    onChange={(e) => setCustomBoost(e.target.value)}
                                    placeholder={`أو اكتب مبلغ أعلى من ${trackedOrder.deliveryFee + 4}`}
                                    className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                                />
                                <button
                                    disabled={boosting || !customBoost}
                                    onClick={() => handleBoost(Number(customBoost))}
                                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold text-sm"
                                >
                                    رفع
                                </button>
                            </div>
                        </div>
                    )}

                    {['delivered', 'cancelled'].includes(trackedOrder.status) && (
                        <button
                            onClick={handleNewOrder}
                            className="w-full py-3 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5"
                        >
                            <PlusCircle className="w-4 h-4" /> طلب مشوار / توصيل جديد
                        </button>
                    )}
                </div>
            </div>
        );
    }

    const minAllowed = estimate?.minDeliveryFee ?? 35;

    return (
        <div dir="rtl" className="min-h-screen bg-slate-950 text-white p-4 pb-16">
            <div className="max-w-lg mx-auto space-y-5">
                <div className="flex items-center gap-3 pt-2">
                    <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                        <Bike className="w-6 h-6 text-amber-400" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold">اطلب طيّار — صَرْح Riders أسوان</h1>
                        <p className="text-xs text-slate-400">مركز أسوان بالكامل (من صحاري لحد دراو) • تسعيرة عادلة بالكيلو</p>
                    </div>
                </div>

                {errorMsg && (
                    <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
                    </div>
                )}

                <form onSubmit={handleSubmitOrder} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4">
                    {/* Requester & Service Type */}
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => setRequesterType('customer')}
                            className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                                requesterType === 'customer' ? 'bg-amber-500 text-slate-950' : 'bg-slate-950 text-slate-400 border border-slate-800'
                            }`}
                        >
                            <User className="w-4 h-4" /> زبون عادي
                        </button>
                        <button
                            type="button"
                            onClick={() => setRequesterType('merchant')}
                            className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                                requesterType === 'merchant' ? 'bg-amber-500 text-slate-950' : 'bg-slate-950 text-slate-400 border border-slate-800'
                            }`}
                        >
                            <Store className="w-4 h-4" /> مطعم / صيدلية / محل
                        </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => setServiceType('delivery')}
                            className={`py-2 rounded-xl text-xs font-bold ${
                                serviceType === 'delivery' ? 'bg-slate-800 text-amber-400 border border-amber-500/40' : 'bg-slate-950 text-slate-400 border border-slate-800'
                            }`}
                        >
                            📦 توصيل طلب / أكل / دواء
                        </button>
                        <button
                            type="button"
                            onClick={() => setServiceType('ride')}
                            className={`py-2 rounded-xl text-xs font-bold ${
                                serviceType === 'ride' ? 'bg-slate-800 text-amber-400 border border-amber-500/40' : 'bg-slate-950 text-slate-400 border border-slate-800'
                            }`}
                        >
                            🏍️ مشوار راكب موتوسيكل
                        </button>
                    </div>

                    {/* Interactive Free Map */}
                    <AswanMapPicker
                        pickupCoords={pickupCoords}
                        dropoffCoords={dropoffCoords}
                        onChangePickup={setPickupCoords}
                        onChangeDropoff={setDropoffCoords}
                    />

                    {/* Estimate Summary */}
                    <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                        <div>
                            <div className="text-xs text-slate-400">
                                {estimating ? 'جاري حساب المسافة...' : estimate ? `المسافة: ${estimate.distanceKm} كم (${estimate.pricePerKm} ج.م/كم)` : 'حدد النقطتين على الخريطة لحساب المسافة'}
                            </div>
                            {estimate && estimate.surchargeAmount > 0 && (
                                <div className="text-[11px] text-amber-400 mt-0.5">
                                    + إضافة منطقة {estimate.surchargeZoneName}: {estimate.surchargeAmount} ج.م
                                </div>
                            )}
                        </div>
                        <div className="text-left">
                            <div className="text-[11px] text-slate-400">الحد الأدنى</div>
                            <div className="text-lg font-bold text-emerald-400">{minAllowed} ج.م</div>
                        </div>
                    </div>

                    {requesterType === 'merchant' && (
                        <input
                            required
                            value={merchantName}
                            onChange={(e) => setMerchantName(e.target.value)}
                            placeholder="اسم المطعم / الصيدلية / المحل *"
                            className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                        />
                    )}

                    <input
                        required
                        value={pickupAddress}
                        onChange={(e) => setPickupAddress(e.target.value)}
                        placeholder="عنوان الاستلام + علامة مميزة (مثال: أطلس قدام صيدلية كذا) *"
                        className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                    />

                    <input
                        required
                        value={dropoffAddress}
                        onChange={(e) => setDropoffAddress(e.target.value)}
                        placeholder="عنوان التوصيل + علامة مميزة *"
                        className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                    />

                    <div className="grid grid-cols-2 gap-3">
                        <input
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="اسمك"
                            className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                        />
                        <input
                            required
                            type="tel"
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value)}
                            placeholder="موبايلك (01xxxxxxxxx) *"
                            className="w-full px-3.5 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[11px] text-slate-400 mb-1">سعرك للتوصيل (الحد الأدنى {minAllowed} ج.م)</label>
                            <input
                                required
                                type="number"
                                min={minAllowed}
                                max={1000}
                                value={deliveryFee}
                                onChange={(e) => setDeliveryFee(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-emerald-500/40 text-emerald-400 font-bold text-base"
                            />
                        </div>
                        {serviceType === 'delivery' && (
                            <div>
                                <label className="block text-[11px] text-slate-400 mb-1">قيمة الطلب للتحصيل (اختياري)</label>
                                <input
                                    type="number"
                                    min="0"
                                    value={orderAmount}
                                    onChange={(e) => setOrderAmount(e.target.value)}
                                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                                />
                            </div>
                        )}
                    </div>

                    <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="تفاصيل إضافية للطيّار..."
                        rows={2}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm"
                    />

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-base transition"
                    >
                        {submitting ? 'جاري إرسال الطلب...' : `اطلب طيّار الآن (${deliveryFee} ج.م)`}
                    </button>
                </form>
            </div>
        </div>
    );
}
