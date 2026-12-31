import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
    Bike,
    Store,
    User,
    CheckCircle2,
    ArrowLeft,
    MessageCircle,
    MapPin,
    ShieldCheck,
    Wallet,
    Download
} from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import GoPageTracker from '@/components/GoPageTracker';
import Winter2027Overlay, { isWinter2027Active } from '@/components/Winter2027Overlay';

export const metadata: Metadata = {
    title: 'صَرْح جو — SARH Go | توصيل طلبات ومشاوير سريعة في أسوان',
    description: 'اطلب طيّار لتوصيل طلباتك أو مشوار سريع في أي مكان في أسوان 24 ساعة — مباشرة من المتصفح أو تطبيق الأندرويد.',
    openGraph: {
        title: 'صَرْح جو — SARH Go | توصيل طلبات ومشاوير سريعة في أسوان',
        description: 'اطلب طيّار لتوصيل طلباتك أو مشوار سريع في أي مكان في أسوان 24 ساعة — مباشرة من المتصفح أو تطبيق الأندرويد.',
        url: '/go',
        siteName: 'SARH Go — أسوان',
        locale: 'ar_EG',
        type: 'website',
        images: [
            {
                url: '/sarh-go-og.png',
                width: 1640,
                height: 924,
                alt: 'صَرْح جو — SARH Go | توصيل طلبات ومشاوير سريعة في أسوان',
            },
        ],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'صَرْح جو — SARH Go | توصيل طلبات ومشاوير سريعة في أسوان',
        description: 'اطلب طيّار لتوصيل طلباتك أو مشوار سريع في أي مكان في أسوان 24 ساعة.',
        images: ['/sarh-go-og.png'],
    },
};

const SUPPORT_PHONE = '01152306375';
const WHATSAPP_GO_URL = `https://wa.me/201152306375?text=${encodeURIComponent('مرحباً، أرغب في الاستفسار عن SARH Go أسوان')}`;
const CUSTOMER_APK_URL = 'https://github.com/amer200/sarh-frontend/releases/download/v1.0.0-sarh-go/SARH-Go.apk';
const CAPTAIN_APK_URL = 'https://github.com/amer200/sarh-frontend/releases/download/v1.0.0-sarh-go/SARH-Go-Captain-FCM.apk';

