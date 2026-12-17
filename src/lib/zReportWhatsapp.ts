// src/lib/zReportWhatsapp.ts

export function normalizeEgyptPhoneForWa(rawPhone?: string | null): string {
    if (!rawPhone) return '';
    let digits = String(rawPhone).replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith('01')) return `20${digits.slice(1)}`;
    if (digits.length === 10 && digits.startsWith('1')) return `20${digits}`;
    return digits;
}

export function extractZReportFields(shiftReport: any, tenantName: string) {
    const details = shiftReport?.shiftDetails || shiftReport || {};
    const fin = shiftReport?.financialSummary || shiftReport || {};

    const shiftNumber = details.shiftNumber || 'LSH-0001';
    const cashierName = details.cashierName || 'كاشير الصالة';
    const closedAt = details.closedAt
        ? new Date(details.closedAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })
        : new Date().toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
    const notes = String(shiftReport?.notes ?? details.notes ?? '').trim();

    const openingCash = Number(fin.openingCash || 0);
    const totalHours = Number(fin.totalHoursBilled || 0);
    const timeSales = Number(fin.timeSales || 0);
    const ordersSales = Number(fin.ordersSales || 0);
    const directCafeSales = Number(fin.directCafeSales || 0);
    const expectedCash = Number(fin.expectedCash || 0);
    const actualCash = Number(fin.actualCash || 0);
    const difference = Number(fin.difference || 0);

    return {
        tenantName: tenantName || 'صَرْح Lounge',
        shiftNumber,
        cashierName,
        closedAt,
        notes,
        openingCash,
        totalHours,
        timeSales,
        ordersSales,
        directCafeSales,
        expectedCash,
        actualCash,
        difference
    };
}

