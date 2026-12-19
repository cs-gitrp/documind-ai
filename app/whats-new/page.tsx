import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Page, PageTitle } from '@/components/shared/page'
import { MarkSeen, ReportLink } from '@/components/layout/news'
import { COMING, NEWS } from '@/lib/whats-new'

export const metadata: Metadata = { title: 'What’s new', description: 'What’s changed in DocuMind.' }

const Stars = ({ text }: { text: string }) => text.split('*').map((t, i) => (i % 2 ? <em key={i} className="accent-word">{t}</em> : t))

export default function WhatsNewPage() {
  return (
    <Page>
      <MarkSeen />
      <PageTitle title={'What’s *new*'}>DocuMind changes often. Here’s what you’ll notice.</PageTitle>

      <div className="mt-[clamp(3rem,8vh,6rem)] grid items-start gap-x-[clamp(2.5rem,6vw,7rem)] gap-y-20 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <ol>
          {NEWS.map((n, i) => (
            <li key={n.id} className="border-t border-border py-12 first:border-t-0 first:pt-0">
              <p className="text-[14px] text-muted-foreground">
                {n.when}
                {i === 0 && <span className="ml-3 rounded-[3px] bg-highlight px-1.5 py-0.5 text-[13px] font-medium text-foreground">Latest</span>}
              </p>
              <h2 className="mt-2 font-display text-[clamp(1.9rem,1.2rem+2vw,3.1rem)]">
                <Stars text={n.title} />
              </h2>
              <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-muted-foreground">{n.text}</p>
              {n.points && (
                <ul className="mt-8 max-w-2xl">
                  {n.points.map((p) => {
                    const row = (
                      <>
                        <span className="flex-1 text-[16px] font-medium sm:w-44 sm:flex-none">{p.what}</span>
                        <span className="order-last min-w-0 basis-full text-[15px] leading-relaxed text-muted-foreground sm:order-none sm:flex-1 sm:basis-0">{p.text}</span>
                        {p.href && <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-brand" aria-hidden="true" />}
                      </>
                    )
                    const cls = 'flex flex-wrap items-start gap-x-6 gap-y-0.5 border-t border-border py-3.5 sm:flex-nowrap'
                    return <li key={p.what}>{p.href ? <Link href={p.href} className={`group ${cls}`}>{row}</Link> : <span className={cls}>{row}</span>}</li>
                  })}
                </ul>
              )}
            </li>
          ))}
        </ol>

        <aside className="xl:sticky xl:top-10" aria-label="In the works">
          <div className="rounded-[26px] bg-surface/70 p-7">
            <h2 className="font-display text-[1.7rem]">
              In the <em className="accent-word">works</em>
            </h2>
            <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">What you can do today, getting easier.</p>
            <ul className="mt-5 space-y-5">
              {COMING.map((c) => (
                <li key={c.what}>
                  <p className="text-[15.5px] font-medium">{c.what}</p>
                  <p className="mt-0.5 text-[14.5px] leading-relaxed text-muted-foreground">{c.text}</p>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-6 px-7 text-[14.5px] leading-relaxed text-muted-foreground">
            Something wrong, or something missing? <ReportLink className="font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-brand">Tell us</ReportLink>.
          </p>
        </aside>
      </div>
    </Page>
  )
}
