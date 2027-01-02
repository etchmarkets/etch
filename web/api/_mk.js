// Reads a market id and returns its question and picture. Only known GPUs, prices and dates are accepted.
const G = { "5090": ["RTX 5090", "rtx-5090"], "5080": ["RTX 5080", "rtx-5080"], "4090": ["RTX 4090", "rtx-4090-24"], "3090": ["RTX 3090", "rtx-3090-24"], rx9070xt: ["RX 9070 XT", "rx-9070-xt"], rx7900xtx: ["RX 7900 XTX", "rx-7900-xtx"] };
const PH = { up: { "4090": "ad102", "5090": "tu102-ir", "5080": "tu106", rx9070xt: "vega10" }, jan: { "4090": "ad102-board", "5090": "ad102-back", "5080": "ga102-die", rx9070xt: "navi22" } };
const LV = { "5080": [1700, 1800, 1900], "5090": [6000, 6500, 7000], "4090": [3000, 3250, 3500], rx9070xt: [900, 950, 1000] };
const ONE = { "h100-250": ["H100 above $2.50 an hour by January\u00a031?", "ga102-ir"], "a100-100": ["A100 above $1.00 an hour by January\u00a031?", "tu102-die"], "4090-040": ["RTX 4090 above $0.40 an hour by January\u00a031?", "ad102-ir"], "5090-5000": ["RTX 5090 above $5,000 by June\u00a030?", "ad102-die", "5090"], "5080-2000": ["RTX 5080 above $2,000 by March\u00a031?", "ga102-top", "5080"], "3090-1500": ["RTX 3090 above $1,500 by March\u00a031?", "ga102", "3090"] };
const M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const long = d => M[+d.slice(5, 7) - 1] + "\u00a0" + +d.slice(8);
const real = d => { const t = new Date(d + "T00:00:00Z"); return !isNaN(t) && t.toISOString().slice(0, 10) === d && t.getUTCDay() === 4; };
module.exports = id => {
  id = String(id || "");
  if (Object.hasOwn(ONE, id)) { const o = ONE[id]; return { id, q: o[0], photo: o[1], gpu: o[2] && G[o[2]] }; }
  let m = /^(up|top)-([a-z0-9]{4,9})-(\d{4}-\d\d-\d\d)$/.exec(id);
  if (m && Object.hasOwn(G, m[2]) && real(m[3]) && (m[1] === "top" || PH.up[m[2]])) return m[1] === "up"
    ? { id, q: `Will the ${G[m[2]][0]} go up by ${long(m[3])}?`, photo: PH.up[m[2]], gpu: G[m[2]] }
    : { id, q: `Will the ${G[m[2]][0]} go up the most by ${long(m[3])}?`, photo: "vega10", gpu: G[m[2]] };
  m = /^([a-z0-9]{4,9})-(\d{3,5})-jan$/.exec(id);
  if (m && Object.hasOwn(LV, m[1]) && LV[m[1]].includes(+m[2])) return { id, q: `${G[m[1]][0]} above $${(+m[2]).toLocaleString("en-US")} by January\u00a031?`, photo: PH.jan[m[1]], gpu: G[m[1]] };
  return null;
};
module.exports.now = async g => {
  if (!g) return null;
  try { const r = await fetch(`https://gpusold.com/api/tape/${g[1]}?range=30d`, { headers: { "user-agent": "etch-app" }, signal: AbortSignal.timeout(4000) }), c = (await r.json()).card || {}; return c.priceOk !== false && Number.isFinite(c.median) && c.median > 0 ? "$" + Math.round(c.median).toLocaleString("en-US") : null; } catch (e) { return null; }
};
