'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
    Bike,
    CheckCircle2,
    Check,
    PenLine,
    Send,
    Sparkles,
    Share2,
    ShieldCheck,
    AlertCircle,
    Loader2,
} from 'lucide-react';
import { pingBackend } from '@/lib/api';
import Winter2027Overlay, { isWinter2027Active } from '@/components/Winter2027Overlay';

const API_BASE_URL = '/api/v1';

const Q1_OPTIONS = [
    'إندرايف (InDrive)',
    'دليفري مطاعم ومحلات',
    'طلبات ومشاوير خاصة',
    'شغال في كله مع بعض',
];

const Q2_OPTIONS = [
    'أقل من 5 مشاوير في اليوم',
    'من 5 لـ 15 مشوار في اليوم',
    'أكتر من 15 مشوار في اليوم',
];

const Q3_OPTIONS = [
    'عمولة التطبيقات وشحن الرصيد (إندرايف وغيره)',
    'وقت فاضي طويل من غير أوردرات',
    'لخبطة توزيع الأوردرات على جروبات الواتساب',
    'الزبون اللي بيفاصل أو يكنسل بعد ما أتحرك',
    'تأخير المطاعم والمحلات في تسليم الأوردر',
];

const Q4_OPTIONS = [
    'أوردرات مطاعم وصيدليات ومحلات أسوان مباشرة',
    'توصيل طلبات ومشاوير للناس في البيوت (مرسول أسوان)',
    'مشاوير ركاب موتوسيكل محلي لأسوان',
    'تطبيق واحد يجمع كله (محلات + طلبات + مشاوير)',
];

const Q5_OPTIONS = [
    'اشتراك يومي رمزي (15–20 ج.م والباقي ليك 100%)',
    'اشتراك أسبوعي ثابت بدون أي نسبة على المشاوير',
    'مبلغ ثابت صغير على الأوردر (3–5 ج.م بس)',
    'مرفوض تماماً أي عمولة نسبة مئوية (%)',
];

const Q6_OPTIONS = [
    'شحن رصيد إجباري أو عمولة عالية تاكل الشغل',
    'إجبارك تقبل أوردرات بعيدة أو سعرها قليل',
    'بلوك أو إيقاف حساب بدون سبب واضح',
    'تأخير استلام فلوسك (لازم الكاش في إيدك أول بأول)',
    'تطبيق تقيل يعلق أو يسحب باقة النت',
];

const Q7_OPTIONS = [
    'أيوه أكيد — سجلني في أول دفعة',
    'ممكن أجربه وأشوف الدنيا فيه إيه',
    'لا، مش مهتم حالياً',
];

const OTHER_KEY = '__OTHER__';

