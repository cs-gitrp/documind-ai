'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { Knob, Plate, useOnScreen } from './kit'

type Job = { id: number; kind: string; prio: number; state: 'queued' | 'running' | 'done' | 'failed'; by?: string; beat: number; left: number; tries: number }
type Worker = { id: string; alive: boolean }

const KINDS = [
  ['upload', 0],
  ['brief', 2],
  ['upload', 0],
  ['map', 2],
  ['quiz', 2],
  ['upload', 0],
] as const
// the real timings (5 s heartbeat, 30 s lease) played ten times faster
const TICK = 100 // ms of wall time per simulated half second
const BEAT = 10 // ticks: 5 s
const LEASE = 60 // ticks: 30 s

/**
 * 8.1 The job queue, running: two workers claim jobs in priority order and keep a heartbeat. Stop one in the
 * middle of a job and its lease runs out; any process puts the job back, and the other worker finishes it.
 */
export function Queue() {
  const [box, on] = useOnScreen<HTMLDivElement>()
  const [, force] = useState(0)
  const st = useRef({ t: 0, next: 0, jobs: [] as Job[], workers: [{ id: 'A', alive: true }, { id: 'B', alive: true }] as Worker[], log: [] as string[] })

  const reset = () => {
    st.current = {
      t: 0,
      next: KINDS.length,
      jobs: KINDS.map(([kind, prio], i) => ({ id: i + 1, kind, prio, state: 'queued' as const, beat: 0, left: 24 + ((i * 13) % 20), tries: 0 })),
      workers: [
        { id: 'A', alive: true },
        { id: 'B', alive: true },
      ],
      log: [],
    }
    force((n) => n + 1)
  }
  useEffect(reset, [])

  useEffect(() => {
    if (!on) return
    const id = window.setInterval(() => {
      const s = st.current
      s.t++
      const say = (m: string) => (s.log = [`${(s.t / 2).toFixed(0).padStart(3, ' ')} s  ${m}`, ...s.log].slice(0, 5))
      for (const w of s.workers) {
        const mine = s.jobs.find((j) => j.state === 'running' && j.by === w.id)
        if (!w.alive) continue
        if (mine) {
          if (s.t % BEAT === 0) mine.beat = s.t
          mine.left--
          if (mine.left <= 0) {
            mine.state = 'done'
            say(`${w.id} finished #${mine.id} ${mine.kind}`)
          }
        } else {
          // claim: priority first, then age (UPDATE … WHERE status = 'queued': one winner)
          const next = s.jobs.filter((j) => j.state === 'queued').sort((a, b) => a.prio - b.prio || a.id - b.id)[0]
          if (next) {
            next.state = 'running'
            next.by = w.id
            next.beat = s.t
            next.tries++
            say(`${w.id} claimed #${next.id} ${next.kind}${next.tries > 1 ? ` (attempt ${next.tries})` : ''}`)
          }
        }
      }
      // any process returns jobs whose heartbeat went stale
      for (const j of s.jobs) {
        if (j.state === 'running' && s.t - j.beat > LEASE) {
          if (j.tries >= 2) {
            j.state = 'failed'
            say(`#${j.id} failed after 2 attempts`)
          } else {
            j.state = 'queued'
            say(`#${j.id}: lease expired, back in line`)
            j.by = undefined
          }
        }
      }
      // keep work coming
      if (s.jobs.filter((j) => j.state === 'queued').length < 2 && s.t % 14 === 0) {
        const [kind, prio] = KINDS[s.next % KINDS.length]
        s.jobs.push({ id: ++s.next, kind, prio, state: 'queued', beat: 0, left: 24 + ((s.next * 13) % 20), tries: 0 })
      }
      s.jobs = s.jobs.filter((j) => j.state !== 'done' || s.jobs.indexOf(j) > s.jobs.length - 9)
      force((n) => n + 1)
    }, TICK)
    return () => clearInterval(id)
  }, [on])

  const s = st.current
  const toggle = (w: Worker) => {
    w.alive = !w.alive
    s.log = [`${(s.t / 2).toFixed(0).padStart(3, ' ')} s  worker ${w.id} ${w.alive ? 'started' : 'stopped mid-job'}`, ...s.log].slice(0, 5)
    force((n) => n + 1)
  }
  const visible = s.jobs.filter((j) => j.state !== 'done').slice(0, 7)

  return (
    <Plate
      no="8.1"
      title="A queue that survives a crash"
      wide
      caption="Indexing a scan takes seconds a page, so uploads, briefs and maps wait in a queue in the database: uploads before background work, fair between visitors, each claimed by exactly one worker. A worker keeps its claim with a heartbeat. Stop one: after 30 s without a heartbeat its job goes back in line, and fails only after two tries. Played here ten times faster."
      specs={[
        { label: 'Claim', value: 'conditional UPDATE: one winner, SQLite or Postgres', src: 'services/queue.py' },
        { label: 'Lease', value: 'heartbeat 5 s · stale at 30 s · 2 attempts · poll 2 s' },
        { label: 'Why not Kafka', value: 'no priorities, no fairness, no place in line, a cluster to run', src: 'docs/adr/0001-queue-in-the-database-not-kafka.md' },
      ]}
    >
      <div ref={box} className="queue">
        <div className="queue-workers">
          {s.workers.map((w) => {
            const job = s.jobs.find((j) => j.state === 'running' && j.by === w.id)
            return (
              <div key={w.id} className={cn('worker', !w.alive && 'is-dead')}>
                <span className="worker-name">Worker {w.id}</span>
                <span className="worker-job">{w.alive ? (job ? `#${job.id} ${job.kind}` : 'idle') : job ? `stopped holding #${job.id}` : 'stopped'}</span>
                {w.alive && job && <span className="worker-beat" key={job.beat} />}
                <Knob on={!w.alive} onClick={() => toggle(w)}>
                  {w.alive ? 'Stop it' : 'Start it'}
                </Knob>
              </div>
            )
          })}
        </div>
        <ol className="queue-jobs">
          {visible.map((j) => {
            const stale = j.state === 'running' && !s.workers.find((w) => w.id === j.by)?.alive
            const age = stale ? Math.min(1, (s.t - j.beat) / LEASE) : 0
            return (
              <li key={j.id} className={cn('qjob', `is-${j.state}`, stale && 'is-stale')} style={{ ['--age' as string]: age }}>
                <span className="label-mono">#{j.id}</span>
                <span>{j.kind}</span>
                <span className="qjob-state">{j.state === 'running' ? (stale ? `lease ${Math.round(age * 30)} / 30 s` : `worker ${j.by}`) : j.state === 'failed' ? 'failed' : j.prio === 0 ? 'priority' : 'background'}</span>
              </li>
            )
          })}
        </ol>
        <pre className="queue-log" aria-live="polite">{s.log.join('\n')}</pre>
      </div>
    </Plate>
  )
}

