'use client'

import './loose.css'
import { Rise } from './rise'

/** Something isn't where it should be: a cord that has come out of its socket, and what to do about it. */
export function Loose({ title, mark, children, actions }: { title: string; mark?: string; children: React.ReactNode; actions: React.ReactNode }) {
  return (
    <div className="loose relative flex min-h-[calc(100dvh-var(--bar)-57px)] items-center overflow-hidden px-5 py-16 sm:px-10 lg:min-h-[calc(100dvh-var(--bar))]">
      <div className="hero-rules pointer-events-none absolute inset-x-0 top-0 h-[26rem]" aria-hidden="true" />
      {mark && (
        <span className="loose-mark" aria-hidden="true">
          {mark}
        </span>
      )}
      <svg className="loose-cord" viewBox="0 0 240 420" aria-hidden="true">
        <g className="loose-swing">
          <path d="M120 -20 C 118 90, 150 150, 132 236 S 96 300, 118 336" className="loose-shade" />
          <path d="M120 -20 C 118 90, 150 150, 132 236 S 96 300, 118 336" className="loose-line" />
          <path d="M120 -20 C 118 90, 150 150, 132 236 S 96 300, 118 336" className="loose-shine" />
          <g transform="translate(118 336) rotate(-30)">
            <rect x="-9" y="-4" width="18" height="30" rx="6" className="loose-plug" />
            <path d="M-9 6h18M-9 13h18" stroke="#000" strokeOpacity="0.28" strokeWidth="2.5" />
            <rect x="-3.5" y="26" width="7" height="15" rx="2" fill="#8b8680" />
          </g>
        </g>
      </svg>
      <div className="relative mx-auto w-full max-w-[92rem]">
        <div className="max-w-[34rem]">
          <h1 className="page-title">
            <Rise text={title} />
          </h1>
          <div className="mt-5 text-[16px] leading-relaxed text-muted-foreground">{children}</div>
          <div className="mt-8 flex flex-wrap items-center gap-2.5">{actions}</div>
        </div>
      </div>
    </div>
  )
}
