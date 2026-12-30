// Today's used-card prices from GPU Sold (https://gpusold.com), cached for six hours.
const CARDS = ["rtx-5090", "rtx-5080", "rtx-3090-24"];
module.exports = async (req, res) => {
  const prices = {};
  let asOf = null;
  await Promise.all(CARDS.map(async id => {
    try {
      const r = await fetch(`https://gpusold.com/api/tape/${id}?range=30d`, { headers: { "user-agent": "etch-landing" }, signal: AbortSignal.timeout(6000) });
      if (!r.ok) return;
      const d = await r.json();
      const m = d.card && d.card.priceOk !== false && d.card.median;
      if (!Number.isFinite(m) || m <= 0) return;
      prices[id] = Math.round(m);
      if (/^\d{4}-\d\d-\d\d$/.test(d.asOf) && (!asOf || d.asOf < asOf)) asOf = d.asOf;
    } catch (e) { /* the page keeps its saved price */ }
  }));
  const ok = Object.keys(prices).length === CARDS.length;
  res.setHeader("Cache-Control", ok ? "public, s-maxage=21600, stale-while-revalidate=86400" : "public, s-maxage=300");
  res.status(200).json({ source: "https://gpusold.com", asOf, prices });
};
