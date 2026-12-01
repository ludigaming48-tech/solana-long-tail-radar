/**
 * Radar Score engine — pure TypeScript, no dependencies.
 *
 * Transparent 0–100 score for a Solana long-tail pool, from CoinGecko
 * onchain data only. Weights follow CONCEPT.md §4:
 *   Momentum 30 · Traction 25 · Liquidity 20 · Safety 15 · Novelty 10
 *
 * A component returns `null` when its inputs are unavailable (e.g. Safety
 * needs the Analyst key: GT Score, mint/freeze authority, top holders).
 * The total is the weighted average of the AVAILABLE components, with
 * weights renormalised — `coverage` reports what share of the weight was
 * actually scored, so a partial score can never masquerade as a full one.
 *
 * The score is a screening signal, never a buy recommendation.
 */

export interface PoolScoringInput {
  // Keyless (new_pools feed) — available today.
  priceChangeH1: number | null
  priceChangeH24: number | null
  volumeH6Usd: number | null
  volumeH24Usd: number | null
  buysH24: number | null
  sellsH24: number | null
  uniqueTradersH24: number | null
  buyersH24: number | null
  reserveUsd: number | null
  fdvUsd: number | null
  poolCreatedAt: string | null
  // Keyed only (Analyst plan, via the Worker) — null until the key lands.
  gtScore: number | null
  mintAuthorityRevoked: boolean | null
  freezeAuthorityRevoked: boolean | null
  top10HoldersPct: number | null
  holderCount: number | null
}

export interface ScoreBreakdown {
  momentum: number | null
  traction: number | null
  liquidity: number | null
  safety: number | null
  novelty: number | null
  /** Weighted average of available components (0–100), rounded. */
  total: number
  /** Share of the 100 weight covered by available components (0–100). */
  coverage: number
}

export const WEIGHTS = {
  momentum: 30,
  traction: 25,
  liquidity: 20,
  safety: 15,
  novelty: 10,
} as const

function clamp(v: number, lo = 0, hi = 100): number {
  return Math.min(hi, Math.max(lo, v))
}

/** Log-scale a value in [min, max] onto 0–100. */
function logScale(v: number, min: number, max: number): number {
  if (v <= min) return 0
  if (v >= max) return 100
  return ((Math.log10(v) - Math.log10(min)) / (Math.log10(max) - Math.log10(min))) * 100
}

function scoreMomentum(input: PoolScoringInput): number | null {
  const parts: number[] = []
  const weights: number[] = []
  // Price action: +33% h24 -> 100, -33% -> 0, flat -> 50.
  if (input.priceChangeH24 !== null) {
    parts.push(clamp(50 + input.priceChangeH24 * 1.5))
    weights.push(0.45)
  }
  if (input.priceChangeH1 !== null) {
    parts.push(clamp(50 + input.priceChangeH1 * 3))
    weights.push(0.2)
  }
  // Volume acceleration: h24 volume vs h6 volume. A flat day is ratio ~4
  // (four 6h windows); a rising day is higher.
  if (input.volumeH24Usd !== null && input.volumeH6Usd !== null && input.volumeH6Usd > 0) {
    const ratio = input.volumeH24Usd / input.volumeH6Usd
    parts.push(clamp(50 + (ratio - 4) * 12.5))
    weights.push(0.35)
  }
  if (parts.length === 0) return null
  const wSum = weights.reduce((a, b) => a + b, 0)
  return Math.round(parts.reduce((acc, p, i) => acc + p * weights[i], 0) / wSum)
}

function scoreTraction(input: PoolScoringInput): number | null {
  const parts: number[] = []
  const weights: number[] = []
  if (
    input.buysH24 !== null &&
    input.sellsH24 !== null &&
    input.buysH24 + input.sellsH24 > 0
  ) {
    const buyShare = input.buysH24 / (input.buysH24 + input.sellsH24)
    parts.push(buyShare * 100)
    weights.push(0.5)
  }
  if (input.uniqueTradersH24 !== null) {
    parts.push(logScale(input.uniqueTradersH24, 1, 2000))
    weights.push(0.5)
  }
  if (parts.length === 0) return null
  const wSum = weights.reduce((a, b) => a + b, 0)
  return Math.round(parts.reduce((acc, p, i) => acc + p * weights[i], 0) / wSum)
}

