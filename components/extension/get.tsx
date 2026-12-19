'use client'

import { useState } from 'react'
import { ArrowUpRight, Check, Copy, Download } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CHROMIUM_ZIP, EDGE_STORE, EXTENSION_VERSION, FIREFOX_ZIP } from '@/lib/extension'
import { btn } from '@/components/shared/brand'
import { MarkerRow } from '@/components/shared/marker'
import { Rise } from '@/components/shared/rise'

/** Both ways in, side by side for everyone: the store, and the ZIP. */
export function GetButtons({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2.5', className)}>
      <a href={EDGE_STORE} target="_blank" rel="noopener noreferrer" className={cn(btn.accent, 'h-12 px-6 text-[15px]')}>
        Get it for Edge <ArrowUpRight />
      </a>
      <a href={CHROMIUM_ZIP} className={cn(btn.secondary, 'h-12 px-6 text-[15px]')}>
        <Download /> ZIP for Chrome and Brave
      </a>
    </div>
  )
}

const BROWSERS = [
  { name: 'Chrome', at: 'chrome://extensions' },
  { name: 'Brave', at: 'brave://extensions' },
  { name: 'Edge', at: 'edge://extensions' },
] as const

/** An address a page isn't allowed to open, so it's one press to copy. */
function Address({ at }: { at: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () =>
    navigator.clipboard.writeText(at).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    }, () => {})
  return (
    <button type="button" onClick={copy} className="get-address" aria-label={`Copy ${at}`}>
      <span>{at}</span>
      {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      <span className="sr-only" role="status">{copied ? 'Copied' : ''}</span>
    </button>
  )
}

/** Where to get it: the store's way and the ZIP's way, as two sheets on the desk. */
export function Get({ children }: { children?: React.ReactNode }) {
  const [browser, setBrowser] = useState<(typeof BROWSERS)[number]>(BROWSERS[0])
  return (
    <section id="get" aria-labelledby="get-title" className="scroll-mt-8 pt-[clamp(5rem,11vw,9rem)]">
      <h2 id="get-title" className="page-title"><Rise text={'Two ways *in*'} /></h2>
      <p className="mt-4 max-w-[34rem] text-[15px] leading-relaxed text-muted-foreground">The same extension either way, version {EXTENSION_VERSION}. It’s free, and you don’t need an account.</p>

      <div className="get-pair mt-10">
        <article className="get-edge">
          <p className="text-[14px] font-medium opacity-85">Microsoft Edge</p>
          <h3>From the store, in one press</h3>
          <p className="mt-3 max-w-[22rem] text-[15px] leading-relaxed opacity-90">Microsoft has checked it, and it keeps itself up to date.</p>
          <a href={EDGE_STORE} target="_blank" rel="noopener noreferrer" className="get-edge-go">
            Get it for Edge <ArrowUpRight className="size-4" />
          </a>
        </article>

        <article className="get-zip">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div>
              <p className="text-[14px] font-medium text-muted-foreground">Chrome, Brave and other Chromium browsers</p>
              <h3>From the ZIP, in about a minute</h3>
            </div>
            <a href={CHROMIUM_ZIP} className={cn(btn.primary, 'h-11 px-5 text-[15px]')}><Download /> Download the ZIP</a>
          </div>
          <MarkerRow role="radiogroup" aria-label="Your browser" className="-ml-2.5 mt-6 flex">
            {BROWSERS.map((b) => (
              <button key={b.name} type="button" role="radio" aria-checked={b === browser} onClick={() => setBrowser(b)} className={cn('px-2.5 py-1 text-[14px] transition-colors', b === browser ? 'font-medium' : 'text-muted-foreground hover:text-foreground')}>{b.name}</button>
            ))}
          </MarkerRow>
          <ol className="get-steps">
            <li>
              <span className="get-fig" aria-hidden="true"><span className="fig-zip"><i /><i /></span></span>
              <span><b>Unzip it</b> into a folder you’ll keep. {browser.name} reads it from there.</span>
            </li>
            <li>
              <span className="get-fig" aria-hidden="true"><span className="fig-switch"><i /></span></span>
              <span><b>Open</b> <Address at={browser.at} /> and switch on <b>Developer mode</b>.</span>
            </li>
            <li>
              <span className="get-fig" aria-hidden="true"><span className="fig-load"><i /></span></span>
              <span>Press <b>Load unpacked</b> and choose that folder.</span>
            </li>
          </ol>
        </article>
      </div>
      <p className="mt-5 max-w-[46rem] text-[14px] leading-relaxed text-muted-foreground">
        It needs a side panel: version 116 or newer. The ZIP doesn’t update itself; the newest one is always here. On Firefox 140 or newer you can{' '}
        <a href={FIREFOX_ZIP} className="text-foreground underline decoration-border underline-offset-4 hover:decoration-brand">try it from this ZIP</a>, but Firefox forgets it when it closes.
      </p>
      {children}
    </section>
  )
}
