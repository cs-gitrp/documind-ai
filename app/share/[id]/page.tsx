import type { Metadata } from 'next'
import { SharedView } from './shared-view'

// A shared conversation is reachable only by its link: keep it out of search engines.
export const metadata: Metadata = {
  title: 'Shared conversation',
  robots: { index: false, follow: false },
}

export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <SharedView id={id} />
}
