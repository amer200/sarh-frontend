'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import {
    AlertCircle, Building2, Lock, Mail, Phone, User, Globe, Sparkles, Eye, EyeOff, MessageCircle, CheckCircle2, Copy, Loader2, ArrowRight
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SarhIcon } from '@/components/ui/Logo';

const SUPPORT_WHATSAPP_URL = `https://wa.me/201152306375?text=${encodeURIComponent('أهلاً، عايز مساعدة في تجهيز حساب صالتي على صَرْح Lounge مجاناً')}`;
const PENDING_REG_STORAGE_KEY = 'sarh_pending_registration';

const generateAutoSubdomain = (tenantName: string, phone: string): string => {
    const asciiBase = tenantName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 18);
    const digits = phone.replace(/\D/g, '').slice(-4);
    const randomSuffix = Math.random().toString(36).slice(2, 6);
    const suffix = digits.length >= 3 ? `${digits}-${randomSuffix.slice(0, 2)}` : randomSuffix;
    const base = asciiBase.length >= 3 ? `${asciiBase}-${suffix}` : `lounge-${suffix}`;
    return base.replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '').slice(0, 30);
};

export default function RegisterPage() {
    const [formData, setFormData] = useState({
        tenantName: '',
        subdomain: '',
        name: '',
        email: '',
        password: '',
        phone: '',
        country: 'EG'
    });

    const [showCustomSubdomain, setShowCustomSubdomain] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [subdomainStatus, setSubdomainStatus] = useState<{ checking: boolean; available?: boolean; message?: string }>({
        checking: false
    });

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const [pendingVerification, setPendingVerification] = useState<{
        pendingId: string;
        verificationCode: string;
        botNumber: string;
        whatsappUrl: string;
        phone: string;
    } | null>(null);
    const [copiedCode, setCopiedCode] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            const saved = sessionStorage.getItem(PENDING_REG_STORAGE_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed?.pendingId && parsed?.verificationCode) {
                    setPendingVerification(parsed);
                }
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            if (pendingVerification) {
                sessionStorage.setItem(PENDING_REG_STORAGE_KEY, JSON.stringify(pendingVerification));
            } else {
                sessionStorage.removeItem(PENDING_REG_STORAGE_KEY);
            }
        } catch {
            // ignore storage errors
        }
    }, [pendingVerification]);

    const completeLoginAndRedirect = (token: string, regData: any) => {
        sessionStorage.removeItem(PENDING_REG_STORAGE_KEY);
        sessionStorage.removeItem('sarh_impersonate_token');
        sessionStorage.removeItem('sarh_impersonate_subdomain');
        sessionStorage.removeItem('sarh_lounge_manager_token');

        localStorage.setItem('sarh_token', token);
        localStorage.setItem('sarh_tenant_subdomain', regData.subdomain);
        localStorage.setItem('sarh_role', regData.user?.role || 'TENANT_OWNER');
        if (regData.user) {
            localStorage.setItem('sarh_user', JSON.stringify(regData.user));
        }
        window.location.href = '/lounge';
    };

    useEffect(() => {
        if (!pendingVerification?.pendingId) return;
        let cancelled = false;

        const pollStatus = async () => {
            try {
                const res = await api.get(`/tenants/register-status/${pendingVerification.pendingId}`);
                if (cancelled) return;
                if (res.data?.status === 'verified') {
                    const token = res.data?.token || res.data?.data?.token;
                    const regData = res.data?.data;
                    if (token && regData) {
                        completeLoginAndRedirect(token, regData);
                    }
                }
            } catch (err: any) {
                if (cancelled) return;
                if (err?.response?.status === 410 || err?.response?.status === 404) {
                    setErrorMessage('انتهت صلاحية كود التفعيل، يرجى المحاولة مرة أخرى.');
                    setPendingVerification(null);
                }
            }
        };

        const interval = setInterval(pollStatus, 3000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [pendingVerification]);

    const checkSubdomain = async (rawSub: string): Promise<boolean> => {
        const sub = rawSub.trim().toLowerCase();
        if (sub.length < 3) {
            setSubdomainStatus({ checking: false, available: false, message: 'المعرّف يجب أن يكون 3 أحرف إنجليزية على الأقل' });
            return false;
        }

        setSubdomainStatus({ checking: true });
        try {
            const res = await api.get(`/tenants/check-subdomain?subdomain=${encodeURIComponent(sub)}`);
            setSubdomainStatus({
                checking: false,
                available: res.data.available,
                message: res.data.message
            });
            return Boolean(res.data.available);
        } catch {
            setSubdomainStatus({ checking: false, available: false, message: 'تعذر التحقق حالياً — حاول مرة أخرى' });
            return false;
        }
    };

    const handleSubdomainBlur = async () => {
        if (!formData.subdomain.trim()) return;
        await checkSubdomain(formData.subdomain);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage('');

        if (formData.password.length < 6) {
            setErrorMessage('كلمة المرور يجب أن لا تقل عن 6 أحرف');
            return;
        }

        setIsSubmitting(true);
        try {
            let finalSubdomain = formData.subdomain.trim().toLowerCase();

            if (!finalSubdomain) {
                finalSubdomain = generateAutoSubdomain(formData.tenantName, formData.phone);
                const ok = await checkSubdomain(finalSubdomain);
                if (!ok) {
                    finalSubdomain = generateAutoSubdomain('lounge', `${Date.now()}`);
                }
            } else if (subdomainStatus.available !== true) {
                const isAvailable = await checkSubdomain(finalSubdomain);
                if (!isAvailable) {
                    setErrorMessage('يرجى اختيار معرّف صالة متاح (حروف إنجليزية وأرقام فقط) أو اتركه فارغاً ليُنشأ تلقائياً');
                    setIsSubmitting(false);
                    return;
                }
            }

            const payload = {
                ...formData,
                subdomain: finalSubdomain,
                email: formData.email.trim().toLowerCase(),
                activityType: 'lounge'
            };

            const res = await api.post('/tenants/register', payload);

            if (res.data?.pendingVerification && res.data?.data?.pendingId) {
                setPendingVerification({
                    pendingId: res.data.data.pendingId,
                    verificationCode: res.data.data.verificationCode,
                    botNumber: res.data.data.botNumber,
                    whatsappUrl: res.data.data.whatsappUrl,
                    phone: res.data.data.phone
                });
                return;
            }

            const token = res.data?.token || res.data?.data?.token;
            const regData = res.data?.data;

            if (token && regData) {
                completeLoginAndRedirect(token, regData);
                return;
            }

            setErrorMessage('تم إنشاء الحساب ولكن لم يتم تسجيل الدخول تلقائياً، يرجى تسجيل الدخول.');
        } catch (err: any) {
            setErrorMessage(err.response?.data?.error || 'فشل في إتمام التسجيل، يرجى مراجعة البيانات أو التواصل معنا واتساب');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 font-sans selection:bg-violet-600 selection:text-white" dir="rtl">
            <div className="max-w-xl w-full mx-auto space-y-6">
                <div className="text-center flex flex-col items-center space-y-2.5">
                    <Link href="/" className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-900 border border-violet-500/40 shadow-lg shadow-violet-600/20 hover:border-violet-400/60 transition">
                        <SarhIcon size={38} />
                    </Link>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300 text-xs font-bold">
                        <Sparkles size={14} /> تجربة مجانية كاملة 7 أيام بدون فيزا • شغّال من الموبايل وأوفلاين
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black text-white">أنشئ حساب صالتك على صَرْح Lounge</h1>
                    <p className="text-xs sm:text-sm text-slate-400">سيب الورقة والقلم وابدأ التشغيل في دقيقة — بدون تسطيب وبدون طابعة</p>
                </div>

                {errorMessage && (
                    <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-2xl flex items-center gap-2">
                        <AlertCircle size={16} className="shrink-0" /> <span>{errorMessage}</span>
                    </div>
                )}

                {pendingVerification ? (
                    <div className="bg-slate-900 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl text-center">
                        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 mx-auto">
                            <MessageCircle size={28} />
                        </div>
                        <div className="space-y-1.5">
                            <h2 className="text-xl font-black text-white">خطوة أخيرة: فعّل حسابك عبر واتساب</h2>
                            <p className="text-xs sm:text-sm text-slate-400">
                                اضغط الزرار بالأسفل لإرسال كود التفعيل من رقمك المسجل (<span className="font-mono text-slate-200" dir="ltr">{pendingVerification.phone}</span>)، وسيتم فتح صالتك تلقائياً في ثانية.
                            </p>
                        </div>

                        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3">
                            <div className="text-right">
                                <span className="text-[11px] text-slate-500 block">كود التفعيل الخاص بك</span>
                                <span className="text-lg font-black font-mono text-emerald-400 tracking-wider" dir="ltr">
                                    {pendingVerification.verificationCode}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    navigator.clipboard?.writeText(`تفعيل حساب صرح: ${pendingVerification.verificationCode}`);
                                    setCopiedCode(true);
                                    setTimeout(() => setCopiedCode(false), 2000);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-300 hover:text-white transition"
                            >
                                {copiedCode ? <CheckCircle2 size={14} className="text-emerald-400" /> : <Copy size={14} />}
                                {copiedCode ? 'تم النسخ' : 'نسخ'}
                            </button>
                        </div>

                        <a
                            href={pendingVerification.whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition shadow-lg shadow-emerald-600/25"
                        >
                            <MessageCircle size={18} />
                            إرسال كود التفعيل عبر واتساب الآن
                        </a>

                        <div className="hidden sm:flex flex-col items-center gap-2 pt-2">
                            <span className="text-[11px] text-slate-400">أو امسح الكود بكاميرا الموبايل لفتح واتساب مباشرة:</span>
                            <div className="p-2.5 bg-white rounded-2xl">
                                <img
                                    src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(pendingVerification.whatsappUrl)}`}
                                    alt="WhatsApp Verification QR"
                                    width={160}
                                    height={160}
                                    className="rounded-lg"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl py-2.5 px-3">
                            <Loader2 size={15} className="animate-spin" />
                            <span>في انتظار استلام رسالتك على واتساب للتفعيل التلقائي...</span>
                        </div>

                        <button
                            type="button"
                            onClick={() => setPendingVerification(null)}
                            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition"
                        >
                            <ArrowRight size={14} /> تعديل رقم الموبايل أو البيانات
                        </button>
                    </div>
                ) : (
                <form onSubmit={handleSubmit} className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
                    <div className="space-y-4">
                        <div className="text-xs">
                            <label className="text-slate-400 block mb-1">اسم الصالة (بالعربي أو الإنجليزي):</label>
                            <div className="relative">
                                <Building2 className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                <input
                                    type="text"
                                    required
                                    placeholder="مثال: أرينا بلايستيشن"
                                    value={formData.tenantName}
                                    onChange={e => setFormData({ ...formData, tenantName: e.target.value })}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2.5 text-white focus:outline-none focus:border-violet-500"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                            <div>
                                <label className="text-slate-400 block mb-1">اسم المالك / المدير:</label>
                                <div className="relative">
                                    <User className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                    <input
                                        type="text"
                                        required
                                        placeholder="أحمد محمد"
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2.5 text-white focus:outline-none focus:border-violet-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-slate-400 block mb-1">رقم الموبايل / الواتساب:</label>
                                <div className="relative">
                                    <Phone className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                    <input
                                        type="tel"
                                        required
                                        dir="ltr"
                                        placeholder="01012345678"
                                        value={formData.phone}
                                        onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2.5 text-white font-mono focus:outline-none focus:border-violet-500 text-right"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-slate-400 block mb-1">البريد الإلكتروني (لتسجيل الدخول):</label>
                                <div className="relative">
                                    <Mail className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                    <input
                                        type="email"
                                        required
                                        dir="ltr"
                                        placeholder="owner@gmail.com"
                                        value={formData.email}
                                        onChange={e => setFormData({ ...formData, email: e.target.value })}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2.5 text-white font-mono focus:outline-none focus:border-violet-500 text-left"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-slate-400 block mb-1">كلمة المرور (6 أحرف على الأقل):</label>
                                <div className="relative">
                                    <Lock className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        minLength={6}
                                        placeholder="••••••••"
                                        value={formData.password}
                                        onChange={e => setFormData({ ...formData, password: e.target.value })}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-10 py-2.5 text-white focus:outline-none focus:border-violet-500"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(v => !v)}
                                        className="absolute left-3 top-2.5 text-slate-500 hover:text-slate-300 transition"
                                        title={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                                    >
                                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="pt-1">
                            <button
                                type="button"
                                onClick={() => setShowCustomSubdomain(v => !v)}
                                className="text-[11px] text-slate-400 hover:text-violet-300 font-bold inline-flex items-center gap-1 transition"
                            >
                                <Globe size={13} />
                                {showCustomSubdomain ? 'إخفاء معرّف الصالة المخصص' : 'تخصيص معرّف الصالة الإنجليزي (اختياري — يُنشأ تلقائياً)'}
                            </button>

                            {showCustomSubdomain && (
                                <div className="mt-2 text-xs">
                                    <div className="relative">
                                        <Globe className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                        <input
                                            type="text"
                                            minLength={3}
                                            dir="ltr"
                                            placeholder="arena-lounge (اختياري)"
                                            value={formData.subdomain}
                                            onBlur={handleSubdomainBlur}
                                            onChange={e => {
                                                setSubdomainStatus({ checking: false });
                                                setFormData({ ...formData, subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') });
                                            }}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-white font-mono text-left focus:outline-none focus:border-violet-500"
                                        />
                                    </div>
                                    {subdomainStatus.message && (
                                        <span className={`text-[10px] mt-1 block ${subdomainStatus.available ? 'text-emerald-400' : 'text-rose-400'}`}>
                                            {subdomainStatus.message}
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    <p className="text-[11px] text-slate-400 bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                        الرقم السري الافتراضي للوحة المدير (PIN) عند بدء التجربة هو <b className="text-white font-mono">1234</b> — ويمكنك تغييره فور الدخول من لوحة المدير.
                    </p>

                    <Button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3.5 bg-violet-600 hover:bg-violet-500 text-white font-black text-sm rounded-xl shadow-xl transition-all active:scale-95"
                    >
                        {isSubmitting ? 'جارٍ تهيئة صالتك وبدء التجربة...' : 'إنشاء الصالة وبدء التجربة المجانية 🚀'}
                    </Button>

                    <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
                        <a
                            href={SUPPORT_WHATSAPP_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-bold transition"
                        >
                            <MessageCircle size={15} /> عايز نجهّزلك الصالة والغرف مجاناً في 5 دقايق؟ راسلنا واتساب
                        </a>

                        <p className="text-slate-400">
                            لديك حساب؟{' '}
                            <Link href="/login" className="text-violet-400 hover:underline font-bold">
                                تسجيل الدخول
                            </Link>
                        </p>
                    </div>
                </form>
                )}
            </div>
        </div>
    );
}
