/**
 * Backtest harness — SKELETON (4–5 Dec milestone).
 *
 * Goal: apply the v1 Radar Score rules to pools that were new 7 days ago
 * and report the hit rate vs a random baseline, e.g. "tokens scoring ≥70:
 * 7-day forward return vs the median pool". Results (good or bad) are
 * published in README.md — that is what makes the insight *accurate*,
 * not just a dashboard.
 *
 * Why this is a skeleton today: the backtest needs OHLCV history
 * (GET /onchain/networks/solana/pools/{address}/ohlcv/day), which returns
 * 401 without the Analyst key. The key is being claimed separately
 * (Tally form, 2 Dec). Until it lands, this script validates the pipeline
 * shape on a keyless snapshot and exits with a clear status.
 *
 * Usage:
 *   node run.mjs [snapshot.json]   # snapshot = { pools: [{ pool, score }] }
 *                                  # as served by GET /api/radar
 */

import { readFileSync } from 'node:fs'

const key = process.env.COINGECKO_API_KEY

function main() {
  const snapshotPath = process.argv[2]
  if (!key) {
    console.log(
      'BACKTEST: skeleton mode — COINGECKO_API_KEY is not set, so OHLCV history\n' +
        '(keyed endpoint) cannot be fetched yet. The key is being claimed via\n' +
        'the hackathon Tally form. Once it lands:\n' +
        '  1. fetch pools new 7 days ago (new_pools has no history — use the\n' +
        '     Worker KV snapshots archived daily, or pool_created_at + OHLCV)\n' +
        '  2. score each pool with packages/scoring (v1 rules, frozen)\n' +
        '  3. compute 7-day forward return from OHLCV (day timeframe)\n' +
        '  4. report: hit rate of score>=70 vs random baseline + median\n' +
        '  5. write the report to docs/backtest-report.md and README.md',
    )
    process.exit(0)
  }

  if (!snapshotPath) {
    console.error('BACKTEST: usage: node run.mjs [snapshot.json]')
    process.exit(2)
  }

  const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'))
  const pools = snapshot.pools ?? []
  console.log(`BACKTEST: loaded ${pools.length} scored pools from ${snapshotPath}`)
  console.log(`BACKTEST: snapshot fetched at ${snapshot.fetchedAt ?? 'unknown'}`)
  const scored = pools.filter((p) => p.score && typeof p.score.total === 'number')
  const high = scored.filter((p) => p.score.total >= 70)
  console.log(`BACKTEST: scored=${scored.length} score>=70: ${high.length}`)
  console.log(
    'BACKTEST: TODO (4–5 Dec): fetch 7-day OHLCV per pool + compute forward returns.',
  )
}

main()
