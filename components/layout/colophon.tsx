'use client'

import './colophon.css'
import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Mail } from 'lucide-react'
import { toast } from 'sonner'
import { GithubIcon } from '@/components/shared/brand'
import { usePrefersReducedMotion, useReveal } from '@/lib/motion'
import { ReportLink } from './news'

/** The pages that end with the colophon: the ones you read, not the ones you work in. */
export const COLOPHON_PAGES = new Set(['/', '/extension', '/connectors', '/benchmarks', '/inside', '/models', '/whats-new', '/privacy', '/terms'])

const GITHUB = 'https://github.com/cs-gitrp'
const LINKEDIN = 'https://www.linkedin.com/in/chandan-singh-a23563304/'
// kept out of the page's text so address scrapers don't find it; put together only when someone asks for it
const MAIL = [109, 111, 99, 46, 108, 105, 97, 109, 103, 64, 52, 57, 50, 97, 116, 97, 100, 115, 99]

function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
    </svg>
  )
}

/**
 * The last page of the book: who made it, signed in ink. The name is written as you scroll to it, the way a pen
 * crosses the paper, and ink stays written: scrolling back up doesn't take it away.
 */
export function Colophon() {
  const reveal = useReveal<HTMLParagraphElement>()
  return (
    <footer className="colophon" aria-labelledby="colophon-title">
      <div className="colophon-page">
        <div className="colophon-made">
          <p className="label-mono">Colophon</p>
          <h2 id="colophon-title" className="colophon-title">
            Nothing here is <span className="accent-word">accidental.</span>
          </h2>
          <p ref={reveal} className="colophon-lede">
            Designed, written, measured and refined, <span className="colophon-mark">end to end</span>, until every part belonged.
          </p>
          <div className="colophon-ways" aria-label="Find Chandan">
            <a className="way" href={GITHUB} target="_blank" rel="noopener noreferrer me" aria-label="GitHub">
              <GithubIcon className="way-icon" />
              <span className="way-label">GitHub</span>
            </a>
            <a className="way" href={LINKEDIN} target="_blank" rel="noopener noreferrer me" aria-label="LinkedIn">
              <LinkedinIcon className="way-icon" />
              <span className="way-label">LinkedIn</span>
            </a>
            <MailWay />
          </div>
        </div>

        <div className="colophon-sign">
          <p className="colophon-thanks">This page ends here. The curiosity doesn’t.</p>
          <Signature />
          <p className="label-mono colophon-signed">
            <span>Chandan Singh</span>
            <span>Thanks for reading</span>
          </p>
        </div>
      </div>

      <div className="colophon-foot">
        <p>© 2026 Chandan Singh. All rights reserved.</p>
        <nav aria-label="About DocuMind" className="colophon-links">
          <a href="https://github.com/cs-gitrp/documind-AI" target="_blank" rel="noopener noreferrer">
            Source <ArrowUpRight />
          </a>
          <Link href="/extension">Get the extension</Link>
          <Link href="/whats-new">What’s new</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <ReportLink>
            Report a problem <ArrowUpRight />
          </ReportLink>
        </nav>
        <p className="colophon-type">
          Set in <span className="type-geist">Geist</span> and <span className="type-news">Newsreader</span>. Signed in <span className="type-sign">Herr Von Muellerhoff</span>.
        </p>
      </div>
    </footer>
  )
}

/** Email: copied, since many computers have no mail app to open; the mail app is one more press away. */
function MailWay() {
  const take = () => {
    const to = String.fromCharCode(...[...MAIL].reverse())
    const open = () => (window.location.href = `mailto:${to}?subject=${encodeURIComponent('About DocuMind')}`)
    if (!navigator.clipboard) return open()
    navigator.clipboard.writeText(to).then(
      () => toast('Email address copied', { description: to, action: { label: 'Open mail', onClick: open } }),
      open,
    )
  }
  return (
    <button type="button" className="way" onClick={take} aria-label="Email: copy the address">
      <Mail className="way-icon" />
      <span className="way-label">Email</span>
    </button>
  )
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))

