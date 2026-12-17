import { Suspense } from 'react'
import type { Metadata } from 'next'
import { CompareView } from '@/components/compare/compare-view'

export const metadata: Metadata = { title: 'Compare' }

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
