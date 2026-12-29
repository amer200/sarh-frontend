import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    const backendOrigin = (process.env.BACKEND_PROXY_ORIGIN || 'https://zad.onrender.com').replace(/\/$/, '');
    return [
      { source: '/api/v1/:path*', destination: `${backendOrigin}/api/v1/:path*` },
    ];
  },
  async redirects() {
    return [
      { source: '/pos', destination: '/lounge', permanent: false },
      { source: '/pos/:path*', destination: '/lounge', permanent: false },
      { source: '/retail', destination: '/lounge', permanent: false },
      { source: '/retail/:path*', destination: '/lounge', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;

