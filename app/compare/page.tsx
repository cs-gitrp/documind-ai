import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CompareView } from '@/components/versions/compare-view'

export const metadata: Metadata = { title: 'What changed' }

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center">
          <div className="size-6 animate-spin rounded-full border-2 border-ink/70 border-t-transparent" />
        </div>
      }
    >
      <CompareView />
    </Suspense>
  )
}
