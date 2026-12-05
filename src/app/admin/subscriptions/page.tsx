'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminSubscriptionsRedirectPage() {
    const router = useRouter();

    useEffect(() => {
        router.replace('/admin');
    }, [router]);

    return (
        <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-xs" dir="rtl">
            جارٍ التحويل إلى لوحة الإدارة المركزية...
        </div>
    );
}
