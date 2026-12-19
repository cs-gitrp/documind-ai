'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { useReveal } from '@/lib/motion'
import { Rise } from '@/components/shared/rise'
import { Margin, Passage, type Ask } from '@/components/extension/margin'
import { GetButtons } from '@/components/extension/get'

/** A page someone might be reading, and what the panel says about it: each answer is on the sheet, under its number. */
const ASKS: Ask[] = [
  { q: 'Will a hard fig ripen at home?', a: [{ t: 'No. It stops ripening when it’s picked, so a hard one stays hard.', n: 1 }] },
  { q: 'How do I choose a good one?', a: [{ t: 'Look for one that gives a little when you press it. A split skin is a good sign.', n: 2 }] },
  { q: 'How long will they keep?', a: [{ t: 'About two days, in the fridge and not touching.', n: 3 }] },
]

/** The extension, on the home page: a sheet you're reading, and DocuMind arriving in its margin. */
export function Beside() {
  const [lit, setLit] = useState<number | null>(null)
  const cite = useCallback((n: number | null) => setLit(n), [])
  const head = useReveal<HTMLDivElement>()
  const desk = useReveal<HTMLDivElement>({ threshold: 0.3 })
  return (
    <section aria-labelledby="beside" className="beside">
      <div ref={head} className="reveal beside-head">
        <h2 id="beside" className="font-display text-[clamp(2.6rem,1.3rem+4.6vw,5.6rem)] !leading-[0.96]">
          <Rise text={'It reads\n*beside* you'} />
        </h2>
        <div>
          <p className="max-w-[30rem] text-[clamp(15.5px,0.9rem+0.25vw,18px)] leading-relaxed text-muted-foreground">
            Put DocuMind in your browser and it sits next to any web page, PDF or YouTube video. Ask, and the line lights up right where you’re reading.
          </p>
          <GetButtons className="mt-6" />
          <Link href="/extension" className="group mt-5 inline-flex items-center gap-2 text-[15px] font-medium hover:text-brand">
            See everything it does <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>

      <div ref={desk} className="beside-desk">
        <article className="beside-sheet sheet" aria-label="A page you might be reading">
          <p className="beside-from">From a page you’re reading</p>
          <h3>How to buy a fig</h3>
          <p><Passage n={1} lit={lit} follow={false}>A fig stops ripening the moment it leaves the tree, so a hard one on the shelf will stay hard.</Passage> That’s why the good ones are never the neat ones.</p>
          <p><Passage n={2} lit={lit} follow={false}>Choose one that gives a little when you press it and droops at the neck. A split in the skin is a good sign: the fruit is full.</Passage> Colour tells you the kind of fig, and nothing about whether it’s ready.</p>
          <p><Passage n={3} lit={lit} follow={false}>They don’t keep. Lay them on a plate in the fridge, not touching, and eat them within two days.</Passage> Let them warm up first. A cold fig tastes of very little.</p>
        </article>
        <Margin className="beside-margin" host="a page you’re reading" title="How to buy a fig" asks={ASKS} onCite={cite} play heading="Ask it *anything*" hint="Try it here" />
      </div>
    </section>
  )
}
