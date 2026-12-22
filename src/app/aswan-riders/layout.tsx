import type { Metadata } from 'next';

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://sarh-eg.vercel.app').replace(/\/$/, '');

export const metadata: Metadata = {
    title: 'صَرْح | استبيان طياري أسوان 🏍️',
    description:
        'دقيقة واحدة من وقتك — شاركنا رأيك كطيار في أسوان عشان نبني تطبيق توصيل ومشاوير على مقاسك بدون عمولة تاكل تعبك.',
    openGraph: {
        title: 'صَرْح | استبيان طياري أسوان 🏍️',
        description:
            'شاركنا رأيك في دقيقة واحدة عشان نبني أول تطبيق محلي لطياري أسوان بدون عمولة عالية ولا لخبطة جروبات.',
        url: `${SITE_URL}/aswan-riders`,
        siteName: 'صَرْح (SARH)',
        locale: 'ar_EG',
        type: 'website',
        images: [
            {
                url: '/brand/aswan-riders-og-1200x630.png',
                width: 1200,
                height: 630,
                alt: 'صَرْح | استبيان طياري أسوان',
            },
        ],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'صَرْح | استبيان طياري أسوان 🏍️',
        description:
            'شاركنا رأيك في دقيقة واحدة عشان نبني أول تطبيق محلي لطياري أسوان على مقاس الطيارين.',
        images: ['/brand/aswan-riders-og-1200x630.png'],
    },
};

export default function AswanRidersLayout({ children }: { children: React.ReactNode }) {
    return children;
}
