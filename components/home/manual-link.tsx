'use client'

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { useReveal } from '@/lib/motion'
import { Rise } from '@/components/shared/rise'

/** The way into the Inside page: the workshop manual itself, lying on the desk, punched and a little crooked. */
export function ManualLink() {
  const ref = useReveal<HTMLElement>()
  return (
    <section ref={ref} aria-labelledby="manual-link" className="reveal mx-auto w-full max-w-[86rem] px-5 pb-28 sm:px-10">
      <Link href="/inside" className="manual-cover sheet group">
        <span className="manual-cover-spine" aria-hidden="true" />
        <span className="manual-cover-body">
          <span className="label-mono">The workshop manual</span>
          <span id="manual-link" className="manual-cover-title">
            <Rise text={'How DocuMind works,\n*inside*.'} />
          </span>
          <span className="manual-cover-lede">
            Ten chapters, every part taken apart: hybrid search, the reranker, claim checking, the agent, the model router, the guard and the queue. Each figure works, and each number links to the code it came from.
          </span>
          <span className="manual-cover-open">
            Open the manual <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
          </span>
        </span>
        <span className="manual-cover-folio label-mono" aria-hidden="true">
          10 chapters · 25 plates
        </span>
      </Link>
    </section>
  )
}
