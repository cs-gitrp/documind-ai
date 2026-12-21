import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Connect an assistant', description: 'Let an assistant read your library.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
