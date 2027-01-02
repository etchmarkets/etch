// 30 days of used-card prices for one card from GPU Sold (https://gpusold.com), cached for six hours.
const CARDS = ["rtx-5090", "rtx-5080", "rtx-3090-24", "rtx-4090-24", "rx-9070-xt"];
module.exports = async (req, res) => {
  const id = String((req.query && req.query.card) || "");
  if (!CARDS.includes(id)) return res.status(400).json({ error: "unknown card" });
  try {
    const r = await fetch(`https://gpusold.com/api/tape/${id}?range=30d`, { headers: { "user-agent": "etch-app" }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error("upstream " + r.status);
    const d = await r.json();
    const history = ((d.card && d.card.history) || []).filter(h => h && Number.isFinite(h.median) && h.median > 0).map(h => ({ date: String(h.date).slice(0, 10), price: Math.round(h.median) }));
    if (!history.length) throw new Error("no history");
    res.setHeader("Cache-Control", "public, s-maxage=21600, stale-while-revalidate=86400");
    res.status(200).json({ source: "https://gpusold.com", asOf: d.asOf || null, card: id, history });
  } catch (e) {
    res.setHeader("Cache-Control", "public, s-maxage=300");
    res.status(502).json({ error: "price history unavailable" });
  }
};
