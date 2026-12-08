// src/lib/loungeOfflineEngine.ts
// محرك التنفيذ المحلي والمزامنة التلقائية لشاشة صَرْح Lounge

import api from '@/lib/api';
import { calculateSessionBillingLocal, round2, SessionCharge, SessionInterval } from '@/lib/loungeBilling';
import {
    enqueueOfflineOp,
    getTenantQueue,
    loadLoungeSnapshot,
    LoungeSnapshot,
    markQueueOpFailed,
    OfflineQueueOp,
    removeQueueOps,
    saveLoungeSnapshot
} from '@/lib/offlineDb';

export interface LocalLoungeState {
    rooms: any[];
    activeShift: any | null;
    cafeProducts: any[];
    pendingRefunds: any[];
    subscription: LoungeSnapshot['subscription'];
    lastSyncedAt: string | null;
}

export interface SyncFlushSummary {
    syncedCount: number;
    duplicateCount: number;
    failedCount: number;
    remainingCount: number;
    warnings: string[];
    networkFailed: boolean;
}

export function isNetworkOfflineError(err: any): boolean {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
    if (!err) return false;
    if (!err.response) return true;
    if (err.code === 'ERR_NETWORK' || err.code === 'ECONNABORTED') return true;
    return false;
}

export function generateClientId(prefix = 'op'): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `${prefix}_${crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function isCachedSubscriptionStillValid(sub: LoungeSnapshot['subscription']): {
    isBlocked: boolean;
    status: string;
    daysLeft: number;
    graceHoursLeft: number;
} {
    if (!sub) {
        return { isBlocked: false, status: 'trial', daysLeft: 7, graceHoursLeft: 0 };
    }
    const now = Date.now();
    if (sub.isBlocked) {
        return { isBlocked: true, status: sub.status || 'expired', daysLeft: 0, graceHoursLeft: 0 };
    }
    if (sub.status === 'pending_approval' && sub.graceEndsAt) {
        const graceEndMs = new Date(sub.graceEndsAt).getTime();
        if (now > graceEndMs) {
            return { isBlocked: true, status: 'expired', daysLeft: 0, graceHoursLeft: 0 };
        }
        return {
            isBlocked: false,
            status: 'pending_approval',
            daysLeft: 1,
            graceHoursLeft: Math.max(0, Math.ceil((graceEndMs - now) / (1000 * 60 * 60)))
        };
    }

    const endTarget = sub.expiresAt || sub.trialEndsAt;
    if (endTarget) {
        const diff = new Date(endTarget).getTime() - now;
        if (diff < 0) {
            return { isBlocked: true, status: 'expired', daysLeft: 0, graceHoursLeft: 0 };
        }
        return {
            isBlocked: false,
            status: sub.status || 'active',
            daysLeft: Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24))),
            graceHoursLeft: Number(sub.graceHoursLeft || 0)
        };
    }

    return {
        isBlocked: Boolean(sub.isBlocked),
        status: sub.status || 'trial',
        daysLeft: 7,
        graceHoursLeft: Number(sub.graceHoursLeft || 0)
    };
}

const updateLocalShiftTotals = (
    shift: any | null,
    deltas: {
        timeSales?: number;
        ordersSales?: number;
        directCafeSales?: number;
        totalSales?: number;
        totalHoursBilled?: number;
        expectedCash?: number;
    }
) => {
    if (!shift) return null;
    return {
        ...shift,
        timeSales: round2((shift.timeSales || 0) + (deltas.timeSales || 0)),
        ordersSales: round2((shift.ordersSales || 0) + (deltas.ordersSales || 0)),
        directCafeSales: round2((shift.directCafeSales || 0) + (deltas.directCafeSales || 0)),
        totalSales: round2((shift.totalSales || 0) + (deltas.totalSales || 0)),
        totalHoursBilled: Number(((shift.totalHoursBilled || 0) + (deltas.totalHoursBilled || 0)).toFixed(2)),
        expectedCash: round2((shift.expectedCash || 0) + (deltas.expectedCash || 0))
    };
};

// ====================================================
// عمليات الكاشير الأوفلاين (Optimistic State + Queue)
// ====================================================

export async function runOfflineOpenShift(
    tenantKey: string,
    state: LocalLoungeState,
    params: { cashierName: string; openingCash: number }
): Promise<{ nextState: LocalLoungeState; shift: any }> {
    const nowIso = new Date().toISOString();
    const localShiftId = generateClientId('local_shift');
    const openingCash = round2(Math.max(0, Number(params.openingCash) || 0));
    const newShift = {
        _id: localShiftId,
        cashierName: params.cashierName.trim(),
        shiftNumber: `OFF-${String(Date.now()).slice(-4)}`,
        status: 'open',
        openedAt: nowIso,
        openingCash,
        timeSales: 0,
        ordersSales: 0,
        directCafeSales: 0,
        totalSales: 0,
        totalHoursBilled: 0,
        expectedCash: openingCash,
        actualCash: 0,
        difference: 0,
        notes: '',
        isOfflineCreated: true
    };

    const nextState: LocalLoungeState = { ...state, activeShift: newShift };
    await enqueueOfflineOp(tenantKey, {
        clientOpId: generateClientId('shift_open'),
        type: 'SHIFT_OPEN',
        clientTimestamp: nowIso,
        payload: {
            localShiftId,
            cashierName: newShift.cashierName,
            openingCash
        }
    });
    await saveLoungeSnapshot(tenantKey, nextState);
    return { nextState, shift: newShift };
}

export async function runOfflineCloseShift(
    tenantKey: string,
    state: LocalLoungeState,
    params: { actualCash: number; notes: string }
): Promise<{ nextState: LocalLoungeState; report: any }> {
    const activeRoomsCount = state.rooms.filter((r) => r.session && r.session.status === 'active').length;
    if (activeRoomsCount > 0) {
        throw new Error(
            `لا يمكن تقفيل الوردية وهناك (${activeRoomsCount}) غرفة لا تزال شغالة. يرجى إيقاف ومحاسبة كافة الغرف أولاً.`
        );
    }
    if (!state.activeShift) {
        throw new Error('لا توجد وردية صالة مفتوحة حالياً لإغلاقها');
    }

    const nowIso = new Date().toISOString();
    const actualCash = round2(Math.max(0, Number(params.actualCash) || 0));
    const expectedCash = round2(Number(state.activeShift.expectedCash) || 0);
    const difference = round2(actualCash - expectedCash);

    const pendingRefundsCount = state.pendingRefunds.filter(
        (r) => !r.shiftId || String(r.shiftId) === String(state.activeShift._id)
    ).length;

    const report = {
        shiftDetails: {
            shiftNumber: state.activeShift.shiftNumber || 'OFFLINE',
            cashierName: state.activeShift.cashierName || 'كاشير الصالة',
            openedAt: state.activeShift.openedAt || nowIso,
            closedAt: nowIso,
            pendingRefundsCount
        },
        financialSummary: {
            openingCash: state.activeShift.openingCash || 0,
            timeSales: state.activeShift.timeSales || 0,
            ordersSales: state.activeShift.ordersSales || 0,
            directCafeSales: state.activeShift.directCafeSales || 0,
            totalSales: state.activeShift.totalSales || 0,
            totalHoursBilled: Number((state.activeShift.totalHoursBilled || 0).toFixed(1)),
            expectedCash,
            actualCash,
            difference
        }
    };

    const nextState: LocalLoungeState = { ...state, activeShift: null };
    await enqueueOfflineOp(tenantKey, {
        clientOpId: generateClientId('shift_close'),
        type: 'SHIFT_CLOSE',
        clientTimestamp: nowIso,
        payload: {
            shiftId: state.activeShift.isOfflineCreated ? null : state.activeShift._id,
            actualCash,
            notes: params.notes || ''
        }
    });
    await saveLoungeSnapshot(tenantKey, nextState);
    return { nextState, report };
}

export async function runOfflineStartSession(
    tenantKey: string,
    state: LocalLoungeState,
    params: { roomId: string; consoleType: 'PS4' | 'PS5' | 'SIM'; playMode: 'single' | 'multi'; targetMinutes: number }
): Promise<{ nextState: LocalLoungeState }> {
    if (!state.activeShift) {
        throw new Error('يجب فتح وردية صالة أولاً قبل تشغيل أي غرفة');
    }
    const targetRoom = state.rooms.find((r) => r._id === params.roomId);
    if (!targetRoom) throw new Error('الغرفة غير موجودة');
    if (targetRoom.session) throw new Error('الغرفة مشغولة بالفعل بجلسة نشطة!');

    const nowIso = new Date().toISOString();
    const localSessionId = generateClientId('local_sess');
    const cleanConsole = targetRoom.deviceType === 'SIM' ? 'SIM' : params.consoleType;

    const nextRooms = state.rooms.map((r) => {
        if (r._id !== params.roomId) return r;
        return {
            ...r,
            session: {
                sessionId: localSessionId,
                startTime: nowIso,
                consoleType: cleanConsole,
                targetMinutes: Number(params.targetMinutes) || 0,
                playMode: params.playMode,
                status: 'active',
                chargesCount: 0,
                chargesTotal: 0,
                intervals: [
                    {
                        playMode: params.playMode,
                        startTime: nowIso,
                        endTime: null
                    }
                ],
                charges: []
            }
        };
    });

    const nextState: LocalLoungeState = { ...state, rooms: nextRooms };
    await enqueueOfflineOp(tenantKey, {
        clientOpId: generateClientId('sess_start'),
        type: 'SESSION_START',
        clientTimestamp: nowIso,
        payload: {
            roomId: params.roomId,
            consoleType: cleanConsole,
            playMode: params.playMode,
            targetMinutes: Number(params.targetMinutes) || 0
        }
    });
    await saveLoungeSnapshot(tenantKey, nextState);
    return { nextState };
}

export async function runOfflineSwitchMode(
    tenantKey: string,
    state: LocalLoungeState,
    params: { roomId: string; newMode: 'single' | 'multi' }
): Promise<{ nextState: LocalLoungeState }> {
    const targetRoom = state.rooms.find((r) => r._id === params.roomId);
    if (!targetRoom?.session) throw new Error('لا توجد جلسة نشطة لهذه الغرفة');
    if (targetRoom.session.consoleType === 'SIM') {
        throw new Error('محاكي القيادة لا يدعم التبديل بين فردي وMulti');
    }

    const nowIso = new Date().toISOString();
    const nextRooms = state.rooms.map((r) => {
        if (r._id !== params.roomId || !r.session) return r;
        const existingIntervals: SessionInterval[] =
            Array.isArray(r.session.intervals) && r.session.intervals.length > 0
                ? r.session.intervals.map((i: SessionInterval) => ({ ...i }))
                : [{ playMode: r.session.playMode || 'single', startTime: r.session.startTime, endTime: null }];

        const last = existingIntervals[existingIntervals.length - 1];
        if (last && last.playMode === params.newMode) return r;
        if (last && !last.endTime) last.endTime = nowIso;
        existingIntervals.push({ playMode: params.newMode, startTime: nowIso, endTime: null });

        return {
            ...r,
            session: {
                ...r.session,
                playMode: params.newMode,
                intervals: existingIntervals
            }
        };
    });

    const nextState: LocalLoungeState = { ...state, rooms: nextRooms };
    await enqueueOfflineOp(tenantKey, {
        clientOpId: generateClientId('sess_switch'),
        type: 'SESSION_SWITCH_MODE',
        clientTimestamp: nowIso,
        payload: {
            roomId: params.roomId,
            newMode: params.newMode
        }
    });
    await saveLoungeSnapshot(tenantKey, nextState);
    return { nextState };
}

export async function runOfflineAddCharge(
    tenantKey: string,
    state: LocalLoungeState,
    params: {
        roomId: string;
        productId?: string | null;
        description: string;
        price: number;
        qty?: number;
        type?: 'order' | 'penalty';
    }
): Promise<{ nextState: LocalLoungeState; charges: SessionCharge[] }> {
    const targetRoom = state.rooms.find((r) => r._id === params.roomId);
    if (!targetRoom?.session) throw new Error('الغرفة غير مشغولة');

    const qty = Math.max(1, parseInt(String(params.qty ?? 1), 10) || 1);
    const nowIso = new Date().toISOString();
    const clientChargeId = generateClientId('chg');

    let nextProducts = state.cafeProducts;
    if (params.productId) {
        const prod = state.cafeProducts.find((p) => (p._id || p.id) === params.productId);
        if (prod && prod.isCountable && prod.stock < qty) {
            throw new Error(`المخزون غير كافٍ للصنف (${prod.name}) — المتاح: ${prod.stock}`);
        }
        if (prod && prod.isCountable) {
            nextProducts = state.cafeProducts.map((p) =>
                (p._id || p.id) === params.productId ? { ...p, stock: Math.max(0, Number(p.stock) - qty) } : p
            );
        }
    }

    let updatedCharges: SessionCharge[] = [];
    const nextRooms = state.rooms.map((r) => {
        if (r._id !== params.roomId || !r.session) return r;
        const charges: SessionCharge[] = Array.isArray(r.session.charges)
            ? r.session.charges.map((c: SessionCharge) => ({ ...c }))
            : [];

        const existing = charges.find(
            (c) =>
                (!c.status || c.status === 'active') &&
                c.description === params.description &&
                Number(c.price) === round2(params.price) &&
                c.type === (params.type || 'order') &&
                String(c.productId || '') === String(params.productId || '')
        );

        if (existing) {
            existing.qty = (Number(existing.qty) || 1) + qty;
        } else {
            charges.push({
                _id: clientChargeId,
                clientChargeId,
                productId: params.productId || null,
                description: params.description,
                price: round2(params.price),
                qty,
                type: params.type || 'order',
                status: 'active',
                createdAt: nowIso
            });
        }

        updatedCharges = charges.filter((c) => c.status !== 'refunded');
        const chargesTotal = round2(
            updatedCharges.reduce((sum, c) => sum + Number(c.price) * Number(c.qty || 1), 0)
        );

        return {
            ...r,
            session: {
                ...r.session,
                charges: updatedCharges,
                chargesCount: updatedCharges.length,
                chargesTotal
            }
        };
    });

    const nextState: LocalLoungeState = { ...state, rooms: nextRooms, cafeProducts: nextProducts };
    await enqueueOfflineOp(tenantKey, {
        clientOpId: generateClientId('chg_add'),
        type: 'CHARGE_ADD',
        clientTimestamp: nowIso,
        payload: {
            roomId: params.roomId,
            productId: params.productId || null,
            clientChargeId,
            description: params.description,
            price: round2(params.price),
            qty,
            type: params.type || 'order'
        }
    });
    await saveLoungeSnapshot(tenantKey, nextState);
    return { nextState, charges: updatedCharges };
}

export async function runOfflineRemoveCharge(
    tenantKey: string,
    state: LocalLoungeState,
    params: { roomId: string; chargeId: string }
): Promise<{ nextState: LocalLoungeState; charges: SessionCharge[] }> {
    const targetRoom = state.rooms.find((r) => r._id === params.roomId);
    if (!targetRoom?.session) throw new Error('الجلسة غير موجودة');

    const nowIso = new Date().toISOString();
    let removedCharge: SessionCharge | null = null;
    let updatedCharges: SessionCharge[] = [];

    const nextRooms = state.rooms.map((r) => {
        if (r._id !== params.roomId || !r.session) return r;
        const charges: SessionCharge[] = Array.isArray(r.session.charges) ? [...r.session.charges] : [];
        const idx = charges.findIndex(
            (c) => String(c._id) === String(params.chargeId) || String(c.clientChargeId || '') === String(params.chargeId)
        );
        if (idx !== -1) {
            removedCharge = charges[idx];
            charges.splice(idx, 1);
        }
        updatedCharges = charges.filter((c) => c.status !== 'refunded');
        const chargesTotal = round2(
            updatedCharges.reduce((sum, c) => sum + Number(c.price) * Number(c.qty || 1), 0)
        );
        return {
            ...r,
            session: {
                ...r.session,
                charges: updatedCharges,
                chargesCount: updatedCharges.length,
                chargesTotal
            }
        };
    });

    let nextProducts = state.cafeProducts;
    if (removedCharge && (removedCharge as SessionCharge).productId) {
        const pid = (removedCharge as SessionCharge).productId;
        const restoreQty = Number((removedCharge as SessionCharge).qty || 1);
        nextProducts = state.cafeProducts.map((p) =>
            (p._id || p.id) === pid && p.isCountable ? { ...p, stock: Number(p.stock || 0) + restoreQty } : p
        );
    }

    const nextState: LocalLoungeState = { ...state, rooms: nextRooms, cafeProducts: nextProducts };
    await enqueueOfflineOp(tenantKey, {
        clientOpId: generateClientId('chg_rem'),
        type: 'CHARGE_REMOVE',
        clientTimestamp: nowIso,
        payload: {
            roomId: params.roomId,
            chargeId: params.chargeId,
            description: removedCharge ? (removedCharge as SessionCharge).description : undefined,
            price: removedCharge ? (removedCharge as SessionCharge).price : undefined
        }
    });
    await saveLoungeSnapshot(tenantKey, nextState);
    return { nextState, charges: updatedCharges };
}

export async function runOfflineStopSession(
    tenantKey: string,
    state: LocalLoungeState,
    params: { roomId: string }
): Promise<{ nextState: LocalLoungeState; bill: any }> {
    const room = state.rooms.find((r) => r._id === params.roomId);
    if (!room || !room.session) throw new Error('لا توجد جلسة نشطة لهذه الغرفة');

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const billing = calculateSessionBillingLocal(room.session, room, nowDate);

    const bill = {
        roomName: room.name,
        consoleType: room.session.consoleType,
        actualMinutes: billing.totalActualMins,
        billedMinutes: billing.totalBilledMins,
        timeCost: billing.timeCost,
        ordersCost: billing.ordersCost,
        total: billing.finalTotal,
        intervalsDetails: billing.intervalsDetails,
        chargesDetails: billing.activeCharges
    };

    const nextRooms = state.rooms.map((r) => (r._id === params.roomId ? { ...r, session: null } : r));
    const nextShift = updateLocalShiftTotals(state.activeShift, {
        timeSales: billing.timeCost,
        ordersSales: billing.ordersCost,
        totalSales: billing.finalTotal,
        totalHoursBilled: billing.billedHours,
        expectedCash: billing.finalTotal
    });

    const nextState: LocalLoungeState = { ...state, rooms: nextRooms, activeShift: nextShift };
    await enqueueOfflineOp(tenantKey, {
        clientOpId: generateClientId('sess_stop'),
        type: 'SESSION_STOP',
        clientTimestamp: nowIso,
        payload: { roomId: params.roomId }
    });
    await saveLoungeSnapshot(tenantKey, nextState);
    return { nextState, bill };
}

export async function runOfflineDirectOrder(
    tenantKey: string,
    state: LocalLoungeState,
    params: { items: Array<{ productId?: string | null; name: string; price: number; qty: number }> }
): Promise<{ nextState: LocalLoungeState; total: number; items: any[] }> {
    if (!state.activeShift) throw new Error('يجب فتح وردية صالة أولاً');
    if (!params.items.length) throw new Error('السلة فارغة');

    const nowIso = new Date().toISOString();
    let nextProducts = [...state.cafeProducts];
    let totalAmount = 0;

    const normalizedItems = params.items.map((item) => {
        const qty = Math.max(1, parseInt(String(item.qty ?? 1), 10) || 1);
        if (item.productId) {
            const prod = nextProducts.find((p) => (p._id || p.id) === item.productId);
            if (prod && prod.isCountable && prod.stock < qty) {
                throw new Error(`المخزون غير كافٍ للصنف (${prod.name}) — المتاح: ${prod.stock}`);
            }
            if (prod && prod.isCountable) {
                nextProducts = nextProducts.map((p) =>
                    (p._id || p.id) === item.productId ? { ...p, stock: Math.max(0, Number(p.stock) - qty) } : p
                );
            }
        }
        const price = round2(Number(item.price));
        const lineTotal = round2(price * qty);
        totalAmount = round2(totalAmount + lineTotal);
        return {
            productId: item.productId || null,
            name: item.name,
            price,
            qty,
            lineTotal
        };
    });

    const nextShift = updateLocalShiftTotals(state.activeShift, {
        directCafeSales: totalAmount,
        totalSales: totalAmount,
        expectedCash: totalAmount
    });

    const nextState: LocalLoungeState = {
        ...state,
        cafeProducts: nextProducts,
        activeShift: nextShift
    };

    await enqueueOfflineOp(tenantKey, {
        clientOpId: generateClientId('direct_order'),
        type: 'DIRECT_ORDER',
        clientTimestamp: nowIso,
        payload: { items: normalizedItems }
    });
    await saveLoungeSnapshot(tenantKey, nextState);
    return { nextState, total: totalAmount, items: normalizedItems };
}

export async function runOfflineRefundRequest(
    tenantKey: string,
    state: LocalLoungeState,
    params: { roomId: string; voidType: 'time' | 'all' }
): Promise<{ nextState: LocalLoungeState; bill: any | null }> {
    const room = state.rooms.find((r) => r._id === params.roomId);
    if (!room || !room.session) throw new Error('الغرفة غير مشغولة أو تم إغلاقها بالفعل');

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const billing = calculateSessionBillingLocal(room.session, room, nowDate);

    const nextRooms = state.rooms.map((r) => (r._id === params.roomId ? { ...r, session: null } : r));
    const nextShift = updateLocalShiftTotals(state.activeShift, {
        timeSales: billing.timeCost,
        ordersSales: billing.ordersCost,
        totalSales: billing.finalTotal,
        totalHoursBilled: billing.billedHours,
        expectedCash: billing.finalTotal
    });

    const localRefund = {
        _id: generateClientId('local_ref'),
        shiftId: state.activeShift?._id || null,
        roomId: params.roomId,
        type: params.voidType,
        description:
            params.voidType === 'time'
                ? `إعفاء وتصفير وقت (أوفلاين): ${room.name} (${billing.totalActualMins} دقيقة)`
                : `إلغاء كامل للغرفة (أوفلاين): ${room.name} (وقت: ${billing.timeCost} + طلبات: ${billing.ordersCost})`,
        amount: params.voidType === 'time' ? billing.timeCost : billing.finalTotal,
        timeAmount: billing.timeCost,
        ordersAmount: params.voidType === 'time' ? 0 : billing.ordersCost,
        billedHours: billing.billedHours,
        status: 'pending',
        createdAt: nowIso
    };

    const bill =
        params.voidType === 'time'
            ? {
                  roomName: room.name,
                  consoleType: room.session.consoleType,
                  actualMinutes: billing.totalActualMins,
                  billedMinutes: 0,
                  timeCost: 0,
                  ordersCost: billing.ordersCost,
                  total: billing.ordersCost,
                  intervalsDetails: [{ mode: 'وقت مصفر (بانتظار اعتماد المدير)', billedMins: 0, cost: 0 }],
                  chargesDetails: billing.activeCharges
              }
            : null;

    const nextState: LocalLoungeState = {
        ...state,
        rooms: nextRooms,
        activeShift: nextShift,
        pendingRefunds: [localRefund, ...state.pendingRefunds]
    };

    await enqueueOfflineOp(tenantKey, {
        clientOpId: generateClientId('ref_req'),
        type: 'REFUND_REQUEST',
        clientTimestamp: nowIso,
        payload: {
            roomId: params.roomId,
            voidType: params.voidType
        }
    });
    await saveLoungeSnapshot(tenantKey, nextState);
    return { nextState, bill };
}

// ====================================================
// مزامنة الطابور مع السيرفر (FIFO + Idempotent + Mutex)
// ====================================================

let activeFlushPromise: Promise<SyncFlushSummary> | null = null;

export async function flushOfflineQueue(tenantKey: string): Promise<SyncFlushSummary> {
    if (activeFlushPromise) return activeFlushPromise;

    activeFlushPromise = (async () => {
        const allOps = await getTenantQueue(tenantKey);
        const pendingOps = allOps.filter((o) => o.status === 'pending');

        if (pendingOps.length === 0) {
            return {
                syncedCount: 0,
                duplicateCount: 0,
                failedCount: allOps.filter((o) => o.status === 'failed').length,
                remainingCount: allOps.length,
                warnings: [],
                networkFailed: false
            };
        }

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            return {
                syncedCount: 0,
                duplicateCount: 0,
                failedCount: allOps.filter((o) => o.status === 'failed').length,
                remainingCount: allOps.length,
                warnings: [],
                networkFailed: true
            };
        }

        let syncedCount = 0;
        let duplicateCount = 0;
        let failedCount = 0;
        const warnings: string[] = [];
        const CHUNK_SIZE = 100;

        for (let i = 0; i < pendingOps.length; i += CHUNK_SIZE) {
            const batch: OfflineQueueOp[] = pendingOps.slice(i, i + CHUNK_SIZE);
            try {
                const res = await api.post('/lounge/sync', {
                    operations: batch.map((op) => ({
                        clientOpId: op.clientOpId,
                        type: op.type,
                        clientTimestamp: op.clientTimestamp,
                        payload: op.payload
                    }))
                });

                const results = Array.isArray(res.data?.results) ? res.data.results : [];
                if (Array.isArray(res.data?.warnings)) {
                    warnings.push(...res.data.warnings);
                }

                const toRemove: string[] = [];
                for (const r of results) {
                    if (r.status === 'applied') {
                        syncedCount++;
                        if (r.clientOpId) toRemove.push(r.clientOpId);
                    } else if (r.status === 'duplicate') {
                        duplicateCount++;
                        if (r.clientOpId) toRemove.push(r.clientOpId);
                    } else if (r.status === 'failed') {
                        failedCount++;
                        if (r.clientOpId && r.retryable === false) {
                            await markQueueOpFailed(r.clientOpId, r.error || 'فشل ترحيل العملية');
                        }
                    }
                }

                await removeQueueOps(toRemove);
            } catch (err: any) {
                if (isNetworkOfflineError(err)) {
                    const remaining = await getTenantQueue(tenantKey);
                    return {
                        syncedCount,
                        duplicateCount,
                        failedCount,
                        remainingCount: remaining.length,
                        warnings,
                        networkFailed: true
                    };
                }
                throw err;
            }
        }

        const remaining = await getTenantQueue(tenantKey);
        return {
            syncedCount,
            duplicateCount,
            failedCount,
            remainingCount: remaining.length,
            warnings,
            networkFailed: false
        };
    })().finally(() => {
        activeFlushPromise = null;
    });

    return activeFlushPromise;
}

export async function exportOfflineBackupJson(tenantKey: string): Promise<void> {
    if (typeof window === 'undefined') return;
    const [snapshot, queue] = await Promise.all([
        loadLoungeSnapshot(tenantKey),
        getTenantQueue(tenantKey)
    ]);

    const payload = {
        exportedAt: new Date().toISOString(),
        tenantKey,
        pendingOperationsCount: queue.length,
        queue,
        snapshot
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.href = url;
    a.download = `sarh-lounge-offline-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}
