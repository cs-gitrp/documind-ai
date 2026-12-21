import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Connectors', description: 'Plug your apps into DocuMind.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
