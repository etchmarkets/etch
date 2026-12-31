// Opens the first six markets and the four GPU listings. Run once, after deploy.
const connect = require("./connect"), { fetchCard, url } = require("./gpusold");
const t = d => Math.floor(Date.parse(d + "T00:00:00Z") / 1000);
// kind 0 = used card price (GPU Sold). kind 1 = hourly rental price (source not named yet).
const LIST = [
  { card: "h100-hourly", kind: 1, strike: 2.5, close: "2027-01-24", settle: "2027-01-31" },
  { card: "a100-hourly", kind: 1, strike: 1, close: "2027-01-24", settle: "2027-01-31" },
  { card: "rtx-4090-hourly", kind: 1, strike: 0.4, close: "2027-01-24", settle: "2027-01-31" },
  { card: "rtx-5090", kind: 0, strike: 5000, close: "2027-06-23", settle: "2027-06-30" },
  { card: "rtx-5080", kind: 0, strike: 2000, close: "2027-03-24", settle: "2027-03-31" },
  { card: "rtx-3090-24", kind: 0, strike: 1500, close: "2027-03-24", settle: "2027-03-31" },
];
// credits an hour. No real machine is attached on testnet, so these start the moment you pay.
const GPUS = [["RTX 4090, 24 GB", 35], ["RTX 5090, 32 GB", 60], ["A100, 80 GB", 90], ["H100, 80 GB", 240]];
const SEED = 5_000n * 1_000_000n;
(async () => {
  const { usd, cards, gpu } = await connect();
  if (await cards.marketCount() > 0n || await gpu.listingCount() > 0n) throw new Error("Markets or listings already exist");
  const data = {};
  for (const m of LIST) if (m.kind === 0) data[m.card] = await fetchCard(m.card);
  await (await usd.approve(await cards.getAddress(), SEED * BigInt(LIST.length))).wait();
  for (const m of LIST) {
    await (await cards.create(m.card, m.kind ? "Price source not named yet" : url(m.card), m.kind, Math.round(m.strike * 100), t(m.close), t(m.settle), SEED)).wait();
    console.log(m.kind ? `${m.card}: above $${m.strike} an hour on ${m.settle}?` : `${data[m.card].card.name}: above $${m.strike} on ${m.settle}? now $${data[m.card].card.median} (GPU Sold, ${data[m.card].asOf})`);
  }
  for (const [name, credits] of GPUS) { await (await gpu.addListing(name, credits * 10_000, 1000, true)).wait(); console.log(`${name}: ${credits} credits an hour`); }
})().catch(e => { console.error(e.message); process.exit(1); });
