'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw, Bike, Phone, MessageSquare, Users, AlertCircle, Copy, Download } from 'lucide-react';
import api from '@/lib/api';
import { buildTelegramSurveySummary, downloadSurveyCsv } from '@/lib/riderSurveyExport';

interface TallyItem {
    label: string;
    count: number;
}

interface SurveyResponseItem {
    _id: string;
    workTypes: string[];
    workTypeOther?: string;
    dailyOrders?: string;
    dailyOrdersOther?: string;
    painPoints: string[];
    painPointsOther?: string;
    preferredModel?: string;
    preferredModelOther?: string;
    pricingModel?: string;
    pricingModelOther?: string;
    dealBreakers: string[];
    dealBreakersOther?: string;
    joinFirstBatch?: string;
    joinFirstBatchOther?: string;
    extraFeature?: string;
    riderName?: string;
    whatsappPhone?: string;
    createdAt: string;
}

interface SurveyData {
    summary: {
        totalResponses: number;
        withPhone: number;
        workTypes: TallyItem[];
        dailyOrders: TallyItem[];
        painPoints: TallyItem[];
        preferredModel: TallyItem[];
        pricingModel: TallyItem[];
        dealBreakers: TallyItem[];
        joinFirstBatch: TallyItem[];
    };
    responses: SurveyResponseItem[];
}

