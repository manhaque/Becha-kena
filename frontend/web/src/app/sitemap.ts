import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://bechakena.com';
  return [
    { url: `${base}/`, changeFrequency: 'hourly', priority: 1 },
    { url: `${base}/search`, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${base}/category/smartphones`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/category/laptops`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/category/electronics`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/safety`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/how-it-works`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/faq`, changeFrequency: 'monthly', priority: 0.5 },
  ];
}
