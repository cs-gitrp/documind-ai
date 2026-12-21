'use client'

import { useEffect, useRef, useState } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePrefersReducedMotion } from '@/lib/motion'
import { Knob, Plate, useOnScreen } from './kit'

const NODES = [
  { key: 'plan', what: 'Splits the question into up to 3 sub-questions.' },
  { key: 'retrieve', what: 'Searches each one: hybrid, then reranked.' },
  { key: 'grade', what: 'Weak if the best rerank score is under 0.2. No model call: it reads the scores.' },
  { key: 'rewrite', what: 'Only if weak, and only once: asks again in other words.' },
  { key: 'answer', what: 'Writes from at most 8 passages, citing each.' },
  { key: 'verify', what: 'Checks every claim against its passage.' },
] as const

// a run where the first search is weak: plan, retrieve, grade, rewrite, retrieve, grade, answer, verify
const RUN = ['plan', 'retrieve', 'grade', 'rewrite', 'retrieve', 'grade', 'answer', 'verify']

/** 4.1 The research agent, stepped: a graph, not a loop that runs until it feels done. */
export function Agent() {
  const reduced = usePrefersReducedMotion()
  const [box, on] = useOnScreen<HTMLDivElement>()
  const [step, setStep] = useState(-1)
  const timer = useRef(0)
  const play = () => {
    clearInterval(timer.current)
    setStep(0)
    let i = 0
    timer.current = window.setInterval(() => {
      i++
      if (i >= RUN.length) clearInterval(timer.current)
      else setStep(i)
    }, reduced ? 0 : 900)
  }
  useEffect(() => {
    if (on && step === -1) play()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on])
  useEffect(() => () => clearInterval(timer.current), [])
  const here = step >= 0 ? RUN[step] : null
  const visited = new Set(RUN.slice(0, step + 1))
  const loop = step >= 3 && step <= 5

  return (
    <Plate
      no="4.1"
      title="The research agent"
      wide
      caption="An agent costs about three model calls a question, so it isn’t the default. It runs when a question has several parts: the one case where the benchmark showed single-pass search failing. Every path through it is fixed in advance and ends; each step is streamed to you as it happens."
      specs={[
        { label: 'Graph', value: 'LangGraph: plan → retrieve → grade → rewrite? → answer → verify', src: 'services/graph_agent.py' },
        { label: 'Multi-step questions', value: '67% → 100% correct, 95% CI +8 to +67', src: 'docs/CASE_STUDY.md' },
        { label: 'Overall', value: '88% → 94%, within noise: so single-pass stays default' },
      ]}
    >
      <div ref={box} className="agent">
        <div className="agent-graph">
          {NODES.map((n) => (
            <div key={n.key} className={cn('agent-node', `is-${n.key}`, here === n.key && 'is-here', visited.has(n.key) && 'is-seen')}>
              <span className="agent-name label-mono">{n.key}</span>
              <span className="agent-what">{n.what}</span>
            </div>
          ))}
          {/* grade → rewrite (down), rewrite → retrieve (up): drawn in the graph's own grid */}
          <svg className="agent-edges" viewBox="0 0 500 100" preserveAspectRatio="none" aria-hidden="true">
            <path className={cn('agent-loop', loop && 'is-on')} vectorEffect="non-scaling-stroke" d="M255 45 C 255 60, 250 63, 246 72" />
            <path className={cn('agent-loop', loop && 'is-on')} vectorEffect="non-scaling-stroke" d="M154 72 C 150 63, 150 60, 150 45" />
          </svg>
        </div>
        <div className="agent-trace">
          <p className="label-mono">Streamed to you</p>
          <ol>
            {RUN.slice(0, step + 1).map((k, i) => (
              <li key={i} style={{ ['--i' as string]: i }}>
                <span className="label-mono">⟦step⟧</span> {k}
                {k === 'grade' && i === 2 && <span className="agent-weak"> weak: best score 0.14</span>}
                {k === 'grade' && i === 5 && <span className="agent-ok"> strong</span>}
              </li>
            ))}
          </ol>
          <Knob onClick={play}>{step >= RUN.length - 1 ? <><RotateCcw className="size-3.5" /> Run again</> : <><Play className="size-3.5" /> Run</>}</Knob>
          <p className="agent-note">An example run where the first search comes back weak.</p>
        </div>
      </div>
    </Plate>
  )
}

const ROLES = ['answer', 'rewrite', 'agent', 'judge', 'plan', 'verify', 'create', 'vision'] as const
const PROVIDERS = [
  { key: 'groq', name: 'Groq', models: 'gpt-oss-20b · gpt-oss-120b · qwen' },
  { key: 'gemini', name: 'Gemini', models: 'flash-lite' },
  { key: 'openrouter', name: 'OpenRouter', models: 'free models' },
] as const

/** 5.1 One router in front of three providers: break one and watch the work move to the next. */
export function Router() {
  const [down, setDown] = useState<Record<string, 'limit' | 'errors' | undefined>>({})
  const first = PROVIDERS.find((p) => !down[p.key])
  const toggle = (k: string, why: 'limit' | 'errors') => setDown((d) => ({ ...d, [k]: d[k] ? undefined : why }))
  return (
    <Plate
      no="5.1"
      title="One router, three providers"
      wide
      caption="Free tiers run out mid-afternoon and fail at random. Each job asks the router for a role, not a model; the router walks the chain and skips whatever is resting. Break a provider and see where the work goes."
      specs={[
        { label: 'Rate-limited', value: 'skipped for as long as the provider asks, at most 1 h', src: 'services/llm_router.py' },
        { label: 'Failing', value: '3 errors or timeouts: skipped 30 s' },
        { label: 'Budgets', value: 'daily per provider; background work gets only a share', src: 'services/quota.py' },
      ]}
    >
      <div className="router">
        <ul className="router-roles">
          {ROLES.map((r) => (
            <li key={r} className="label-mono">
              {r}
            </li>
          ))}
        </ul>
        {/* every role's wire bends to whichever provider is taking the work */}
        <svg className={cn('router-svg', !first && 'is-dead')} viewBox="0 0 100 240" preserveAspectRatio="none" aria-hidden="true">
          {ROLES.map((r, i) => {
            const y0 = ((i + 0.5) / ROLES.length) * 240
            const y1 = (((first ? PROVIDERS.indexOf(first) : 1) + 0.5) / PROVIDERS.length) * 240
            return <path key={r} style={{ d: `path('M0 ${y0} C 55 ${y0}, 45 ${y1}, 100 ${y1}')` } as React.CSSProperties} />
          })}
        </svg>
        <ul className="router-providers">
          {PROVIDERS.map((p) => (
            <li key={p.key} className={cn('router-provider', down[p.key] && 'is-down', first?.key === p.key && 'is-live')}>
              <span className="router-name">{p.name}</span>
              <span className="router-models label-mono">{p.models}</span>
              <span className="router-state">{down[p.key] === 'limit' ? 'Resting: rate-limited' : down[p.key] === 'errors' ? 'Resting 30 s: errors' : first?.key === p.key ? 'Taking the work' : 'Waiting in line'}</span>
              <span className="router-knobs">
                <Knob on={down[p.key] === 'limit'} onClick={() => toggle(p.key, 'limit')}>
                  Hit its limit
                </Knob>
                <Knob on={down[p.key] === 'errors'} onClick={() => toggle(p.key, 'errors')}>
                  Fail 3 times
                </Knob>
              </span>
            </li>
          ))}
        </ul>
        {!first && <p className="router-none">Everything is resting: the answer says so plainly and asks you to try again shortly.</p>}
      </div>
    </Plate>
  )
}
