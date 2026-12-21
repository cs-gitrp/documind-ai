'use client'

import '@/components/models/models.css'
import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { GithubIcon, btn } from '@/components/shared/brand'
import { Blank, Page, PageTitle } from '@/components/shared/page'
import { Specimen } from '@/components/models/specimen'
import { useReveal } from '@/lib/motion'
import { API_BASE } from '@/lib/api'
import { cn } from '@/lib/utils'

/** M5: one entry of services/data/models.json (written from measured results by training/cards.py). */
interface ModelInfo {
  id: string
  name: string
  role: string
  base: string
  method: string
  status: 'in_use' | 'hybrid' | 'trained' | 'planned'
  languages: string[]
  license: string
  headline: {
    metric: string
    model: number
    baseline: number
    baseline_name: string
    model_name?: string
    difference_ci?: [number, number] | null
  } | null
  facts: string[]
  size_mb: number | null
  hub: { repo: string; revision: string } | null
}

const REPO = 'https://github.com/cs-gitrp/documind-backend/tree/main/training'
const STATUS = {
  in_use: { label: 'In use', className: 'text-success' },
  hybrid: { label: 'In use, with a bigger model beside it', className: 'text-success' },
  trained: { label: 'Trained, but not the default', className: 'text-muted-foreground' },
  planned: { label: 'Planned', className: 'text-muted-foreground' },
} as const

/** F1 scores read as decimals; agreement and precision as percentages. */
function fmt(metric: string, v: number) {
  return /F1/.test(metric) ? v.toFixed(3) : `${(v * 100).toFixed(1)}%`
}

/** The model against what it replaced, as two lanes to the same finish line. */
function Race({ h }: { h: NonNullable<ModelInfo['headline']> }) {
  const ref = useReveal<HTMLDivElement>()
  const lanes = [
    { name: h.model_name ?? 'This model', v: h.model, best: h.model >= h.baseline },
    { name: h.baseline_name, v: h.baseline, best: h.baseline > h.model },
  ]
  return (
    <div ref={ref} className="mt-9">
      <p className="text-[14px] text-muted-foreground">{h.metric}</p>
      <div className="mt-3 space-y-3">
        {lanes.map((l, i) => (
          <div key={l.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-4 gap-y-1.5">
            <span className={cn('text-[15px] first-letter:uppercase', i === 0 ? 'font-medium' : 'text-muted-foreground')}>{l.name}</span>
            <span className={cn('font-display tabular-nums', i === 0 ? 'text-[2.2rem]' : 'text-[1.4rem] text-muted-foreground')}>{fmt(h.metric, l.v)}</span>
            <div className="lane col-span-2" style={{ ['--v' as string]: l.v, ['--lane' as string]: i === 0 ? 'var(--viz-emph)' : 'var(--viz-muted)', ...(i > 0 && { height: '1.1rem' }) }}>
              <span />
            </div>
          </div>
        ))}
      </div>
      {h.difference_ci && (
        <p className="mt-3 text-[13px] text-muted-foreground">
          Better by {h.difference_ci[0].toFixed(2)} to {h.difference_ci[1].toFixed(2)}, with 95% confidence.
        </p>
      )}
    </div>
  )
}

function ModelSpread({ m, n, flip }: { m: ModelInfo; n: number; flip: boolean }) {
  const s = STATUS[m.status] ?? STATUS.planned // a status this page doesn't know yet: shown quietly, never a crash
  const spec: [string, React.ReactNode][] = [
    ['Grown from', <span key="b" className="[overflow-wrap:anywhere]">{m.base}</span>],
    ['By', m.method],
    ['Speaks', m.languages.map((l) => LANGUAGE[l] ?? l).join(', ')],
    ['Licence', m.license],
    ...(m.size_mb ? ([['Weighs', `${m.size_mb} MB`]] as [string, React.ReactNode][]) : []),
    ...(m.hub
      ? ([
          [
            'Get it',
            <a key="h" href={`https://huggingface.co/${m.hub.repo}/tree/${m.hub.revision}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-brand">
              {m.hub.repo} <ArrowUpRight className="size-3.5" />
            </a>,
          ],
        ] as [string, React.ReactNode][])
      : []),
  ]
  return (
    <article className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-[clamp(2.5rem,6vw,7rem)] gap-y-10 border-t border-border py-20 first:border-t-0 first:pt-4 lg:grid-cols-2">
      <div className={cn('lg:sticky lg:top-10', flip && 'lg:order-2')}>
        <Specimen id={m.id} n={n} planned={m.status === 'planned'} />
      </div>
      <div className="min-w-0">
        <p className={cn('text-[14px]', s.className)}>{s.label}</p>
        <h2 className="mt-2 font-display text-[clamp(2rem,1.2rem+2.2vw,3.2rem)]">{m.name}</h2>
        <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-muted-foreground">{m.role}.</p>

        {m.headline ? (
          <Race h={m.headline} />
        ) : (
          <p className="mt-8 max-w-xl text-[15px] leading-relaxed">
            Not trained yet. It goes in only if it beats what’s there now on the benchmark, and both numbers are published either way.
          </p>
        )}

        {m.facts.length > 0 && (
          <ul className="mt-9 space-y-2.5 text-[16px]">
            {m.facts.map((f) => (
              <li key={f} className="flex gap-3.5">
                <span className="mt-[0.7em] h-px w-4 shrink-0 bg-brand" aria-hidden="true" />
                {f}
              </li>
            ))}
          </ul>
        )}

        <dl className="mt-10 divide-y divide-border border-y border-border text-[14px]">
          {spec.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4 py-2.5">
              <dt className="text-muted-foreground">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  )
}

const LANGUAGE: Record<string, string> = { en: 'English', hi: 'Hindi', hinglish: 'Hinglish' }

export default function ModelsPage() {
  const [models, setModels] = useState<ModelInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch(`${API_BASE}/api/eval/models`, { cache: 'no-store' })
      .then((r) =>
        r.ok
          ? r.json()
          : Promise.reject(
              new Error(r.status === 404 ? 'This server doesn’t publish its models summary yet.' : `Models unavailable (${r.status})`),
            ),
      )
      .then(setModels)
      .catch((e) => setError(e.message))
  }, [])

  return (
    <Page>
      <PageTitle
        title={'Small models,\none *job* each'}
        actions={
          <a href={REPO} target="_blank" rel="noopener noreferrer" className={cn(btn.secondary, '!h-11')}>
            <GithubIcon className="size-4" /> How they were trained
          </a>
        }
      >
        DocuMind trained or adapted these to run fast and cheaply beside the big one. Each is measured against what it replaced, and where it loses, that’s here too.
      </PageTitle>

      <div className="mt-20">
        {models ? (
          [...models]
            .sort((a, b) => Number(a.status === 'planned') - Number(b.status === 'planned')) // what works now, then what's next
            .map((m, i) => <ModelSpread key={m.id} m={m} n={i + 1} flip={i % 2 === 1} />)
        ) : error ? (
          <Blank>
            <p className="font-display text-2xl">The models aren’t available</p>
            <p className="mt-2 text-[15px] text-muted-foreground">{error}</p>
          </Blank>
        ) : (
          <div className="grid gap-16 lg:grid-cols-2" aria-busy="true">
            {[0, 1].map((i) => (
              <div key={i} className="h-96 animate-pulse rounded-lg border-[1.5px] border-dashed border-border" style={{ animationDelay: `${i * 150}ms` }} />
            ))}
          </div>
        )}
      </div>
    </Page>
  )
}
