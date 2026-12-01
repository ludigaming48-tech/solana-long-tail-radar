import { dexId } from '../api'
import type { ScoredPool } from '../App'
import { fmtAge, fmtInt, fmtPct, fmtPrice, fmtUsd, shortAddress } from '../format'

function scoreClass(total: number): string {
  if (total >= 70) return 'score high'
  if (total >= 45) return 'score mid'
  return 'score low'
}

function subScoreTitle(score: ScoredPool['score']): string {
  const part = (label: string, v: number | null) => `${label}: ${v === null ? 'pending key' : v}`
  return [
    part('Momentum', score.momentum),
    part('Traction', score.traction),
    part('Liquidity', score.liquidity),
    part('Safety', score.safety),
    part('Novelty', score.novelty),
    `Coverage: ${score.coverage}% of weights`,
  ].join(' · ')
}

export default function RadarTable({ rows }: { rows: ScoredPool[] }) {
  const nowMs = Date.now()
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Token</th>
            <th>Price</th>
            <th>24h</th>
            <th>FDV</th>
            <th>Vol 24h</th>
            <th>Buys / Sells</th>
            <th>Traders</th>
            <th>Age</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ pool, symbol, score }, i) => {
            const a = pool.attributes
            const h24 = a.transactions?.h24
            const chg = Number(a.price_change_percentage?.h24 ?? 0) || 0
            return (
              <tr key={pool.id}>
                <td>{i + 1}</td>
                <td>
                  <div className="token-name">{symbol}</div>
                  <div className="token-sub">
                    {dexId(pool)} · {shortAddress(a.address)}
                  </div>
                </td>
                <td>{fmtPrice(Number(a.base_token_price_usd ?? 0) || null)}</td>
                <td className={chg > 0 ? 'pos' : chg < 0 ? 'neg' : ''}>{fmtPct(chg)}</td>
                <td>{fmtUsd(Number(a.fdv_usd ?? 0) || null)}</td>
                <td>{fmtUsd(Number(a.volume_usd?.h24 ?? 0) || null)}</td>
                <td>
                  {fmtInt(h24?.buys)} / {fmtInt(h24?.sells)}
                </td>
                <td>{fmtInt(h24?.unique_traders)}</td>
                <td>{fmtAge(a.pool_created_at, nowMs)}</td>
                <td>
                  <span className={scoreClass(score.total)} title={subScoreTitle(score)}>
                    {score.total}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
