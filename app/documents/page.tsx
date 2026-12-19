'use client'

import '@/components/documents/library.css'
import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useWorkspace } from '@/lib/workspace'
import { LibraryView } from '@/components/documents/library-view'

function LibraryContent() {
  const { documents, loading } = useWorkspace()
  const params = useSearchParams()
  return <LibraryView documents={documents} loading={loading} autoUpload={params.get('upload') === '1'} />
}

export default function DocumentsPage() {
  return (
    <Suspense>
      <LibraryContent />
    </Suspense>
  )
}
