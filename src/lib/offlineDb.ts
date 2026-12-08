// src/lib/offlineDb.ts
// طبقة IndexedDB معزولة لكل منشأة (Tenant) لتخزين حالة الصالة وطابور العمليات الأوفلاين

const DB_NAME = 'sarh_lounge_offline_db';
const DB_VERSION = 1;
const SNAPSHOT_STORE = 'snapshots';
const QUEUE_STORE = 'queue';

export type OfflineOpType =
    | 'SHIFT_OPEN'
    | 'SHIFT_CLOSE'
    | 'SESSION_START'
    | 'SESSION_SWITCH_MODE'
    | 'SESSION_STOP'
    | 'CHARGE_ADD'
    | 'CHARGE_REMOVE'
    | 'DIRECT_ORDER'
    | 'REFUND_REQUEST';

export interface OfflineQueueOp {
    clientOpId: string;
    tenantKey: string;
    seq: number;
    type: OfflineOpType;
    clientTimestamp: string;
    payload: Record<string, any>;
    status: 'pending' | 'failed';
    error?: string;
    createdAt: number;
}

export interface LoungeSnapshot {
    tenantKey: string;
    rooms: any[];
    activeShift: any | null;
    cafeProducts: any[];
    pendingRefunds: any[];
    subscription: {
        isBlocked: boolean;
        status: string;
        expiresAt?: string | null;
        trialEndsAt?: string | null;
        graceEndsAt?: string | null;
        graceHoursLeft?: number;
    } | null;
    lastSyncedAt: string | null;
    updatedAt: string;
}

const RESERVED_SUBDOMAINS = [
    'api',
    'admin',
    'www',
    'sarh',
    'mail',
    'dashboard',
    'auth',
    'app',
    'programs',
    'lounge'
];

export function getCurrentTenantKey(): string {
    if (typeof window === 'undefined') return 'default';

    const impersonateSub = sessionStorage.getItem('sarh_impersonate_subdomain');
    if (impersonateSub) return `imp_${impersonateSub.toLowerCase()}`;

    const hostname = window.location.hostname.toLowerCase();
    const isIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
    if (
        hostname !== 'localhost' &&
        hostname !== '127.0.0.1' &&
        !isIpv4 &&
        !hostname.endsWith('.vercel.app') &&
        !hostname.endsWith('.onrender.com')
    ) {
        const parts = hostname.split('.');
        if (parts.length >= 3 && !RESERVED_SUBDOMAINS.includes(parts[0])) {
            return parts[0];
        }
    }

    const storedSub = localStorage.getItem('sarh_tenant_subdomain');
    if (storedSub) return storedSub.toLowerCase();

    return 'default';
}

const isIndexedDbAvailable = (): boolean =>
    typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
        if (!isIndexedDbAvailable()) {
            reject(new Error('IndexedDB unavailable'));
            return;
        }

        const request = window.indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
                db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'tenantKey' });
            }
            if (!db.objectStoreNames.contains(QUEUE_STORE)) {
                const queueStore = db.createObjectStore(QUEUE_STORE, { keyPath: 'clientOpId' });
                queueStore.createIndex('by_tenant', 'tenantKey', { unique: false });
            }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => {
            dbPromise = null;
            reject(request.error || new Error('Failed to open IndexedDB'));
        };
    });

    return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

function txDone(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
}

export async function saveLoungeSnapshot(
    tenantKey: string,
    snapshot: Omit<LoungeSnapshot, 'tenantKey' | 'updatedAt'>
): Promise<void> {
    if (!isIndexedDbAvailable()) return;
    const db = await openDb();
    const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
    tx.objectStore(SNAPSHOT_STORE).put({
        ...snapshot,
        tenantKey,
        updatedAt: new Date().toISOString()
    });
    await txDone(tx);
}

export async function loadLoungeSnapshot(tenantKey: string): Promise<LoungeSnapshot | null> {
    if (!isIndexedDbAvailable()) return null;
    try {
        const db = await openDb();
        const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
        const result = await reqToPromise(tx.objectStore(SNAPSHOT_STORE).get(tenantKey));
        return (result as LoungeSnapshot) || null;
    } catch {
        return null;
    }
}

export async function getTenantQueue(tenantKey: string): Promise<OfflineQueueOp[]> {
    if (!isIndexedDbAvailable()) return [];
    try {
        const db = await openDb();
        const tx = db.transaction(QUEUE_STORE, 'readonly');
        const index = tx.objectStore(QUEUE_STORE).index('by_tenant');
        const ops = (await reqToPromise(index.getAll(tenantKey))) as OfflineQueueOp[];
        return ops.sort((a, b) => a.seq - b.seq || a.createdAt - b.createdAt);
    } catch {
        return [];
    }
}

export async function enqueueOfflineOp(
    tenantKey: string,
    params: {
        clientOpId: string;
        type: OfflineOpType;
        clientTimestamp: string;
        payload: Record<string, any>;
    }
): Promise<OfflineQueueOp> {
    const existing = await getTenantQueue(tenantKey);
    const nextSeq = existing.length > 0 ? Math.max(...existing.map((o) => o.seq)) + 1 : 1;

    const op: OfflineQueueOp = {
        clientOpId: params.clientOpId,
        tenantKey,
        seq: nextSeq,
        type: params.type,
        clientTimestamp: params.clientTimestamp,
        payload: params.payload,
        status: 'pending',
        createdAt: Date.now()
    };

    if (isIndexedDbAvailable()) {
        const db = await openDb();
        const tx = db.transaction(QUEUE_STORE, 'readwrite');
        tx.objectStore(QUEUE_STORE).put(op);
        await txDone(tx);
    }

    return op;
}

export async function removeQueueOps(clientOpIds: string[]): Promise<void> {
    if (!isIndexedDbAvailable() || clientOpIds.length === 0) return;
    const db = await openDb();
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    const store = tx.objectStore(QUEUE_STORE);
    for (const id of clientOpIds) {
        store.delete(id);
    }
    await txDone(tx);
}

export async function markQueueOpFailed(clientOpId: string, error: string): Promise<void> {
    if (!isIndexedDbAvailable()) return;
    const db = await openDb();
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    const store = tx.objectStore(QUEUE_STORE);
    const existing = (await reqToPromise(store.get(clientOpId))) as OfflineQueueOp | undefined;
    if (existing) {
        existing.status = 'failed';
        existing.error = error;
        store.put(existing);
    }
    await txDone(tx);
}

export async function resetFailedOpsToPending(tenantKey: string): Promise<number> {
    if (!isIndexedDbAvailable()) return 0;
    const ops = await getTenantQueue(tenantKey);
    const failed = ops.filter((o) => o.status === 'failed');
    if (failed.length === 0) return 0;

    const db = await openDb();
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    const store = tx.objectStore(QUEUE_STORE);
    for (const op of failed) {
        store.put({ ...op, status: 'pending', error: undefined });
    }
    await txDone(tx);
    return failed.length;
}

export async function clearFailedOps(tenantKey: string): Promise<number> {
    const ops = await getTenantQueue(tenantKey);
    const failedIds = ops.filter((o) => o.status === 'failed').map((o) => o.clientOpId);
    await removeQueueOps(failedIds);
    return failedIds.length;
}
