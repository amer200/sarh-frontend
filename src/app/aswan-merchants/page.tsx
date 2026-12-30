'use client';

import React, { useState } from 'react';
import { CheckCircle2, Store, Sparkles, MessageCircle, Send } from 'lucide-react';

const ASWAN_AREAS = ['أطلس', 'شارع السوق', 'العقاد', 'الكورنيش', 'المحطة', 'الرضوانية', 'السيل', 'كيما', 'الكرور', 'الصداقة', 'منطقة أخرى'];

const PAIN_OPTIONS = [
    'نقص طيّارين وقت الزحمة والذروة',
    'تأخير التوصيل وشكاوى العملاء',
    'زحمة تليفونات ورسايل الطلبات',
    'عمولات التطبيقات أو تكلفة الطيّارين العالية',
    'مفيش مشاكل كبيرة بس محتاجين مبيعات أكتر'
];

const RIDERS_OPTIONS = [
    'معندناش طيّارين — محتاجين طيّار لكل أوردر',
    'عندنا طيّارين بس بنحتاج طيّار احتياط وقت الضغط',
    'عندنا طيّارين كفاية ومحتاجين أوردرات أونلاين أكتر'
];

const FEATURE_OPTIONS = [
    '0% عمولة على الأوردرات حالياً',
    'منيو أونلاين مجاني جاهز في 10 دقايق',
    'استقبال الطلبات على واتساب بزرار موافقة بدون تطبيق',
    'طلب طيّار فوري وقت الزحمة بضغطة زر'
];

const FREE_MENU_OPTIONS = [
    'أيوه، جهّزوا المنيو بتاعنا مجاناً للتجربة 🚀',
    'مهتم، بس تواصلوا معايا الأول للتفاصيل',
    'حالياً بشارك برأيي فقط'
];

