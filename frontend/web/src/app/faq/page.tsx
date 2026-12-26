import { Card } from '@/components/ui';

export default function FaqPage() {
  const faqs = [
    { q: 'Is posting an ad free?', a: 'Yes! Posting up to 5 active electronics ads is free. A small flat platform fee invoice is issued only after you mark an item as sold.' },
    { q: 'Do you offer escrow or delivery?', a: 'No. Buyers and sellers meet directly offline to inspect the item and complete payment.' },
    { q: 'Why do I need NID verification?', a: 'To keep Becha-Kena free from anonymous scammers. Only verified users can post ads or send chat messages.' },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 py-12 md:px-6">
      <h1 className="text-3xl font-extrabold text-ink-900">Frequently Asked Questions</h1>
      {faqs.map((f) => (
        <Card key={f.q}>
          <h2 className="text-base font-bold text-ink-900">{f.q}</h2>
          <p className="mt-1 text-sm text-ink-700">{f.a}</p>
        </Card>
      ))}
    </div>
  );
}