export function formatZReportWhatsAppText(shiftReport: any, tenantName: string): string {
    const f = extractZReportFields(shiftReport, tenantName);

    const diffLabel =
        f.difference === 0
            ? '✅ مطابق 100% (0.00 ج.م)'
            : f.difference < 0
                ? `🔴 عجز ${Math.abs(f.difference).toFixed(2)} ج.م`
                : `🟢 زيادة +${f.difference.toFixed(2)} ج.م`;

    const lines = [
        `📊 *تقرير تقفيل وردية (Z-Report)*`,
        `🎮 *الصالة:* ${f.tenantName}`,
        `🧾 *رقم الشيفت:* ${f.shiftNumber}`,
        `👤 *الكاشير:* ${f.cashierName}`,
        `🕒 *وقت التقفيل:* ${f.closedAt}`,
        `━━━━━━━━━━━━━━`,
        ...(f.openingCash > 0 ? [`💵 رصيد افتتاحي: ${f.openingCash.toFixed(2)} ج.م`] : []),
        `⏱️ ساعات اللعب: ${f.totalHours} ساعة`,
        `🎮 مبيعات الوقت: ${f.timeSales.toFixed(2)} ج.م`,
        `☕ طلبات الغرف: ${f.ordersSales.toFixed(2)} ج.م`,
        `🥤 كافيتريا مباشر: ${f.directCafeSales.toFixed(2)} ج.م`,
        `━━━━━━━━━━━━━━`,
        `💰 *الكاش المتوقع:* ${f.expectedCash.toFixed(2)} ج.م`,
        `✅ *الكاش المستلم:* ${f.actualCash.toFixed(2)} ج.م`,
        `📌 *الفارق:* ${diffLabel}`,
        ...(f.notes ? [`━━━━━━━━━━━━━━`, `📝 *ملاحظات الكاشير:*\n${f.notes}`] : []),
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

const escapeHtml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function exportZReportPdf(shiftReport: any, tenantName: string): Promise<'shared' | 'downloaded'> {
    const f = extractZReportFields(shiftReport, tenantName);
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf')
    ]);

    const diffColor = f.difference < 0 ? '#dc2626' : '#059669';
    const diffText =
        f.difference === 0
            ? 'مطابق 100% (0.00 ج.م)'
            : f.difference < 0
                ? `عجز ${Math.abs(f.difference).toFixed(2)} ج.م`
                : `زيادة +${f.difference.toFixed(2)} ج.م`;

    const container = document.createElement('div');
    container.dir = 'rtl';
    container.style.cssText =
        'position:fixed;left:-9999px;top:0;width:440px;background:#ffffff;color:#0f172a;padding:28px;font-family:Cairo,Segoe UI,Tahoma,sans-serif;box-sizing:border-box;';

    container.innerHTML = `
        <div style="border:2px solid #e2e8f0;border-radius:20px;padding:22px;background:#ffffff;">
            <div style="text-align:center;border-bottom:2px dashed #cbd5e1;padding-bottom:14px;margin-bottom:14px;">
                <div style="font-size:12px;font-weight:700;color:#7c3aed;margin-bottom:4px;">SARH Lounge • نظام إدارة صالات البلايستيشن</div>
                <div style="font-size:20px;font-weight:900;color:#0f172a;">${escapeHtml(f.tenantName)}</div>
                <div style="font-size:14px;font-weight:800;color:#e11d48;margin-top:4px;">تقرير تقفيل وردية الصالة (Z-Report)</div>
            </div>

            <div style="display:flex;justify-content:space-between;font-size:12px;color:#475569;margin-bottom:6px;">
                <span>رقم الشيفت:</span><b style="color:#0f172a;font-family:monospace;">${escapeHtml(f.shiftNumber)}</b>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:#475569;margin-bottom:6px;">
                <span>الكاشير:</span><b style="color:#0f172a;">${escapeHtml(f.cashierName)}</b>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:#475569;margin-bottom:14px;">
                <span>وقت التقفيل:</span><b style="color:#0f172a;">${escapeHtml(f.closedAt)}</b>
            </div>

            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:14px;font-size:13px;">
                ${f.openingCash > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span>رصيد افتتاحي:</span><b>${f.openingCash.toFixed(2)} ج.م</b></div>` : ''}
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span>ساعات اللعب المفوترة:</span><b>${f.totalHours} ساعة</b></div>
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span>مبيعات الوقت:</span><b>${f.timeSales.toFixed(2)} ج.م</b></div>
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span>طلبات الغرف:</span><b>${f.ordersSales.toFixed(2)} ج.م</b></div>
                <div style="display:flex;justify-content:space-between;margin-bottom:10px;"><span>كافيتريا مباشر:</span><b>${f.directCafeSales.toFixed(2)} ج.م</b></div>
                <div style="border-top:1px solid #cbd5e1;padding-top:10px;display:flex;justify-content:space-between;margin-bottom:8px;">
                    <span>الكاش المتوقع بالدرج:</span><b>${f.expectedCash.toFixed(2)} ج.م</b>
                </div>
                <div style="display:flex;justify-content:space-between;margin-bottom:8px;font-size:15px;font-weight:900;color:#e11d48;">
                    <span>الكاش الفعلي المستلم:</span><span>${f.actualCash.toFixed(2)} ج.م</span>
                </div>
                <div style="display:flex;justify-content:space-between;font-weight:800;color:${diffColor};">
                    <span>الفارق (عجز / زيادة):</span><span>${diffText}</span>
                </div>
            </div>

            ${f.notes ? `
            <div style="margin-top:14px;background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:12px;font-size:12px;">
                <div style="font-weight:800;color:#92400e;margin-bottom:4px;">ملاحظات الكاشير:</div>
                <div style="color:#451a03;white-space:pre-wrap;line-height:1.5;">${escapeHtml(f.notes)}</div>
            </div>` : ''}

            <div style="text-align:center;font-size:10px;color:#94a3b8;margin-top:16px;border-top:1px solid #f1f5f9;padding-top:10px;">
                مستند إلكتروني معتمد صادر من منصة صَرْح Lounge
            </div>
        </div>
    `;

    document.body.appendChild(container);
    try {
        const canvas = await html2canvas(container, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
        const imgData = canvas.toDataURL('image/png');
        const pdfWidth = 105; // mm (clean receipt/A6 width)
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

        const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'mm',
            format: [pdfWidth, Math.max(pdfHeight + 8, 120)]
        });
        pdf.addImage(imgData, 'PNG', 0, 4, pdfWidth, pdfHeight);

        const fileName = `Z-Report-${f.shiftNumber}.pdf`;
        const pdfBlob = pdf.output('blob');
        const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });

        if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
            await navigator.share({
                title: `تقرير تقفيل وردية ${f.shiftNumber}`,
                text: `تقرير تقفيل وردية ${f.tenantName} (${f.shiftNumber})`,
                files: [pdfFile]
            });
            return 'shared';
        }

        pdf.save(fileName);
        return 'downloaded';
    } finally {
        document.body.removeChild(container);
    }
}
