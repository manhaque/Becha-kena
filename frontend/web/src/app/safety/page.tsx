import { ShieldAlert } from 'lucide-react';
import { Card } from '@/components/ui';

export default function SafetyPage() {
  const tips = [
    { title: 'Meet in public, well-lit places', body: 'Use busy malls, cafes, or tech markets during daylight hours. Avoid secluded spots.' },
    { title: 'Inspect the device thoroughly', body: 'Test screen touch, cameras, speakers, battery health, ports, and dial *#06# to confirm IMEI matches the box.' },
    { title: 'Never send advance payment', body: 'Becha-Kena never offers escrow or holds item money. Do not pay bKash/Nagad advances before seeing the product.' },
    { title: 'Report suspicious activity immediately', body: 'Use the Report button on any listing or chat so our moderation team can investigate quickly.' },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 md:px-6">
      <div className="flex items-center gap-3">
        <ShieldAlert className="h-8 w-8 text-brand-700" />
        <h1 className="text-3xl font-extrabold text-ink-900">Safety Guide</h1>
      </div>
      <div className="space-y-4">
        {tips.map((t) => (
          <Card key={t.title}>
            <h2 className="text-base font-bold text-ink-900">{t.title}</h2>
            <p className="mt-1 text-sm text-ink-700">{t.body}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
