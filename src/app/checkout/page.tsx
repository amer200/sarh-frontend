'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function CheckoutRedirectPage() {
    const router = useRouter();

    useEffect(() => {
        router.replace('/lounge');
    }, [router]);

    return (
        <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-xs" dir="rtl">
            جارٍ التحويل لصفحة الاشتراك...
        </div>
    );
}
