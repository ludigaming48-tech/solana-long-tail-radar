# Radar Score — methodology (v1)

The Radar Score is a transparent 0–100 screening signal for a Solana
long-tail pool, computed only from CoinGecko onchain data. Every token page
shows the five sub-scores and the raw numbers behind them. It is **not**
financial advice and never a buy recommendation.

## Weights

| Component | Weight | Inputs (all CoinGecko-sourced) |
|---|---|---|
| Momentum | 30 | h1/h24 price change vs SOL benchmark, volume acceleration (h24 vs h6 volume), OHLCV trend slope |
| Traction | 25 | unique traders growth, buys/sells ratio, buy-volume share, new-pool age curve |
| Liquidity health | 20 | reserve USD, FDV vs market-cap sanity, volume/liquidity ratio, pool age |
| Safety | 15 | GT Score ≥75, mint/freeze authority status, holder concentration (top-10%), holder-count growth |
| Novelty | 10 | pool age <48h, first-seen recency, socials present (`has_social`, `on_coingecko`) |

## Partial data is honest data

A component returns `null` when its inputs are unavailable. The total is
the weighted average of the **available** components with weights
renormalised, and `coverage` reports what share of the weight was actually
scored. A partial score can never masquerade as a full one.

Today (2 Dec, no Analyst key yet) the Safety component is unavailable:
GT Score, mint/freeze authority and top-holder concentration all need
keyed endpoints. The board therefore scores on Momentum + Traction +
Liquidity + Novelty (85 of the weight) and says so on the page. Once the
key lands, Safety joins and the score becomes a full 100-weight score.

## Honest limits

- **No honeypot screening for Solana.** CoinGecko's Megafilter
  `no_honeypot` check is not supported for Solana. The Solana-native
  safety story is mint authority, freeze authority, GT Score and holder
  concentration — stated plainly, never claimed as honeypot screening.
- **Holder data is available for Solana.** CoinGecko removed holder data
  effective 1 Dec 2026 for 16 networks; Solana is not among them.
- **Scores are screening signals.** A high score means "worth a closer
  look by the numbers", not "buy this".

## Backtest (4–5 Dec milestone)

The v1 rules are applied to pools that were new 7 days ago (OHLCV history
+ pool creation dates) and the hit rate is reported against a random
baseline — e.g. "tokens scoring ≥70: 7-day forward return vs the median
pool". Results are published in `docs/backtest-report.md` and summarised in
the README **whether they are good or bad**. If v1 does not beat the
baseline, the weights change and the report says so.
