// src/lib/loungeBilling.ts
// نسخة مطابقة 100% لمعادلة calculateSessionBilling في sarh-core لضمان تطابق الفواتير أونلاين وأوفلاين

export interface SessionInterval {
    playMode: 'single' | 'multi';
    startTime: string;
    endTime?: string | null;
    actualMins?: number;
    billedMins?: number;
    cost?: number;
}

export interface SessionCharge {
    _id: string;
    clientChargeId?: string | null;
    productId?: string | null;
    description: string;
    price: number;
    qty: number;
    type: 'order' | 'penalty';
    status?: 'active' | 'pending_refund' | 'refunded';
    createdAt?: string;
}

export interface BillingRoomInput {
    name: string;
    category?: string;
    billingMode?: 'ps' | 'hourly' | 'orders_only';
    minBillableMinutes?: number;
    deviceType: 'PS' | 'SIM';
    rates?: {
        ps4Single?: number;
        ps4Multi?: number;
        ps5Single?: number;
        ps5Multi?: number;
        simPrice?: number;
    };
}

export interface BillingSessionInput {
    startTime: string;
    consoleType: 'PS4' | 'PS5' | 'SIM';
    targetMinutes?: number;
    playMode?: 'single' | 'multi';
    intervals?: SessionInterval[];
    charges?: SessionCharge[];
}

export interface SessionBillingResult {
    totalActualMins: number;
    totalBilledMins: number;
    billedHours: number;
    timeCost: number;
    ordersCost: number;
    finalTotal: number;
    intervalsDetails: Array<{ mode: string; billedMins: number; cost: number }>;
    activeCharges: SessionCharge[];
}

export const round2 = (n: number): number => Number((Number(n) || 0).toFixed(2));

export function calculateSessionBillingLocal(
    session: BillingSessionInput,
    room: BillingRoomInput | null | undefined,
    nowDate: Date = new Date()
): SessionBillingResult {
    const nowIso = nowDate.toISOString();
    const nowMs = nowDate.getTime();

    const intervals: SessionInterval[] =
        Array.isArray(session.intervals) && session.intervals.length > 0
            ? session.intervals.map((inv) => ({ ...inv }))
            : [
                  {
                      playMode: session.playMode || 'single',
                      startTime: session.startTime || nowIso,
                      endTime: nowIso
                  }
              ];

    const lastInterval = intervals[intervals.length - 1];
    if (lastInterval && !lastInterval.endTime) {
        lastInterval.endTime = nowIso;
    }

    let totalMs = 0;
    const intervalMsList = intervals.map((inv) => {
        const startMs = inv.startTime ? new Date(inv.startTime).getTime() : nowMs;
        const endMs = inv.endTime ? new Date(inv.endTime).getTime() : nowMs;
        const ms = Math.max(1000, endMs - startMs);
        totalMs += ms;
        inv.actualMins = Math.max(1, Math.round(ms / 60000));
        return ms;
    });

    const totalActualMins = Math.max(1, Math.ceil(totalMs / 60000));
    const targetMins = Number(session.targetMinutes) || 0;

    let totalBilledMins = 0;
    const intervalsDetails: Array<{ mode: string; billedMins: number; cost: number }> = [];
    const customMinMins = Math.max(0, Math.min(180, Math.round(Number(room?.minBillableMinutes) || 0)));
    const resolveRate = (val: unknown, fallback: number) =>
        val !== undefined && val !== null && Number.isFinite(Number(val)) ? Number(val) : fallback;

    if (room && room.billingMode === 'orders_only') {
        totalBilledMins = 0;
        intervalsDetails.push({
            mode: 'طلبات فقط',
            billedMins: 0,
            cost: 0
        });
    } else if (room && (room.billingMode === 'hourly' || room.deviceType === 'SIM')) {
        if (targetMins > 0 && totalActualMins <= targetMins + 5) {
            totalBilledMins = targetMins;
        } else if (customMinMins > 0) {
            totalBilledMins =
                totalActualMins <= customMinMins
                    ? customMinMins
                    : Math.max(customMinMins, Math.ceil((totalActualMins - 5) / 15) * 15);
        } else {
            totalBilledMins =
                totalActualMins <= 5
                    ? 30
                    : Math.max(30, Math.ceil((totalActualMins - 5) / 30) * 30);
        }

        const simRate = resolveRate(room.rates?.simPrice, 60);
        const simCost = Math.round((totalBilledMins / 60) * simRate);

        intervalsDetails.push({
            mode: room.billingMode === 'hourly' ? (room.category || 'ساعة موحدة') : 'محاكي قيادة',
            billedMins: totalBilledMins,
            cost: simCost
        });
    } else {
        if (targetMins > 0 && totalActualMins <= targetMins + 5) {
            totalBilledMins = targetMins;
        } else if (customMinMins > 0) {
            totalBilledMins =
                totalActualMins <= customMinMins
                    ? customMinMins
                    : Math.max(customMinMins, Math.ceil((totalActualMins - 5) / 15) * 15);
        } else {
            totalBilledMins = 60;
            if (totalActualMins >= 75) {
                totalBilledMins = 60 + Math.floor((totalActualMins - 60 + 15) / 30) * 30;
            }
        }

        let remainingBilledMins = totalBilledMins;
        intervals.forEach((inv, index) => {
            const isLast = index === intervals.length - 1;
            const ratio = totalMs > 0 ? intervalMsList[index] / totalMs : 1 / intervals.length;
            const billedForInv = isLast
                ? Math.max(0, remainingBilledMins)
                : Math.round(totalBilledMins * ratio);
            remainingBilledMins -= billedForInv;

            let rate = 0;
            if (session.consoleType === 'PS4') {
                rate =
                    inv.playMode === 'multi'
                        ? resolveRate(room?.rates?.ps4Multi, 30)
                        : resolveRate(room?.rates?.ps4Single, 20);
            } else {
                rate =
                    inv.playMode === 'multi'
                        ? resolveRate(room?.rates?.ps5Multi, 50)
                        : resolveRate(room?.rates?.ps5Single, 40);
            }

            const cost = Math.round((billedForInv / 60) * (rate || 0));
            inv.billedMins = billedForInv;
            inv.cost = cost;

            intervalsDetails.push({
                mode: inv.playMode === 'multi' ? 'Multi' : 'فردي',
                billedMins: billedForInv,
                cost
            });
        });
    }

    const roundedTimeCost = intervalsDetails.reduce((sum, item) => sum + (item.cost || 0), 0);
    const activeCharges = (session.charges || []).filter(
        (c) => !c.status || c.status === 'active'
    );
    const ordersCost = round2(
        activeCharges.reduce((sum, c) => sum + Number(c.price) * Number(c.qty || 1), 0)
    );
    const finalTotal = round2(roundedTimeCost + ordersCost);
    const billedHours = Number((totalBilledMins / 60).toFixed(2));

    return {
        totalActualMins,
        totalBilledMins,
        billedHours,
        timeCost: roundedTimeCost,
        ordersCost,
        finalTotal,
        intervalsDetails,
        activeCharges
    };
}
