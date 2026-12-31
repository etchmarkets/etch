const { test, beforeEach } = require("node:test"), assert = require("node:assert/strict");
const ganache = require("ganache"), { ethers } = require("ethers"), { deployAll } = require("../scripts/deploy");
let p, own, a, b, c, usd, credits, gpu, pots;
const U = n => BigInt(Math.round(n * 1e6));
const skip = async s => { await p.send("evm_increaseTime", [s]); await p.send("evm_mine", []); };
const now = async () => (await p.getBlock("latest")).timestamp;
const ok = async t => (await t).wait();
// staticCall surfaces the revert before any transaction is sent
const fails = (ctr, fn, ...args) => assert.rejects(ctr[fn].staticCall(...args), e => { assert.equal(e.code, "CALL_EXCEPTION"); return true; });
beforeEach(async () => {
  p = new ethers.BrowserProvider(ganache.provider({ logging: { quiet: true }, chain: { hardfork: "merge" } }), undefined, { cacheTimeout: -1 });
  [own, a, b, c] = await Promise.all([0, 1, 2, 3].map(i => p.getSigner(i)));
  ({ usd, credits, gpu, pots } = await deployAll(own));
  for (const s of [a, b, c]) { await ok(usd.connect(s).claim()); for (const t of [credits, pots]) await ok(usd.connect(s).approve(await t.getAddress(), ethers.MaxUint256)); }
});
const bal = async s => usd.balanceOf(await s.getAddress());
const held = async t => usd.balanceOf(await t.getAddress());

