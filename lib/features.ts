'use client'

import { useEffect, useState } from 'react'
import { getFeatures } from './api'
import type { FeatureInfo } from './types'

/**
 * Backend feature flags (GET /api/features), fetched once per page load and shared.
 * New UI only shows when the backend says it can serve it, so the web app can ship
 * ahead of the API (or run against an older one) without broken buttons.
 */
let cached: FeatureInfo | null | undefined
let pending: Promise<FeatureInfo | null> | null = null
const listeners = new Set<(f: FeatureInfo) => void>()
const KEY = 'documind_features'

/** What the server could do last time it answered: while it sleeps, its pages and buttons stay where they were
 *  (14 Dec: with the server off, half the menu disappeared). Replaced as soon as it answers. */
function remembered(): FeatureInfo | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as FeatureInfo) : null
  } catch {
    return null
  }
}

function load(force = false): Promise<FeatureInfo | null> {
  if (cached !== undefined && !force) return Promise.resolve(cached)
  pending ??= getFeatures().then((f) => {
    // A sleeping backend (free hosting wakes in ~1 min) answers null: don't cache that, retry next time.
    if (f) {
      cached = f
      try {
        localStorage.setItem(KEY, JSON.stringify(f))
      } catch {
        /* private mode: remembered for this page only */
      }
      listeners.forEach((l) => l(f))
    }
    pending = null
    return f
  })
  return pending
}

/** Ask the server again: called when it starts answering after being asleep or unreachable. */
export function refreshFeatures(): void {
  void load(true)
}

export function useFeatures(): FeatureInfo | null {
  const [info, setInfo] = useState<FeatureInfo | null>(() => cached ?? null)
  useEffect(() => {
    let alive = true
    if (!cached) {
      const old = remembered()
      if (old) setInfo(old)
    }
    const on = (f: FeatureInfo) => alive && setInfo(f)
    listeners.add(on)
    load().then((f) => f && alive && setInfo(f))
    return () => {
      alive = false
      listeners.delete(on)
    }
  }, [])
  return info
}

/** When a document goes, where this server deletes old ones: "18 Dec", and how many days that leaves. */
export function useKeptUntil(added?: Date): { day: string; left: number } | null {
  const days = useFeatures()?.retention_days
  if (!days || !added) return null
  const goes = added.getTime() + days * 86_400_000
  return { day: new Date(goes).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), left: Math.max(0, Math.ceil((goes - Date.now()) / 86_400_000)) }
}

export function useFeature(name: string): boolean {
  return Boolean(useFeatures()?.features?.[name])
}
