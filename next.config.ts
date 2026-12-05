import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: '/pos', destination: '/lounge', permanent: false },
      { source: '/pos/:path*', destination: '/lounge', permanent: false },
      { source: '/retail', destination: '/lounge', permanent: false },
      { source: '/retail/:path*', destination: '/lounge', permanent: false },
      { source: '/affiliate', destination: '/', permanent: false },
      { source: '/affiliate/:path*', destination: '/', permanent: false },
    ];
  },
  async headers() {
    return [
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

