import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'How it works, inside',
  description: 'DocuMind taken apart: hybrid search, reranking, claim checking, the agent, the model router, connectors, injection defense and the queue, each measured.',
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
