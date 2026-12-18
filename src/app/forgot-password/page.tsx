'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import {
    AlertCircle, ArrowRight, CheckCircle2, Copy, Eye, EyeOff, KeyRound, Loader2, Lock, Mail, MessageCircle
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SarhIcon } from '@/components/ui/Logo';

const RESET_STORAGE_KEY = 'sarh_pending_password_reset';
const SUPPORT_WHATSAPP_URL = `https://wa.me/201152306375?text=${encodeURIComponent('مرحباً، أحتاج مساعدة في استعادة كلمة المرور لحساب صالتي على صَرْح Lounge.')}`;

interface PendingReset {
    resetId: string;
    resetCode: string;
    botNumber: string;
    whatsappUrl: string;
    maskedPhone: string;
}

export default function ForgotPasswordPage() {
    const [identifier, setIdentifier] = useState('');
    const [pendingReset, setPendingReset] = useState<PendingReset | null>(null);
    const [resetToken, setResetToken] = useState<string | null>(null);
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [copied, setCopied] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [done, setDone] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            const saved = sessionStorage.getItem(RESET_STORAGE_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed?.resetId && parsed?.resetCode) {
                    setPendingReset(parsed);
                }
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    useEffect(() => {
        if (!pendingReset?.resetId || resetToken || done) return;
        let cancelled = false;

        const pollStatus = async () => {
            try {
                const res = await api.get(`/auth/forgot-password/status/${pendingReset.resetId}`);
                if (cancelled) return;
                if (res.data?.status === 'verified' && res.data?.resetToken) {
                    setResetToken(res.data.resetToken);
                }
            } catch (err: any) {
                if (cancelled) return;
                if (err?.response?.status === 410 || err?.response?.status === 404) {
                    sessionStorage.removeItem(RESET_STORAGE_KEY);
                    setPendingReset(null);
                    setErrorMsg('انتهت صلاحية كود الاستعادة، يرجى المحاولة مرة أخرى.');
                }
            }
        };

        pollStatus();
        const interval = setInterval(pollStatus, 3000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [pendingReset, resetToken, done]);

    const handleRequestReset = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!identifier.trim()) return;
        setLoading(true);
        setErrorMsg('');
        try {
            const res = await api.post('/auth/forgot-password/request', { identifier: identifier.trim() });
            const data = res.data?.data;
            if (data?.resetId) {
                setPendingReset(data);
                sessionStorage.setItem(RESET_STORAGE_KEY, JSON.stringify(data));
            }
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.error || 'تعذر إنشاء طلب الاستعادة حالياً');
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmReset = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg('');
        if (newPassword.trim().length < 6) {
            setErrorMsg('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل');
            return;
        }
        if (newPassword !== confirmPassword) {
            setErrorMsg('كلمتا المرور غير متطابقتين');
            return;
        }
        if (!pendingReset?.resetId || !resetToken) return;

        setLoading(true);
        try {
            await api.post('/auth/forgot-password/confirm', {
                resetId: pendingReset.resetId,
                resetToken,
                newPassword: newPassword.trim()
            });
            sessionStorage.removeItem(RESET_STORAGE_KEY);
            setDone(true);
        } catch (err: any) {
            setErrorMsg(err?.response?.data?.error || 'فشل تغيير كلمة المرور');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 font-sans" dir="rtl">
            <div className="max-w-md w-full space-y-6">
                <div className="text-center space-y-2">
                    <Link href="/login" className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-900 border border-violet-500/40 shadow-xl shadow-violet-600/20 mx-auto">
                        <SarhIcon size={40} />
                    </Link>
                    <h1 className="text-lg font-black text-white">استعادة كلمة المرور</h1>
                    <p className="text-xs text-slate-400">تحقق سريع ومجاني عبر واتساب من رقمك المسجّل</p>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 text-xs">
                    {errorMsg && (
                        <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-2xl flex items-center gap-2">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {done ? (
                        <div className="text-center space-y-4 py-2">
                            <CheckCircle2 size={44} className="text-emerald-400 mx-auto" />
                            <h2 className="text-base font-black text-white">تم تغيير كلمة المرور بنجاح!</h2>
                            <p className="text-slate-400">يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.</p>
                            <Link
                                href="/login"
                                className="block w-full py-3 bg-violet-600 hover:bg-violet-500 text-white font-black rounded-xl transition text-center"
                            >
                                الذهاب لتسجيل الدخول
                            </Link>
                        </div>
                    ) : resetToken ? (
                        <form onSubmit={handleConfirmReset} className="space-y-4">
                            <div className="p-3 bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 rounded-2xl flex items-center gap-2">
                                <CheckCircle2 size={16} className="shrink-0" />
                                <span>تم تأكيد رقمك عبر واتساب! اكتب كلمة المرور الجديدة الآن.</span>
                            </div>
                            <div>
                                <label className="text-slate-400 block mb-1 font-semibold flex items-center gap-1.5">
                                    <Lock size={14} className="text-violet-400" /> كلمة المرور الجديدة (6+ أحرف):
                                </label>
                                <div className="relative">
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        minLength={6}
                                        dir="ltr"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        placeholder="••••••••"
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pr-3.5 pl-10 py-2.5 text-white text-left focus:outline-none focus:border-violet-500"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((p) => !p)}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                                    >
                                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label className="text-slate-400 block mb-1 font-semibold flex items-center gap-1.5">
                                    <KeyRound size={14} className="text-amber-400" /> تأكيد كلمة المرور الجديدة:
                                </label>
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    required
                                    minLength={6}
                                    dir="ltr"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-left focus:outline-none focus:border-violet-500"
                                />
                            </div>
                            <Button
                                type="submit"
                                disabled={loading}
                                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl"
                            >
                                {loading ? 'جارٍ الحفظ...' : 'حفظ كلمة المرور الجديدة'}
                            </Button>
                        </form>
                    ) : pendingReset ? (
                        <div className="space-y-4 text-center">
                            <p className="text-slate-300 leading-relaxed">
                                ابعت كود الاستعادة ده على واتساب من رقمك المسجّل{' '}
                                <span className="font-mono text-white font-bold" dir="ltr">{pendingReset.maskedPhone}</span>:
                            </p>
                            <div className="bg-slate-950 border border-violet-500/35 rounded-2xl p-4 flex items-center justify-between gap-2">
                                <span className="font-mono text-lg font-black text-violet-300 tracking-wider" dir="ltr">
                                    {pendingReset.resetCode}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigator.clipboard?.writeText(pendingReset.resetCode);
                                        setCopied(true);
                                        setTimeout(() => setCopied(false), 2000);
                                    }}
                                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-bold inline-flex items-center gap-1"
                                >
                                    <Copy size={13} /> {copied ? 'تم النسخ' : 'نسخ'}
                                </button>
                            </div>
                            <a
                                href={pendingReset.whatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl inline-flex items-center justify-center gap-2 shadow-lg transition"
                            >
                                <MessageCircle size={16} /> إرسال الكود عبر واتساب الآن
                            </a>
                            <div className="flex items-center justify-center gap-2 text-slate-400 text-[11px]">
                                <Loader2 size={14} className="animate-spin text-violet-400" />
                                <span>في انتظار استلام رسالتك على واتساب (يفتح تلقائياً)...</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    sessionStorage.removeItem(RESET_STORAGE_KEY);
                                    setPendingReset(null);
                                }}
                                className="text-slate-500 hover:text-slate-300 text-[11px] underline"
                            >
                                إلغاء وإدخال حساب آخر
                            </button>
                        </div>
                    ) : (
                        <form onSubmit={handleRequestReset} className="space-y-4">
                            <div>
                                <label className="text-slate-400 block mb-1 font-semibold flex items-center gap-1.5">
                                    <Mail size={14} className="text-violet-400" /> البريد الإلكتروني أو رقم الموبايل:
                                </label>
                                <input
                                    type="text"
                                    required
                                    dir="ltr"
                                    placeholder="01012345678 أو owner@lounge.com"
                                    value={identifier}
                                    onChange={(e) => setIdentifier(e.target.value)}
                                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white text-left focus:outline-none focus:border-violet-500"
                                />
                            </div>
                            <Button
                                type="submit"
                                disabled={loading}
                                className="w-full py-3.5 bg-violet-600 hover:bg-violet-500 text-white font-black rounded-xl"
                            >
                                {loading ? 'جارٍ التحقق...' : 'إرسال كود الاستعادة عبر واتساب'}
                            </Button>
                        </form>
                    )}

                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px]">
                        <Link href="/login" className="text-slate-400 hover:text-white inline-flex items-center gap-1 font-bold">
                            <ArrowRight size={13} /> رجوع لتسجيل الدخول
                        </Link>
                        <a
                            href={SUPPORT_WHATSAPP_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-400 hover:text-emerald-300 font-bold"
                        >
                            تواصل مع الدعم
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
}
