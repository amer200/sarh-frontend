import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'صَرْح جو — SARH Go | توصيل طلبات ومشاوير سريعة في أسوان',
  description: 'اطلب طيّار لتوصيل طلباتك أو مشوار سريع في أي مكان في أسوان 24 ساعة — مباشرة من المتصفح أو تطبيق الأندرويد.',
  openGraph: {
    title: 'صَرْح جو — SARH Go | توصيل طلبات ومشاوير سريعة في أسوان',
    description: 'اطلب طيّار لتوصيل طلباتك أو مشوار سريع في أي مكان في أسوان 24 ساعة — مباشرة من المتصفح أو تطبيق الأندرويد.',
    url: '/riders/order',
    siteName: 'SARH Go — أسوان',
    locale: 'ar_EG',
    type: 'website',
    images: [
      {
        url: '/sarh-go-og.png',
        width: 1640,
        height: 924,
        alt: 'صَرْح جو — SARH Go | توصيل طلبات ومشاوير سريعة في أسوان',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'صَرْح جو — SARH Go | توصيل طلبات ومشاوير سريعة في أسوان',
    description: 'اطلب طيّار لتوصيل طلباتك أو مشوار سريع في أي مكان في أسوان 24 ساعة.',
    images: ['/sarh-go-og.png'],
  },
};

export default function RidersLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <>{children}</>;
}
