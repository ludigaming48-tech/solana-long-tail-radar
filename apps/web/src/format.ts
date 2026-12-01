// Small display formatters — pure functions, no deps.

export function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  if (n === 0) return '$0'
  if (n < 0.01) return `$${n.toExponential(2)}`
  if (n < 1000) return `$${n.toFixed(2)}`
  if (n < 1_000_000) return `$${(n / 1000).toFixed(1)}k`
  if (n < 1_000_000_000) return `$${(n / 1_000_000).toFixed(2)}M`
  return `$${(n / 1_000_000_000).toFixed(2)}B`
}

export function fmtPrice(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  if (n === 0) return '$0'
  if (n < 0.0001) return `$${n.toExponential(2)}`
  if (n < 0.01) return `$${n.toPrecision(3)}`
  if (n < 1) return `$${n.toFixed(4)}`
  return `$${n.toFixed(2)}`
}

export function fmtPct(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(1)}%`
}

export function fmtInt(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return Math.round(n).toLocaleString('en-US')
}

/** "2026-12-01T19:49:29Z" -> "3h ago" / "25m ago" / "40s ago". */
export function fmtAge(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return '—'
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return '—'
  const secs = Math.max(0, Math.floor((nowMs - t) / 1000))
  if (secs < 60) return `${secs}s ago`
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 48) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export function shortAddress(addr: string): string {
  if (addr.length <= 12) return addr
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`
}
