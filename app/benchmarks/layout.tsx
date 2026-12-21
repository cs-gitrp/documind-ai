import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Benchmarks', description: 'How well DocuMind finds the right line, measured.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
