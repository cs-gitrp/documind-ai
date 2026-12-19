'use client'

import { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useWorkspace } from '@/lib/workspace'
import { LibraryView } from '@/components/documents/library-view'

function LibraryContent() {
  const { documents, loading } = useWorkspace()
  const params = useSearchParams()
  const router = useRouter()
  return <LibraryView documents={documents} loading={loading} autoUpload={params.get('upload') === '1'} openTray={params.has('add')} onOpened={() => router.replace('/documents', { scroll: false })} />
}

export default function DocumentsPage() {
  return (
    <Suspense>
      <LibraryContent />
    </Suspense>
  )
}
