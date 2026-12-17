// src/lib/zReportWhatsapp.ts

export function normalizeEgyptPhoneForWa(rawPhone?: string | null): string {
    if (!rawPhone) return '';
    let digits = String(rawPhone).replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith('01')) return `20${digits.slice(1)}`;
    if (digits.length === 10 && digits.startsWith('1')) return `20${digits}`;
    return digits;
}

export function formatZReportWhatsAppText(shiftReport: any, tenantName: string): string {
    const details = shiftReport?.shiftDetails || shiftReport || {};
    const fin = shiftReport?.financialSummary || shiftReport || {};

    const shiftNumber = details.shiftNumber || 'LSH-0001';
    const cashierName = details.cashierName || 'كاشير الصالة';
    const closedAt = details.closedAt
        ? new Date(details.closedAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })
        : new Date().toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });

    const openingCash = Number(fin.openingCash || 0);
    const totalHours = Number(fin.totalHoursBilled || 0);
    const timeSales = Number(fin.timeSales || 0);
    const ordersSales = Number(fin.ordersSales || 0);
    const directCafeSales = Number(fin.directCafeSales || 0);
    const expectedCash = Number(fin.expectedCash || 0);
    const actualCash = Number(fin.actualCash || 0);
    const difference = Number(fin.difference || 0);

    const diffLabel =
        difference === 0
            ? '✅ مطابق 100% (0.00 ج.م)'
            : difference < 0
                ? `🔴 عجز ${Math.abs(difference).toFixed(2)} ج.م`
                : `🟢 زيادة +${difference.toFixed(2)} ج.م`;

    const lines = [
        `📊 *تقرير تقفيل وردية (Z-Report)*`,
        `🎮 *الصالة:* ${tenantName || 'صَرْح Lounge'}`,
        `🧾 *رقم الشيفت:* ${shiftNumber}`,
        `👤 *الكاشير:* ${cashierName}`,
        `🕒 *وقت التقفيل:* ${closedAt}`,
        `━━━━━━━━━━━━━━`,
        ...(openingCash > 0 ? [`💵 رصيد افتتاحي: ${openingCash.toFixed(2)} ج.م`] : []),
        `⏱️ ساعات اللعب: ${totalHours} ساعة`,
        `🎮 مبيعات الوقت: ${timeSales.toFixed(2)} ج.م`,
        `☕ طلبات الغرف: ${ordersSales.toFixed(2)} ج.م`,
        `🥤 كافيتريا مباشر: ${directCafeSales.toFixed(2)} ج.م`,
        `━━━━━━━━━━━━━━`,
        `💰 *الكاش المتوقع:* ${expectedCash.toFixed(2)} ج.م`,
        `✅ *الكاش المستلم:* ${actualCash.toFixed(2)} ج.م`,
        `📌 *الفارق:* ${diffLabel}`,
        `━━━━━━━━━━━━━━`,
        `تقرير أوتوماتيك من نظام صَرْح Lounge`
    ];

    return lines.join('\n');
}

export function buildZReportWhatsAppUrl(shiftReport: any, tenantName: string, fallbackOwnerPhone?: string): string {
    const text = formatZReportWhatsAppText(shiftReport, tenantName);
    const rawPhone =
        shiftReport?.ownerPhone ||
        shiftReport?.shiftDetails?.ownerPhone ||
        fallbackOwnerPhone ||
        '';
    const waPhone = normalizeEgyptPhoneForWa(rawPhone);
    const base = waPhone ? `https://wa.me/${waPhone}` : 'https://wa.me/';
    return `${base}?text=${encodeURIComponent(text)}`;
}
