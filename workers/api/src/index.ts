/**
 * Solana Long-Tail Radar — Cloudflare Worker (API + cache).
 *
 * This Worker is the ONLY caller of the CoinGecko API in production.
 * The Analyst key lives in a Worker secret (COINGECKO_API_KEY) — never in
 * the browser, never in the repo. It polls CoinGecko on a cron, scores
 * each new Solana pool with the shared scoring engine, caches the snapshot
 * in KV, and serves it to the static SPA at GET /api/radar.
 *
 * Without a key (key still being claimed), the Worker uses the keyless
 * demo base: new_pools works keyless; keyed endpoints (trending pools,
 * top pools, token detail, OHLCV, Megafilter) are skipped until the key
 * is set — swapping the key in is a one-env-var change.
 */

import { scorePool } from '../../../packages/scoring/src/index'
import type { PoolScoringInput } from '../../../packages/scoring/src/index'

interface Env {
  COINGECKO_API_KEY?: string
  RADAR_KV: KVNamespace
}

const DEMO_BASE = 'https://api.coingecko.com/api/v3'
const PRO_BASE = 'https://pro-api.coingecko.com/api/v3'
const KV_KEY = 'radar:latest'
const SNAPSHOT_TTL_SECONDS = 120

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

interface NewPoolAttributes {
  address: string
  name: string
  pool_created_at: string
  base_token_price_usd: string | null
  fdv_usd: string | null
  market_cap_usd: string | null
  reserve_in_usd: string | null
  price_change_percentage: Record<string, string>
  transactions: Record<
    string,
    { buys: number; sells: number; buyers: number; sellers: number; unique_traders: number }
  >
  volume_usd: Record<string, string>
}

interface NewPool {
  id: string
  type: string
  attributes: NewPoolAttributes
}

function num(s: string | null | undefined): number | null {
  if (s === null || s === undefined || s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

function toScoringInput(pool: NewPool): PoolScoringInput {
  const a = pool.attributes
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
    // Keyed-only inputs — filled in by the 3 Dec data-layer milestone,
    // once the Analyst key is available (token detail + top holders).
    gtScore: null,
    mintAuthorityRevoked: null,
    freezeAuthorityRevoked: null,
    top10HoldersPct: null,
    holderCount: null,
  }
}

async function fetchNewPools(env: Env): Promise<NewPool[]> {
  const hasKey = Boolean(env.COINGECKO_API_KEY)
  const base = hasKey ? PRO_BASE : DEMO_BASE
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (hasKey) headers['x-cg-pro-api-key'] = env.COINGECKO_API_KEY as string
  const res = await fetch(`${base}/onchain/networks/solana/new_pools`, { headers })
  if (!res.ok) throw new Error(`CoinGecko new_pools failed: HTTP ${res.status}`)
  const json = (await res.json()) as { data: NewPool[] }
  return json.data ?? []
}

async function buildSnapshot(env: Env) {
  const pools = await fetchNewPools(env)
  const nowMs = Date.now()
  const scored = pools.map((pool) => ({
    pool,
    score: scorePool(toScoringInput(pool), nowMs),
  }))
  return {
    fetchedAt: new Date(nowMs).toISOString(),
    poolCount: scored.length,
    keyed: Boolean(env.COINGECKO_API_KEY),
    pools: scored,
  }
}

async function refreshSnapshot(env: Env) {
  const snapshot = await buildSnapshot(env)
  await env.RADAR_KV.put(KV_KEY, JSON.stringify(snapshot), {
    expirationTtl: SNAPSHOT_TTL_SECONDS * 2,
  })
  return snapshot
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS })
    }
    if (url.pathname === '/api/health') {
      const cached = await env.RADAR_KV.get(KV_KEY, 'json')
      return Response.json(
        {
          ok: true,
          keyed: Boolean(env.COINGECKO_API_KEY),
          cachedAt: (cached as { fetchedAt?: string } | null)?.fetchedAt ?? null,
        },
        { headers: CORS_HEADERS },
      )
    }
    if (url.pathname === '/api/radar') {
      let snapshot = await env.RADAR_KV.get(KV_KEY, 'json')
      if (!snapshot) {
        // NOTE: keyless new_pools access FLAPS (verified 2 Dec: 200, then
        // 401 "Requests without API key are not allowed" seconds apart) —
        // the Analyst key is on the critical path even for discovery.
        // Never crash the request: return a 503 the SPA can render.
        try {
          snapshot = await refreshSnapshot(env)
        } catch (e) {
          return Response.json(
            {
              error: 'upstream_unavailable',
              message: e instanceof Error ? e.message : 'CoinGecko fetch failed',
              fetchedAt: null,
              poolCount: 0,
              pools: [],
            },
            { status: 503, headers: CORS_HEADERS },
          )
        }
      }
      return Response.json(snapshot, {
        headers: { ...CORS_HEADERS, 'Cache-Control': `public, max-age=${SNAPSHOT_TTL_SECONDS}` },
      })
    }
    return new Response('Not found', { status: 404, headers: CORS_HEADERS })
  },

  // Cron trigger (every 2 min per wrangler.toml): refresh the snapshot
  // even when nobody is browsing, so the board is always warm.
  // Never let a failed poll crash the cron (keyless access flaps 401).
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      refreshSnapshot(env).catch((e) => {
        console.error('Radar snapshot refresh failed:', e)
      }),
    )
  },
}
