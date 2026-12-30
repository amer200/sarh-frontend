import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'استبيان مطاعم وكافيهات أسوان — صَرْح جو (SARH Go)',
    description: 'شاركنا برأيك في 30 ثانية لتطوير خدمة توصيل وطيّارين على مقاس مطعمك في أسوان بـ 0% عمولة وتجهيز المنيو مجاناً.',
    openGraph: {
        title: 'استبيان مطاعم وكافيهات أسوان — صَرْح جو (SARH Go)',
        description: 'شاركنا برأيك في 30 ثانية واحصل على أولوية تجهيز المنيو مجاناً بـ 0% عمولة في أسوان.',
        url: 'https://sarh-eg.vercel.app/aswan-merchants',
        siteName: 'SARH Go — صَرْح جو',
        images: [
            {
                url: 'https://sarh-eg.vercel.app/sarh-go-og.png',
                width: 1200,
                height: 630,
                alt: 'SARH Go — صَرْح جو أسوان'
            }
        ],
        locale: 'ar_EG',
        type: 'website'
    },
    twitter: {
        card: 'summary_large_image',
        title: 'استبيان مطاعم وكافيهات أسوان — صَرْح جو (SARH Go)',
        description: 'شاركنا برأيك في 30 ثانية — 0% عمولة وتجهيز المنيو مجاناً في أسوان.',
        images: ['https://sarh-eg.vercel.app/sarh-go-og.png']
    }
};

export default function AswanMerchantsLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