export default function SarhGoLandingPage() {
    return (
        <div dir="rtl" className={`min-h-screen bg-[#060B14] text-white selection:bg-amber-500/30 relative ${isWinter2027Active() ? 'winter-2027-active' : ''}`}>
            <Winter2027Overlay variant="dark" />
            <GoPageTracker page="/go" />
            {/* Header */}
            <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060B14]/90 backdrop-blur-md">
                <div className="mx-auto max-w-6xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <Link href="/" className="flex items-center gap-2">
                            <Logo />
                        </Link>
                        <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-black">
                            SARH Go • أسوان
                        </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                        <Link href="/riders/order" className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 transition">
                            اطلب طيّار الآن
                        </Link>
                        <Link href="/riders" className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white transition">
                            دخول الطيّارين
                        </Link>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-6xl px-4 py-10 sm:py-14 space-y-12">
                {/* Hero */}
                <section className="text-center max-w-3xl mx-auto space-y-4">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                        <MapPin className="w-3.5 h-3.5" />
                        مركز أسوان بالكامل — من صحاري لحد دراو
                    </div>
                    <h1 className="text-3xl sm:text-5xl font-black leading-tight">
                        مشوارك أو طلبك في أسوان <span className="text-amber-400">في دقايق</span>.. بسعر واضح ومن غير مفاصلة!
                    </h1>
                    <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                        أول منصة توصيل ومشاوير مصممة لأسوان بتجمع العملاء والمحلات والطيّارين في مكان واحد بـ <strong className="text-emerald-400">0% عمولة</strong>.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <Link
                            href="/riders/order"
                            className="px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm flex items-center gap-2 transition"
                        >
                            <span>🌐 اطلب فوراً من المتصفح</span>
                            <ArrowLeft className="w-4 h-4" />
                        </Link>
                        <a
                            href={CUSTOMER_APK_URL}
                            download="SARH-Go.apk"
                            className="px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center gap-2 transition"
                        >
                            <Download className="w-4 h-4" />
                            <span>📲 تحميل تطبيق أندرويد (SARH Go)</span>
                        </a>
                        <Link
                            href="/riders"
                            className="px-5 py-3.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-amber-500/50 text-amber-300 font-bold text-sm transition"
                        >
                            سجّل كطيّار في أول دفعة
                        </Link>
                    </div>
                </section>

                {/* 3 Clear Cards: Customers / Merchants / Riders */}
                <section className="grid md:grid-cols-3 gap-6">
                    {/* Card 1: Customers */}
                    <div className="rounded-3xl bg-slate-900/90 border border-slate-800 p-6 flex flex-col justify-between space-y-5">
                        <div className="space-y-4">
                            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                                <User className="w-6 h-6 text-amber-400" />
                            </div>
                            <div>
                                <h2 className="text-xl font-black text-white">للعملاء في أسوان</h2>
                                <p className="text-xs text-slate-400 mt-1">مشاوير موتوسيكل أو توصيل طلبات للبيت في 15 ثانية</p>
                            </div>
                            <ul className="space-y-2 text-sm text-slate-300">
                                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" /> سعر واضح من أول ضغطة بدون مفاصلة</li>
                                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" /> متابعة حية + اتصال وواتساب مباشر بالطيّار</li>
                                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" /> حفظ عناوينك وإعادة الطلب بضغطة واحدة</li>
                            </ul>
                        </div>
                        <div className="space-y-2">
                            <Link
                                href="/riders/order"
                                className="block w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm text-center transition"
                            >
                                🌐 اطلب من المتصفح الآن
                            </Link>
                            <a
                                href={CUSTOMER_APK_URL}
                                download="SARH-Go.apk"
                                className="flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-500/30 text-amber-300 font-bold text-xs transition"
                            >
                                <Download className="w-3.5 h-3.5" /> تحميل تطبيق أندرويد (SARH Go APK)
                            </a>
                        </div>
                    </div>

                    {/* Card 2: Merchants */}
                    <div className="rounded-3xl bg-slate-900/90 border border-emerald-500/35 p-6 flex flex-col justify-between space-y-5">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                                    <Store className="w-6 h-6 text-emerald-400" />
                                </div>
                                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-bold">
                                    0% عمولة
                                </span>
                            </div>
                            <div>
                                <h2 className="text-xl font-black text-white">للمطاعم والمحلات والصيدليات</h2>
                                <p className="text-xs text-slate-400 mt-1">وصّل أوردرات محلك فوراً بدون مرتب ثابت لطيارين</p>
                            </div>
                            <ul className="space-y-2 text-sm text-slate-300">
                                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> افتح أكتر من أوردر في نفس اللحظة</li>
                                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> فصل دقيق لقيمة الأوردر عن أجر التوصيل</li>
                                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> حساب محل مجاني بالكامل بدون أي عمولة %</li>
                            </ul>
                        </div>
                        <Link
                            href="/riders/order"
                            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm text-center transition"
                        >
                            افتح حساب محل مجاناً
                        </Link>
                    </div>

                    {/* Card 3: Riders */}
                    <div className="rounded-3xl bg-slate-900/90 border border-amber-500/35 p-6 flex flex-col justify-between space-y-5">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                                    <Bike className="w-6 h-6 text-amber-400" />
                                </div>
                                <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs font-bold">
                                    0% عمولة
                                </span>
                            </div>
                            <div>
                                <h2 className="text-xl font-black text-white">لطيّاري أسوان</h2>
                                <p className="text-xs text-slate-400 mt-1">شغلك في جيبك كاش + دفتر مشروعك معاك</p>
                            </div>
                            <ul className="space-y-2 text-sm text-slate-300">
                                <li className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" /> تقييم الزبون قدامك قبل القبول — ومفيش إجبار</li>
                                <li className="flex items-center gap-2"><Wallet className="w-4 h-4 text-amber-400 shrink-0" /> محفظة يومية + متابعة مصاريف البنزين والصيانة</li>
                                <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" /> تسعيرة عادلة لأسوان + Boost فوري وقت الزحمة</li>
                            </ul>
                        </div>
                        <div className="space-y-2">
                            <Link
                                href="/riders"
                                className="block w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-500/40 text-amber-400 font-black text-sm text-center transition"
                            >
                                انضم كطيّار الآن
                            </Link>
                            <a
                                href={CAPTAIN_APK_URL}
                                download="SARH-Go-Captain-FCM.apk"
                                className="flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold text-xs transition"
                            >
                                <Download className="w-3.5 h-3.5" /> تحميل تطبيق الكابتن (APK)
                            </a>
                        </div>
                    </div>
                </section>

                {/* Support CTA */}
                <section className="rounded-3xl bg-slate-900/60 border border-slate-800 p-6 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h3 className="font-bold text-base">عندك استفسار أو عايز تربط مطعمك/محلك في أسوان؟</h3>
                        <p className="text-xs text-slate-400 mt-1">تواصل مع فريق SARH Go مباشرة على واتساب وهنفعّلك حسابك في دقائق.</p>
                    </div>
                    <a
                        href={WHATSAPP_GO_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center gap-2 transition"
                    >
                        <MessageCircle className="w-4 h-4" />
                        واتساب {SUPPORT_PHONE}
                    </a>
                </section>
            </main>

            <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
                <Link href="/" className="hover:text-amber-400 transition">منظومة صَرْح السحابية</Link> • SARH Go أسوان
            </footer>
        </div>
    );
}
