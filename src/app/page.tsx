import React from 'react';
import Link from 'next/link';
import {
    Gamepad2, Coffee, ShieldCheck, Clock,
    CheckCircle2, Sparkles, KeyRound, Receipt, Zap, MessageCircle
} from 'lucide-react';
import { Button } from '@/components/ui/Button';

const SUPPORT_PHONE = '01152306375';
const SUPPORT_WHATSAPP_URL = `https://wa.me/201152306375?text=${encodeURIComponent('مرحباً، أرغب في الاستفسار عن نظام صَرْح Lounge')}`;

const LOUNGE_PILLARS = [
    {
        title: 'إدارة الغرف والأجهزة الحية',
        desc: 'متابعة لحظية لكل غرف PS4 وPS5 والغرف المزدوجة ومحاكيات SIM مع التحويل الفوري بين فردي وMulti ومنبه صوتي للوقت المحدد.',
        icon: Gamepad2,
        color: 'text-violet-400',
        bg: 'bg-violet-500/10 border-violet-500/20'
    },
    {
        title: 'حماية 100% لعهدة الكاشير',
        desc: 'نظام الـ 3 أوامر الذكي: أي تصفير وقت أو إلغاء كامل يظل محسوباً في عهدة الكاشير ولا يُحذف إلا بموافقة المدير من لوحته.',
        icon: ShieldCheck,
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/10 border-emerald-500/20'
    },
    {
        title: 'الكافيتريا والجرد المزدوج',
        desc: 'فصل كامل بين الأصناف المعدودة (كانز ومياه وشيبسي) والمشروبات الساخنة، مع كاشير بيع مباشر والغرامات الآلية.',
        icon: Coffee,
        color: 'text-amber-400',
        bg: 'bg-amber-500/10 border-amber-500/20'
    },
    {
        title: 'تسعير ذكي متعدد الفترات',
        desc: 'تسعيرة مستقلة لكل غرفة ولكل كونسول، مع احتساب دقيق لفترات الفردي والـ Multi تلقائياً دون أخطاء تقديرية.',
        icon: Clock,
        color: 'text-sky-400',
        bg: 'bg-sky-500/10 border-sky-500/20'
    },
    {
        title: 'الورديات وتقرير Z-Report',
        desc: 'تقفيل مالي دقيق يكشف العجز أو الزيادة بالقرش، وفواتير حرارية 80mm واضحة، وأرشيف كامل لورديات الكاشير.',
        icon: Receipt,
        color: 'text-indigo-400',
        bg: 'bg-indigo-500/10 border-indigo-500/20'
    },
    {
        title: 'لوحة مدير محمية بـ PIN مشفّر',
        desc: 'فصل كامل بين تشغيل الكاشير اليومي وصلاحيات المدير في الأسعار والمخزون واعتماد المرتجعات برقم سري محفوظ مركزياً.',
        icon: KeyRound,
        color: 'text-rose-400',
        bg: 'bg-rose-500/10 border-rose-500/20'
    }
];

const HIGHLIGHTS = [
    'فتح الغرفة فورياً للعميل التالي حتى مع وجود مرتجع معلّق',
    'خصم فوري للمخزون المعدود ولا يُرد إلا بموافقة المدير',
    'حماية ذرية تمنع النقر المزدوج أو فتح جلستين لنفس الغرفة',
    'فصل محاسبي بين مبيعات الوقت، طلبات الغرف، والكافيه المباشر',
    'يعمل من المتصفح على أي كمبيوتر أو لابتوب أو تابلت بدون تثبيت',
    'متابعة مبيعات الصالة والورديات والمرتجعات من هاتف المالك لحظياً'
];

