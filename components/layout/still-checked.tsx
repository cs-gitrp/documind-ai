'use client'

import { useEffect, useState } from 'react'
import { getLiveEval } from '@/lib/api'

/**
 * Proof the place is looked after, from the real nightly check of live answers: "checked last night", "3 days ago".
 * Shows only when there is a recent run; no data, an old run or an older backend shows nothing rather than a stale claim.
 */
export function StillChecked() {
  const [when, setWhen] = useState<string | null>(null)
  useEffect(() => {
    getLiveEval(14)
      .then((r) => {
        const days = r.by_day.filter((d) => d.answers > 0).map((d) => d.day).sort()
        const last = days.at(-1)
        if (!last) return
        // the run is dated by its day; count whole days back from today, in the visitor's own calendar
        const [y, m, d] = last.slice(0, 10).split('-').map(Number)
        const today = new Date()
        const ago = Math.round((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(y, m - 1, d)) / 86400000)
        if (ago < 0 || ago > 14) return
        setWhen(ago === 0 ? 'today' : ago === 1 ? 'last night' : `${ago} days ago`)
      })
      .catch(() => {})
  }, [])
  if (!when) return null
  return (
    <p className="still-checked">
      <span className="still-dot" aria-hidden="true" />
      <span>
        <strong>Still looked after.</strong> Real answers were checked against their documents {when}.
      </span>
    </p>
  )
}