function scoreLiquidity(input: PoolScoringInput): number | null {
  const parts: number[] = []
  const weights: number[] = []
  if (input.reserveUsd !== null && input.reserveUsd > 0) {
    // $500 reserve -> 0, $1M reserve -> 100 (log scale).
    parts.push(logScale(input.reserveUsd, 500, 1_000_000))
    weights.push(0.6)
  }
  if (
    input.volumeH24Usd !== null &&
    input.reserveUsd !== null &&
    input.reserveUsd > 0
  ) {
    // Volume / reserve: 0.2–3x in a day is healthy turnover; far outside
    // that range (dead pool, or wash churn) scores low.
    const r = input.volumeH24Usd / input.reserveUsd
    let ratioScore: number
    if (r < 0.05) ratioScore = 20
    else if (r < 0.2) ratioScore = 20 + ((r - 0.05) / 0.15) * 60
    else if (r <= 3) ratioScore = 100
    else if (r <= 10) ratioScore = 100 - ((r - 3) / 7) * 60
    else ratioScore = 40
    parts.push(ratioScore)
    weights.push(0.4)
  }
  if (parts.length === 0) return null
  const wSum = weights.reduce((a, b) => a + b, 0)
  return Math.round(parts.reduce((acc, p, i) => acc + p * weights[i], 0) / wSum)
}

function scoreSafety(input: PoolScoringInput): number | null {
  // All safety inputs need the Analyst key. With none of them, say so.
  const anyAvailable =
    input.gtScore !== null ||
    input.mintAuthorityRevoked !== null ||
    input.freezeAuthorityRevoked !== null ||
    input.top10HoldersPct !== null ||
    input.holderCount !== null
  if (!anyAvailable) return null

  let score = 50
  if (input.gtScore !== null) {
    score += input.gtScore >= 75 ? 25 : input.gtScore >= 50 ? 10 : -10
  }
  if (input.mintAuthorityRevoked === true) score += 10
  if (input.mintAuthorityRevoked === false) score -= 10
  if (input.freezeAuthorityRevoked === true) score += 10
  if (input.freezeAuthorityRevoked === false) score -= 10
  if (input.top10HoldersPct !== null) {
    if (input.top10HoldersPct <= 20) score += 10
    else if (input.top10HoldersPct <= 40) score += 5
    else if (input.top10HoldersPct > 60) score -= 15
  }
  if (input.holderCount !== null && input.holderCount >= 1000) score += 5
  return clamp(Math.round(score))
}

function scoreNovelty(input: PoolScoringInput, nowMs = Date.now()): number | null {
  if (!input.poolCreatedAt) return null
  const t = Date.parse(input.poolCreatedAt)
  if (!Number.isFinite(t)) return null
  const ageH = Math.max(0, (nowMs - t) / 3_600_000)
  if (ageH <= 1) return 100
  if (ageH <= 6) return Math.round(100 - (ageH - 1) * 4)
  if (ageH <= 24) return Math.round(80 - (ageH - 6) * 2.22)
  if (ageH <= 48) return Math.round(40 - (ageH - 24) * 1.25)
  return 5
}

export function scorePool(input: PoolScoringInput, nowMs = Date.now()): ScoreBreakdown {
  const momentum = scoreMomentum(input)
  const traction = scoreTraction(input)
  const liquidity = scoreLiquidity(input)
  const safety = scoreSafety(input)
  const novelty = scoreNovelty(input, nowMs)

  const scored: Array<[number, number]> = []
  if (momentum !== null) scored.push([WEIGHTS.momentum, momentum])
  if (traction !== null) scored.push([WEIGHTS.traction, traction])
  if (liquidity !== null) scored.push([WEIGHTS.liquidity, liquidity])
  if (safety !== null) scored.push([WEIGHTS.safety, safety])
  if (novelty !== null) scored.push([WEIGHTS.novelty, novelty])

  const wSum = scored.reduce((a, [w]) => a + w, 0)
  const total =
    wSum === 0
      ? 0
      : Math.round(scored.reduce((acc, [w, v]) => acc + w * v, 0) / wSum)

  return {
    momentum,
    traction,
    liquidity,
    safety,
    novelty,
    total,
    coverage: wSum,
  }
}
