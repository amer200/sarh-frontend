'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { Mail, Phone, Lock, AlertCircle, MessageCircle, Eye, EyeOff, ShieldCheck, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SarhIcon } from '@/components/ui/Logo';

const FORGOT_PASSWORD_WHATSAPP_URL = `https://wa.me/201152306375?text=${encodeURIComponent('مرحباً، نسيت كلمة المرور لحساب صالتي على صَرْح Lounge وأحتاج المساعدة في استعادتها.')}`;

export default function LoginPage() {
    const [loginMode, setLoginMode] = useState<'owner' | 'cashier'>('owner');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setErrorMsg('');

        try {
            const rawIdentifier = loginMode === 'cashier' ? phone.trim() : email.trim();
            const res = await api.post('/auth/login', {
                identifier: rawIdentifier,
                email: loginMode === 'owner' ? email.trim().toLowerCase() : undefined,
                password
            });

            if (res.data && res.data.token) {
                // تنظيف أي جلسات قديمة أو معاينات معلّقة
                sessionStorage.removeItem('sarh_impersonate_token');
                sessionStorage.removeItem('sarh_impersonate_subdomain');
                sessionStorage.removeItem('sarh_lounge_manager_token');
                localStorage.removeItem('sarh_admin_token');

                localStorage.setItem('sarh_token', res.data.token);

                const userData = res.data.data?.user || res.data.data;
                const userRole = userData?.role || res.data.role;

                if (userData) {
                    localStorage.setItem('sarh_user', JSON.stringify(userData));
                }
                if (userRole) {
                    localStorage.setItem('sarh_role', userRole);
                }

                const subdomain = userData?.tenantId?.subdomain || userData?.tenant?.subdomain;
                if (subdomain) {
                    localStorage.setItem('sarh_tenant_subdomain', subdomain);
                } else {
                    localStorage.removeItem('sarh_tenant_subdomain');
                }

                if (userRole === 'SUPER_ADMIN') {
                    localStorage.setItem('sarh_admin_token', res.data.token);
                    window.location.href = '/admin';
                    return;
                }

                if (userRole === 'AFFILIATE') {
                    window.location.href = '/affiliate/dashboard';
                    return;
                }

                window.location.href = '/lounge';
            } else {
                setErrorMsg('استجابة الخادم غير مكتملة (لم يتم استلام رمز الدخول)');
            }
        } catch (err: any) {
            console.error('Login error:', err);
            const backendError =
                err.response?.data?.error ||
                err.response?.data?.message ||
                (err.message === 'Network Error'
                    ? 'تعذر الاتصال بالخادم حالياً، يرجى التأكد من اتصالك بالإنترنت'
                    : 'البريد الإلكتروني أو كلمة المرور غير صحيحة');
            setErrorMsg(backendError);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 font-sans selection:bg-violet-600 selection:text-white" dir="rtl">
            <div className="max-w-md w-full space-y-6">

                {/* Brand Header */}
                <div className="text-center space-y-2">
                    <Link href="/" className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-900 border border-violet-500/40 shadow-xl shadow-violet-600/20 mx-auto hover:border-violet-400/60 transition">
                        <SarhIcon size={40} />
                    </Link>
                    <h1 className="text-lg font-black text-white">تسجيل الدخول إلى صَرْح Lounge</h1>
                    <p className="text-xs text-slate-400">ادخل لإدارة الغرف والأجهزة، الكافيتريا، الورديات، والاشتراك</p>
                </div>

                {/* Login Card */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-xs">

                    {/* تبديل نوع الحساب: مالك / كاشير */}
                    <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 border border-slate-800 rounded-2xl">
                        <button
                            type="button"
                            onClick={() => {
                                setLoginMode('owner');
                                setErrorMsg('');
                            }}
                            className={`py-2.5 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition ${
                                loginMode === 'owner'
                                    ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/20'
                                    : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            <ShieldCheck size={14} /> دخول المدير
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setLoginMode('cashier');
                                setErrorMsg('');
                            }}
                            className={`py-2.5 px-3 rounded-xl font-bold flex items-center justify-center gap-1.5 transition ${
                                loginMode === 'cashier'
                                    ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20'
                                    : 'text-slate-400 hover:text-slate-200'
                            }`}
                        >
                            <UserCheck size={14} /> دخول الكاشير
                        </button>
                    </div>

                    {errorMsg && (
                        <div id="login-error-alert" className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-2xl flex items-center gap-2">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                        {loginMode === 'owner' ? (
                            <div>
                                <label className="text-slate-400 block mb-1 font-semibold flex items-center gap-1.5">
                                    <Mail size={14} className="text-violet-400" /> البريد الإلكتروني أو رقم الموبايل:
                                </label>
                                <input
                                    id="email-input"
                                    type="text"
                                    required
                                    dir="ltr"
                                    placeholder="owner@lounge.com أو 01012345678"
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-left focus:outline-none focus:border-violet-500 transition"
                                />
                            </div>
                        ) : (
                            <div>
                                <label className="text-slate-400 block mb-1 font-semibold flex items-center gap-1.5">
                                    <Phone size={14} className="text-emerald-400" /> رقم موبايل الكاشير:
                                </label>
                                <input
                                    id="phone-input"
                                    type="tel"
                                    required
                                    dir="ltr"
                                    placeholder="01012345678"
                                    value={phone}
                                    onChange={e => setPhone(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white font-mono text-left focus:outline-none focus:border-emerald-500 transition"
                                />
                                <p className="text-[11px] text-slate-500 mt-1">
                                    ادخل برقم الموبايل وكلمة المرور اللي سجّلهم لك مدير الصالة.
                                </p>
                            </div>
                        )}

                        <div>
                            <label className="text-slate-400 block mb-1 font-semibold flex items-center gap-1.5">
                                <Lock size={14} className="text-amber-400" /> كلمة المرور:
                            </label>
                            <div className="relative">
                                <input
                                    id="password-input"
                                    type={showPassword ? 'text' : 'password'}
                                    required
                                    dir="ltr"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-3.5 pl-10 py-2.5 text-white text-left focus:outline-none focus:border-violet-500 transition"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(prev => !prev)}
                                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition"
                                >
                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>

                        <Button
                            id="login-submit-btn"
                            type="submit"
                            disabled={loading}
                            className={`w-full py-3.5 text-white font-black text-xs rounded-xl shadow-xl transition active:scale-95 ${
                                loginMode === 'cashier'
                                    ? 'bg-emerald-600 hover:bg-emerald-500'
                                    : 'bg-violet-600 hover:bg-violet-500'
                            }`}
                        >
                            {loading ? 'جارٍ التحقق...' : loginMode === 'cashier' ? 'دخول الكاشير' : 'دخول الصالة'}
                        </Button>
                    </form>

                    {loginMode === 'owner' && (
                        <>
                            <div className="text-center">
                                <Link
                                    href="/forgot-password"
                                    className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 hover:text-emerald-300 font-bold transition"
                                >
                                    <MessageCircle size={13} />
                                    <span>نسيت كلمة المرور؟ استعدها الآن عبر واتساب</span>
                                </Link>
                            </div>

                            <div className="text-center pt-3 border-t border-slate-800 text-slate-400">
                                ليس لديك حساب بعد؟{' '}
                                <Link href="/register" className="text-violet-400 font-bold hover:underline">
                                    ابدأ تجربة مجانية 7 أيام
                                </Link>
                            </div>
                        </>
                    )}
                </div>

            </div>
        </div>
    );
}
