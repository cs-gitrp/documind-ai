import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Settings', description: 'How DocuMind answers, what it may see, and how it looks.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
