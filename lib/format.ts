/** Parse backend timestamps (naive UTC ISO strings) into Dates. */
export function parseDate(value: unknown): Date {
  if (value instanceof Date) return value
  if (typeof value !== 'string' || !value) return new Date()
  const iso = value.endsWith('Z') || /[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`
  const d = new Date(iso)
  return isNaN(d.getTime()) ? new Date() : d
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const v = bytes / 1024 ** i
  return `${v >= 10 || i === 0 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`
}

export function timeAgo(date: Date): string {
  const s = Math.max(0, (Date.now() - date.getTime()) / 1000)
  if (s < 45) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86400) return `${Math.round(s / 3600)}h ago`
  if (s < 7 * 86400) return `${Math.round(s / 86400)}d ago`
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** "Today", "Yesterday", "This week", or a month label — for grouping lists. */
export function dayBucket(date: Date): string {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const day = 86400000
  const t = date.getTime()
  if (t >= start.getTime()) return 'Today'
  if (t >= start.getTime() - day) return 'Yesterday'
  if (t >= start.getTime() - 6 * day) return 'Earlier this week'
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export function fileExt(filename: string, fallback = ''): string {
  const m = /\.([a-z0-9]+)$/i.exec(filename)
  return (m?.[1] || fallback).toLowerCase()
}

export function stripExt(filename: string): string {
  return filename.replace(/\.[a-z0-9]+$/i, '')
}

export function pct(n: number, digits = 0): string {
  return `${(n * 100).toFixed(digits)}%`
}

/** "1 page", "3 pages". */
/** D6: a document imported from Google Drive links to the file there (no text fragments: Drive's viewer ignores them). */
export function isDriveUrl(url: string | undefined): boolean {
  return !!url && /^https:\/\/(drive|docs)\.google\.com\//.test(url)
}

/** Connectors: a page imported from Notion links back to it (Notion's viewer ignores text fragments too). */
export function isNotionUrl(url: string | undefined): boolean {
  return !!url && /^https:\/\/((www|app)\.)?notion\.(so|site|com)\//.test(url)
}

export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`
}

/** "4 Dec 2026" */
export function formatDay(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** A cut-off text without the half word at its end. The server keeps a document's first 200 characters; anything shorter is all there is. */
export function wholeWords(text: string): string {
  const t = text.trim()
  if (t.length < 180) return t
  return /[.!?…"”)]$/.test(t) ? t : `${t.replace(/\s+\S*$/, '').replace(/[,;:\s]+$/, '')}…`
}
