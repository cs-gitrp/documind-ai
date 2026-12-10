'use client'

import { useState } from 'react'
import { Check, ChevronDown, CircleHelp, CircleSlash, MinusCircle, ShieldCheck, SplitSquareHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AgentStep, CheckedClaim } from '@/lib/types'

function describe(step: AgentStep): { title: string; detail?: string } {
  switch (step.name) {
    case 'plan': {
      const n = step.sub_questions?.length ?? 1
      return n > 1 ? { title: `Split the question into ${n} parts`, detail: step.sub_questions?.join(' · ') } : { title: 'Planned one search' }
    }
    case 'retrieve':
      return {
        title: `Searched “${step.query}”`,
        detail: `${step.passages ?? 0} passages · best match ${Math.round((step.best_score ?? 0) * 100)}%`,
      }
    case 'grade':
      return step.weak && step.weak.length
        ? { title: `Weak evidence for ${step.weak.length} part${step.weak.length > 1 ? 's' : ''}`, detail: 'Trying a better search' }
        : { title: 'Evidence looks strong' }
    case 'rewrite':
      return { title: 'Rewrote the search', detail: `“${step.from}” → “${step.to}”` }
    case 'answer':
      return { title: `Writing from ${step.passages ?? 0} passages` }
    case 'verify':
      return { title: 'Checking each claim against the passages' }
  }
}

/** Live timeline of the agent's graph steps; collapses to a summary when done. */
export function AgentTrace({ steps, live }: { steps: AgentStep[]; live: boolean }) {
  const [open, setOpen] = useState(false)
  if (!steps.length) return null
  const expanded = live || open
  const searches = steps.filter((s) => s.name === 'retrieve').length
  const rewrites = steps.filter((s) => s.name === 'rewrite').length
  const parts = steps.find((s) => s.name === 'plan')?.sub_questions?.length ?? 1

  return (
    <div className="mb-3">
      {!live && (
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          aria-expanded={open}
        >
          <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
          Agent trace · {parts > 1 ? `${parts} parts, ` : ''}
          {searches} search{searches === 1 ? '' : 'es'}
          {rewrites ? `, ${rewrites} rewrite` : ''}
        </button>
      )}
      {expanded && (
        <ol className={cn('relative space-y-2 border-l border-border pl-4', !live && 'mt-2')}>
          {steps.map((s, i) => {
            const d = describe(s)
            const current = live && i === steps.length - 1
            return (
              <li key={i} className="relative animate-in fade-in-0 slide-in-from-left-1 duration-300">
                <span
                  className={cn(
                    'absolute -left-[21px] top-1.5 size-2 rounded-full ring-2 ring-background',
                    current ? 'bg-brand pulse-text' : s.name === 'grade' && s.weak?.length ? 'bg-warning' : 'bg-muted-foreground/50',
                  )}
                />
                <p className={cn('text-[12.5px]', current ? 'text-foreground' : 'text-muted-foreground')}>{d.title}</p>
                {d.detail && <p className="truncate text-[11px] text-muted-foreground/80">{d.detail}</p>}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

const VERDICT = {
  yes: { label: 'Verified', icon: Check, cls: 'text-success' },
  partial: { label: 'Partly supported', icon: SplitSquareHorizontal, cls: 'text-warning' },
  no: { label: 'Not supported', icon: CircleSlash, cls: 'text-destructive' },
  'n/a': { label: 'Not in document', icon: MinusCircle, cls: 'text-muted-foreground' },
  unverified: { label: 'Not checked', icon: CircleHelp, cls: 'text-muted-foreground' },
} as const

/** The agent's claim-level self-check: summary chip, expandable to every claim with its quote. */
export function SelfCheck({ claims, pending }: { claims: CheckedClaim[] | null | undefined; pending: boolean }) {
  const [open, setOpen] = useState(false)
  if (pending && claims === undefined) {
    return (
      <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-3.5 pulse-text" /> Checking claims…
      </p>
    )
  }
  if (claims === undefined) return null
  if (claims === null) {
    return <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" /> Self-check unavailable for this answer</p>
  }
  if (!claims.length) return null

  const count = (k: CheckedClaim['supported']) => claims.filter((c) => c.supported === k).length
  const yes = count('yes')
  const partial = count('partial')
  const no = count('no')
  const na = count('n/a')
  const unchecked = count('unverified')
  const factual = yes + partial + no
  const byModel = claims.filter((c) => c.checker === 'model').length
  const byLlm = claims.filter((c) => c.checker === 'llm').length

  return (
    <div className="mt-3">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn(
          'inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-2.5 py-1 text-xs transition-colors',
          no ? 'border-destructive/30' : 'border-border',
          'hover:bg-surface',
        )}
      >
        <ShieldCheck className={cn('size-3.5', no ? 'text-destructive' : partial ? 'text-warning' : 'text-success')} />
        <span className="font-medium text-foreground">Self-check</span>
        <span className="text-muted-foreground">
          {yes}/{factual} verified
          {partial ? ` · ${partial} partial` : ''}
          {no ? ` · ${no} unsupported` : ''}
          {na ? ` · ${na} not in document` : ''}
          {unchecked ? ` · ${unchecked} not checked` : ''}
        </span>
        <ChevronDown className={cn('size-3 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="mt-2 space-y-2 rounded-lg border border-border bg-surface/60 p-3 animate-in fade-in-0 slide-in-from-top-1">
          {claims.map((c, i) => {
            const v = VERDICT[c.supported] ?? VERDICT.no
            return (
              <li key={i} className="flex gap-2.5 text-[12.5px]">
                <v.icon className={cn('mt-0.5 size-3.5 shrink-0', v.cls)} aria-hidden="true" />
                <div className="min-w-0">
                  <p>
                    <span className={cn('mr-1.5 font-medium', v.cls)}>{v.label}</span>
                    <span className="text-foreground/90">{c.text}</span>
                  </p>
                  {c.evidence && c.evidence_verified && (
                    <p className="mt-0.5 text-muted-foreground">
                      <span className="mark-highlight text-foreground/80">“{c.evidence}”</span>
                    </p>
                  )}
                  {c.supported_raw && <p className="mt-0.5 text-[11px] text-muted-foreground">The checker’s quote wasn’t found in the passages, so this counts as unsupported.</p>}
                </div>
              </li>
            )
          })}
          <li className="pt-1 text-[11px] text-muted-foreground">
            Every verified claim comes with a quote that was found word for word in the retrieved passages.
            {byModel + byLlm > 0 &&
              ` Checked by DocuMind’s verifier model (${byModel})${byLlm ? ` and the language model, for the ones the model wasn’t sure about (${byLlm})` : ''}.`}
          </li>
        </ul>
      )}
    </div>
  )
}
