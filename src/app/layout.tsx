// src/app/layout.tsx
import "./globals.css";
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'صَرْح Lounge | نظام إدارة صالات البلايستيشن والكافيه السحابي',
  description: 'نظام سحابي متكامل لإدارة غرف PS4/PS5 ومحاكيات SIM، الكافيتريا والجرد المزدوج، حماية عهدة الكاشير والمرتجعات، وتقارير الورديات Z-Report.',
  icons: {
    icon: '/icon.png',
    apple: '/icon.png',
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
        {children}
      </body>
    </html>
  );
}