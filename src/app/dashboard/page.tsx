'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';

export default function DashboardRedirectPage() {
    const router = useRouter();

    useEffect(() => {
        if (typeof window === 'undefined') return;

        // استقبال جلسة المعاينة (Impersonation) من السوبر أدمن بعزل تام في sessionStorage لهذا التبويب فقط
        const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
        const hashParams = new URLSearchParams(hash);
        const searchParams = new URLSearchParams(window.location.search);

        const impToken = hashParams.get('impersonate_token') || searchParams.get('auth_token');
        const impSubdomain = hashParams.get('subdomain') || searchParams.get('subdomain');

        if (impToken) {
            sessionStorage.setItem('sarh_impersonate_token', impToken);
            if (impSubdomain) {
                sessionStorage.setItem('sarh_impersonate_subdomain', impSubdomain);
            }
            sessionStorage.removeItem('sarh_lounge_manager_token');
            window.history.replaceState({}, '', '/lounge');
            router.replace('/lounge');
            return;
        }

        const token = sessionStorage.getItem('sarh_impersonate_token') || localStorage.getItem('sarh_token');
        if (!token) {
            router.replace('/login');
            return;
        }

        const role = localStorage.getItem('sarh_role');
        if (role === 'SUPER_ADMIN' && !sessionStorage.getItem('sarh_impersonate_token')) {
            router.replace('/admin');
            return;
        }

        router.replace('/lounge');
    }, [router]);

    return (
        <div className="min-h-screen bg-slate-950 text-slate-400 flex flex-col items-center justify-center gap-3 text-xs" dir="rtl">
            <RefreshCw size={22} className="animate-spin text-violet-400" />
            <span>جارٍ تحويلك إلى صَرْح Lounge...</span>
        </div>
    );
}