export default function AswanRidersSurveyPage() {
    // Q1 (multi)
    const [workTypes, setWorkTypes] = useState<string[]>([]);
    const [workTypeOtherOpen, setWorkTypeOtherOpen] = useState(false);
    const [workTypeOther, setWorkTypeOther] = useState('');

    // Q2 (single)
    const [dailyOrders, setDailyOrders] = useState('');
    const [dailyOrdersOther, setDailyOrdersOther] = useState('');

    // Q3 (multi)
    const [painPoints, setPainPoints] = useState<string[]>([]);
    const [painPointsOtherOpen, setPainPointsOtherOpen] = useState(false);
    const [painPointsOther, setPainPointsOther] = useState('');

    // Q4 (single)
    const [preferredModel, setPreferredModel] = useState('');
    const [preferredModelOther, setPreferredModelOther] = useState('');

    // Q5 (single)
    const [pricingModel, setPricingModel] = useState('');
    const [pricingModelOther, setPricingModelOther] = useState('');

    // Q6 (multi)
    const [dealBreakers, setDealBreakers] = useState<string[]>([]);
    const [dealBreakersOtherOpen, setDealBreakersOtherOpen] = useState(false);
    const [dealBreakersOther, setDealBreakersOther] = useState('');

    // Q7 (single)
    const [joinFirstBatch, setJoinFirstBatch] = useState('');
    const [joinFirstBatchOther, setJoinFirstBatchOther] = useState('');

    // Q8 (optional open + contact)
    const [extraFeature, setExtraFeature] = useState('');
    const [riderName, setRiderName] = useState('');
    const [whatsappPhone, setWhatsappPhone] = useState('');

    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [submitted, setSubmitted] = useState(false);

    useEffect(() => {
        // Wake Render backend silently while the rider fills out the 60-second survey
        pingBackend(true).catch(() => {});
    }, []);

    const toggleMulti = (
        list: string[],
        setList: React.Dispatch<React.SetStateAction<string[]>>,
        value: string
    ) => {
        setList(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
    };

    const answeredCount = useMemo(() => {
        let count = 0;
        if (workTypes.length > 0 || (workTypeOtherOpen && workTypeOther.trim())) count += 1;
        if ((dailyOrders && dailyOrders !== OTHER_KEY) || (dailyOrders === OTHER_KEY && dailyOrdersOther.trim())) count += 1;
        if (painPoints.length > 0 || (painPointsOtherOpen && painPointsOther.trim())) count += 1;
        if ((preferredModel && preferredModel !== OTHER_KEY) || (preferredModel === OTHER_KEY && preferredModelOther.trim())) count += 1;
        if ((pricingModel && pricingModel !== OTHER_KEY) || (pricingModel === OTHER_KEY && pricingModelOther.trim())) count += 1;
        if (dealBreakers.length > 0 || (dealBreakersOtherOpen && dealBreakersOther.trim())) count += 1;
        if ((joinFirstBatch && joinFirstBatch !== OTHER_KEY) || (joinFirstBatch === OTHER_KEY && joinFirstBatchOther.trim())) count += 1;
        return count;
    }, [
        workTypes, workTypeOtherOpen, workTypeOther,
        dailyOrders, dailyOrdersOther,
        painPoints, painPointsOtherOpen, painPointsOther,
        preferredModel, preferredModelOther,
        pricingModel, pricingModelOther,
        dealBreakers, dealBreakersOtherOpen, dealBreakersOther,
        joinFirstBatch, joinFirstBatchOther,
    ]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg('');

        if (answeredCount < 7) {
            setErrorMsg('جاوب على الأسئلة الأساسية (من 1 لـ 7) الأول يا بطل — لو في اختيار "أخرى" مفتوح اكتب فيه إجابتك.');
            return;
        }

        const payload = {
            workTypes,
            workTypeOther: workTypeOtherOpen ? workTypeOther.trim() : '',
            dailyOrders: dailyOrders === OTHER_KEY ? '' : dailyOrders,
            dailyOrdersOther: dailyOrders === OTHER_KEY ? dailyOrdersOther.trim() : '',
            painPoints,
            painPointsOther: painPointsOtherOpen ? painPointsOther.trim() : '',
            preferredModel: preferredModel === OTHER_KEY ? '' : preferredModel,
            preferredModelOther: preferredModel === OTHER_KEY ? preferredModelOther.trim() : '',
            pricingModel: pricingModel === OTHER_KEY ? '' : pricingModel,
            pricingModelOther: pricingModel === OTHER_KEY ? pricingModelOther.trim() : '',
            dealBreakers,
            dealBreakersOther: dealBreakersOtherOpen ? dealBreakersOther.trim() : '',
            joinFirstBatch: joinFirstBatch === OTHER_KEY ? '' : joinFirstBatch,
            joinFirstBatchOther: joinFirstBatch === OTHER_KEY ? joinFirstBatchOther.trim() : '',
            extraFeature: extraFeature.trim(),
            riderName: riderName.trim(),
            whatsappPhone: whatsappPhone.trim(),
        };

        setSubmitting(true);
        try {
            const sendRequest = async () =>
                fetch(`${API_BASE_URL}/surveys/aswan-riders`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });

            let res: Response;
            try {
                res = await sendRequest();
                if (res.status === 502 || res.status === 503 || res.status === 504) {
                    await new Promise((r) => setTimeout(r, 3000));
                    res = await sendRequest();
                }
            } catch {
                await new Promise((r) => setTimeout(r, 3000));
                res = await sendRequest();
            }

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setErrorMsg(data.error || 'حصل مشكلة بسيطة أثناء الحفظ، جرب تضغط إرسال تاني.');
                return;
            }
            setSubmitted(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch {
            setErrorMsg('تأكد من الإنترنت وجرب تضغط إرسال تاني.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleShareWhatsApp = () => {
        const url = typeof window !== 'undefined' ? window.location.href : 'https://sarh-eg.vercel.app/aswan-riders';
        const text = `يا رجالة 🏍️ استبيان سريع من "صَرْح" لطياري أسوان عشان نعمل تطبيق توصيل ومشاوير على مقاسنا بدون عمولة تاكل تعبنا — دقيقة واحدة بس:\n${url}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    };

    if (submitted) {
        return (
            <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
                <div className="w-full max-w-lg rounded-3xl border border-emerald-500/30 bg-slate-900/90 p-7 text-center shadow-2xl shadow-emerald-950/40">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        <CheckCircle2 className="h-9 w-9" />
                    </div>
                    <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300 mb-3">
                        <Sparkles className="h-3.5 w-3.5" />
                        صَرْح — مشروع أسوان للطيارين
                    </div>
                    <h1 className="text-2xl font-black text-white mb-2">تسلم يا بطل! رأيك وصل ✅</h1>
                    <p className="text-slate-300 text-sm leading-relaxed mb-6">
                        كل إجابة بتتقرى واحدة واحدة عشان نطلّع تطبيق محلي في أسوان يشتغل لصالح الطيار بجد ويوفر عليك العمولة واللخبطة.
                        {whatsappPhone.trim()
                            ? ' وهنتواصل معاك على الواتساب أول ما نفتح الدفعة الأولى المجانية.'
                            : ''}
                    </p>
                    <button
                        type="button"
                        onClick={handleShareWhatsApp}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black py-3.5 px-5 transition cursor-pointer"
                    >
                        <Share2 className="h-5 w-5" />
                        ابعت الاستبيان لصاحبك الطيار على واتساب
                    </button>
                    <p className="mt-5 text-xs text-slate-500">
                        مدعوم من <span className="text-amber-400 font-bold">صَرْح (SARH)</span> — حلول تقنية ذكية من قلب مصر
                    </p>
                </div>
            </main>
        );
    }

    const progressPct = Math.round((answeredCount / 7) * 100);

    return (
        <main className={`min-h-screen bg-slate-950 text-slate-100 pb-16 relative ${isWinter2027Active() ? 'winter-2027-active' : ''}`}>
            <Winter2027Overlay variant="dark" />
            {/* Top Sticky Brand & Progress Bar */}
            <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
                <div className="mx-auto max-w-2xl px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/20">
                            <Bike className="h-5 w-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="text-lg font-black tracking-tight text-white">صَرْح</span>
                                <span className="rounded-md bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                                    أسوان
                                </span>
                            </div>
                            <p className="text-[11px] text-slate-400">استبيان طياري الدليفري والإندرايف</p>
                        </div>
                    </div>
                    <div className="text-left">
                        <span className="text-xs font-bold text-amber-300">{answeredCount} / 7</span>
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-slate-800">
                            <div
                                className="h-full rounded-full bg-gradient-to-l from-amber-400 to-emerald-400 transition-all duration-300"
                                style={{ width: `${progressPct}%` }}
                            />
                        </div>
                    </div>
                </div>
            </header>

            <div className="mx-auto max-w-2xl px-4 pt-6">
                {/* Intro Hero Card */}
                <section className="mb-6 rounded-3xl border border-amber-500/25 bg-gradient-to-b from-slate-900 to-slate-900/60 p-5 sm:p-6 shadow-xl">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 text-xs font-bold text-emerald-300 mb-3">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        دقيقة واحدة • اختياري وسري تماماً
                    </div>
                    <h1 className="text-xl sm:text-2xl font-black text-white leading-snug mb-2">
                        يا رجالة أسوان 🏍️ ساعدونا نبني تطبيق توصيل ومشاوير <span className="text-amber-400">على مقاسكم</span>
                    </h1>
                    <p className="text-sm text-slate-300 leading-relaxed">
                        من <strong className="text-white">صَرْح (SARH)</strong> — مش هنعمل تطبيق من دماغنا قبل ما نسمع من الطيارين اللي في الشارع بجد. اختار اللي يناسبك أو اكتب رأيك في <strong className="text-amber-300">«أخرى»</strong> تحت أي سؤال.
                    </p>
                </section>

                <form onSubmit={handleSubmit} className="space-y-5">
                    {/* Q1 — Multi */}
                    <QuestionCard number={1} title="شغلك الأساسي في أسوان إيه؟" hint="تقدر تختار أكتر من إجابة">
                        <div className="grid gap-2.5">
                            {Q1_OPTIONS.map((opt) => (
                                <OptionButton
                                    key={opt}
                                    label={opt}
                                    selected={workTypes.includes(opt)}
                                    multi
                                    onClick={() => toggleMulti(workTypes, setWorkTypes, opt)}
                                />
                            ))}
                            <OtherOptionField
                                active={workTypeOtherOpen}
                                onToggle={() => setWorkTypeOtherOpen((v) => !v)}
                                value={workTypeOther}
                                onChange={setWorkTypeOther}
                                placeholder="اكتب نوع شغلك لو مش موجود فوق..."
                            />
                        </div>
                    </QuestionCard>

                    {/* Q2 — Single */}
                    <QuestionCard number={2} title="متوسط أوردراتك أو مشاويرك في اليوم تقريباً؟" hint="اختيار واحد">
                        <div className="grid gap-2.5">
                            {Q2_OPTIONS.map((opt) => (
                                <OptionButton
                                    key={opt}
                                    label={opt}
                                    selected={dailyOrders === opt}
                                    onClick={() => setDailyOrders(opt)}
                                />
                            ))}
                            <OtherOptionField
                                active={dailyOrders === OTHER_KEY}
                                onToggle={() => setDailyOrders(dailyOrders === OTHER_KEY ? '' : OTHER_KEY)}
                                value={dailyOrdersOther}
                                onChange={setDailyOrdersOther}
                                placeholder="اكتب متوسط شغلك اليومي..."
                            />
                        </div>
                    </QuestionCard>

                    {/* Q3 — Multi */}
                    <QuestionCard number={3} title="إيه أكتر حاجة مضايقاك في الشغل دلوقتي؟" hint="تقدر تختار أكتر من إجابة">
                        <div className="grid gap-2.5">
                            {Q3_OPTIONS.map((opt) => (
                                <OptionButton
                                    key={opt}
                                    label={opt}
                                    selected={painPoints.includes(opt)}
                                    multi
                                    onClick={() => toggleMulti(painPoints, setPainPoints, opt)}
                                />
                            ))}
                            <OtherOptionField
                                active={painPointsOtherOpen}
                                onToggle={() => setPainPointsOtherOpen((v) => !v)}
                                value={painPointsOther}
                                onChange={setPainPointsOther}
                                placeholder="اكتب أي مشكلة تانية بتواجهك في الشارع..."
                            />
                        </div>
                    </QuestionCard>

                    {/* Q4 — Single */}
                    <QuestionCard number={4} title="لو عملنا تطبيق محلي لأسوان — تحب يركّز على إيه؟" hint="اختيار واحد">
                        <div className="grid gap-2.5">
                            {Q4_OPTIONS.map((opt) => (
                                <OptionButton
                                    key={opt}
                                    label={opt}
                                    selected={preferredModel === opt}
                                    onClick={() => setPreferredModel(opt)}
                                />
                            ))}
                            <OtherOptionField
                                active={preferredModel === OTHER_KEY}
                                onToggle={() => setPreferredModel(preferredModel === OTHER_KEY ? '' : OTHER_KEY)}
                                value={preferredModelOther}
                                onChange={setPreferredModelOther}
                                placeholder="اكتب فكرتك لطريقة شغل التطبيق..."
                            />
                        </div>
                    </QuestionCard>

                    {/* Q5 — Single */}
                    <QuestionCard number={5} title="أنهي نظام محاسبة مريح ليك ومياكلش تعبك؟" hint="اختيار واحد">
                        <div className="grid gap-2.5">
                            {Q5_OPTIONS.map((opt) => (
                                <OptionButton
                                    key={opt}
                                    label={opt}
                                    selected={pricingModel === opt}
                                    onClick={() => setPricingModel(opt)}
                                />
                            ))}
                            <OtherOptionField
                                active={pricingModel === OTHER_KEY}
                                onToggle={() => setPricingModel(pricingModel === OTHER_KEY ? '' : OTHER_KEY)}
                                value={pricingModelOther}
                                onChange={setPricingModelOther}
                                placeholder="اكتب نظام الحساب اللي شايفه عادل ليك..."
                            />
                        </div>
                    </QuestionCard>

                    {/* Q6 — Multi */}
                    <QuestionCard number={6} title="إيه اللي «مرفوض تماماً» ومش هتشتغل عليه لو موجود؟" hint="تقدر تختار أكتر من إجابة">
                        <div className="grid gap-2.5">
                            {Q6_OPTIONS.map((opt) => (
                                <OptionButton
                                    key={opt}
                                    label={opt}
                                    selected={dealBreakers.includes(opt)}
                                    multi
                                    onClick={() => toggleMulti(dealBreakers, setDealBreakers, opt)}
                                />
                            ))}
                            <OtherOptionField
                                active={dealBreakersOtherOpen}
                                onToggle={() => setDealBreakersOtherOpen((v) => !v)}
                                value={dealBreakersOther}
                                onChange={setDealBreakersOther}
                                placeholder="اكتب أي حاجة تانية مرفوضة بالنسبة لك..."
                            />
                        </div>
                    </QuestionCard>

                    {/* Q7 — Single */}
                    <QuestionCard number={7} title="لو نزلنا أول شهر مجاني تماماً لأول دفعة في أسوان، تجرب معانا؟" hint="اختيار واحد">
                        <div className="grid gap-2.5">
                            {Q7_OPTIONS.map((opt) => (
                                <OptionButton
                                    key={opt}
                                    label={opt}
                                    selected={joinFirstBatch === opt}
                                    onClick={() => setJoinFirstBatch(opt)}
                                />
                            ))}
                            <OtherOptionField
                                active={joinFirstBatch === OTHER_KEY}
                                onToggle={() => setJoinFirstBatch(joinFirstBatch === OTHER_KEY ? '' : OTHER_KEY)}
                                value={joinFirstBatchOther}
                                onChange={setJoinFirstBatchOther}
                                placeholder="اكتب شرطك أو رأيك..."
                            />
                        </div>
                    </QuestionCard>

                    {/* Q8 — Open & Optional Contact */}
                    <QuestionCard
                        number={8}
                        title="لو في ميزة ناقصاك ونفسك تلاقيها في التطبيق — اكتبها هنا"
                        hint="اختياري — بس رأيك بيفرق جداً"
                    >
                        <textarea
                            rows={3}
                            maxLength={1000}
                            value={extraFeature}
                            onChange={(e) => setExtraFeature(e.target.value)}
                            placeholder="مثلاً: زر طوارئ، تقييم للزبون، شات سريع مع المحل، طريقة تسعير معينة..."
                            className="w-full rounded-2xl border border-slate-700/80 bg-slate-950/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/20"
                        />
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                                    اسمك / لقبك <span className="text-slate-500">(اختياري)</span>
                                </label>
                                <input
                                    type="text"
                                    maxLength={120}
                                    value={riderName}
                                    onChange={(e) => setRiderName(e.target.value)}
                                    placeholder="مثلاً: محمد / أبو يوسف"
                                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                                    رقم الواتساب <span className="text-slate-500">(اختياري لأول دفعة مجانية)</span>
                                </label>
                                <input
                                    type="tel"
                                    dir="ltr"
                                    maxLength={40}
                                    value={whatsappPhone}
                                    onChange={(e) => setWhatsappPhone(e.target.value)}
                                    placeholder="01xxxxxxxxx"
                                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white text-right placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                                />
                            </div>
                        </div>
                    </QuestionCard>

                    {errorMsg && (
                        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
                            <AlertCircle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-l from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-60 text-slate-950 font-black text-base py-4 px-6 shadow-xl shadow-amber-500/20 transition cursor-pointer"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="h-5 w-5 animate-spin" />
                                جاري حفظ رأيك...
                            </>
                        ) : (
                            <>
                                <Send className="h-5 w-5" />
                                إرسال الاستبيان ({answeredCount}/7)
                            </>
                        )}
                    </button>

                    <p className="text-center text-xs text-slate-500 pt-1">
                        صَرْح (SARH) — مبادرة تقنية لتطوير شغل الطيارين والتوصيل في أسوان
                    </p>
                </form>
            </div>
        </main>
    );
}

function QuestionCard({
    number,
    title,
    hint,
    children,
}: {
    number: number;
    title: string;
    hint: string;
    children: React.ReactNode;
}) {
    return (
        <section className="rounded-3xl border border-slate-800/90 bg-slate-900/75 p-5 shadow-lg">
            <div className="mb-4 flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 border border-amber-400/30 text-xs font-black text-amber-300">
                    {number}
                </span>
                <div>
                    <h2 className="text-base font-bold text-white leading-snug">{title}</h2>
                    <p className="mt-0.5 text-xs text-slate-400">{hint}</p>
                </div>
            </div>
            {children}
        </section>
    );
}

function OptionButton({
    label,
    selected,
    multi = false,
    onClick,
}: {
    label: string;
    selected: boolean;
    multi?: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-right text-sm font-semibold transition cursor-pointer ${
                selected
                    ? 'border-amber-400 bg-amber-500/15 text-amber-100 shadow-sm shadow-amber-500/10'
                    : 'border-slate-800 bg-slate-950/60 text-slate-200 hover:border-slate-700 hover:bg-slate-900'
            }`}
        >
            <span>{label}</span>
            <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center border transition ${
                    multi ? 'rounded-md' : 'rounded-full'
                } ${
                    selected
                        ? 'border-amber-400 bg-amber-400 text-slate-950'
                        : 'border-slate-600 bg-transparent'
                }`}
            >
                {selected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
            </span>
        </button>
    );
}

function OtherOptionField({
    active,
    onToggle,
    value,
    onChange,
    placeholder,
}: {
    active: boolean;
    onToggle: () => void;
    value: string;
    onChange: (v: string) => void;
    placeholder: string;
}) {
    return (
        <div className="space-y-2">
            <button
                type="button"
                onClick={onToggle}
                className={`w-full flex items-center justify-between gap-3 rounded-2xl border border-dashed px-4 py-3 text-right text-sm font-semibold transition cursor-pointer ${
                    active
                        ? 'border-emerald-400 bg-emerald-500/10 text-emerald-200'
                        : 'border-slate-700 bg-slate-950/40 text-slate-300 hover:border-slate-600'
                }`}
            >
                <span className="inline-flex items-center gap-2">
                    <PenLine className="h-4 w-4 text-emerald-400" />
                    أخرى (اكتب إجابتك بنفسك)
                </span>
                <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        active ? 'border-emerald-400 bg-emerald-400 text-slate-950' : 'border-slate-600'
                    }`}
                >
                    {active && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                </span>
            </button>
            {active && (
                <input
                    type="text"
                    maxLength={350}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={placeholder}
                    autoFocus
                    className="w-full rounded-xl border border-emerald-500/40 bg-slate-950 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20"
                />
            )}
        </div>
    );
}
