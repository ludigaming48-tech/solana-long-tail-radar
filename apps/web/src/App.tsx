import { useCallback, useEffect, useMemo, useState } from 'react'
import { baseSymbol, fetchNewPools, toScoringInput } from './api'
import type { NewPool } from './api'
import { scorePool } from '../../../packages/scoring/src/index'
import type { ScoreBreakdown } from '../../../packages/scoring/src/index'
import RadarTable from './components/RadarTable'

export interface ScoredPool {
  pool: NewPool
  symbol: string
  score: ScoreBreakdown
}

type SortKey = 'score' | 'change24h' | 'volume24h' | 'newest'

const SORT_LABELS: Record<SortKey, string> = {
  score: 'Radar Score',
  change24h: '24h change',
  volume24h: '24h volume',
  newest: 'Newest first',
}

function change24h(pool: NewPool): number {
  return Number(pool.attributes.price_change_percentage?.h24 ?? 0) || 0
}

function volume24h(pool: NewPool): number {
  return Number(pool.attributes.volume_usd?.h24 ?? 0) || 0
}

export default function App() {
  const [pools, setPools] = useState<NewPool[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [minFdv, setMinFdv] = useState(0)
  const [sortKey, setSortKey] = useState<SortKey>('score')

  const load = useCallback(async () => {
    try {
      const data = await fetchNewPools()
      setPools(data)
      setError(null)
      setLastUpdated(new Date())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load pools')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const id = window.setInterval(() => void load(), 60_000)
    return () => window.clearInterval(id)
  }, [load])

  const rows = useMemo<ScoredPool[]>(() => {
    const scored: ScoredPool[] = pools
      .map((pool) => ({
        pool,
        symbol: baseSymbol(pool),
        score: scorePool(toScoringInput(pool)),
      }))
      .filter(({ pool }) => {
        if (minFdv <= 0) return true
        const fdv = Number(pool.attributes.fdv_usd ?? 0) || 0
        return fdv >= minFdv
      })
    const cmp: Record<SortKey, (a: ScoredPool, b: ScoredPool) => number> = {
      score: (a, b) => b.score.total - a.score.total,
      change24h: (a, b) => change24h(b.pool) - change24h(a.pool),
      volume24h: (a, b) => volume24h(b.pool) - volume24h(a.pool),
      newest: (a, b) =>
        Date.parse(b.pool.attributes.pool_created_at) -
        Date.parse(a.pool.attributes.pool_created_at),
    }
    return scored.sort(cmp[sortKey])
  }, [pools, minFdv, sortKey])

  return (
    <div className="app">
      <header>
        <h1>Solana Long-Tail Radar</h1>
        <span className="badge live">LIVE · Solana new pools (48h)</span>
      </header>
      <p className="subtitle">
        New Solana pools ranked by a transparent Radar Score (0–100). Every score shows its
        working — momentum, traction, liquidity, safety, novelty — so you can see <em>why</em>{' '}
        a token scored, not just that it did.
      </p>

      <div className="controls">
        <label>
          Min FDV (USD)
          <input
            type="number"
            min={0}
            step={1000}
            value={minFdv}
            onChange={(e) => setMinFdv(Math.max(0, Number(e.target.value) || 0))}
          />
        </label>
        <label>
          Sort by
          <select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)}>
            {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
              <option key={k} value={k}>
                {SORT_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <span className="spacer" />
        <span className="updated">
          {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : '—'}
        </span>
        <button className="refresh" onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
      </div>

      {loading && pools.length === 0 ? (
        <div className="empty">Loading new Solana pools…</div>
      ) : error && pools.length === 0 ? (
        <div className="error">Could not load pools: {error}</div>
      ) : rows.length === 0 ? (
        <div className="empty">No pools match the current filters.</div>
      ) : (
        <RadarTable rows={rows} />
      )}

      <div className="note">
        <strong>How to read the score:</strong> Momentum 30 · Traction 25 · Liquidity 20 ·
        Safety 15 · Novelty 10. Safety is pending until the CoinGecko Analyst key arrives
        (GT Score, mint/freeze authority and holder concentration need it) — until then the
        score is computed from the other four components and re-weighted. Scores are a
        screening signal, not financial advice. Not a trading bot — no wallet funds are
        touched.
      </div>

      <footer>
        <span>
          Powered by{' '}
          <a href="https://www.coingecko.com/" target="_blank" rel="noreferrer">
            CoinGecko API
          </a>
        </span>
        <span>Long Tail Hackathon · Analytics, Data &amp; Media · Solana</span>
      </footer>
    </div>
  )
}
