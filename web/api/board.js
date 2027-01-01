// Today's used price, 30-day change and history for a fixed list of cards from GPU Sold (https://gpusold.com), cached for six hours.
const CARDS = [["rtx-5090", "RTX 5090", "32 GB"], ["rtx-5080", "RTX 5080", "16 GB"], ["rtx-5070-ti", "RTX 5070 Ti", "16 GB"], ["rtx-5070", "RTX 5070", "12 GB"], ["rtx-4090-24", "RTX 4090", "24 GB"], ["rtx-4070-ti-super", "RTX 4070 Ti Super", "16 GB"], ["rtx-3090-ti", "RTX 3090 Ti", "24 GB"], ["rtx-3090-24", "RTX 3090", "24 GB"], ["rtx-3080-10", "RTX 3080", "10 GB"], ["rtx-3060-12", "RTX 3060", "12 GB"], ["rx-9070-xt", "RX 9070 XT", "16 GB"], ["rx-7900-xtx", "RX 7900 XTX", "24 GB"]];
module.exports = async (req, res) => {
  let asOf = null;
  const out = await Promise.all(CARDS.map(async ([id, name, mem]) => {
    try {
      const r = await fetch(`https://gpusold.com/api/tape/${id}?range=30d`, { headers: { "user-agent": "etch-app" }, signal: AbortSignal.timeout(7000) });
      if (!r.ok) return null;
      const d = await r.json(), c = d.card || {};
      if (c.priceOk === false || !Number.isFinite(c.median) || c.median <= 0) return null;
      const h = (c.history || []).filter(x => x && Number.isFinite(x.median) && x.median > 0).map(x => ({ date: String(x.date).slice(0, 10), price: Math.round(x.median) }));
      if (/^\d{4}-\d\d-\d\d$/.test(d.asOf) && (!asOf || d.asOf < asOf)) asOf = d.asOf;
      return { id, name, mem, price: Math.round(c.median), history: h };
    } catch (e) { return null; }
  }));
  const cards = out.filter(Boolean);
  res.setHeader("Cache-Control", cards.length >= 9 ? "public, s-maxage=21600, stale-while-revalidate=86400" : "public, s-maxage=300");
  res.status(cards.length ? 200 : 502).json({ source: "https://gpusold.com", asOf, cards });
};
