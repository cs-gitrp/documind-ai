import type { Metadata } from 'next'
import Link from 'next/link'
import { Loose } from '@/components/shared/loose'
import { btn } from '@/components/shared/brand'

export const metadata: Metadata = { title: 'Page not found' }

export default function NotFound() {
  return (
    <Loose
      title={'This page\nisn’t *here*'}
      mark="404"
      actions={
        <>
          <Link href="/" className={btn.accent}>
            Back to the start
          </Link>
          <Link href="/documents" className={btn.secondary}>
            Your library
          </Link>
        </>
      }
    >
      <p>The address may be mistyped, or the page may have moved. Nothing of yours is lost.</p>
    </Loose>
  )
}
