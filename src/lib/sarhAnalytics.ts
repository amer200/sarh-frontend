// src/lib/sarhAnalytics.ts
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
const SESSION_KEY = 'sarh_go_analytics_sid';
const SOURCE_KEY = 'sarh_go_analytics_src';

export type GoAnalyticsEventName =
    | 'page_view'
    | 'click'
    | 'tab_switch'
    | 'otp_request'
    | 'login'
    | 'merchant_open'
    | 'cart_add'
    | 'order_submit';

function getSessionId(): string {
    if (typeof window === 'undefined') return '';
    try {
        let sid = localStorage.getItem(SESSION_KEY);
        if (!sid) {
            sid = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
            localStorage.setItem(SESSION_KEY, sid);
        }
        return sid;
    } catch {
        return `s_${Date.now().toString(36)}`;
    }
}

function detectTrafficSource(): string {
    if (typeof window === 'undefined') return 'direct';
    try {
        const params = new URLSearchParams(window.location.search);
        const utm = params.get('utm_source') || params.get('ref') || params.get('src');
        if (utm) {
            const clean = utm.trim().toLowerCase().slice(0, 40);
            sessionStorage.setItem(SOURCE_KEY, clean);
            return clean;
        }
        const cached = sessionStorage.getItem(SOURCE_KEY);
        if (cached) return cached;

        const ref = (document.referrer || '').toLowerCase();
        let src = 'direct';
        if (ref.includes('facebook.com') || ref.includes('fb.com') || ref.includes('m.facebook')) src = 'facebook';
        else if (ref.includes('instagram.com')) src = 'instagram';
        else if (ref.includes('whatsapp.com') || ref.includes('wa.me')) src = 'whatsapp';
        else if (ref.includes('t.me') || ref.includes('telegram')) src = 'telegram';
        else if (ref.includes('google.')) src = 'google';
        else if (ref && !ref.includes(window.location.hostname)) src = 'referral';

        sessionStorage.setItem(SOURCE_KEY, src);
        return src;
    } catch {
        return 'direct';
    }
}

export function trackGoEvent(event: GoAnalyticsEventName, label = '', pageOverride?: string): void {
    if (typeof window === 'undefined') return;
    try {
        const payload = JSON.stringify({
            sessionId: getSessionId(),
            event,
            page: (pageOverride || window.location.pathname || '/').slice(0, 80),
            label: String(label || '').slice(0, 120),
            source: detectTrafficSource()
        });
        const url = `${API_BASE}/riders/public/track`;
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
            const blob = new Blob([payload], { type: 'application/json' });
            navigator.sendBeacon(url, blob);
            return;
        }
        fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
            keepalive: true
        }).catch(() => {});
    } catch {
        // Fire-and-forget: never block UI
    }
}
