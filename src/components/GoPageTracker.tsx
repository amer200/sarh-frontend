'use client';

import { useEffect } from 'react';
import { trackGoEvent } from '@/lib/sarhAnalytics';

export default function GoPageTracker({ page }: { page: string }) {
    useEffect(() => {
        trackGoEvent('page_view', page, page);
    }, [page]);
    return null;
}
