'use client'

import { useEffect, useState } from 'react'
import { reportUrl } from '@/lib/report'
import { LATEST } from '@/lib/whats-new'

const KEY = 'documind_news_seen'
const SEEN = 'documind:news-seen'

/** Whether there's news this browser hasn't opened yet. A first visit has none: everything is new to them. */
export function useNews(): boolean {
  const [fresh, setFresh] = useState(false)
  useEffect(() => {
    const read = () => {
      try {
        const seen = localStorage.getItem(KEY)
        if (seen === null) localStorage.setItem(KEY, LATEST)
        setFresh(seen !== null && seen !== LATEST)
      } catch {
        /* storage blocked: no dot */
      }
    }
    read()
    window.addEventListener(SEEN, read)
    return () => window.removeEventListener(SEEN, read)
  }, [])
  return fresh
}

/** On the What's new page: it's been seen. */
export function MarkSeen() {
  useEffect(() => {
    try {
      localStorage.setItem(KEY, LATEST)
      window.dispatchEvent(new Event(SEEN))
    } catch {
      /* storage blocked */
    }
  }, [])
  return null
}

/** "Report a problem": the address is made on the click, so it names the page you're on. */
export function ReportLink({ className, children, onClick }: { className?: string; children: React.ReactNode; onClick?: () => void }) {
  return (
    <a
      href={reportUrl()}
      suppressHydrationWarning
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={(e) => {
        e.currentTarget.href = reportUrl()
        onClick?.()
      }}
    >
      {children}
    </a>
  )
}
