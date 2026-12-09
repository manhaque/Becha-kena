import { API_BASE_URL } from '@/lib/apiClient';

interface PublicListing {
  _id: string;
  title: string;
  category: string;
  price_bdt: number;
  condition: string;
  city: string;
  area: string;
}

async function fetchActiveListings(): Promise<PublicListing[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/listings?limit=20`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: PublicListing[] };
    return data.items ?? [];
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const listings = await fetchActiveListings();

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Verified Electronics Marketplace</h1>
        <p className="text-sm text-slate-600">Smartphones, Laptops &amp; Electronics from NID-verified sellers in Bangladesh.</p>
      </div>

      {listings.length === 0 ? (
        <div className="rounded border bg-white p-8 text-center text-slate-500">
          No active listings yet. Verify your NID and post the first electronics ad!
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((item) => (
            <article key={item._id} className="rounded border bg-white p-4 shadow-sm">
              <div className="text-xs font-semibold text-emerald-700">{item.category} • {item.condition}</div>
              <h2 className="mt-1 font-semibold">{item.title}</h2>
              <p className="mt-2 text-lg font-bold">৳{item.price_bdt.toLocaleString()}</p>
              <p className="text-xs text-slate-500">{item.area}, {item.city}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
