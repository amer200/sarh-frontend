// src/components/ServerWakeupBanner.tsx
'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { pingBackend, SERVER_WAKING_EVENT } from '@/lib/api';

const REWARM_IDLE_MS = 10 * 60 * 1000;

export default function ServerWakeupBanner() {
    const [isWaking, setIsWaking] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        let lastWarmAttemptAt = Date.now();

        // إيقاظ السيرفر في الخلفية فور فتح أي صفحة (لا يوقف تجربة الأوفلاين)
        if (navigator.onLine) {
            pingBackend().catch(() => null);
        }

        const handleWakeEvent = (event: Event) => {
            const custom = event as CustomEvent<{ waking?: boolean }>;
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
                setIsWaking(false);
                return;
            }
            setIsWaking(Boolean(custom.detail?.waking));
        };

        const handleOffline = () => {
            setIsWaking(false);
        };

        const handleOnline = () => {
            lastWarmAttemptAt = Date.now();
            pingBackend(true).catch(() => null);
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible' && navigator.onLine) {
                const now = Date.now();
                if (now - lastWarmAttemptAt >= REWARM_IDLE_MS) {
                    lastWarmAttemptAt = now;
                    pingBackend(true).catch(() => null);
                }
            }
        };

        window.addEventListener(SERVER_WAKING_EVENT, handleWakeEvent);
        window.addEventListener('offline', handleOffline);
        window.addEventListener('online', handleOnline);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            window.removeEventListener(SERVER_WAKING_EVENT, handleWakeEvent);
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('online', handleOnline);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, []);

    if (!isWaking) return null;

    return (
        <div
            role="status"
            aria-live="polite"
            className="fixed top-3 left-1/2 -translate-x-1/2 z-[100] max-w-[92vw] rounded-2xl border border-violet-500/40 bg-slate-900/95 backdrop-blur-md px-4 py-2.5 shadow-2xl shadow-violet-950/50 flex items-center gap-2.5 text-xs font-bold text-slate-100"
        >
            <Loader2 className="w-4 h-4 text-violet-400 animate-spin shrink-0" />
            <span>جارٍ إيقاظ السيرفر السحابي... قد يستغرق الأمر بضع ثوانٍ في أول مرة</span>
        </div>
    );
}
