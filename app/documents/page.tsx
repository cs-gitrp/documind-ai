'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useWorkspace } from '@/lib/workspace'
import { formatBytes } from '@/lib/format'
import { PageHeader } from '@/components/shared/brand'
import { UploadDropzone } from '@/components/documents/upload-dropzone'
import { LibraryView } from '@/components/documents/library-view'

function LibraryContent() {
  const { documents, loading } = useWorkspace()
  const params = useSearchParams()
  const totalPages = documents.reduce((s, d) => s + d.pages, 0)
  const totalChunks = documents.reduce((s, d) => s + d.chunks, 0)
  const totalBytes = documents.reduce((s, d) => s + d.sizeBytes, 0)

  return (
    <div className="mx-auto w-full max-w-6xl space-y-10 px-5 py-10 sm:px-8 lg:py-14">
      <PageHeader
        eyebrow="Library"
        title="Documents"
        description="Everything here is split into passages, embedded and indexed, so answers can cite it."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-stretch">
        <UploadDropzone autoOpen={params.get('upload') === '1'} />
        <dl className="grid grid-cols-2 gap-px self-start overflow-hidden rounded-xl border border-border bg-border [&>div]:bg-card">
          {[
            { label: 'Documents', value: documents.length.toLocaleString() },
            { label: 'Pages', value: totalPages.toLocaleString() },
            { label: 'Passages indexed', value: totalChunks.toLocaleString() },
            { label: 'On disk', value: formatBytes(totalBytes) },
          ].map((s) => (
            <div key={s.label} className="px-5 py-4">
              <dt className="label-mono">{s.label}</dt>
              <dd className="mt-2 font-display text-2xl tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {!loading && documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-16 text-center">
          <p className="font-medium">Your library is empty</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
            Add a paper, a contract, a manual or your notes. Indexing takes a few seconds per document.
          </p>
        </div>
      ) : (
        <LibraryView documents={documents} loading={loading} />
      )}
    </div>
  )
}

export default function DocumentsPage() {
  return (
    <Suspense>
      <LibraryContent />
    </Suspense>
  )
}
