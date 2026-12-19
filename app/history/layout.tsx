import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'History', description: 'Every conversation you’ve had with your documents.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
