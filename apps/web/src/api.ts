// CoinGecko onchain API — discovery feed (keyless).
// Response shape: { data: NewPool[] } — verified live 2 Dec 2026:
// GET /onchain/networks/solana/new_pools returns 200 without a key.

export interface NewPoolAttributes {
  address: string
  name: string
  pool_created_at: string
  base_token_price_usd: string | null
  fdv_usd: string | null
  market_cap_usd: string | null
  reserve_in_usd: string | null
  price_change_percentage: {
    m5: string
    m15: string
    m30: string
    h1: string
    h6: string
    h24: string
  }
  transactions: Record<
    string,
    { buys: number; sells: number; buyers: number; sellers: number; unique_traders: number }
  >
  volume_usd: Record<string, string>
}

export interface NewPool {
  id: string
  type: string
  attributes: NewPoolAttributes
  relationships: {
    base_token: { data: { id: string; type: string } }
    quote_token: { data: { id: string; type: string } }
    dex: { data: { id: string; type: string } }
  }
}

// TODO (production path, 3 Dec milestone): the browser must NOT call
// CoinGecko directly. The Cloudflare Worker (workers/api) polls CoinGecko
// with the Analyst key (Worker secret), caches a snapshot in KV, and the
// app fetches /api/radar from the Worker instead. This direct call exists
// only for the 2 Dec dev scaffold, while the key is still being claimed.
// The Worker swap is a one-line change (base URL + response shape is the
// same snapshot the Worker stores).
// WARNING (verified 2 Dec): keyless new_pools access FLAPS — 200, then 401
// ("Requests without API key are not allowed for this endpoint") seconds
// apart. The dev board therefore shows an honest error state whenever
// CoinGecko refuses, and retries every 60s. Reliable access needs the key.
const COINGECKO_DEMO_BASE = 'https://api.coingecko.com/api/v3'

export async function fetchNewPools(): Promise<NewPool[]> {
  const res = await fetch(`${COINGECKO_DEMO_BASE}/onchain/networks/solana/new_pools`)
  if (!res.ok) {
    throw new Error(`CoinGecko new_pools failed: HTTP ${res.status}`)
  }
  const json = (await res.json()) as { data: NewPool[] }
  return json.data ?? []
}

// Base-token symbol is not a separate field in the new_pools response;
// the pool name is "SYMBOL / SOL" (e.g. "WW / SOL").
export function baseSymbol(pool: NewPool): string {
  return pool.attributes.name.split(' / ')[0] ?? pool.attributes.name
}

export function dexId(pool: NewPool): string {
  return pool.relationships?.dex?.data?.id ?? '—'
}

// Map a keyless new_pools entry onto the scoring engine's input shape.
// Fields the keyless feed cannot provide (GT Score, mint/freeze authority,
// top-holder concentration) are left null — the engine marks the Safety
// component unavailable and renormalises the remaining weights.
export function toScoringInput(pool: NewPool) {
  const a = pool.attributes
  const num = (s: string | null | undefined): number | null => {
    if (s === null || s === undefined || s === '') return null
    const n = Number(s)
    return Number.isFinite(n) ? n : null
  }
  const h24 = a.transactions?.h24
  return {
    priceChangeH1: num(a.price_change_percentage?.h1),
    priceChangeH24: num(a.price_change_percentage?.h24),
    volumeH6Usd: num(a.volume_usd?.h6),
    volumeH24Usd: num(a.volume_usd?.h24),
    buysH24: h24?.buys ?? null,
    sellsH24: h24?.sells ?? null,
    uniqueTradersH24: h24?.unique_traders ?? null,
    buyersH24: h24?.buyers ?? null,
    reserveUsd: num(a.reserve_in_usd),
    fdvUsd: num(a.fdv_usd),
    poolCreatedAt: a.pool_created_at ?? null,
    // Keyed-only inputs (Analyst key, Worker path) — null until the key lands.
    gtScore: null,
    mintAuthorityRevoked: null,
    freezeAuthorityRevoked: null,
    top10HoldersPct: null,
    holderCount: null,
  }
}
