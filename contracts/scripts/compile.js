const fs = require("fs"), path = require("path"), solc = require("solc");
const root = path.join(__dirname, "..");
const files = fs.readdirSync(path.join(root, "contracts"));
const out = JSON.parse(solc.compile(JSON.stringify({
  language: "Solidity",
  sources: Object.fromEntries(files.map(f => [f, { content: fs.readFileSync(path.join(root, "contracts", f), "utf8") }])),
  settings: { evmVersion: "paris", viaIR: true, optimizer: { enabled: true, runs: 200 }, outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } }
}), { import: p => ({ contents: fs.readFileSync(path.join(root, "node_modules", p), "utf8") }) }));
for (const e of out.errors || []) console.log(e.formattedMessage);
if ((out.errors || []).some(e => e.severity === "error")) process.exit(1);
fs.mkdirSync(path.join(root, "build"), { recursive: true });
for (const f of files) { const n = f.replace(".sol", ""), c = out.contracts[f][n];
  fs.writeFileSync(path.join(root, "build", n + ".json"), JSON.stringify({ abi: c.abi, bytecode: "0x" + c.evm.bytecode.object }, null, 1));
  console.log(n, c.evm.bytecode.object.length / 2, "bytes"); }
