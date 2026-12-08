// src/components/PwaRegistrar.tsx
'use client';

import { useEffect } from 'react';

export default function PwaRegistrar() {
    useEffect(() => {
        if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

        const registerSw = async () => {
            try {
                const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
                // فحص وجود تحديثات للـ Service Worker في الخلفية
                reg.update().catch(() => null);
            } catch (err) {
                console.warn('SARH PWA Service Worker registration skipped:', err);
            }
        };

        if (document.readyState === 'complete') {
            registerSw();
        } else {
            window.addEventListener('load', registerSw, { once: true });
            return () => window.removeEventListener('load', registerSw);
        }
    }, []);

    return null;
}
