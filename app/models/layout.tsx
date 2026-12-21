import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Models', description: 'The small models DocuMind trained, and how they compare.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
