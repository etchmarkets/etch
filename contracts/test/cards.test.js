const { test, beforeEach } = require("node:test"), assert = require("node:assert/strict");
const ganache = require("ganache"), { ethers } = require("ethers"), { deployAll } = require("../scripts/deploy"), { settlementPrint } = require("../scripts/gpusold");
let p, own, a, b, usd, m, t0;
const U = n => BigInt(Math.round(n * 1e6)), ok = async t => (await t).wait();
const skip = async s => { await p.send("evm_increaseTime", [s]); await p.send("evm_mine", []); };
const fails = (c, fn, ...x) => assert.rejects(c[fn].staticCall(...x), e => e.code === "CALL_EXCEPTION");
const bal = async s => usd.balanceOf(await s.getAddress()), sh = async (s, y) => m.shares(0, await s.getAddress(), y);
const held = async () => usd.balanceOf(await m.getAddress());
beforeEach(async () => {
  p = new ethers.BrowserProvider(ganache.provider({ logging: { quiet: true }, chain: { hardfork: "merge" } }), undefined, { cacheTimeout: -1 });
  [own, a, b] = await Promise.all([0, 1, 2].map(i => p.getSigner(i)));
  const d = await deployAll(own); usd = d.usd; m = d.cards;
  for (const s of [own, a, b]) { if (s !== own) await ok(usd.connect(s).claim()); await ok(usd.connect(s).approve(await m.getAddress(), ethers.MaxUint256)); }
  t0 = (await p.getBlock("latest")).timestamp;
  await ok(m.create("rtx-5090", "src", 0, 500000, t0 + 1000, t0 + 2000, U(1000)));
});
const settle = async cents => { await skip(2100); await ok(m.propose(0, cents, "proof")); await skip(3601); };
const drain = async () => { for (const s of [a, b]) if (await sh(s, true) + await sh(s, false) > 0n) try { await ok(m.connect(s).redeem(0)); } catch { } await ok(m.redeemHouse(0, await own.getAddress())); await ok(m.takeFees(await own.getAddress())); };

test("starts at 50/50, buying moves the odds, matches the maths", async () => {
  assert.equal(await m.yesPrice(0), 500000n);
  await ok(m.connect(a).buy(0, true, U(100), 0)); // 99 after fee: 1099 - 1000*1000/1099
  assert.ok(Math.abs(Number(await sh(a, true)) - (1099 - 1e6 / 1099) * 1e6) < 2); assert.ok(await m.yesPrice(0) > 500000n);
});
test("buy then sell only ever costs money, both sides", async () => {
  for (const y of [true, false]) { const start = await bal(a);
    await ok(m.connect(a).buy(0, y, U(200), 0)); await ok(m.connect(a).sell(0, y, await sh(a, y), 0));
    const lost = start - await bal(a); assert.ok(lost >= U(3.9) && lost <= U(4.1), String(lost)); }
});
test("limits: slippage, no overselling, closes on time, only resolver settles", async () => {
  await fails(m.connect(a), "buy", 0, true, U(100), U(200)); await fails(m.connect(a), "sell", 0, true, 1, 0); await fails(m.connect(a), "create", "x", "y", 0, 1, t0 + 9999, t0 + 9999, U(5));
  await fails(m, "redeemHouse", 0, await own.getAddress()); await skip(1001); await fails(m.connect(a), "buy", 0, true, U(1), 0);
  await fails(m, "propose", 0, 1, "x"); await skip(1000); await fails(m.connect(a), "propose", 0, 1, "x");
});
for (const [cents, yes] of [[500001, true], [500000, false], [400000, false]]) test(`price ${cents} pays ${yes ? "YES" : "NO"} 1.00 a share and empties the contract`, async () => {
  await ok(m.connect(a).buy(0, true, U(900), 0)); await ok(m.connect(b).buy(0, false, U(700), 0));
  const w = yes ? a : b, l = yes ? b : a, won = await sh(w, yes), before = await bal(w);
  await settle(cents); await fails(m.connect(l), "redeem", 0); await ok(m.connect(w).redeem(0)); assert.equal(await bal(w) - before, won); await fails(m.connect(w), "redeem", 0);
  await ok(m.redeemHouse(0, await own.getAddress())); await ok(m.takeFees(await own.getAddress())); await fails(m, "redeemHouse", 0, await own.getAddress()); assert.equal(await held(), 0n);
});
test("no result in time: anyone can void, 0.50 a share", async () => {
  await ok(m.connect(a).buy(0, true, U(100), 0)); const s = await sh(a, true), before = await bal(a);
  await skip(2100); await fails(m.connect(a), "voidMarket", 0); await skip(21 * 86400); await ok(m.connect(a).voidMarket(0)); await ok(m.connect(a).redeem(0));
  assert.equal(await bal(a) - before, s / 2n);
});
test("60 random trades: always fully backed, everyone gets paid", async () => {
  let r = 7; const rnd = n => (r = (r * 48271) % 2147483647) % n;
  for (let i = 0; i < 60; i++) { const s = [a, b][rnd(2)], y = rnd(2) === 1, have = await sh(s, y);
    if (rnd(3) === 0 && have > 100n) await ok(m.connect(s).sell(0, y, have * BigInt(1 + rnd(100)) / 100n, 0));
    else { const x = BigInt(1 + rnd(60e6)); if (await bal(s) >= x) await ok(m.connect(s).buy(0, y, x, 0)); }
    const k = await m.market(0), c = await held() - await m.fees();
    assert.equal(k.yesPool + await sh(a, true) + await sh(b, true), c); assert.equal(k.noPool + await sh(a, false) + await sh(b, false), c); }
  await settle(600000); await drain(); assert.equal(await held(), 0n);
});
test("settlement uses the first price on or after the date, and gives up after 14 days", () => {
  const T = Date.parse("2027-06-30T00:00:00Z") / 1000, d = h => ({ card: { history: h } });
  assert.equal(settlementPrint(d([{ date: "2027-07-03", median: 5100 }, { date: "2027-06-29", median: 1 }, { date: "2027-07-02", median: 4900 }]), T).median, 4900);
  assert.equal(settlementPrint(d([{ date: "2027-06-30", median: 0 }, { date: "2027-07-15", median: 5 }]), T), null);
});
