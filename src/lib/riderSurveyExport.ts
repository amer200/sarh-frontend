// src/lib/riderSurveyExport.ts
export interface SurveyTallyItem {
    label: string;
    count: number;
}

export interface SurveyResponseExportItem {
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

export interface SurveyExportData {
    summary: {
        totalResponses: number;
        withPhone: number;
        workTypes: SurveyTallyItem[];
        dailyOrders: SurveyTallyItem[];
        painPoints: SurveyTallyItem[];
        preferredModel: SurveyTallyItem[];
        pricingModel: SurveyTallyItem[];
        dealBreakers: SurveyTallyItem[];
        joinFirstBatch: SurveyTallyItem[];
    };
    responses: SurveyResponseExportItem[];
}

const formatTally = (items: SurveyTallyItem[] = [], limit = 5) =>
    items
        .slice(0, limit)
        .map((i) => `  • ${i.label}: ${i.count}`)
        .join('\n') || '  • لا توجد بيانات';

export const buildTelegramSurveySummary = (data: SurveyExportData): string => {
    const s = data.summary;
    const extraFeatures = (data.responses || [])
        .map((r) => (r.extraFeature || '').trim())
        .filter(Boolean)
        .slice(0, 15);

    const lines = [
        `📊 ملخص نتائج استبيان طيّاري أسوان (SARH Riders)`,
        `• إجمالي الردود: ${s.totalResponses} | أرقام واتساب: ${s.withPhone}`,
        '',
        `🏍️ نوع الشغل:`,
        formatTally(s.workTypes),
        '',
        `📦 عدد الأوردرات اليومية:`,
        formatTally(s.dailyOrders),
        '',
        `🔥 أكبر المشاكل:`,
        formatTally(s.painPoints),
        '',
        `💰 نموذج التسعير المفضل:`,
        formatTally(s.pricingModel),
        '',
        `📱 النموذج المفضل للتطبيق:`,
        formatTally(s.preferredModel),
        '',
        `🚫 خطوط حمراء (Deal Breakers):`,
        formatTally(s.dealBreakers),
        '',
        `🚀 الانضمام لأول دفعة:`,
        formatTally(s.joinFirstBatch)
    ];

    if (extraFeatures.length > 0) {
        lines.push('', `💡 أبرز مقترحات الطيّارين:`);
        extraFeatures.forEach((f, idx) => lines.push(`  ${idx + 1}. ${f}`));
    }

    return lines.join('\n');
};

const csvEscape = (val: unknown): string => {
    const str = String(val ?? '').replace(/\r?\n/g, ' ').trim();
    return `"${str.replace(/"/g, '""')}"`;
};

export const downloadSurveyCsv = (data: SurveyExportData) => {
    const headers = [
        'التاريخ',
        'الاسم',
        'واتساب',
        'نوع الشغل',
        'الأوردرات اليومية',
        'أكبر المشاكل',
        'النموذج المفضل',
        'التسعير المفضل',
        'الخطوط الحمراء',
        'الانضمام لأول دفعة',
        'مقترح إضافي'
    ];

    const rows = (data.responses || []).map((r) => [
        new Date(r.createdAt).toLocaleString('ar-EG'),
        r.riderName || '',
        r.whatsappPhone ? `="${String(r.whatsappPhone).trim()}"` : '',
        [...(r.workTypes || []), r.workTypeOther].filter(Boolean).join(' | '),
        [r.dailyOrders, r.dailyOrdersOther].filter(Boolean).join(' | '),
        [...(r.painPoints || []), r.painPointsOther].filter(Boolean).join(' | '),
        [r.preferredModel, r.preferredModelOther].filter(Boolean).join(' | '),
        [r.pricingModel, r.pricingModelOther].filter(Boolean).join(' | '),
        [...(r.dealBreakers || []), r.dealBreakersOther].filter(Boolean).join(' | '),
        [r.joinFirstBatch, r.joinFirstBatchOther].filter(Boolean).join(' | '),
        r.extraFeature || ''
    ]);

    const csvContent =
        '\uFEFF' +
        [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sarh-aswan-riders-survey-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};
