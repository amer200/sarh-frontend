// src/lib/api.ts
import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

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
    (config) => {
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
        }
        return config;
    },
    (error) => Promise.reject(error)
);

api.interceptors.response.use(
    (response) => response,
    (error) => {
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