/** "Chandan Singh" in ink: a ragged wet edge crosses the name, then the pen sweeps under it and lifts with a dot. */
function Signature() {
  const id = useId().replace(/:/g, '')
  const svg = useRef<SVGSVGElement>(null)
  const name = useRef<SVGTextElement>(null)
  const reduced = usePrefersReducedMotion()
  const [box, setBox] = useState({ x: 0, y: 0, w: 560, h: 150 })
  const [p, setP] = useState(0)

  // the viewBox hugs the name once the script font has arrived, so the swash sits right under it
  useEffect(() => {
    let live = true
    document.fonts.ready.then(() => {
      const b = name.current?.getBBox()
      if (live && b && b.width) setBox({ x: b.x, y: b.y, w: b.width, h: b.height })
    })
    return () => {
      live = false
    }
  }, [])

  // how far down the page you've come decides how much is written; the pen follows at its own pace, never backwards
  useEffect(() => {
    if (reduced) {
      setP(1)
      return
    }
    const el = svg.current
    const scroller = document.getElementById('main')
    if (!el || !scroller) return
    let target = 0
    let at = 0
    let raf = 0
    let last = 0
    const read = () => {
      const r = el.getBoundingClientRect()
      const room = scroller.getBoundingClientRect()
      // starts as the name clears the bottom edge, done once all of it sits a little above it: on any screen
      // height, the whole signature gets written while it's in view
      target = Math.max(target, clamp((room.bottom - r.top) / (r.height + room.height * 0.12)))
      if (!raf && at < target) raf = requestAnimationFrame(step)
    }
    const step = (t: number) => {
      const dt = last ? Math.min(64, t - last) : 16
      last = t
      // a steady pen: about 1.6 s for the whole signature, easing as it catches up
      at = Math.min(target, at + Math.max(dt / 1600, (target - at) * (1 - Math.exp(-dt / 220))))
      setP(at)
      if (at < target) raf = requestAnimationFrame(step)
      else {
        raf = 0
        last = 0
      }
    }
    read()
    scroller.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', read)
    return () => {
      scroller.removeEventListener('scroll', read)
      window.removeEventListener('resize', read)
      cancelAnimationFrame(raf)
    }
  }, [reduced])

  const write = clamp(p / 0.76)
  const sweep = clamp((p - 0.7) / 0.26)
  const pad = 40
  const left = box.x - pad
  const span = box.w + pad * 2
  const base = box.y + box.h * 0.9
  const end = box.x + box.w

  return (
    <svg
      ref={svg}
      className="signature"
      viewBox={`${left} ${box.y - 6} ${span} ${box.h + 40}`}
      role="img"
      aria-label="Signed, Chandan Singh"
      data-done={sweep >= 1 ? '' : undefined}
    >
      <defs>
        {/* the wet edge of the ink: soaked into the paper unevenly, never a straight wipe */}
        <filter id={`${id}-wet`} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045 0.09" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="34" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <mask id={`${id}-ink`} maskUnits="userSpaceOnUse" x={left} y={box.y - 40} width={span} height={box.h + 120}>
          <rect x={left - 40} y={box.y - 40} width={Math.max(0, write * (span + 40))} height={box.h + 120} fill="#fff" filter={`url(#${id}-wet)`} />
        </mask>
      </defs>
      <text ref={name} className="signature-name" x="0" y="110" mask={write >= 1 ? undefined : `url(#${id}-ink)`}>
        Chandan Singh
      </text>
      <path
        className="signature-swash"
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={1 - sweep}
        d={`M${box.x + box.w * 0.03} ${base + 16} C ${box.x + box.w * 0.32} ${base + 6}, ${box.x + box.w * 0.7} ${base - 2}, ${end + 30} ${base - 14}`}
      />
      {/* the full stop after the name: the pen lifts */}
      <circle className="signature-dot" cx={end - 8} cy={106} r="4.6" />
    </svg>
  )
}
