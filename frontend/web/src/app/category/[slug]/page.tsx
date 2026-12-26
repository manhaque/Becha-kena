import { redirect } from 'next/navigation';
import { CATEGORIES } from '@/lib/constants';

export default async function CategorySlugPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const match = CATEGORIES.find((c) => c.slug === slug.toLowerCase());
  redirect(match ? `/search?category=${match.value}` : '/search');
}