/** 8.2 The scaled profile: what runs where, and what happened under load. */
export function Deploy() {
  return (
    <Plate
      no="8.2"
      title="Two profiles, one codebase"
      wide
      caption="The same code runs as one container on a free Hugging Face Space, and as a fleet: a load balancer that spreads open answer streams, API replicas that never run jobs, a worker that only runs jobs, Postgres, and Redis for shared rate limits only. Load-tested with Locust; one replica was killed mid-test."
      specs={[
        { label: 'Fleet', value: 'nginx least_conn → 2 API · 1 worker · Postgres 16 · Redis 7', src: 'deploy/scale/docker-compose.yml' },
        { label: '150 visitors', value: '54 answers/s · first words p50 0.33 s, p95 0.63 s · 0 failures', src: 'docs/product/TRD.md' },
        { label: 'Replica killed', value: '60 visitors: 0.4% of requests failed (9 of 2,272)', src: 'docs/product/TRD.md' },
      ]}
    >
      <Fleet />
    </Plate>
  )
}

// the fleet, drawn: boxes in a 760 × 340 drawing, wires between their edges, never touching a box
const BOX = { w: 150, h: 46 }
const NODES = {
  locust: { x: 380, y: 34, label: 'locust', sub: '150 visitors', kind: 'edge' },
  nginx: { x: 380, y: 118, label: 'nginx', sub: 'least connections', kind: '' },
  api1: { x: 190, y: 206, label: 'api 1', sub: 'answers, queues', kind: '' },
  api2: { x: 380, y: 206, label: 'api 2', sub: 'killed at 40 s', kind: 'dead' },
  worker: { x: 570, y: 206, label: 'worker', sub: 'runs the queue', kind: '' },
  pg: { x: 190, y: 298, label: 'postgres 16', sub: 'documents, jobs', kind: 'store' },
  redis: { x: 380, y: 298, label: 'redis 7', sub: 'token buckets', kind: 'store' },
  vol: { x: 570, y: 298, label: 'volume', sub: 'uploads, indexes', kind: 'store' },
} as const
type Key = keyof typeof NODES
const bottom = (k: Key) => [NODES[k].x, NODES[k].y + BOX.h / 2 + 4] as const
const top = (k: Key) => [NODES[k].x, NODES[k].y - BOX.h / 2 - 4] as const
const wire = (a: Key, b: Key) => {
  const [x1, y1] = bottom(a)
  const [x2, y2] = top(b)
  const m = (y1 + y2) / 2
  return `M${x1} ${y1} C ${x1} ${m}, ${x2} ${m}, ${x2} ${y2}`
}
const WIRES: [Key, Key][] = [
  ['locust', 'nginx'],
  ['nginx', 'api1'],
  ['nginx', 'api2'],
]
// the stores hang from one shared line: the API and the worker both reach all three
const BUS = 252
// requests flowing: each dot rides locust → nginx → a replica; the ones sent to the dead replica burst
const FLOWS = [
  { path: `${wire('locust', 'nginx')} ${wire('nginx', 'api1').replace('M', 'L')}`, dur: 2.2, delays: [0, 0.55, 1.1, 1.65] },
  { path: `${wire('locust', 'nginx')} ${wire('nginx', 'api2').replace('M', 'L')}`, dur: 2.2, delays: [0.9], dead: true },
]

