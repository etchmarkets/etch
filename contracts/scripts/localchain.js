// Local test chain for trying the web app: ganache with the Robinhood testnet chain id, contracts, markets and listings.
const ganache = require("ganache"), { ethers } = require("ethers"), { deployAll } = require("./deploy");
(async () => {
  const srv = ganache.server({ logging: { quiet: true }, chain: { hardfork: "merge", chainId: 46630 }, wallet: { deterministic: true } });
  await srv.listen(8545);
  const p = new ethers.JsonRpcProvider("http://127.0.0.1:8545"), own = await p.getSigner(0);
  const { usd, credits, gpu, cards } = await deployAll(own);
  const t = (await p.getBlock("latest")).timestamp, D = 86400, S = 5000n * 1000000n;
  await (await usd.approve(await cards.getAddress(), S * 6n)).wait();
  const L = [["h100-hourly", 1, 250, 24, 31], ["a100-hourly", 1, 100, 24, 31], ["rtx-4090-hourly", 1, 40, 24, 31], ["rtx-5090", 0, 500000, 174, 181], ["rtx-5080", 0, 200000, 83, 90], ["rtx-3090-24", 0, 150000, 83, 90]];
  for (const m of L) await (await cards.create(m[0], "src", m[1], m[2], t + m[3] * D, t + m[4] * D, S)).wait();
  for (const [n, c] of [["RTX 4090, 24 GB", 35], ["RTX 5090, 32 GB", 60], ["A100, 80 GB", 90], ["H100, 80 GB", 240]]) await (await gpu.addListing(n, c * 10000, 1000, true)).wait();
  const a = {}; for (const [k, c] of Object.entries({ usd, credits, gpu, cards })) a[k] = await c.getAddress();
  console.log(JSON.stringify({ chainId: 46630, rpc: "http://127.0.0.1:8545", ...a, user: (await p.listAccounts())[1].address }));
})();
