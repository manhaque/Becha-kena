import { Button, Card } from '@/components/ui';

export default function HowItWorksPage() {
  const steps = [
    { n: '1', title: 'Sign in with Phone OTP', desc: 'Passwordless login with any Bangladesh mobile number (+8801...).' },
    { n: '2', title: 'Verify NID with Porichoy', desc: 'Submit NID number, name, DOB, and a selfie. Matches approve instantly.' },
    { n: '3', title: 'Post or Browse Electronics', desc: 'Up to 5 active ads per seller, 2–6 EXIF-stripped photos per listing.' },
    { n: '4', title: 'Chat & Meet Offline', desc: 'Discuss price in real-time chat, meet safely, and pay a small flat fee once marked sold.' },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 md:px-6">
      <h1 className="text-3xl font-extrabold text-ink-900">How Becha-Kena Works</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        {steps.map((s) => (
          <Card key={s.n} className="space-y-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-700 text-sm font-extrabold text-white">{s.n}</span>
            <h2 className="text-base font-bold text-ink-900">{s.title}</h2>
            <p className="text-sm text-ink-700">{s.desc}</p>
          </Card>
        ))}
      </div>
      <Button href="/kyc">Get Verified Now</Button>
    </div>
  );
}