function Fleet() {
  const [box, on] = useOnScreen<HTMLDivElement>()
  return (
    <div ref={box} className={cn('fleet', on && 'is-on')}>
      <svg viewBox="0 0 760 340" role="img" aria-label="nginx spreads 150 visitors over two API replicas; one is killed; a worker runs the queue; Postgres, Redis and a shared volume below">
        {WIRES.map(([a, b]) => (
          <path key={a + b} className={cn('fleet-wire', b === 'api2' && 'is-dead')} d={wire(a, b)} />
        ))}
        <path className="fleet-wire" d={`M${NODES.pg.x} ${BUS} H ${NODES.vol.x}`} />
        {(['api1', 'worker'] as Key[]).map((k) => (
          <path key={k} className="fleet-wire" d={`M${bottom(k)[0]} ${bottom(k)[1]} V ${BUS}`} />
        ))}
        {(['pg', 'redis', 'vol'] as Key[]).map((k) => (
          <path key={k} className="fleet-wire" d={`M${top(k)[0]} ${BUS} V ${top(k)[1]}`} />
        ))}
        <circle className="fleet-joint" cx={NODES.api1.x} cy={BUS} r="3" />
        <circle className="fleet-joint" cx={NODES.worker.x} cy={BUS} r="3" />
        {on &&
          FLOWS.flatMap((f, i) =>
            f.delays.map((d, j) => (
              <circle key={`${i}-${j}`} r="4.5" className={cn('fleet-dot', f.dead && 'is-dead')}>
                <animateMotion dur={`${f.dur}s`} begin={`${d}s`} repeatCount="indefinite" path={f.path} keyPoints={f.dead ? '0;0.92;0.92' : undefined} keyTimes={f.dead ? '0;0.85;1' : undefined} calcMode="linear" />
                {f.dead && <animate attributeName="r" values="4.5;4.5;11;0" keyTimes="0;0.84;0.92;1" dur={`${f.dur}s`} begin={`${d}s`} repeatCount="indefinite" />}
              </circle>
            )),
          )}
        {(Object.keys(NODES) as Key[]).map((k) => {
          const n = NODES[k]
          return (
            <g key={k} className={cn('fleet-node', n.kind && `is-${n.kind}`)} transform={`translate(${n.x - BOX.w / 2} ${n.y - BOX.h / 2})`}>
              <rect width={BOX.w} height={BOX.h} rx={n.kind === 'store' ? 14 : 9} />
              <text x={BOX.w / 2} y={19} className="fleet-label">
                {n.label}
              </text>
              <text x={BOX.w / 2} y={35} className="fleet-sub">
                {n.sub}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** 8.3 The bug that made a free server ten times slower: thread pools sized from the wrong number. */
export function Threads() {
  const [fixed, setFixed] = useState(true)
  return (
    <Plate
      no="8.3"
      title="192 CPUs that weren’t there"
      caption="On the free container, search took 9.5 s a question. The machine reported 192 CPUs while the container was allowed 16, and ONNX Runtime and FAISS sized their thread pools from the bigger number: hundreds of threads fighting over 16 cores. Sizing them from the real quota fixed it, with identical results."
      specs={[
        { label: 'Fix', value: 'threads from the cgroup quota', src: 'services/cpu.py' },
        { label: 'Measured', value: 'search 9.5 s → 0.9 s · 32-page PDF 28 s → 8 s', src: 'docs/CASE_STUDY.md' },
      ]}
    >
      <div className="threads-fig">
        <div className="onnx-switch" role="radiogroup" aria-label="Thread pools">
          <Knob on={!fixed} onClick={() => setFixed(false)}>
            Sized from 192
          </Knob>
          <Knob on={fixed} onClick={() => setFixed(true)}>
            Sized from 16
          </Knob>
        </div>
        <div className={cn('cores', !fixed && 'is-fighting')} aria-hidden="true">
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} className="core" style={{ ['--i' as string]: i }}>
              {Array.from({ length: fixed ? 1 : 12 }, (_, j) => (
                <span key={j} className="thread" style={{ ['--j' as string]: j }} />
              ))}
            </span>
          ))}
        </div>
        <p className="threads-fig-num">
          <span className="onnx-big">{fixed ? '0.9' : '9.5'} s</span> to search one question
        </p>
      </div>
    </Plate>
  )
}