test("faucet gives once per day", async () => { await fails(usd.connect(a), "claim"); await skip(86401); await ok(usd.connect(a).claim()); assert.equal(await bal(a), U(2000)); });
const cr = async s => credits.balanceOf(await s.getAddress()), heldC = async () => credits.balanceOf(await gpu.getAddress());
test("rental bills per second, refunds the rest, deposits are safe", async () => {
  await ok(credits.connect(a).convert(U(1000)));
  await ok(gpu.addListing("RTX 4090", 360000, 1, false));
  await ok(gpu.connect(a).rent(0, 3600, 360000)); assert.equal(await heldC(), 360000n);
  await fails(gpu.connect(b), "rent", 0, 3600, 360000);
  await fails(gpu.connect(a), "start", 0); await ok(gpu.start(0));
  await ok(gpu.updateListing(0, 999 * 3600, 0, true));
  await ok(gpu.withdraw(await own.getAddress())); assert.equal(await heldC(), 360000n);
  await skip(600); await fails(gpu.connect(b), "end", 0); await ok(gpu.connect(a).end(0));
  const e = await gpu.earned(); assert.ok(e >= 60000n && e <= 60500n, String(e));
  assert.equal(await cr(a), U(1000) - e); assert.equal(await heldC(), e);
  await fails(gpu.connect(a), "end", 0); await ok(gpu.withdraw(await own.getAddress())); assert.equal(await heldC(), 0n);
});
test("bill never passes the deposit and anyone can close an expired rental", async () => {
  await ok(credits.connect(a).convert(U(1000)));
  await ok(gpu.addListing("H100", 3600000, 1, false)); await ok(gpu.connect(a).rent(0, 300, 3600000)); await ok(gpu.start(0));
  await skip(9999); await ok(gpu.connect(b).end(0)); assert.equal(await gpu.earned(), 300000n);
});
test("no machine in 15 minutes means a full refund", async () => {
  await ok(credits.connect(a).convert(U(1000)));
  await ok(gpu.addListing("H100", 3600000, 1, false)); await ok(gpu.connect(a).rent(0, 300, 3600000));
  await fails(gpu.connect(a), "cancel", 0); await skip(901); await fails(gpu, "start", 0);
  await ok(gpu.connect(a).cancel(0)); assert.equal(await cr(a), U(1000)); assert.equal((await gpu.listings(0)).available, 1n);
});
test("dead machine is billed only to when it stopped; price guard works", async () => {
  await ok(credits.connect(a).convert(U(1000)));
  await ok(gpu.addListing("H100", 3600000, 2, false)); await fails(gpu.connect(a), "rent", 0, 300, 3596400);
  await ok(gpu.connect(a).rent(0, 3600, 3600000)); await ok(gpu.start(0)); const s = (await gpu.rentals(0)).startedAt;
  await skip(1000); await ok(gpu.endAt(0, s + 100n)); assert.equal(await gpu.earned(), 100000n);
});
const mk = async (n = 2) => { const t = await now(); await ok(pots.create("Top model tomorrow?", "openrouter rankings-daily", n, t + 300, t + 600)); return Number(await pots.marketCount()) - 1; };
test("winners split the losing side minus fee, contract ends empty", async () => {
  const id = await mk(3);
  await ok(pots.connect(a).bet(id, 0, U(100))); await ok(pots.connect(b).bet(id, 0, U(300))); await ok(pots.connect(c).bet(id, 1, U(200)));
  await ok(pots.setFee(500)); await fails(pots, "propose", id, 0, "x"); await skip(301); await fails(pots.connect(a), "bet", id, 0, 1); await skip(300);
  await fails(pots.connect(a), "propose", id, 0, "x"); await ok(pots.propose(id, 0, "snapshot")); await fails(pots.connect(a), "claim", id);
  await skip(3601); await fails(pots, "voidMarket", id);
  await ok(pots.connect(a).claim(id)); await ok(pots.connect(b).claim(id)); await fails(pots.connect(c), "claim", id); await fails(pots.connect(a), "claim", id);
  assert.equal(await bal(a), U(1049)); assert.equal(await bal(b), U(1147));
  await ok(pots.takeFee(id, await own.getAddress())); await fails(pots, "takeFee", id, await own.getAddress());
  assert.equal(await bal(own), U(1000004)); assert.equal(await held(pots), 0n);
});
for (const [name, winner] of [["nobody picked the winner", 1], ["only one side has bets", 0]]) test("refund when " + name, async () => {
  const id = await mk(); await ok(pots.connect(a).bet(id, 0, U(50))); await skip(601); await ok(pots.propose(id, winner, "x")); await skip(3601);
  await fails(pots, "takeFee", id, await own.getAddress()); await ok(pots.connect(a).claim(id)); assert.equal(await bal(a), U(1000));
});
test("owner can void a wrong result; users can void if we vanish", async () => {
  let id = await mk(); await ok(pots.connect(a).bet(id, 0, U(50))); await ok(pots.connect(b).bet(id, 1, U(50)));
  await skip(601); await ok(pots.propose(id, 0, "wrong")); await fails(pots.connect(b), "voidMarket", id); await ok(pots.voidMarket(id));
  await ok(pots.connect(a).claim(id)); await ok(pots.connect(b).claim(id)); assert.equal(await held(pots), 0n);
  id = await mk(); await ok(pots.connect(a).bet(id, 0, U(50))); await skip(700); await fails(pots.connect(a), "voidMarket", id);
  await skip(7 * 86400); await fails(pots, "propose", id, 0, "late"); await ok(pots.connect(a).voidMarket(id)); await ok(pots.connect(a).claim(id)); assert.equal(await bal(a), U(1000));
});
test("100 credits cost a dollar, stay fully backed, and only work on GPUs", async () => {
  await ok(credits.connect(a).convert(U(5))); assert.equal(ethers.formatUnits(await cr(a), await credits.decimals()), "500.0"); assert.equal(await bal(a), U(995));
  await fails(credits.connect(a), "transfer", await b.getAddress(), 1); await fails(credits.connect(a), "cashOut", 1); await fails(credits.connect(a), "openCashOut");
  await ok(credits.connect(a).approve(await b.getAddress(), U(5))); await fails(credits.connect(b), "transferFrom", await a.getAddress(), await b.getAddress(), 1);
  await fails(credits, "setGpuMarket", await b.getAddress());
  await ok(gpu.addListing("RTX 5090", 720000, 1, false)); await fails(gpu.connect(b), "rent", 0, 3600, 720000); await ok(gpu.connect(a).rent(0, 3600, 720000)); await ok(gpu.start(0)); await skip(3600); await ok(gpu.connect(a).end(0));
  assert.equal(await cr(a), U(5) - 720000n);
  const me = await own.getAddress(), before = await bal(own); await ok(gpu.withdraw(me)); await ok(credits.cashOut(720000)); assert.equal(await bal(own) - before, 720000n);
  assert.equal(await usd.balanceOf(await credits.getAddress()), await credits.totalSupply());
  await ok(credits.openCashOut()); await ok(credits.connect(a).cashOut(await cr(a))); assert.equal(await bal(a), U(1000) - 720000n); assert.equal(await credits.totalSupply(), 0n);
});

test("instant listing: billing starts at payment, hourly rate bills exactly", async () => {
  await ok(credits.connect(a).convert(U(10)));
  await ok(gpu.addListing("RTX 4090 demo", 350000, 5, true));   // 35 credits an hour
  assert.equal(await gpu.depositFor(0, 3600), 350000n);
  await ok(gpu.connect(a).rent(0, 3600, 350000)); assert.equal((await gpu.rentals(0)).status, 2n);
  await fails(gpu, "start", 0); await fails(gpu, "cancel", 0);
  await skip(1800); await ok(gpu.connect(a).end(0));
  const e = await gpu.earned(); assert.ok(e >= 175000n && e <= 176000n, String(e));
  assert.equal(await cr(a) + e, U(10)); assert.equal(await heldC(), e);
});
