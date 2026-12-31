# Etch contracts (Robinhood Chain testnet)

Testnet only. Not audited. All money here is test money with no value.

- `TestUSD`: test dollars, 1,000 per wallet per day
- `EtchCredits`: pays for GPUs. 100 credits = $1, backed one to one by the dollars held in the contract
- `GpuMarket`: pay as you go GPU rental in credits, priced per hour, billed per second, unused credits come back
- `ShareMarkets`: Yes/No markets on a price. Kind 0 is a used card price, kind 1 is an hourly rental price. Right shares pay $1, 1% fee to buy or sell
- `PotMarkets`: an older market type the app does not use

## Test

    npm install
    npm test

## Deploy (chain 46630)

1. Make a fresh wallet that holds testnet ETH only. Fund it at https://faucet.testnet.chain.robinhood.com
2. Copy `.env.example` to `.env` and put that wallet's key in it. `.env` is git-ignored. Never commit it or paste the key anywhere.
3. `npm run deploy` deploys the contracts and writes the addresses to `deployed.json` and `../web/app/chain.js`
4. `npm run markets` opens the six markets and the four GPU listings
5. Commit and push `web/app/chain.js`. The web app then switches from the browser demo to testnet.
6. `npm run settle` posts results for card markets after their end date. Safe to run daily.

The scripts refuse any chain other than 46630.

## Who is trusted

The deployer wallet is the owner, the rental operator and the market resolver. A posted result sits for
one hour before payouts open, and the owner can cancel it in that time. A cancelled market pays 0.50 a share.

## Prices

Card markets settle on the first price [GPU Sold](https://gpusold.com) publishes on or after the end date
(median of completed US eBay sales). If none appears within 14 days, cancel the market.

Hourly markets have no price source named yet. Until one is, they cannot settle and will be cancelled at 0.50 a share.

Rental listings are marked `instant` on testnet: no real machine is attached, so billing starts at payment.
