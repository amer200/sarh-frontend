'use client';

import React, { useState } from 'react';
import api from '@/lib/api';
import { ShieldAlert, CheckCircle2, AlertCircle, Upload, X, Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface SubscriptionModalProps {
    appModule?: 'lounge' | 'pos' | 'retail' | 'fleet';
    appName?: string;
    price?: number;
    canClose?: boolean;
    onClose?: () => void;
    onSuccess?: () => void;
}

export default function SubscriptionModal({
    appModule = 'lounge',
    appName = 'صَرْح Lounge للألعاب والبلايستيشن',
    price = 250,
    canClose = false,
    onClose,
    onSuccess = () => { }
}: SubscriptionModalProps) {
    const currentPrice = price || 250;

    const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly'>('monthly');
    const [formData, setFormData] = useState({
        senderPhoneOrName: '',
        paymentMethod: 'instapay' as 'instapay' | 'e_wallet',
        screenshotUrl: '',
        notes: ''
    });
    const [uploadPreviewName, setUploadPreviewName] = useState('');
    const [copied, setCopied] = useState(false);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    const TRANSFER_NUMBER = '01152306375';
    const displayAmount = selectedPlan === 'yearly' ? currentPrice * 10 : currentPrice;

    const handleCopyNumber = async () => {
        try {
            await navigator.clipboard.writeText(TRANSFER_NUMBER);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // تجاهل خطأ النسخ في المتصفحات غير الداعمة
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
            setErrorMsg('يرجى اختيار صورة صالحة (PNG / JPG / WEBP)');
            return;
        }
        if (file.size > 3 * 1024 * 1024) {
            setErrorMsg('حجم الصورة يجب أن لا يتجاوز 3 ميجابايت');
            return;
        }

        setErrorMsg('');
        setUploadPreviewName(file.name);
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setFormData((prev) => ({ ...prev, screenshotUrl: reader.result as string }));
            }
        };
        reader.readAsDataURL(file);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg('');
        setMessage('');

        if (!formData.screenshotUrl.trim()) {
            setErrorMsg('يرجى رفع صورة إيصال التحويل أو إدخال رابط الصورة');
            return;
        }

        setLoading(true);
        try {
            const payload = {
                appModule,
                senderPhoneOrName: formData.senderPhoneOrName.trim(),
                amount: displayAmount,
                paymentMethod: formData.paymentMethod,
                screenshotUrl: formData.screenshotUrl.trim(),
                notes: formData.notes.trim() || `اشتراك ${selectedPlan === 'yearly' ? 'سنوي' : 'شهري'} - ${appName}`
            };

            const res = await api.post('/subscriptions/proof', payload);
            setMessage(res.data?.message || 'تم استلام الإشعار وتفعيل مهلة الـ 24 ساعة بنجاح');
            setTimeout(() => {
                onSuccess();
            }, 1500);
        } catch (err: any) {
            setErrorMsg((err.response && err.response.data && err.response.data.error) || 'فشل إرسال إشعار الدفع');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4 backdrop-blur-md" dir="rtl">
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full space-y-5 shadow-2xl text-xs max-h-[92vh] overflow-y-auto relative">

                {canClose && onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        className="absolute top-4 left-4 p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition"
                        title="إغلاق"
                    >
                        <X size={16} />
                    </button>
                )}

                {/* Header */}
                <div className="text-center space-y-2">
                    <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto shadow-lg">
                        <ShieldAlert size={28} />
                    </div>
                    <h2 className="text-lg font-black text-white">
                        {canClose ? `ترقية اشتراك (${appName})` : `انتهت فترة التجربة أو الاشتراك (${appName})`}
                    </h2>
                    <p className="text-slate-400 text-xs">
                        اختر الباقة وحوّل المبلغ ثم ارفع صورة الإيصال ليتم تفعيل مهلة 24 ساعة للعمل فوراً لحين اعتماد الإدارة.
                    </p>
                </div>

                {/* Plan Toggle */}
                <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800">
                    <button
                        type="button"
                        onClick={() => setSelectedPlan('monthly')}
                        className={`py-2 px-3 rounded-xl font-bold transition ${selectedPlan === 'monthly' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                        شهري ({currentPrice} ج.م)
                    </button>
                    <button
                        type="button"
                        onClick={() => setSelectedPlan('yearly')}
                        className={`py-2 px-3 rounded-xl font-bold transition ${selectedPlan === 'yearly' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                        سنوي ({currentPrice * 10} ج.م — شهرين مجاناً)
                    </button>
                </div>

                {/* Payment Methods Info Box */}
                <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2.5">
                    <div className="flex justify-between items-center text-slate-300">
                        <span>طريقة الدفع:</span>
                        <select
                            value={formData.paymentMethod}
                            onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value as 'instapay' | 'e_wallet' })}
                            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-bold focus:outline-none"
                        >
                            <option value="instapay">InstaPay (إنستا باي)</option>
                            <option value="e_wallet">محفظة إلكترونية</option>
                        </select>
                    </div>
                    <div className="flex justify-between items-center text-slate-300 font-mono">
                        <span className="font-sans">
                            {formData.paymentMethod === 'e_wallet' ? 'رقم المحفظة الإلكترونية:' : 'رقم InstaPay:'}
                        </span>
                        <div className="flex items-center gap-2">
                            <span className="text-violet-400 font-black select-all" dir="ltr">
                                {TRANSFER_NUMBER}
                            </span>
                            <button
                                type="button"
                                onClick={handleCopyNumber}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-sans font-bold transition"
                                title="نسخ الرقم"
                            >
                                {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                                <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
                            </button>
                        </div>
                    </div>
                    <div className="flex justify-between items-center text-slate-300 pt-1.5 border-t border-slate-800/80 font-mono">
                        <span className="font-sans">المطلوب تحويله:</span>
                        <span className="text-emerald-400 font-black text-sm">{displayAmount}.00 ج.م</span>
                    </div>
                </div>

                {message && (
                    <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl flex items-center gap-2">
                        <CheckCircle2 size={16} className="shrink-0" /> <span>{message}</span>
                    </div>
                )}

                {errorMsg && (
                    <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl flex items-center gap-2">
                        <AlertCircle size={16} className="shrink-0" /> <span>{errorMsg}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="text-slate-300 block mb-1 font-semibold">رقم الهاتف المحوّل منه أو اسم صاحب الحساب:</label>
                        <input
                            type="text"
                            required
                            placeholder="مثال: 01012345678 (أو أحمد محمد)"
                            value={formData.senderPhoneOrName}
                            onChange={e => setFormData({ ...formData, senderPhoneOrName: e.target.value })}
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-violet-500"
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="text-slate-300 block font-semibold">صورة إيصال التحويل:</label>
                        <label className="flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-slate-950 border border-dashed border-slate-700 hover:border-violet-500 text-slate-300 cursor-pointer transition">
                            <Upload size={16} className="text-violet-400" />
                            <span>{uploadPreviewName ? `تم اختيار: ${uploadPreviewName}` : 'اضغط لرفع صورة الإيصال من جهازك (PNG/JPG)'}</span>
                            <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={handleFileChange}
                                className="hidden"
                            />
                        </label>
                        {!uploadPreviewName && (
                            <input
                                type="url"
                                dir="ltr"
                                placeholder="أو الصق رابط صورة الإيصال (https://...)"
                                value={formData.screenshotUrl}
                                onChange={e => setFormData({ ...formData, screenshotUrl: e.target.value })}
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-white font-mono text-left focus:outline-none focus:border-violet-500"
                            />
                        )}
                    </div>

                    <Button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3.5 bg-violet-600 hover:bg-violet-500 text-white font-black text-xs rounded-xl shadow-xl transition active:scale-95"
                    >
                        {loading ? 'جارٍ إرسال الإشعار وتفعيل المهلة...' : 'إرسال إشعار الدفع وتفعيل 24 ساعة سماح فوراً'}
                    </Button>
                </form>

            </div>
        </div>
    );
}
