// src/app/layout.tsx
import "./globals.css";
import type { Metadata, Viewport } from 'next';
import PwaRegistrar from '@/components/PwaRegistrar';
import ServerWakeupBanner from '@/components/ServerWakeupBanner';

export const viewport: Viewport = {
  themeColor: '#020617',
};

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://sarh-eg.vercel.app').replace(/\/$/, '');

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'صَرْح Lounge',
  },
  title: 'صَرْح Lounge | نظام إدارة صالات البلايستيشن والكافيه السحابي',
  description: 'نظام سحابي متكامل لإدارة غرف PS4/PS5 ومحاكيات SIM، الكافيتريا والجرد المزدوج، حماية عهدة الكاشير والمرتجعات، وتقارير الورديات Z-Report.',
  icons: {
    icon: '/icon.png',
    apple: '/icon.png',
  },
  openGraph: {
    title: 'صَرْح Lounge | نظام إدارة صالات البلايستيشن والكافيه السحابي',
    description: 'تحكّم كامل في الوقت، عهدة الكاشير، والمخزون — إدارة غرف PS4/PS5 والمحاكيات والكافيتريا وتقارير Z-Report.',
    url: SITE_URL,
    siteName: 'صَرْح Lounge',
    locale: 'ar_EG',
    type: 'website',
    images: [
      {
        url: '/brand/og-cover-1200x630.png',
        width: 1200,
        height: 630,
        alt: 'صَرْح Lounge | نظام إدارة صالات البلايستيشن والكافيه السحابي',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'صَرْح Lounge | نظام إدارة صالات البلايستيشن والكافيه السحابي',
    description: 'نظام سحابي متكامل لإدارة غرف PS4/PS5 والمحاكيات والكافيتريا وحماية عهدة الكاشير.',
    images: ['/brand/og-cover-1200x630.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body
        suppressHydrationWarning
        className="bg-slate-950 text-slate-100 min-h-screen antialiased selection:bg-blue-500 selection:text-white"
      >
        <PwaRegistrar />
        <ServerWakeupBanner />
        {children}
      </body>
    </html>
  );
}