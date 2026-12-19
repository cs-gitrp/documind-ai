import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Library', description: 'Everything you’ve added to DocuMind, and a search through all of it.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
