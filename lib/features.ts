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

function load(): Promise<FeatureInfo | null> {
  if (cached !== undefined) return Promise.resolve(cached)
  pending ??= getFeatures().then((f) => {
    // A sleeping backend (free hosting wakes in ~1 min) answers null: don't cache that, retry next time.
    if (f) cached = f
    pending = null
    return f
  })
  return pending
}

export function useFeatures(): FeatureInfo | null {
  const [info, setInfo] = useState<FeatureInfo | null>(cached ?? null)
  useEffect(() => {
    let alive = true
    load().then((f) => alive && setInfo(f))
    return () => {
      alive = false
    }
  }, [])
  return info
}

/** When a document goes, where this server deletes old ones: "18 Dec", and how many days that leaves. */
export function useKeptUntil(added?: Date): { day: string; left: number } | null {
  const days = useFeatures()?.retention_days
  if (!days || !added) return null
  const goes = added.getTime() + days * 86_400_000
  return { day: new Date(goes).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), left: Math.max(0, Math.ceil((goes - Date.now()) / 86_400_000)) }
}

export function useFeature(name: string): boolean {
  return Boolean(useFeatures()?.features?.[name])
}
