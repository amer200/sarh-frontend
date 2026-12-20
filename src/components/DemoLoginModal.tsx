'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Play, X, Phone, Loader2, Sparkles } from 'lucide-react';
import api from '@/lib/api';

export function DemoLoginButton({ className = '' }: { className?: string }) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [phone, setPhone] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        const digits = phone.replace(/[^\d]/g, '').replace(/^20/, '0');
        if (!/^01[0125]\d{8}$/.test(digits)) {
            setError('من فضلك أدخل رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)');
            return;
        }

        setLoading(true);
        try {
            const res = await api.post('/auth/demo-login', { phone: digits });
            const { token, data } = res.data || {};
            if (!token || !data) {
                throw new Error('استجابة غير متوقعة من السيرفر');
            }
            localStorage.removeItem('sarh_admin_token');
            localStorage.setItem('sarh_token', token);
            localStorage.setItem('sarh_user', JSON.stringify(data));
            localStorage.setItem('sarh_role', data.role || 'TENANT_OWNER');
            const subdomain = typeof data.tenantId === 'object' ? data.tenantId?.subdomain : '';
            if (subdomain) {
                localStorage.setItem('sarh_tenant_subdomain', subdomain);
            }
            localStorage.setItem('isDemoMode', 'true');
            setOpen(false);
            router.push('/lounge');
        } catch (err: any) {
            const msg = err?.response?.data?.error || 'تعذر فتح الديمو الآن، حاول مرة أخرى';
            const detail = err?.response?.data?.detail;
            setError(detail ? `${msg} (${detail})` : msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className={
                    className ||
                    'inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-600/25 transition cursor-pointer'
                }
            >
                <Play size={16} className="fill-current" />
                جرّب ديمو حي الآن (بدون تسجيل)
            </button>

            {open && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
                    dir="rtl"
                >
                    <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700/80 p-6 shadow-2xl space-y-5 relative text-right">
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="absolute left-4 top-4 text-slate-400 hover:text-white transition"
                            aria-label="إغلاق"
                        >
                            <X size={20} />
                        </button>

                        <div className="space-y-1.5">
                            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
                                <Sparkles size={12} /> دخول فوري بدون OTP ولا كلمة مرور
                            </div>
                            <h3 className="text-xl font-extrabold text-white">جرّب صَرْح لايف في ثانية</h3>
                            <p className="text-xs text-slate-400 leading-relaxed">
                                اكتب رقم موبايلك / واتسابك بس وادخل فوراً على صالة تجريبية جاهزة بالغرف والبلياردو والكافيتريا.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-slate-300 block">رقم الموبايل / الواتساب</label>
                                <div className="relative">
                                    <Phone size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="tel"
                                        inputMode="numeric"
                                        autoFocus
                                        placeholder="01XXXXXXXXX"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        className="w-full pr-10 pl-4 py-3 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-500 focus:outline-none text-white text-sm font-mono tracking-wider"
                                    />
                                </div>
                                {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm transition cursor-pointer"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 size={16} className="animate-spin" />
                                        جاري فتح الصالة التجريبية...
                                    </>
                                ) : (
                                    <>
                                        <Play size={16} className="fill-current" />
                                        ادخل الديمو فوراً
                                    </>
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}
