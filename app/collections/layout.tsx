import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Collections', description: 'Folders of documents you can ask as one.' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
