// Prices from GPU Sold (https://gpusold.com): median of completed US eBay sales, price plus shipping.
const DAY = 86400, WAIT_DAYS = 14;
const url = card => `https://gpusold.com/api/tape/${card}`;
async function fetchCard(card) {
  const r = await fetch(url(card), { headers: { "user-agent": "etch-testnet-demo" } });
  if (!r.ok) throw new Error(`GPU Sold returned ${r.status} for ${card}`);
  const d = await r.json();
  if (d.card?.id !== card || !Array.isArray(d.card.history)) throw new Error(`Unexpected data for ${card}`);
  return d;
}
// First published price on or after the settle date, within 14 days. Null means wait or void.
function settlementPrint(data, settleTime) {
  const from = new Date(settleTime * 1000).toISOString().slice(0, 10);
  const to = new Date((settleTime + WAIT_DAYS * DAY) * 1000).toISOString().slice(0, 10);
  return data.card.history.filter(h => h.date >= from && h.date <= to && Number.isFinite(h.median) && h.median > 0)
    .sort((a, b) => a.date < b.date ? -1 : 1)[0] || null;
}
module.exports = { fetchCard, settlementPrint, url };
