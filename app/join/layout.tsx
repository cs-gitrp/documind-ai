import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Join', description: 'An invitation to a shared collection.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
