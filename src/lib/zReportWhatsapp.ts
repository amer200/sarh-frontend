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
    const carriedOverRoomsCount = Number(shiftReport?.carriedOverRoomsCount ?? details.carriedOverRoomsCount ?? 0);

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
        carriedOverRoomsCount,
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
        ...(f.carriedOverRoomsCount > 0 ? [`🔄 *غرف مرحّلة للوردية التالية:* ${f.carriedOverRoomsCount} غرفة`] : []),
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

function wrapArabicLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const result: string[] = [];
    for (const paragraph of text.split('\n')) {
        const words = paragraph.trim().split(/\s+/).filter(Boolean);
        if (words.length === 0) {
            result.push('');
            continue;
        }
        let line = words[0];
        for (let i = 1; i < words.length; i++) {
            const candidate = `${line} ${words[i]}`;
            if (ctx.measureText(candidate).width <= maxWidth) {
                line = candidate;
            } else {
                result.push(line);
                line = words[i];
            }
        }
        result.push(line);
    }
    return result;
}

function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

export async function exportZReportPdf(shiftReport: any, tenantName: string): Promise<'shared' | 'downloaded'> {
    const f = extractZReportFields(shiftReport, tenantName);
    const { jsPDF } = await import('jspdf');

    const W = 840;
    const pad = 48;
    const cardX = pad;
    const cardW = W - pad * 2;
    const fontBase = 'Cairo, "Segoe UI", Tahoma, Arial, sans-serif';

    // Measure wrapped notes height first
    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d')!;
    mCtx.font = `600 22px ${fontBase}`;
    const noteLines = f.notes ? wrapArabicLines(mCtx, f.notes, cardW - 96) : [];

    const rows: Array<{ label: string; value: string; bold?: boolean; color?: string; divider?: boolean }> = [
        ...(f.openingCash > 0 ? [{ label: 'رصيد افتتاحي', value: `${f.openingCash.toFixed(2)} ج.م` }] : []),
        { label: 'ساعات اللعب المفوترة', value: `${f.totalHours} ساعة` },
        { label: 'مبيعات الوقت', value: `${f.timeSales.toFixed(2)} ج.م` },
        { label: 'طلبات الغرف', value: `${f.ordersSales.toFixed(2)} ج.م` },
        { label: 'كافيتريا مباشر', value: `${f.directCafeSales.toFixed(2)} ج.م` },
        { label: 'الكاش المتوقع بالدرج', value: `${f.expectedCash.toFixed(2)} ج.م`, bold: true, divider: true },
        { label: 'الكاش الفعلي المستلم', value: `${f.actualCash.toFixed(2)} ج.م`, bold: true, color: '#e11d48' },
        {
            label: 'الفارق (عجز / زيادة)',
            value:
                f.difference === 0
                    ? 'مطابق 100% (0.00 ج.م)'
                    : f.difference < 0
                        ? `عجز ${Math.abs(f.difference).toFixed(2)} ج.م`
                        : `زيادة +${f.difference.toFixed(2)} ج.م`,
            bold: true,
            color: f.difference < 0 ? '#dc2626' : '#059669'
        }
    ];

    const notesBoxH = noteLines.length > 0 ? 58 + noteLines.length * 32 + 24 : 0;
    const carriedH = f.carriedOverRoomsCount > 0 ? 56 : 0;
    const finBoxH = rows.length * 46 + 44;
    const H = 340 + finBoxH + carriedH + (notesBoxH ? notesBoxH + 20 : 0) + 90;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.direction = 'rtl';

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Outer card
    drawRoundedRect(ctx, cardX, 32, cardW, H - 64, 28);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();

    let y = 84;
    ctx.textAlign = 'center';

    ctx.fillStyle = '#7c3aed';
    ctx.font = `700 20px ${fontBase}`;
    ctx.fillText('SARH Lounge • نظام إدارة صالات البلايستيشن', W / 2, y);
    y += 42;

    ctx.fillStyle = '#0f172a';
    ctx.font = `900 34px ${fontBase}`;
    ctx.fillText(f.tenantName, W / 2, y);
    y += 38;

    ctx.fillStyle = '#e11d48';
    ctx.font = `800 24px ${fontBase}`;
    ctx.fillText('تقرير تقفيل وردية الصالة (Z-Report)', W / 2, y);
    y += 28;

    // Dashed divider
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cardX + 36, y);
    ctx.lineTo(cardX + cardW - 36, y);
    ctx.stroke();
    ctx.restore();
    y += 36;

    // Meta rows
    const metaRows = [
        ['رقم الشيفت:', f.shiftNumber],
        ['الكاشير:', f.cashierName],
        ['وقت التقفيل:', f.closedAt]
    ];
    for (const [k, v] of metaRows) {
        ctx.font = `600 21px ${fontBase}`;
        ctx.fillStyle = '#475569';
        ctx.textAlign = 'right';
        ctx.fillText(k, cardX + cardW - 40, y);
        ctx.font = `800 21px ${fontBase}`;
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'left';
        ctx.fillText(v, cardX + 40, y);
        y += 34;
    }

    y += 10;

    // Financial summary box
    const finX = cardX + 32;
    const finW = cardW - 64;
    drawRoundedRect(ctx, finX, y, finW, finBoxH, 20);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#e2e8f0';
    ctx.stroke();

    let ry = y + 40;
    for (const row of rows) {
        if (row.divider) {
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(finX + 20, ry - 26);
            ctx.lineTo(finX + finW - 20, ry - 26);
            ctx.stroke();
            ry += 6;
        }
        ctx.font = `${row.bold ? 800 : 600} 22px ${fontBase}`;
        ctx.fillStyle = row.color || '#334155';
        ctx.textAlign = 'right';
        ctx.fillText(`${row.label}:`, finX + finW - 24, ry);

        ctx.font = `800 22px ${fontBase}`;
        ctx.fillStyle = row.color || '#0f172a';
        ctx.textAlign = 'left';
        ctx.fillText(row.value, finX + 24, ry);
        ry += 46;
    }

    y += finBoxH + 18;

    // Carried-over rooms badge
    if (f.carriedOverRoomsCount > 0) {
        drawRoundedRect(ctx, finX, y, finW, 44, 14);
        ctx.fillStyle = '#eff6ff';
        ctx.fill();
        ctx.strokeStyle = '#bfdbfe';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#1d4ed8';
        ctx.font = `700 20px ${fontBase}`;
        ctx.fillText(`تم ترحيل (${f.carriedOverRoomsCount}) غرفة شغالة تلقائياً للوردية التالية`, W / 2, y + 29);
        y += 58;
    }

    // Cashier notes box
    if (noteLines.length > 0) {
        drawRoundedRect(ctx, finX, y, finW, notesBoxH, 16);
        ctx.fillStyle = '#fffbeb';
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = 'right';
        ctx.fillStyle = '#92400e';
        ctx.font = `800 22px ${fontBase}`;
        ctx.fillText('ملاحظات الكاشير:', finX + finW - 24, y + 36);

        ctx.fillStyle = '#451a03';
        ctx.font = `600 21px ${fontBase}`;
        let ny = y + 70;
        for (const line of noteLines) {
            ctx.fillText(line, finX + finW - 24, ny);
            ny += 32;
        }
        y += notesBoxH + 20;
    }

    // Footer
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 18px ${fontBase}`;
    ctx.fillText('مستند إلكتروني معتمد صادر من منصة صَرْح Lounge', W / 2, H - 52);

    const imgData = canvas.toDataURL('image/png');
    const pdfWidth = 105;
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

    const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: [pdfWidth, Math.max(pdfHeight + 6, 120)]
    });
    pdf.addImage(imgData, 'PNG', 0, 3, pdfWidth, pdfHeight);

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
}
