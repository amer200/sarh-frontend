// src/lib/api.ts
import axios, { type InternalAxiosRequestConfig } from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

export const SERVER_WAKING_EVENT = 'sarh:server-waking';

const SLOW_REQUEST_THRESHOLD_MS = 3500;
const WAKEUP_RETRY_DELAY_MS = 2500;

interface TrackedAxiosConfig extends InternalAxiosRequestConfig {
    __startedAt?: number;
    __wakeTimer?: ReturnType<typeof setTimeout>;
    __triggeredWake?: boolean;
    __retried?: boolean;
}

let slowRequestsCount = 0;
let inflightPing: Promise<boolean> | null = null;
let lastSuccessfulPingAt = 0;

const emitServerWaking = (waking: boolean) => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(SERVER_WAKING_EVENT, { detail: { waking } }));
};

const clearWakeTracker = (config?: TrackedAxiosConfig) => {
    if (!config) return;
    if (config.__wakeTimer) {
        clearTimeout(config.__wakeTimer);
        config.__wakeTimer = undefined;
    }
    if (config.__triggeredWake) {
        config.__triggeredWake = false;
        slowRequestsCount = Math.max(0, slowRequestsCount - 1);
        if (slowRequestsCount === 0) {
            emitServerWaking(false);
        }
    }
};

export const pingBackend = async (force = false): Promise<boolean> => {
    if (typeof window === 'undefined') return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

    const now = Date.now();
    if (!force && lastSuccessfulPingAt > 0 && now - lastSuccessfulPingAt < 60_000) {
        return true;
    }

    if (inflightPing) return inflightPing;

    inflightPing = (async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 65_000);
        try {
            const res = await fetch(`${API_BASE_URL}/ping`, {
                method: 'GET',
                cache: 'no-store',
                signal: controller.signal,
            });
            if (res.ok) {
                lastSuccessfulPingAt = Date.now();
                return true;
            }
            return false;
        } catch {
            return false;
        } finally {
            clearTimeout(timeoutId);
            inflightPing = null;
        }
    })();

    return inflightPing;
};

const RESERVED_SUBDOMAINS = ['api', 'admin', 'www', 'sarh', 'mail', 'dashboard', 'auth', 'app', 'programs', 'lounge'];

const detectSubdomainFromHost = (): string | null => {
    if (typeof window === 'undefined') return null;
    const hostname = window.location.hostname.toLowerCase();
    const isIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
    if (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        isIpv4 ||
        hostname.endsWith('.vercel.app') ||
        hostname.endsWith('.onrender.com')
    ) {
        return null;
    }
    const parts = hostname.split('.');
    if (parts.length >= 3 && !RESERVED_SUBDOMAINS.includes(parts[0])) {
        return parts[0];
    }
    return null;
};

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

api.interceptors.request.use(
    (rawConfig) => {
        const config = rawConfig as TrackedAxiosConfig;
        if (typeof window !== 'undefined') {
            // دعم جلسة المعاينة المعزولة في التبويب (sessionStorage) قبل الجلسة العادية (localStorage)
            const token = sessionStorage.getItem('sarh_impersonate_token') || localStorage.getItem('sarh_token');
            const subdomain =
                sessionStorage.getItem('sarh_impersonate_subdomain') ||
                detectSubdomainFromHost() ||
                localStorage.getItem('sarh_tenant_subdomain');
            const managerToken = sessionStorage.getItem('sarh_lounge_manager_token');

            if (token) {
                config.headers.Authorization = `Bearer ${token}`;
            }
            if (subdomain && !config.headers['x-tenant-subdomain']) {
                config.headers['x-tenant-subdomain'] = subdomain;
            }
            if (managerToken && !config.headers['x-lounge-manager-token']) {
                config.headers['x-lounge-manager-token'] = managerToken;
            }

            // تتبع الطلبات البطيئة أثناء استيقاظ السيرفر السحابي (فقط عند توفر الإنترنت)
            config.__startedAt = Date.now();
            if (navigator.onLine) {
                config.__wakeTimer = setTimeout(() => {
                    if (typeof navigator !== 'undefined' && navigator.onLine) {
                        config.__triggeredWake = true;
                        slowRequestsCount += 1;
                        if (slowRequestsCount === 1) {
                            emitServerWaking(true);
                        }
                    }
                }, SLOW_REQUEST_THRESHOLD_MS);
            }
        }
        return config;
    },
    (error) => Promise.reject(error)
);

api.interceptors.response.use(
    (response) => {
        clearWakeTracker(response.config as TrackedAxiosConfig);
        lastSuccessfulPingAt = Date.now();
        return response;
    },
    async (error) => {
        const config = error.config as TrackedAxiosConfig | undefined;
        clearWakeTracker(config);

        if (typeof window !== 'undefined' && config && !config.__retried && navigator.onLine) {
            const method = (config.method || 'get').toLowerCase();
            const reqUrl: string = config.url || '';
            const status = error.response?.status;
            const elapsedMs = config.__startedAt ? Date.now() - config.__startedAt : 0;

            const isSafeToRetry =
                method === 'get' ||
                method === 'head' ||
                reqUrl.includes('/auth/login');

            const isWakeupTransientError =
                status === 502 ||
                status === 503 ||
                status === 504 ||
                (!error.response && elapsedMs >= 4000);

            if (isSafeToRetry && isWakeupTransientError) {
                config.__retried = true;
                await new Promise((resolve) => setTimeout(resolve, WAKEUP_RETRY_DELAY_MS));
                return api(config);
            }
        }

        if (typeof window !== 'undefined' && error.response) {
            const status = error.response.status;
            const code = error.response.data?.code;
            const reqUrl: string = error.config?.url || '';

            if (status === 403 && code === 'LOUNGE_MANAGER_AUTH_REQUIRED') {
                sessionStorage.removeItem('sarh_lounge_manager_token');
            }

            const isAuthCredentialCheck =
                reqUrl.includes('/auth/login') ||
                reqUrl.includes('/lounge/verify-pin') ||
                reqUrl.includes('/lounge/reset-pin');

            if (status === 401 && !isAuthCredentialCheck) {
                sessionStorage.removeItem('sarh_impersonate_token');
                sessionStorage.removeItem('sarh_impersonate_subdomain');
                sessionStorage.removeItem('sarh_lounge_manager_token');
                localStorage.removeItem('sarh_token');
                localStorage.removeItem('sarh_role');
                if (window.location.pathname !== '/login' && window.location.pathname !== '/register' && window.location.pathname !== '/') {
                    window.location.href = '/login';
                }
            }
        }
        return Promise.reject(error);
    }
);

export default api;
