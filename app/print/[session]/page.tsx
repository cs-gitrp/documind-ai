import type { Metadata } from 'next'
import { PrintView } from './print-view'

export const metadata: Metadata = { title: 'Print conversation', robots: { index: false, follow: false } }

export default async function PrintPage({ params }: { params: Promise<{ session: string }> }) {
  const { session } = await params
  return <PrintView sessionId={session} />
}
