import { Suspense } from 'react'
import type { Metadata } from 'next'
import ChatContent from './chat-content'

export const metadata: Metadata = { title: 'Ask' }

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center">
          <div className="size-6 animate-spin rounded-full border-2 border-ink/70 border-t-transparent" />
        </div>
      }
    >
      <ChatContent />
    </Suspense>
  )
}
