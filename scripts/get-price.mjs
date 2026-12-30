// Gets the typical price of a bitterbal in Den Haag for the published site, so that no laptop has to ask for it.
// Usage: node scripts/get-price.mjs <price.json>. If it doesn't work, the file keeps the last known price.
import { writeFileSync } from 'node:fs';

const SOURCE = 'https://www.horecapi.nl/index/bitterballen/den-haag.csv';

// The last month in lines such as "2026-12,1.25,258", after "period,median_eur,venues".
export function readPrice(csv) {
  const rows = csv.trim().split(/\r?\n/).map((line) => /^(\d{4}-\d{2}),(\d+(?:\.\d+)?),(\d+)$/.exec(line.trim())).filter(Boolean);
  const [, period, euros, venues] = rows.sort((a, b) => a[1].localeCompare(b[1])).at(-1) ?? [];
  const price = Number(euros);
  if (!(price >= 0.3 && price <= 10) || !(Number(venues) > 0)) throw new Error('the figures look different than expected');
  return { price, period, venues: Number(venues) };
}

const [, , target] = process.argv;
if (target && import.meta.url.endsWith('/get-price.mjs') && process.argv[1].endsWith('get-price.mjs')) {
  try {
    const response = await fetch(SOURCE, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    const found = readPrice(await response.text());
    writeFileSync(target, `${JSON.stringify(found)}\n`);
    console.log('Bitterballen:', found);
  } catch (error) {
    console.log(`::warning::The price of bitterballen stays as it was: ${error.message}`);
  }
}
