// src/app/manifest.ts
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'صَرْح Lounge — نظام إدارة الصالات والكافيه',
        short_name: 'صَرْح Lounge',
        description: 'نظام إدارة صالات البلايستيشن والمحاكيات والكافيتريا — يعمل أونلاين وأوفلاين على المتصفح.',
        start_url: '/lounge',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        dir: 'rtl',
        lang: 'ar',
        background_color: '#020617',
        theme_color: '#020617',
        icons: [
            {
                src: '/icon.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any'
            },
            {
                src: '/icon.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable'
            },
            {
                src: '/brand/sarh-icon.svg',
                sizes: 'any',
                type: 'image/svg+xml'
            }
        ]
    };
}
