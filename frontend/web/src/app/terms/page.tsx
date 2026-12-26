export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 md:px-6">
      <h1 className="text-3xl font-extrabold text-ink-900">Terms of Service (v1.0)</h1>
      <p className="text-sm text-ink-700">
        Becha-Kena is a verified peer-to-peer electronics classifieds marketplace in Bangladesh covering Smartphones, Laptops, and Electronics.
      </p>
      <section className="space-y-2 text-sm text-ink-700">
        <h2 className="text-lg font-bold text-ink-900">1. Eligibility &amp; Verification</h2>
        <p>Every user who posts listings or initiates chat must verify their identity with a valid Bangladesh NID via Porichoy (or manual admin fallback).</p>
      </section>
      <section className="space-y-2 text-sm text-ink-700">
        <h2 className="text-lg font-bold text-ink-900">2. Direct Offline Transactions</h2>
        <p>Becha-Kena does not hold escrow or process buyer-to-seller item payments. Always meet in a safe public place and inspect items thoroughly before paying.</p>
      </section>
      <section className="space-y-2 text-sm text-ink-700">
        <h2 className="text-lg font-bold text-ink-900">3. Seller Flat Fee</h2>
        <p>Posting listings is free (up to 5 active listings). A small flat platform fee invoice is issued to the seller after a listing is marked as sold.</p>
      </section>
    </div>
  );
}
