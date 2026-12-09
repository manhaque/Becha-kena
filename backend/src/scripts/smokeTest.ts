const base = process.env.SMOKE_BASE_URL ?? 'http://localhost:4000';

async function main() {
  const health = await fetch(`${base}/health`);
  if (!health.ok) throw new Error(`/health failed: ${health.status}`);

  const ready = await fetch(`${base}/ready`);
  if (!ready.ok) throw new Error(`/ready failed: ${ready.status}`);

  const apiVersion = health.headers.get('x-api-version');
  if (apiVersion !== '1') throw new Error(`Expected X-API-Version: 1, got ${apiVersion}`);

  console.log('Smoke test passed:', { base, apiVersion });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
