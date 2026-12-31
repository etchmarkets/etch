const fs = require("fs"), path = require("path"), { ethers } = require("ethers");
const load = n => JSON.parse(fs.readFileSync(path.join(__dirname, "../build", n + ".json")));
async function deployAll(signer) {
  const dep = async (n, ...a) => { const j = load(n); const c = await new ethers.ContractFactory(j.abi, j.bytecode, signer).deploy(...a); await c.waitForDeployment(); return c; };
  const me = await signer.getAddress();
  const usd = await dep("TestUSD");
  const credits = await dep("EtchCredits", await usd.getAddress());
  const gpu = await dep("GpuMarket", await credits.getAddress(), me);
  await (await credits.setGpuMarket(await gpu.getAddress())).wait();
  const pots = await dep("PotMarkets", await usd.getAddress(), me);
  const cards = await dep("ShareMarkets", await usd.getAddress(), me);
  return { usd, credits, gpu, pots, cards };
}
module.exports = { deployAll };
if (require.main === module) (async () => {
  const { DEPLOYER_PRIVATE_KEY: key, RPC_URL: url } = process.env;
  if (!key || !url) throw new Error("Fill in .env first");
  const p = new ethers.JsonRpcProvider(url);
  const { chainId } = await p.getNetwork();
  if (chainId !== 46630n) throw new Error(`Wrong chain ${chainId}. This only deploys to Robinhood testnet (46630).`);
  const c = await deployAll(new ethers.Wallet(key, p));
  const a = { chainId: 46630 }; for (const k in c) a[k] = await c[k].getAddress();
  fs.writeFileSync(path.join(__dirname, "../deployed.json"), JSON.stringify(a, null, 2));
  console.log(a);
  // the web app reads its addresses from this file
  const web = path.join(__dirname, "../../web/app");
  if (fs.existsSync(web)) {
    fs.writeFileSync(path.join(web, "chain.js"), `window.ETCH_CHAIN=${JSON.stringify({ chainId: 46630, rpc: url, usd: a.usd, credits: a.credits, gpu: a.gpu, cards: a.cards })};\n`);
    console.log("Wrote web/app/chain.js. Commit and push it to switch the app from demo to testnet.");
  }
})().catch(e => { console.error(e.message); process.exit(1); });
