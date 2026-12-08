'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import {
    AlertCircle, Building2, Lock, Mail, Phone, User, Globe, Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SarhIcon } from '@/components/ui/Logo';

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

    const [subdomainStatus, setSubdomainStatus] = useState<{ checking: boolean; available?: boolean; message?: string }>({
        checking: false
    });

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    const checkSubdomain = async (rawSub: string): Promise<boolean> => {
        const sub = rawSub.trim().toLowerCase();
        if (sub.length < 3) {
            setSubdomainStatus({ checking: false, available: false, message: 'اسم النطاق يجب أن يكون 3 أحرف على الأقل' });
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
            setSubdomainStatus({ checking: false, available: false, message: 'تعذر التحقق من النطاق' });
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

        const cleanSub = formData.subdomain.trim().toLowerCase();
        if (subdomainStatus.available !== true) {
            const isAvailable = await checkSubdomain(cleanSub);
            if (!isAvailable) {
                setErrorMessage('يرجى اختيار اسم نطاق متاح وصحيح للمتابعة');
                return;
            }
        }

        setIsSubmitting(true);
        try {
            const payload = {
                ...formData,
                subdomain: cleanSub,
                email: formData.email.trim().toLowerCase(),
                activityType: 'lounge'
            };

            const res = await api.post('/tenants/register', payload);
            const token = res.data?.token || res.data?.data?.token;
            const regData = res.data?.data;

            if (token && regData) {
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
                return;
            }

            setErrorMessage('تم إنشاء الحساب ولكن لم يتم تسجيل الدخول تلقائياً، يرجى تسجيل الدخول.');
        } catch (err: any) {
            setErrorMessage(err.response?.data?.error || 'فشل في إتمام التسجيل، يرجى مراجعة البيانات');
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
                        <Sparkles size={14} /> تجربة مجانية كاملة لمدة 7 أيام بدون بطاقة بنكية
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black text-white">أنشئ حساب صالتك على صَرْح Lounge</h1>
                    <p className="text-xs sm:text-sm text-slate-400">جهّز غرف PS4/PS5 والمحاكيات والكافيتريا وابدأ التشغيل فوراً</p>
                </div>

                {errorMessage && (
                    <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-2xl flex items-center gap-2">
                        <AlertCircle size={16} className="shrink-0" /> <span>{errorMessage}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div>
                                <label className="text-slate-400 block mb-1">اسم الصالة (PlayStation Lounge):</label>
                                <div className="relative">
                                    <Building2 className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                    <input
                                        type="text"
                                        required
                                        placeholder="مثال: أرينا بلايستيشن"
                                        value={formData.tenantName}
                                        onChange={e => setFormData({ ...formData, tenantName: e.target.value })}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-white focus:outline-none focus:border-violet-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-slate-400 block mb-1">الرابط السحابي للصالة (Subdomain):</label>
                                <div className="relative">
                                    <Globe className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                    <input
                                        type="text"
                                        required
                                        minLength={3}
                                        dir="ltr"
                                        placeholder="arena-lounge"
                                        value={formData.subdomain}
                                        onBlur={handleSubdomainBlur}
                                        onChange={e => {
                                            setSubdomainStatus({ checking: false });
                                            setFormData({ ...formData, subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') });
                                        }}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-28 py-2 text-white font-mono text-left focus:outline-none focus:border-violet-500"
                                    />
                                    <span dir="ltr" className="absolute left-3 top-2.5 text-slate-500 text-[11px] font-mono select-none">
                                        .sarh.cloud
                                    </span>
                                </div>
                                {subdomainStatus.message && (
                                    <span className={`text-[10px] mt-1 block ${subdomainStatus.available ? 'text-emerald-400' : 'text-rose-400'}`}>
                                        {subdomainStatus.message}
                                    </span>
                                )}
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
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-white focus:outline-none focus:border-violet-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-slate-400 block mb-1">رقم الهاتف أو الواتساب:</label>
                                <div className="relative">
                                    <Phone className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                    <input
                                        type="tel"
                                        required
                                        dir="ltr"
                                        placeholder="01012345678"
                                        value={formData.phone}
                                        onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-white font-mono focus:outline-none focus:border-violet-500 text-right"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-slate-400 block mb-1">البريد الإلكتروني:</label>
                                <div className="relative">
                                    <Mail className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                    <input
                                        type="email"
                                        required
                                        dir="ltr"
                                        placeholder="owner@lounge.com"
                                        value={formData.email}
                                        onChange={e => setFormData({ ...formData, email: e.target.value })}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-white font-mono focus:outline-none focus:border-violet-500 text-left"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-slate-400 block mb-1">كلمة المرور (6 أحرف على الأقل):</label>
                                <div className="relative">
                                    <Lock className="absolute right-3 top-2.5 text-slate-500" size={16} />
                                    <input
                                        type="password"
                                        required
                                        minLength={6}
                                        placeholder="••••••••"
                                        value={formData.password}
                                        onChange={e => setFormData({ ...formData, password: e.target.value })}
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-9 pl-3 py-2 text-white focus:outline-none focus:border-violet-500"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <p className="text-[11px] text-slate-400 bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                        الرقم السري الافتراضي للوحة المدير (PIN) عند بدء التجربة هو <b className="text-white font-mono">1234</b> — يُنصح بتغييره فور الدخول من لوحة المدير.
                    </p>

                    <Button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-3.5 bg-violet-600 hover:bg-violet-500 text-white font-black text-sm rounded-xl shadow-xl transition-all active:scale-95"
                    >
                        {isSubmitting ? 'جارٍ تهيئة صالتك وبدء التجربة...' : 'إنشاء الصالة وبدء التجربة المجانية 🚀'}
                    </Button>

                    <p className="text-center text-xs text-slate-400">
                        لديك حساب بالفعل؟{' '}
                        <Link href="/login" className="text-violet-400 hover:underline font-bold">
                            تسجيل الدخول
                        </Link>
                    </p>
                </form>
            </div>
        </div>
    );
}
