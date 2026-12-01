# Solana Long-Tail Radar

A live radar that finds long-tail Solana tokens with real momentum — and
tells you *why* each one scored, in a card you can share.

**Live app:** _deploying_ — Cloudflare Pages link will be added here once the
first deploy lands (2–3 Dec).

**Track:** Analytics, Data & Media — Long Tail Hackathon (CoinGecko API ×
Superteam, Solana). Build window 1–15 Dec 2026, deadline 15 Dec 23:59 UTC
(16 Dec 06:59 WIB), results 22 Dec 2026.

## What it does

1. **Radar board** — Solana pools created in the last 48h, ranked by a
   transparent **Radar Score (0–100)** with its five sub-scores visible:
   Momentum 30 · Traction 25 · Liquidity 20 · Safety 15 · Novelty 10.
2. **Token detail** *(6–8 Dec)* — OHLCV chart, buy/sell flow, holder
   concentration, safety panel, and a plain-language "why this scored".
3. **Insight cards** *(9–10 Dec)* — one-click shareable card per token
   (PNG download + X link) plus a daily Radar Brief.

What it is **not**: a price ticker dashboard, a trading bot, or financial
advice. No trade execution, no wallet funds touched.

## Setup

```bash
# Web app (Vite + React + TypeScript)
cd apps/web
npm install
npm run dev        # http://localhost:5173

# API Worker (Cloudflare Worker + KV) — the only CoinGecko caller
cd workers/api
npm install
npx wrangler dev   # needs a KV namespace id in wrangler.toml (see below)

# Backtest harness (skeleton until the Analyst key lands)
cd scripts/backtest
node run.mjs
```

### Environment

Copy `.env.example` — the Worker is the only component that needs a key:

```bash
# Set the Analyst key as a Worker secret (never commit a real key):
wrangler secret put COINGECKO_API_KEY
# Create the KV namespace and paste its id into workers/api/wrangler.toml:
wrangler kv namespace create RADAR_KV
```

The SPA (`apps/web`) needs **no key** — it only talks to the Worker.

## How CoinGecko API is used

Base URLs: Demo/keyless `https://api.coingecko.com/api/v3` ·
Pro/Analyst `https://pro-api.coingecko.com/api/v3` (header
`x-cg-pro-api-key`). The free hackathon key is the **Analyst** plan
(500k credits/month, 500 calls/min, 70–90+ endpoints, 10 WebSocket
connections).

| Endpoint | Purpose in the radar | Key needed? |
|---|---|---|
| `GET /onchain/networks/solana/new_pools` | Discovery feed — pools created in the last 48h (price, FDV, price-change m5–h24, buys/sells/buyers/sellers, `pool_created_at`, reserve) | **Intermittent keyless** — verified 2 Dec: returns 200 sometimes, 401 ("Requests without API key are not allowed for this endpoint") seconds apart. The Analyst key is required for *reliable* access, even for discovery. |
| `POST /onchain/pools/megafilter` | Quality screen — `holder_count`, `top_10_holders_percentage`, `good_gt_score` ≥75, `on_coingecko`, `has_social` | Yes — Analyst & above |
| `GET /onchain/networks/solana/trending_pools` | Momentum cross-check (what is already hot) | Yes |
| `GET /onchain/networks/solana/pools` | Top pools by 24h volume | Yes |
| `GET /onchain/networks/solana/tokens/{address}` | Token detail: metadata, socials, GT Score, mint/freeze authority | Yes |
| `GET /onchain/networks/{network}/tokens/{address}/top_holders` | Holder concentration (top 40 holders) | Yes — Analyst & above |
| `GET /onchain/networks/{network}/tokens/{address}/holders_chart` | Holder-count trend (7d/30d) | Yes — Analyst & above |
| `GET /onchain/networks/solana/pools/{address}/ohlcv/{timeframe}` | Price history for charts + backtest inputs | Yes |
| `GET /onchain/networks/solana/pools/{address}/trades` | Recent trades — buy/sell flow | Yes |
| `GET /onchain/simple/networks/solana/token_price/{addresses}` | Batch price refresh for watchlist | Yes |
| `GET /onchain/search/pools` | Search by name/symbol/address | Yes |
| `GET /search/trending` | Trending coins (market-wide context) | No — keyless |
| `GET /coins/markets?category=solana-ecosystem` | Solana ecosystem majors (benchmark vs SOL) | No — keyless |
| `GET /coins/{id}/market_chart` | SOL price history — benchmark for relative momentum | No — keyless |
| WebSocket `OnchainPoolStats` + `OnchainSimpleTokenPrice` | Live rolling buy/sell stats (stretch) | Yes — Analyst |

**Usage discipline:** the Worker polls CoinGecko every 2 minutes and caches
the snapshot in KV (~720 polls/day, far under 500k credits/month). The
browser never calls CoinGecko directly. **Keyless access is unreliable:**
`new_pools` returns 200 keyless only intermittently (verified 2 Dec —
200, then 401 seconds apart), so the Analyst key is on the critical path
even for the discovery feed; until it lands, the board retries every 60s
and shows an honest error state when CoinGecko refuses.

**Honest limits:** CoinGecko's Megafilter `no_honeypot` check is **not**
supported for Solana — we do not claim honeypot screening. Holder data
remains available for Solana (the 1 Dec 2026 removal hit 16 other networks
only). Nothing this concept needs sits above the Analyst plan.

## How Solana is used

- **All data is Solana onchain data** — every pool, token and trade in the
  radar is a Solana pool/token from CoinGecko's onchain API.
- **Wallet connect** *(9–10 Dec)* — Phantom/Solflare via
  `@solana/wallet-adapter`: a personal watchlist keyed to the wallet
  address, plus a free message-sign "Verify" (no transaction, no funds).
  The radar never gates on a wallet — it works fully without one.
- **Tokenized stocks** *(stretch)* — an RWA panel using CoinGecko's
  `/rwas/*` endpoints, pending an Analyst-plan availability check.

## Scoring methodology

Transparent 0–100 score, weights: Momentum 30 · Traction 25 · Liquidity 20
· Safety 15 · Novelty 10. A component returns `null` when its inputs are
unavailable; the total is the weighted average of the available components
and `coverage` reports the scored weight share. Full methodology:
[`docs/scoring-methodology.md`](docs/scoring-methodology.md).

Today the Safety component is unavailable (needs the Analyst key), so the
board scores on the other four components (85 weight) and says so on the
page.

## Backtest

*Runs 4–5 Dec 2026.* The v1 rules are applied to pools that were new 7 days
ago and the hit rate is reported against a random baseline. The report will
be published in `docs/backtest-report.md` **whether the results are good or
bad** — and the weights will change if v1 does not beat the baseline.

## Project status

- **2 Dec** — Scaffold + first keyless slice (new_pools → Radar board). API
  key claim filed via the hackathon Tally form (key emailed, timing TBD).
- **3 Dec** — Data layer: Worker polling + KV snapshot + `/api/radar`.
- **4–5 Dec** — Scoring engine + backtest.
- **6–8 Dec** — Dashboard + token detail. **9–10 Dec** — Share + Solana.
- **11 Dec** — Polish + docs. **12 Dec** — Demo video (≤3 min).
- **13–14 Dec** — Buffer + QA. **15 Dec** — Submit on Superteam.

## License

MIT — see [LICENSE](LICENSE).

---

Powered by [CoinGecko API](https://www.coingecko.com/en/api).
