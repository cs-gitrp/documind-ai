'use client'

import '@/components/extension/extension.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Share2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useReveal } from '@/lib/motion'
import { Kbd, btn } from '@/components/shared/brand'
import { Rise } from '@/components/shared/rise'
import { Margin, Passage, type Ask, type MarginHandle } from '@/components/extension/margin'
import { Pegged, Threaded, Tile } from '@/components/extension/figures'
import { Get, GetButtons } from '@/components/extension/get'
import { ExtensionPairing } from '@/components/settings/extension-pairing'

/** What the panel can be asked here. Every sentence is on this page, under the number it cites. */
const ASKS: Ask[] = [
  { q: 'What can it read?', a: [{ t: 'Web pages, PDFs and YouTube videos. Scanned PDFs are read too, and a video comes in as its transcript.', n: 1 }] },
  { q: 'Does it read everything I open?', a: [{ t: 'No. It reads a page only when you press something.', n: 4 }, { t: 'You can also choose which sites the tile appears on.', n: 3 }] },
  { q: 'What happens when I press a number?', a: [{ t: 'The line it came from lights up on the page itself, as this one is about to.', n: 2 }] },
  { q: 'Is it the same library as here?', a: [{ t: 'It can be. Type one short code and the extension and the website share everything you’ve added.', n: 5 }] },
]
/** which question each of the tile's quick actions asks here */
const ACTS = [0, 2]

function Part({ n, title, children, figure, flip }: { n: number; title: string; children: React.ReactNode; figure: React.ReactNode; flip?: boolean }) {
  const ref = useReveal<HTMLElement>()
  return (
    <section ref={ref} className={cn('part reveal', flip && 'part-flip')} aria-labelledby={`part-${n}`}>
      <div className="part-text">
        <span className="part-n" aria-hidden="true">{n}</span>
        <h2 id={`part-${n}`}><Rise text={title} /></h2>
        <p>{children}</p>
      </div>
      <div className="part-figure">{figure}</div>
    </section>
  )
}

/** On a phone: it can't be installed there, so hand the page to the computer. */
function SendToComputer() {
  const [can, setCan] = useState(false)
  useEffect(() => setCan('share' in navigator), [])
  if (!can) return null
  return (
    <button type="button" className={cn(btn.secondary, 'h-12 px-6 text-[15px] lg:hidden')} onClick={() => navigator.share({ title: 'DocuMind for your browser', url: `${location.origin}/extension` }).catch(() => {})}>
      <Share2 /> Send this to your computer
    </button>
  )
}

/** The extension's own page, with the extension beside it: this page is the one being read. */
export default function ExtensionPage() {
  const [lit, setLit] = useState<number | null>(null)
  const panel = useRef<MarginHandle>(null)
  const cite = useCallback((n: number | null) => setLit(n), [])
  const act = (i: number) => panel.current?.ask(ACTS[i])

  return (
    <div className="ext">
      <div className="ext-page">
        <div className="hero-rules pointer-events-none absolute inset-x-0 top-0 h-[26rem]" aria-hidden="true" />
        <header className="ext-hero">
          <h1 className="font-display text-[clamp(2.8rem,0.7rem+7.1vw,9rem)] !leading-[0.92]"><Rise text={'Every page\ngets a *margin*'} /></h1>
          <p className="mt-7 max-w-[35rem] text-[clamp(16px,0.95rem+0.3vw,19px)] leading-relaxed text-muted-foreground">
            The DocuMind extension sits beside whatever you’re reading and answers from it. It’s beside this page now. <span className="max-lg:hidden">Drag its plug in, and ask.</span><span className="lg:hidden">Press Add this page, and ask.</span>
          </p>
          <GetButtons className="mt-8" />
          <div className="mt-2.5"><SendToComputer /></div>
        </header>

        <div className="ext-parts">
          <Part n={1} title={'Add what’s *open*'} figure={<Pegged />}>
            <Passage n={1} lit={lit}>Add the web page, PDF or YouTube video you’re on with one press, or by dragging the plug in. Scanned PDFs are read too, and a video comes in as its transcript.</Passage>
          </Part>
          <Part n={2} title={'See the *line*'} flip figure={<Threaded />}>
            Every answer carries numbers. <Passage n={2} lit={lit}>Press one and the line it came from lights up on the page itself. On a video, it plays from that moment.</Passage>
          </Part>
          <Part n={3} title={'Keep a tile *handy*'} figure={<Tile onAct={act} />}>
            <Passage n={3} lit={lit}>Switch on a small tile for the sites you choose.</Passage> Drag it where you like, then point at it for quick actions. This one works: try it.
          </Part>
          <section className="part-own" aria-labelledby="part-4">
            <span className="part-n" aria-hidden="true">4</span>
            <h2 id="part-4">
              <Passage n={4} lit={lit}>It reads a page only when you press something.</Passage>
            </h2>
            <p>Nothing runs in the background. It keeps no browsing history, uses no cookies and needs no account. What you add is deleted after 7 days.</p>
          </section>
        </div>

        <Get>
          <div className="link-up">
            <div>
              <span className="part-n" aria-hidden="true">5</span>
              <h3>Then make it one library</h3>
              <p><Passage n={5} lit={lit}>Type one short code in the extension, and it shares a library with this website. What you add in one is there in the other.</Passage></p>
              <p className="mt-4 text-[14px]"><Kbd>Alt</Kbd> <Kbd>Shift</Kbd> <Kbd>D</Kbd> <span className="ml-1.5 text-muted-foreground">opens it from anywhere</span></p>
            </div>
            <ExtensionPairing sheet />
          </div>
        </Get>
      </div>

      <aside className="ext-dock">
        <Margin ref={panel} host="this page" title="Every page gets a margin" asks={ASKS} onCite={cite} heading="Ask this page *anything* on it" hint="A demo, on this page" />
      </aside>
    </div>
  )
}
