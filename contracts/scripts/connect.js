const fs = require("fs"), path = require("path"), { ethers } = require("ethers");
module.exports = async () => {
  const { DEPLOYER_PRIVATE_KEY: key, RPC_URL: rpc } = process.env;
  if (!key || !rpc) throw new Error("Fill in .env first");
  const p = new ethers.JsonRpcProvider(rpc);
  if ((await p.getNetwork()).chainId !== 46630n) throw new Error("This only runs on Robinhood testnet (46630)");
  const w = new ethers.NonceManager(new ethers.Wallet(key, p));
  const a = JSON.parse(fs.readFileSync(path.join(__dirname, "../deployed.json")));
  const at = (n, addr) => new ethers.Contract(addr, JSON.parse(fs.readFileSync(path.join(__dirname, "../build", n + ".json"))).abi, w);
  return { usd: at("TestUSD", a.usd), cards: at("ShareMarkets", a.cards), gpu: at("GpuMarket", a.gpu), p };
};
