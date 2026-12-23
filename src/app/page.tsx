import React from 'react';
import Link from 'next/link';
import {
    Gamepad2,
    Bike,
    CheckCircle2,
    MessageCircle,
    Store,
    Pill,
    ShoppingBag,
    ArrowLeft,
    Sparkles,
    ShieldCheck
} from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { DemoLoginButton } from '@/components/DemoLoginModal';

const SUPPORT_PHONE = '01152306375';
const SUPPORT_WHATSAPP_URL = `https://wa.me/201152306375?text=${encodeURIComponent('مرحباً، أرغب في الاستفسار عن منظومة صَرْح السحابية')}`;

export default function SarhEcosystemPortalPage() {
    return (
        <div dir="rtl" className="min-h-screen bg-[#060B14] text-white selection:bg-amber-500/30">
            {/* Header */}
            <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060B14]/90 backdrop-blur-md">
                <div className="mx-auto max-w-6xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <Link href="/" className="flex items-center gap-2.5">
                        <Logo />
                    </Link>

                    <nav className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm font-bold">
                        <Link href="/lounge-info" className="px-3 py-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/70 transition">
                            صَرْح Lounge
                        </Link>
                        <Link href="/go" className="px-3 py-2 rounded-xl text-amber-400 hover:bg-amber-500/10 transition">
                            صَرْح Go
                        </Link>
                        <Link href="/login" className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition">
                            تسجيل الدخول
                        </Link>
                        <a
                            href={SUPPORT_WHATSAPP_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 flex items-center gap-1.5 transition"
                        >
                            <MessageCircle className="w-4 h-4" />
                            <span>{SUPPORT_PHONE}</span>
                        </a>
                    </nav>
                </div>
            </header>

            <main className="mx-auto max-w-6xl px-4 py-10 sm:py-14 space-y-14">
                {/* Concise Hero */}
                <section className="text-center max-w-3xl mx-auto space-y-4">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-xs font-bold text-amber-400">
                        <Sparkles className="w-3.5 h-3.5" />
                        منظومة صَرْح السحابية — SARH Cloud Ecosystem
                    </div>
                    <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
                        حلول سحابية ذكية مصممة <span className="text-transparent bg-clip-text bg-gradient-to-l from-amber-400 to-emerald-400">للسوق المصري</span>
                    </h1>
                    <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                        اختر المنتج المناسب لشغلك الآن — سواء إدارة صالات البلايستيشن والكافيهات أو شبكة التوصيل والمشاوير في أسوان.
                    </p>
                </section>

                {/* Two Equal Main Product Cards (Above the Fold) */}
                <section className="grid md:grid-cols-2 gap-6">
                    {/* Card 1: SARH Lounge */}
                    <div className="rounded-3xl bg-slate-900/90 border border-violet-500/30 p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-2xl shadow-violet-950/20">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between gap-2">
                                <div className="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
                                    <Gamepad2 className="w-6 h-6 text-violet-400" />
                                </div>
                                <span className="px-3 py-1 rounded-full bg-violet-500/15 text-violet-300 text-xs font-bold">
                                    250 ج.م / شهر • 7 أيام مجاناً
                                </span>
                            </div>

                            <div>
                                <h2 className="text-2xl font-black text-white">🎮 صَرْح Lounge</h2>
                                <p className="text-sm text-slate-400 mt-1">
                                    نظام سحابي متكامل لإدارة صالات البلايستيشن (PS4/PS5/VIP/SIM) والكافيهات والبلياردو.
                                </p>
                            </div>

                            <ul className="space-y-2 text-sm text-slate-300">
                                <li className="flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-violet-400 shrink-0" />
                                    <span>QR الغرف والترابيزات بكود جلسة متغير + خصم فوري من التلاجة</span>
                                </li>
                                <li className="flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-violet-400 shrink-0" />
                                    <span>حماية 100% لعهدة الكاشير + Z-Report حراري 80mm</span>
                                </li>
                                <li className="flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-violet-400 shrink-0" />
                                    <span>شغّال أوفلاين (PWA) مع مزامنة تلقائية + تجهيز الغرف والمنيو مجاناً</span>
                                </li>
                            </ul>
                        </div>

                        <div className="space-y-3 pt-2">
                            <DemoLoginButton />
                            <div className="grid grid-cols-2 gap-2.5">
                                <Link
                                    href="/register"
                                    className="py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-sm text-center transition"
                                >
                                    جرّب 7 أيام مجاناً
                                </Link>
                                <Link
                                    href="/lounge-info"
                                    className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm text-center transition"
                                >
                                    التفاصيل والباقات
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* Card 2: SARH Go (Aswan) */}
                    <div className="rounded-3xl bg-slate-900/90 border border-amber-500/35 p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-2xl shadow-amber-950/20">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between gap-2">
                                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                                    <Bike className="w-6 h-6 text-amber-400" />
                                </div>
                                <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-bold">
                                    أسوان الآن • 0% عمولة
                                </span>
                            </div>

                            <div>
                                <h2 className="text-2xl font-black text-white">🏍️ صَرْح جو — SARH Go</h2>
                                <p className="text-sm text-slate-400 mt-1">
                                    تطبيق التوصيل والمشاوير المصمم لأسوان: محلات + طلبات + مشاوير موتوسيكل بسعر واضح ومن غير مفاصلة.
                                </p>
                            </div>

                            <ul className="space-y-2 text-sm text-slate-300">
                                <li className="flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                    <span>اطلب طيّار في 15 ثانية بسعر واضح + متابعة حية للطلب</span>
                                </li>
                                <li className="flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                    <span>صفر عمولة % على الطيّارين والمطاعم والمحلات في أسوان</span>
                                </li>
                                <li className="flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                    <span>تقييم متبادل (عميل ⇄ طيّار) + محفظة ومصاريف يومية للطيّار</span>
                                </li>
                            </ul>
                        </div>

                        <div className="space-y-3 pt-2">
                            <Link
                                href="/riders/order"
                                className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition"
                            >
                                <span>اطلب طيّار الآن</span>
                                <ArrowLeft className="w-4 h-4" />
                            </Link>
                            <div className="grid grid-cols-2 gap-2.5">
                                <Link
                                    href="/go"
                                    className="py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 text-emerald-300 font-bold text-sm text-center transition"
                                >
                                    صفحة SARH Go
                                </Link>
                                <Link
                                    href="/riders"
                                    className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm text-center transition"
                                >
                                    انضم كطيّار
                                </Link>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Coming Soon Ecosystem Section */}
                <section className="rounded-3xl bg-slate-900/50 border border-slate-800/80 p-6 sm:p-8 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 className="text-lg font-black text-white">قريباً في منظومة صَرْح السحابية</h3>
                            <p className="text-xs text-slate-400 mt-0.5">
                                أنظمة نقاط البيع المتصلة مباشرة بشبكة توصيل <strong className="text-amber-400">SARH Go</strong>
                            </p>
                        </div>
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                            <ShieldCheck className="w-4 h-4 text-emerald-400" />
                            بنية سحابية واحدة متكاملة
                        </span>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-4">
                        <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4 flex items-center gap-3">
                            <Store className="w-6 h-6 text-amber-400 shrink-0" />
                            <div>
                                <div className="font-bold text-sm">كاشير المطاعم والكافيهات</div>
                                <div className="text-xs text-slate-400">ربط مباشر بطيّاري SARH Go</div>
                            </div>
                        </div>
                        <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4 flex items-center gap-3">
                            <Pill className="w-6 h-6 text-emerald-400 shrink-0" />
                            <div>
                                <div className="font-bold text-sm">إدارة الصيدليات</div>
                                <div className="text-xs text-slate-400">توصيل سريع وآمن للطلبات</div>
                            </div>
                        </div>
                        <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-4 flex items-center gap-3">
                            <ShoppingBag className="w-6 h-6 text-sky-400 shrink-0" />
                            <div>
                                <div className="font-bold text-sm">أنظمة التجزئة والمحلات</div>
                                <div className="text-xs text-slate-400">مخزون + مبيعات + دليفري</div>
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
                © {new Date().getFullYear()} منظومة صَرْح السحابية (SARH Cloud Platform) — واتساب الدعم والمبيعات: {SUPPORT_PHONE}
            </footer>
        </div>
    );
}
