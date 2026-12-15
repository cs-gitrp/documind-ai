'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { GithubIcon, PageHeader } from '@/components/shared/brand'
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
  in_use: { label: 'In use', className: 'border-success/40 text-success' },
  hybrid: { label: 'In use with an LLM', className: 'border-brand/40 text-brand' },
  trained: { label: 'Trained, not the default', className: 'border-border text-foreground' },
  planned: { label: 'Planned', className: 'border-border text-muted-foreground' },
} as const

/** F1 scores read as decimals; agreement and precision as percentages. */
function fmt(metric: string, v: number) {
  return /F1/.test(metric) ? v.toFixed(3) : `${(v * 100).toFixed(1)}%`
}

function ModelCard({ m }: { m: ModelInfo }) {
  const h = m.headline
  const s = STATUS[m.status] ?? STATUS.planned          // a status this page doesn't know yet: shown quietly, never a crash
  return (
    <article className="flex flex-col rounded-xl border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="label-mono">{m.id}</p>
          <h2 className="mt-1 text-lg font-medium">{m.name}</h2>
        </div>
        <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-xs', s.className)}>{s.label}</span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{m.role}</p>

      {h ? (
        <div className="mt-4 rounded-lg border border-border bg-surface/60 p-4">
          <p className="text-xs text-muted-foreground">{h.metric}</p>
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
            <span className="text-3xl font-semibold tracking-[-0.02em] tabular-nums">{fmt(h.metric, h.model)}</span>
            <span className="text-sm text-muted-foreground">{h.model_name ?? 'model'}</span>
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            vs <span className="tabular-nums text-foreground">{fmt(h.metric, h.baseline)}</span> {h.baseline_name}
            {h.difference_ci && (
              <span className="ml-1 font-mono text-xs">
                (difference 95% CI {h.difference_ci[0] >= 0 ? '+' : ''}
                {h.difference_ci[0].toFixed(2)} to +{h.difference_ci[1].toFixed(2)})
              </span>
            )}
          </p>
        </div>
      ) : (
        <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          Not trained yet. It ships only if it beats the current model on the retrieval benchmark; both numbers will be
          published either way.
        </p>
      )}

      {m.facts.length > 0 && (
        <ul className="mt-4 space-y-1.5 text-sm">
          {m.facts.map((f) => (
            <li key={f} className="flex gap-2">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground" aria-hidden="true" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-auto pt-5">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border pt-4 text-xs [&>div]:min-w-0">
        <div className="col-span-2">
          <dt className="text-muted-foreground">Base and method</dt>
          <dd className="mt-0.5 truncate" title={`${m.base} · ${m.method}`}>
            <span className="font-mono">{m.base}</span> · {m.method}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Languages</dt>
          <dd className="mt-0.5">{m.languages.join(', ')}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Licence · size</dt>
          <dd className="mt-0.5">
            {m.license}
            {m.size_mb ? ` · ${m.size_mb} MB` : ''}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-muted-foreground">Model card</dt>
          <dd className="mt-0.5">
            {m.hub ? (
              <a
                href={`https://huggingface.co/${m.hub.repo}/tree/${m.hub.revision}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono hover:underline"
              >
                {m.hub.repo} <ArrowUpRight className="size-3" />
              </a>
            ) : (
              <span className="text-muted-foreground">{m.status === 'planned' ? '·' : 'Not published yet'}</span>
            )}
          </dd>
        </div>
      </dl>
      </div>
    </article>
  )
}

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
    <div className="mx-auto w-full max-w-6xl space-y-8 px-5 py-8 sm:px-8 sm:py-10">
      <PageHeader
        eyebrow="Learn"
        title="Models"
        description="The small models DocuMind trained or adapted, each measured against what it replaces. Numbers come from the evaluation results in the repository, never typed by hand."
        actions={
          <a
            href={REPO}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-muted"
          >
            <GithubIcon className="size-4" /> Training code
          </a>
        }
      />
      {models ? (
        <div className="grid gap-4 md:grid-cols-2">
          {models.map((m) => (
            <ModelCard key={m.id} m={m} />
          ))}
        </div>
      ) : error ? (
        <p className="rounded-lg border border-border p-6 text-sm text-muted-foreground">{error}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-80 animate-pulse rounded-xl border border-border bg-muted/40" />
          ))}
        </div>
      )}
    </div>
  )
}
