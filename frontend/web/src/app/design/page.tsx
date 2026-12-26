'use client';

import { useState } from 'react';
import { ShieldCheck, Sparkles, Tag } from 'lucide-react';
import {
  Badge,
  Band,
  Button,
  Card,
  Chip,
  EmptyState,
  Input,
  Modal,
  OtpInput,
  Section,
  Tabs,
  useToast,
} from '@/components/ui';

const SWATCHES = [
  { name: 'brand-950', cls: 'bg-brand-950 text-white', hex: '#140B33' },
  { name: 'brand-700', cls: 'bg-brand-700 text-white', hex: '#4C1D95' },
  { name: 'brand-600', cls: 'bg-brand-600 text-white', hex: '#5B21B6' },
  { name: 'brand-100', cls: 'bg-brand-100 text-brand-950', hex: '#EDE9FE' },
  { name: 'accent-400', cls: 'bg-accent-400 text-brand-950', hex: '#C6F432' },
  { name: 'cream-50', cls: 'bg-cream-50 text-ink-900 border', hex: '#FBF8EF' },
  { name: 'danger-500', cls: 'bg-danger-500 text-white', hex: '#EF4444' },
  { name: 'warning-400', cls: 'bg-warning-400 text-brand-950', hex: '#FACC15' },
];

export default function DesignPage() {
  const [otp, setOtp] = useState('123');
  const [tab, setTab] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const { toast } = useToast();

  return (
    <div className="space-y-8 pb-12">
      <Band tone="cream">
        <Section title="Design System Showcase" subtitle="Tokens, buttons, badges, inputs, and overlays for Becha-Kena.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SWATCHES.map((s) => (
              <div key={s.name} className={`rounded-2xl p-4 font-semibold ${s.cls}`}>
                <div className="text-sm">{s.name}</div>
                <div className="text-xs opacity-80">{s.hex}</div>
              </div>
            ))}
          </div>
        </Section>
      </Band>

      <Band tone="purple">
        <Section title="Buttons & Chips" dark subtitle="Pill CTAs and lime accents on a purple band.">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Primary</Button>
            <Button variant="accent">Accent</Button>
            <Button variant="outline-accent">+ Post Ad</Button>
            <Button variant="dark">Dark</Button>
            <Button variant="danger">Danger</Button>
            <Button variant="ghost" className="text-white hover:bg-white/10">Ghost</Button>
            <Button loading>Loading</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip icon={<ShieldCheck className="h-3.5 w-3.5" />}>100% NID Verified</Chip>
            <Chip icon={<Sparkles className="h-3.5 w-3.5" />}>Real-Time Chat</Chip>
            <Chip icon={<Tag className="h-3.5 w-3.5" />}>Free to List</Chip>
          </div>
        </Section>
      </Band>

      <Band tone="cream">
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="space-y-4">
            <h3 className="font-bold">Badges</h3>
            <div className="flex flex-wrap gap-2">
              <Badge variant="condition">Like New</Badge>
              <Badge variant="verified">NID Verified</Badge>
              <Badge variant="negotiable">Negotiable</Badge>
              <Badge variant="status">Active</Badge>
              <Badge variant="danger">Overdue</Badge>
              <Badge variant="neutral">Dhaka</Badge>
            </div>
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { value: 'all', label: 'All', count: 5 },
                { value: 'active', label: 'Active', count: 3 },
                { value: 'sold', label: 'Sold', count: 2 },
              ]}
            />
          </Card>

          <Card className="space-y-4">
            <h3 className="font-bold">Inputs & Overlays</h3>
            <Input placeholder="Search phones, laptops, electronics..." />
            <OtpInput value={otp} onChange={setOtp} />
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setModalOpen(true)}>Open Modal</Button>
              <Button
                size="sm"
                variant="accent"
                onClick={() => toast({ title: 'Saved!', description: 'Toast notifications are working.', tone: 'success' })}
              >
                Show Toast
              </Button>
            </div>
          </Card>
        </div>

        <EmptyState
          className="mt-6"
          title="No listings yet"
          description="Be the first verified seller to post electronics in your area."
          action={<Button href="/sell">Post Your Ad</Button>}
        />
      </Band>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Sample Dialog">
        <p className="text-sm text-ink-700">Press Escape or click outside to close this modal.</p>
      </Modal>
    </div>
  );
}
