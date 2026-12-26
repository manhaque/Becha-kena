import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/my-ads', '/chats', '/billing', '/settings', '/kyc', '/verify', '/notifications'],
    },
    sitemap: 'https://bechakena.com/sitemap.xml',
  };
}
