export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-12 md:px-6">
      <h1 className="text-3xl font-extrabold text-ink-900">Privacy Policy (v1.0)</h1>
      <p className="text-sm text-ink-700">
        We protect your personal data and never expose raw NID numbers or phone numbers of other users on the marketplace.
      </p>
      <section className="space-y-2 text-sm text-ink-700">
        <h2 className="text-lg font-bold text-ink-900">1. NID &amp; Selfie Protection</h2>
        <p>NID numbers are hashed deterministically using Cloud KMS HMAC-SHA256. Selfies are sanitized, encrypted with AWS S3 SSE-KMS, and purged per our retention policy.</p>
      </section>
      <section className="space-y-2 text-sm text-ink-700">
        <h2 className="text-lg font-bold text-ink-900">2. Listing Photo Privacy</h2>
        <p>All uploaded listing photos have EXIF and GPS metadata stripped before being stored on Cloudflare R2.</p>
      </section>
    </div>
  );
}