export default function AswanMerchantsSurveyPage() {
    const [businessName, setBusinessName] = useState('');
    const [phone, setPhone] = useState('');
    const [area, setArea] = useState('أطلس');
    const [mainPain, setMainPain] = useState('');
    const [hasOwnRiders, setHasOwnRiders] = useState('');
    const [topFeature, setTopFeature] = useState('');
    const [wantFreeMenu, setWantFreeMenu] = useState(FREE_MENU_OPTIONS[0]);
    const [notes, setNotes] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [submitted, setSubmitted] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        if (!businessName.trim() || !phone.trim()) {
            setError('يرجى كتابة اسم المطعم/المحل ورقم الواتساب');
            return;
        }
        setSubmitting(true);
        try {
            const res = await fetch('/api/v1/riders/public/merchant-survey', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    businessName: businessName.trim(),
                    phone: phone.trim(),
                    area,
                    mainPain,
                    hasOwnRiders,
                    topFeature,
                    wantFreeMenu,
                    notes: notes.trim()
                })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'حدث خطأ أثناء الإرسال');
            setSubmitted(true);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'تعذر إرسال الاستبيان، حاول مرة أخرى');
        } finally {
            setSubmitting(false);
        }
    };

    if (submitted) {
        const waMsg = encodeURIComponent(`أهلاً فريق صَرْح جو 👋 أنا من «${businessName}» (${area}) وشاركت في استبيان مطاعم أسوان، وده المنيو بتاعنا لتجهيزه مجاناً:`);
        return (
            <div dir="rtl" className="min-h-screen bg-gradient-to-b from-orange-50 via-amber-50/40 to-white flex items-center justify-center p-4">
                <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-orange-100 p-6 text-center space-y-4">
                    <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                        <CheckCircle2 className="w-9 h-9" />
                    </div>
                    <h1 className="text-2xl font-black text-slate-900">شكراً لمشاركتك يا «{businessName}» 🎉</h1>
                    <p className="text-sm text-slate-600 leading-relaxed">
                        رأيك وصل لفريق <strong className="text-orange-600">صَرْح جو — SARH Go</strong> في أسوان، وليكم أولوية تجهيز المنيو مجاناً بـ <strong>0% عمولة</strong>.
                    </p>
                    <a
                        href={`https://wa.me/201152306375?text=${waMsg}`}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20"
                    >
                        <MessageCircle className="w-5 h-5" />
                        ابعت صور المنيو على واتساب ننزّله مجاناً
                    </a>
                    <a
                        href="/go"
                        className="block text-xs font-bold text-orange-600 hover:underline pt-1"
                    >
                        استعرض منصة صَرْح جو لايف ←
                    </a>
                </div>
            </div>
        );
    }

    return (
        <div dir="rtl" className="min-h-screen bg-gradient-to-b from-orange-50 via-amber-50/30 to-slate-50 pb-12">
            {/* Hero Header */}
            <div className="bg-gradient-to-l from-orange-500 via-orange-600 to-amber-500 text-white px-4 pt-8 pb-12 rounded-b-[2rem] shadow-lg">
                <div className="max-w-xl mx-auto text-center space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur text-xs font-black">
                        <Sparkles className="w-3.5 h-3.5" />
                        صَرْح جو — SARH Go | أسوان
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black leading-snug">
                        استبيان مطاعم وكافيهات أسوان 🍔🛵
                    </h1>
                    <p className="text-xs sm:text-sm text-orange-50 leading-relaxed max-w-md mx-auto">
                        4 أسئلة سريعة في <strong>30 ثانية</strong> عشان نظبّطلك خدمة توصيل وطيّارين على مقاس شغلك بـ <strong>0% عمولة</strong> — وأي مكان بيشارك له أولوية تجهيز المنيو مجاناً!
                    </p>
                </div>
            </div>

            {/* Form Card */}
            <form onSubmit={handleSubmit} className="max-w-xl mx-auto px-4 -mt-6 space-y-4">
                <div className="bg-white rounded-3xl shadow-lg border border-orange-100 p-5 space-y-4">
                    <div className="flex items-center gap-2 text-orange-600 font-black text-sm">
                        <Store className="w-4 h-4" />
                        بيانات المكان
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">اسم المطعم / الكافيه *</label>
                            <input
                                type="text"
                                required
                                value={businessName}
                                onChange={(e) => setBusinessName(e.target.value)}
                                placeholder="مثال: كريب السعادة"
                                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">رقم الواتساب / التليفون *</label>
                            <input
                                type="tel"
                                required
                                dir="ltr"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="01xxxxxxxxx"
                                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 text-right focus:outline-none focus:border-orange-500"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">المنطقة في أسوان</label>
                        <div className="flex flex-wrap gap-1.5">
                            {ASWAN_AREAS.map((a) => (
                                <button
                                    key={a}
                                    type="button"
                                    onClick={() => setArea(a)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                                        area === a
                                            ? 'bg-orange-500 text-white shadow-sm'
                                            : 'bg-slate-100 text-slate-700 hover:bg-orange-50'
                                    }`}
                                >
                                    {a}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Q1 */}
                <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 space-y-2.5">
                    <div className="text-sm font-black text-slate-900">1️⃣ إيه أكتر مشكلة بتقابلكم في الدليفري حالياً؟</div>
                    <div className="space-y-2">
                        {PAIN_OPTIONS.map((opt) => (
                            <button
                                key={opt}
                                type="button"
                                onClick={() => setMainPain(opt)}
                                className={`w-full text-right px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition ${
                                    mainPain === opt
                                        ? 'bg-orange-50 border-orange-500 text-orange-800'
                                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-orange-300'
                                }`}
                            >
                                {mainPain === opt ? '✅ ' : '○ '}{opt}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Q2 */}
                <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 space-y-2.5">
                    <div className="text-sm font-black text-slate-900">2️⃣ وضع الطيّارين عندكم إيه حالياً؟</div>
                    <div className="space-y-2">
                        {RIDERS_OPTIONS.map((opt) => (
                            <button
                                key={opt}
                                type="button"
                                onClick={() => setHasOwnRiders(opt)}
                                className={`w-full text-right px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition ${
                                    hasOwnRiders === opt
                                        ? 'bg-orange-50 border-orange-500 text-orange-800'
                                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-orange-300'
                                }`}
                            >
                                {hasOwnRiders === opt ? '✅ ' : '○ '}{opt}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Q3 */}
                <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 space-y-2.5">
                    <div className="text-sm font-black text-slate-900">3️⃣ إيه أكتر ميزة تشجعكم تشتغلوا مع صَرْح جو؟</div>
                    <div className="space-y-2">
                        {FEATURE_OPTIONS.map((opt) => (
                            <button
                                key={opt}
                                type="button"
                                onClick={() => setTopFeature(opt)}
                                className={`w-full text-right px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition ${
                                    topFeature === opt
                                        ? 'bg-orange-50 border-orange-500 text-orange-800'
                                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-orange-300'
                                }`}
                            >
                                {topFeature === opt ? '✅ ' : '○ '}{opt}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Q4 */}
                <div className="bg-white rounded-3xl shadow-sm border border-slate-200/80 p-5 space-y-2.5">
                    <div className="text-sm font-black text-slate-900">4️⃣ تحب نجهّزلكم المنيو أونلاين مجاناً للتجربة؟</div>
                    <div className="space-y-2">
                        {FREE_MENU_OPTIONS.map((opt) => (
                            <button
                                key={opt}
                                type="button"
                                onClick={() => setWantFreeMenu(opt)}
                                className={`w-full text-right px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition ${
                                    wantFreeMenu === opt
                                        ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-300'
                                }`}
                            >
                                {wantFreeMenu === opt ? '✅ ' : '○ '}{opt}
                            </button>
                        ))}
                    </div>
                    <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="أي اقتراح أو ملاحظة تحب تضيفها لينا؟ (اختياري)"
                        className="w-full mt-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                    />
                </div>

                {error && (
                    <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold text-center">
                        {error}
                    </div>
                )}

                <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-4 rounded-2xl bg-gradient-to-l from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-black text-base shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 disabled:opacity-60"
                >
                    <Send className="w-5 h-5" />
                    {submitting ? 'جارٍ الإرسال...' : 'إرسال رأيي وحجز أولوية المنيو المجاني 🚀'}
                </button>
            </form>
        </div>
    );
}
