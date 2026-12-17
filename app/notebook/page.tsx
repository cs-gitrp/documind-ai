import { Suspense } from 'react'
import type { Metadata } from 'next'
import { NotebookView } from '@/components/notebook/notebook-view'

export const metadata: Metadata = { title: 'Notebook' }

export default function NotebookPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center">
          <div className="size-6 animate-spin rounded-full border-2 border-ink/70 border-t-transparent" />
        </div>
      }
    >
      <NotebookView />
    </Suspense>
  )
}
