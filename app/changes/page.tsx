import { Suspense } from 'react'
import type { Metadata } from 'next'
import { ChangesView } from '@/components/versions/changes-view'

export const metadata: Metadata = { title: 'What changed' }

export default function ChangesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center">
          <div className="size-6 animate-spin rounded-full border-2 border-ink/70 border-t-transparent" />
        </div>
      }
    >
      <ChangesView />
    </Suspense>
  )
}