export default function HomePage() {
    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-violet-600 selection:text-white" dir="rtl">
            <header className="h-16 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-50 px-4 sm:px-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 border border-violet-500/50 text-white flex items-center justify-center font-black text-xl shadow-lg shadow-violet-600/30">
                        ص
                    </div>
                    <div>
                        <span className="text-base font-black text-white tracking-wide">صَرْح Lounge</span>
                        <span className="text-[10px] text-violet-400 font-mono block">Gaming Lounge & Cafe Cloud</span>
                    </div>
                </div>

                <div className="flex items-center gap-2 sm:gap-3">
                    <a
                        href={SUPPORT_WHATSAPP_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 transition"
                    >
                        <MessageCircle size={14} /> تواصل واتساب
                    </a>
                    <Link href="/login" className="px-3 sm:px-4 py-2 rounded-xl text-xs font-bold text-slate-300 hover:text-white transition">
                        تسجيل الدخول
                    </Link>
                    <Link href="/register">
                        <Button className="bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold py-2 px-4 rounded-xl shadow-lg shadow-violet-600/20">
                            جرّب 7 أيام مجاناً
                        </Button>
                    </Link>
                </div>
            </header>

            <section className="py-16 sm:py-24 px-4 text-center max-w-4xl mx-auto space-y-6">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-300 text-xs font-bold">
                    <Sparkles size={14} /> الحل السحابي المتخصص لصالات البلايستيشن والمحاكيات والكافيه
                </div>

                <h1 className="text-3xl sm:text-5xl font-black text-white leading-tight">
                    تحكّم كامل في <span className="text-emerald-400">الوقت، العهدة، والمخزون</span> <br />
                    <span className="bg-clip-text text-transparent bg-gradient-to-r from-violet-400 via-indigo-400 to-sky-400">
                        بلا تلاعب وبأعلى كفاءة تشغيل
                    </span>
                </h1>

                <p className="text-sm sm:text-base text-slate-400 max-w-2xl mx-auto leading-relaxed">
                    نظام سحابي متكامل يجمع تشغيل غرف PS4/PS5 ومحاكيات SIM، الكافيتريا والمخزون، الرقابة الصارمة على المرتجعات وعهدة الكاشير، وتقارير الورديات والفواتير الحرارية في شاشة واحدة سريعة.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
                    <Link href="/register">
                        <Button className="py-3.5 px-8 text-sm font-black bg-violet-600 hover:bg-violet-500 text-white rounded-2xl shadow-xl shadow-violet-600/30">
                            ابدأ تشغيل صالتك مجاناً (7 أيام) 🚀
                        </Button>
                    </Link>
                    <Link href="/login">
                        <button className="py-3.5 px-6 text-sm font-bold bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 rounded-2xl transition">
                            دخول المشتركين
                        </button>
                    </Link>
                </div>

                <div className="grid grid-cols-3 gap-3 max-w-xl mx-auto pt-6 text-xs">
                    <div className="p-3 rounded-2xl bg-slate-900/70 border border-slate-800">
                        <div className="text-lg font-black text-emerald-400">100%</div>
                        <div className="text-slate-400 text-[11px] mt-0.5">حماية عهدة الكاشير</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-900/70 border border-slate-800">
                        <div className="text-lg font-black text-violet-400">فوري</div>
                        <div className="text-slate-400 text-[11px] mt-0.5">إتاحة الغرف بلا تعطيل</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-900/70 border border-slate-800">
                        <div className="text-lg font-black text-amber-400">جرد آلي</div>
                        <div className="text-slate-400 text-[11px] mt-0.5">رقابة مخزون الكافيتريا</div>
                    </div>
                </div>
            </section>

            <section className="max-w-6xl mx-auto px-4 py-10 space-y-8">
                <div className="text-center space-y-2">
                    <h2 className="text-2xl font-black text-white">كل ما تحتاجه لإدارة صالتك باحترافية</h2>
                    <p className="text-xs text-slate-400">قواعد برمجية مضبوطة تقضي على التلاعب وأخطاء الحساب اليومية</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {LOUNGE_PILLARS.map((item, idx) => (
                        <div key={idx} className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-3 hover:border-slate-700 transition">
                            <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center ${item.bg} ${item.color}`}>
                                <item.icon size={22} />
                            </div>
                            <h3 className="text-base font-black text-white">{item.title}</h3>
                            <p className="text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                        </div>
                    ))}
                </div>
            </section>

            <section className="max-w-5xl mx-auto px-4 py-12">
                <div className="bg-slate-900 border border-violet-500/30 rounded-3xl p-6 sm:p-10 shadow-2xl space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
                        <div className="flex items-center gap-3.5">
                            <div className="w-14 h-14 rounded-2xl bg-violet-600/15 text-violet-400 border border-violet-500/30 flex items-center justify-center">
                                <Zap size={28} />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-white">باقة صَرْح Lounge الشاملة</h3>
                                <p className="text-xs text-slate-400">تجهيز الغرف والمنيو وتشغيل الصالة بالكامل في أقل من 15 دقيقة</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-4">
                            <div className="text-left font-mono">
                                <span className="text-xs text-slate-400 block font-sans">تبدأ من</span>
                                <span className="text-2xl font-black text-emerald-400">250 ج.م</span>
                                <span className="text-xs text-slate-500"> / شهر</span>
                            </div>
                            <Link href="/register">
                                <Button className="bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold py-3 px-5 rounded-xl">
                                    ابدأ التجربة المجانية
                                </Button>
                            </Link>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {HIGHLIGHTS.map((feat, idx) => (
                            <div key={idx} className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800/80 flex items-center gap-2.5 text-xs text-slate-200">
                                <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                                <span>{feat}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <footer className="py-8 px-6 text-center text-xs text-slate-500 border-t border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-center gap-3">
                    <a
                        href={SUPPORT_WHATSAPP_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-400 font-bold transition"
                    >
                        <MessageCircle size={15} />
                        <span>الدعم الفني والمبيعات (واتساب):</span>
                        <span className="font-mono" dir="ltr">{SUPPORT_PHONE}</span>
                    </a>
                </div>
                <p>© 2026 منصة صَرْح Lounge (SARH Cloud) — جميع الحقوق محفوظة</p>
            </footer>
        </div>
    );
}