export default function AswanRidersResultsPage() {
    const [data, setData] = useState<SurveyData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);

    const handleCopyTelegram = async () => {
        if (!data) return;
        const text = buildTelegramSurveySummary(data);
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
    };

    const loadData = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await api.get('/admin/rider-surveys');
            setData(res.data?.data || null);
        } catch (err: unknown) {
            const apiErr = err as { response?: { data?: { error?: string } } };
            setError(apiErr?.response?.data?.error || 'يجب تسجيل الدخول كـ Super Admin لعرض نتائج الاستبيان.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const total = data?.summary.totalResponses || 0;

    return (
        <main className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6">
            <div className="mx-auto max-w-5xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-800 bg-slate-900/80 p-5">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-400/30">
                            <Bike className="h-6 w-6" />
                        </div>
                        <div>
                            <h1 className="text-xl font-black text-white">نتائج استبيان طياري أسوان — صَرْح</h1>
                            <p className="text-xs text-slate-400">لوحة متابعة حية (Super Admin فقط)</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {data && (
                            <>
                                <button
                                    type="button"
                                    onClick={handleCopyTelegram}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm px-3.5 py-2.5 cursor-pointer"
                                >
                                    <Copy className="h-4 w-4" />
                                    {copied ? 'تم النسخ ✅' : 'نسخ ملخص لتليجرام'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => downloadSurveyCsv(data)}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs sm:text-sm px-3.5 py-2.5 cursor-pointer"
                                >
                                    <Download className="h-4 w-4" />
                                    تصدير CSV
                                </button>
                            </>
                        )}
                        <button
                            type="button"
                            onClick={loadData}
                            disabled={loading}
                            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm px-4 py-2.5 cursor-pointer"
                        >
                            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                            تحديث
                        </button>
                    </div>
                </div>

                {error && (
                    <div className="flex items-center gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
                        <AlertCircle className="h-5 w-5 text-rose-400 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {data && (
                    <>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
                                <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                                    <Users className="h-4 w-4 text-amber-400" />
                                    إجمالي الردود
                                </div>
                                <p className="text-3xl font-black text-white">{data.summary.totalResponses}</p>
                            </div>
                            <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
                                <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                                    <Phone className="h-4 w-4 text-emerald-400" />
                                    تركوا رقم واتساب
                                </div>
                                <p className="text-3xl font-black text-emerald-400">{data.summary.withPhone}</p>
                            </div>
                        </div>

                        <div className="grid gap-4 md:grid-cols-2">
                            <TallyCard title="1) نوع الشغل" items={data.summary.workTypes} total={total} />
                            <TallyCard title="2) متوسط الأوردرات يومياً" items={data.summary.dailyOrders} total={total} />
                            <TallyCard title="3) أكبر الوجع والمشاكل" items={data.summary.painPoints} total={total} />
                            <TallyCard title="4) الموديل المفضل للتطبيق" items={data.summary.preferredModel} total={total} />
                            <TallyCard title="5) نظام المحاسبة المفضل" items={data.summary.pricingModel} total={total} />
                            <TallyCard title="6) المرفوض تماماً" items={data.summary.dealBreakers} total={total} />
                            <TallyCard title="7) الانضمام لأول دفعة مجانية" items={data.summary.joinFirstBatch} total={total} />
                        </div>

                        <section className="rounded-3xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
                            <h2 className="text-base font-black text-white flex items-center gap-2">
                                <MessageSquare className="h-4 w-4 text-amber-400" />
                                كل الردود التفصيلية وإجابات «أخرى» ({data.responses.length})
                            </h2>
                            {data.responses.length === 0 ? (
                                <p className="text-sm text-slate-400">لا توجد ردود مسجّلة حتى الآن.</p>
                            ) : (
                                <div className="space-y-3">
                                    {data.responses.map((r, idx) => (
                                        <div
                                            key={r._id}
                                            className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 text-xs space-y-1.5"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                                                <span className="font-bold text-amber-300">
                                                    #{data.responses.length - idx}{' '}
                                                    {r.riderName ? `— ${r.riderName}` : '— طيار بدون اسم'}
                                                </span>
                                                <span className="text-slate-400">
                                                    {r.whatsappPhone ? `📱 ${r.whatsappPhone} | ` : ''}
                                                    {new Date(r.createdAt).toLocaleString('ar-EG')}
                                                </span>
                                            </div>
                                            <p><strong className="text-slate-400">الشغل:</strong> {[...r.workTypes, r.workTypeOther ? `أخرى: ${r.workTypeOther}` : ''].filter(Boolean).join(' • ')}</p>
                                            <p><strong className="text-slate-400">اليومي:</strong> {r.dailyOrders || `أخرى: ${r.dailyOrdersOther}`}</p>
                                            <p><strong className="text-slate-400">المشاكل:</strong> {[...r.painPoints, r.painPointsOther ? `أخرى: ${r.painPointsOther}` : ''].filter(Boolean).join(' • ')}</p>
                                            <p><strong className="text-slate-400">الموديل:</strong> {r.preferredModel || `أخرى: ${r.preferredModelOther}`}</p>
                                            <p><strong className="text-slate-400">المحاسبة:</strong> {r.pricingModel || `أخرى: ${r.pricingModelOther}`}</p>
                                            <p><strong className="text-slate-400">المرفوض:</strong> {[...r.dealBreakers, r.dealBreakersOther ? `أخرى: ${r.dealBreakersOther}` : ''].filter(Boolean).join(' • ')}</p>
                                            <p><strong className="text-slate-400">أول دفعة:</strong> {r.joinFirstBatch || `أخرى: ${r.joinFirstBatchOther}`}</p>
                                            {r.extraFeature && (
                                                <p className="rounded-lg bg-amber-500/10 border border-amber-500/20 p-2 text-amber-100">
                                                    <strong>💡 ميزة مطلوبة:</strong> {r.extraFeature}
                                                </p>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    </>
                )}
            </div>
        </main>
    );
}

function TallyCard({ title, items, total }: { title: string; items: TallyItem[]; total: number }) {
    return (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-2.5">
            <h3 className="text-sm font-black text-amber-300">{title}</h3>
            {items.length === 0 ? (
                <p className="text-xs text-slate-500">لا توجد بيانات بعد</p>
            ) : (
                items.map((item) => {
                    const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
                    return (
                        <div key={item.label} className="space-y-1">
                            <div className="flex justify-between text-xs">
                                <span className="text-slate-200">{item.label}</span>
                                <span className="font-bold text-slate-400">{item.count} ({pct}%)</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                                <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                        </div>
                    );
                })
            )}
        </section>
    );
}
