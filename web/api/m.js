// The page behind a shared link. Apps read its title and picture; people go straight to the market.
const mk = require("./_mk.js");
const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
module.exports = async (req, res) => {
  const m = mk(req.query.id);
  if (!m) { res.statusCode = 302; res.setHeader("Location", "/app"); return res.end(); }
  const d = /^\d{4}$/.test(req.query.d || "") ? "&d=" + req.query.d : "", img = `https://etch.markets/api/card?id=${m.id}${d}`, to = "/app#/market/" + m.id, t = esc(m.q), s = "Bet on GPU prices with test money on Etch.";
  res.setHeader("Content-Type", "text/html; charset=utf-8"); res.setHeader("Cache-Control", "public, s-maxage=3600");
  res.end(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t} Etch</title><meta name="description" content="${s}"><link rel="canonical" href="https://etch.markets/m/${m.id}"><meta property="og:type" content="website"><meta property="og:site_name" content="Etch"><meta property="og:title" content="${t}"><meta property="og:description" content="${s}"><meta property="og:url" content="https://etch.markets/m/${m.id}"><meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${t}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:site" content="@etchmarkets"><meta name="twitter:title" content="${t}"><meta name="twitter:description" content="${s}"><meta name="twitter:image" content="${esc(img)}"><script>location.replace(${JSON.stringify(to)})</script></head><body><p><a href="${to}">${t}</a></p></body></html>`);
};
