// Posts results for any market past its settle date. Safe to run every day.
const connect = require("./connect"), { fetchCard, settlementPrint, url } = require("./gpusold");
(async () => {
  const { cards, p } = await connect();
  const now = (await p.getBlock("latest")).timestamp;
  for (let i = 0; i < Number(await cards.marketCount()); i++) {
    const m = await cards.market(i), settle = Number(m.settleTime);
    if (m.status !== 0n || now < settle) continue;
    if (m.kind !== 0n) { console.log(`${m.card}: hourly market, no price source named yet, so nothing to post`); continue; }
    try {
      const hit = settlementPrint(await fetchCard(m.card), settle);
      if (!hit) { console.log(`${m.card}: no price yet${now > settle + 15 * 86400 ? ", void it" : ", try again tomorrow"}`); continue; }
      await (await cards.propose(i, Math.round(hit.median * 100), `${url(m.card)} date=${hit.date} median=${hit.median} n=${hit.n}`)).wait();
      console.log(`${m.card}: $${hit.median} on ${hit.date}, claims open in an hour`);
    } catch (e) { console.error(`${m.card}: ${e.message}`); process.exitCode = 1; }
  }
})().catch(e => { console.error(e.message); process.exit(1); });
