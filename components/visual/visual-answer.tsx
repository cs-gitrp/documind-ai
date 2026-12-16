'use client'

import { useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Copy, Download, ShieldCheck, Shapes } from 'lucide-react'
import { toast } from 'sonner'
import type { Source, VisualAnswer } from '@/lib/types'
import { CitationChip } from '@/components/chat/markdown'
import { ChartView } from './chart-view'
import { sceneDrawio, sceneMermaid, type SceneRect } from './scene-mermaid'

// React Flow + ELK load only for flowcharts.
const FlowView = dynamic(() => import('./flow-view').then((m) => m.FlowView), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse rounded-lg bg-surface" />,
})

// Visuals 2 diagrams: measured and drawn in the browser only.
const SceneView = dynamic(() => import('./scene-view').then((m) => m.SceneView), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-lg bg-surface" />,
})

export type Cite = (n: number) => void

export function Chips({ cites, sources, onCite }: { cites: number[]; sources: Source[]; onCite?: Cite }) {
  return (
    <span className="ml-1 inline-flex">
      {cites.map((n) => (
        <CitationChip key={n} n={n} source={sources[n - 1]} onClick={onCite} />
      ))}
    </span>
  )
}

/** S4: Mermaid text for any visual, so it can be pasted into docs, GitHub or Notion. */
export function toMermaid(v: VisualAnswer): string {
  const q = (s: string) => `"${s.replace(/"/g, "'")}"`
  if (v.kind === 'diagram') return sceneMermaid(v)
  if (v.kind === 'flow') {
    return [
      'flowchart TD',
      ...v.steps.map((s) => `  ${s.id}[${q(s.text)}]`),
      ...v.arrows.map((a) => `  ${a.from} -->${a.label ? `|${q(a.label)}|` : ''} ${a.to}`),
    ].join('\n')
  }
  if (v.kind === 'timeline') {
    return ['timeline', `  title ${v.title}`, ...v.events.map((e) => `  ${e.date.replace(/:/g, ' ')} : ${e.text.replace(/:/g, ' ')}`)].join('\n')
  }
  if (v.kind === 'chart') {
    return [
      'xychart-beta',
      `  title ${q(v.title)}`,
      `  x-axis [${v.points.map((p) => q(p.label)).join(', ')}]`,
      `  y-axis ${q(v.unit || v.measure)}`,
      `  ${v.chart} [${v.points.map((p) => p.value).join(', ')}]`,
    ].join('\n')
  }
  // Mermaid has no table: a Markdown table is the portable form.
  return [`| ${v.columns.join(' | ')} |`, `|${v.columns.map(() => '---|').join('')}`, ...v.rows.map((r) => `| ${r.cells.join(' | ')} |`)].join('\n')
}

function Timeline({ v, sources, onCite }: { v: Extract<VisualAnswer, { kind: 'timeline' }>; sources: Source[]; onCite?: Cite }) {
  return (
    <ol className="relative !my-0 ml-2 list-none border-l-2 border-foreground/20 !pl-5">
      {v.events.map((e, i) => (
        <li key={i} className="relative !my-0 list-none pb-4 !pl-0 last:pb-0 before:hidden">
          <span className="absolute -left-[26px] top-1 size-2.5 rounded-full border-2 border-card bg-ink" aria-hidden="true" />
          <p className="font-mono text-[11.5px] font-medium text-muted-foreground">{e.date}</p>
          <p className="text-[14px] leading-relaxed">
            {e.text}
            <Chips cites={e.cites} sources={sources} onCite={onCite} />
          </p>
        </li>
      ))}
    </ol>
  )
}

function Table({ v, sources, onCite }: { v: Extract<VisualAnswer, { kind: 'table' }>; sources: Source[]; onCite?: Cite }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-[13.5px]">
        <thead className="bg-surface">
          <tr>
            {v.columns.map((c) => (
              <th key={c} className="border-b border-border px-3 py-2 text-left font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {v.rows.map((r, i) => (
            <tr key={i} className="border-b border-border last:border-0">
              {r.cells.map((cell, j) => (
                <td key={j} className="px-3 py-2 align-top leading-relaxed">
                  {cell}
                  {j === r.cells.length - 1 && <Chips cites={r.cites} sources={sources} onCite={onCite} />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const KIND_LABEL = { flow: 'Flowchart', timeline: 'Timeline', table: 'Table', chart: 'Chart', diagram: 'Diagram' } as const
const LAYOUT_LABEL = { layers: 'layers', columns: 'side by side', tree: 'tree', mindmap: 'mind map' } as const

function itemCites(v: VisualAnswer): number[] {
  if (v.kind === 'diagram') return [...v.groups.flatMap((g) => g.boxes.flatMap((b) => b.cites)), ...v.links.flatMap((l) => l.cites)]
  if (v.kind === 'flow') return v.steps.flatMap((s) => s.cites)
  if (v.kind === 'timeline') return v.events.flatMap((e) => e.cites)
  if (v.kind === 'chart') return v.points.flatMap((p) => p.cites)
  return v.rows.flatMap((r) => r.cites)
}

/** S4: a visual answer, drawn from its validated structure. Every step, event and row cites its passages. */
const RELAYOUT = [
  ['layers', 'Layers', 'make it layers'],
  ['columns', 'Side by side', 'show it side by side'],
  ['tree', 'Tree', 'make it a tree'],
  ['mindmap', 'Mind map', 'make it a mind map'],
] as const

export function VisualAnswerView({
  visual,
  sources,
  onCite,
  onAsk,
}: {
  visual: VisualAnswer
  sources: Source[]
  onCite?: Cite
  /** the latest answer only: a follow-up that edits this diagram */
  onAsk?: (q: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [exporting, setExporting] = useState(false)
  // The pages the visual's items cite: printed under an exported image, so it still says where it came from.
  const pages = [...new Set(itemCites(visual).map((n) => sources[n - 1]?.page).filter((p): p is number => !!p))].sort((a, b) => a - b)

  const exportImage = async (kind: 'png' | 'svg') => {
    if (!box.current) return
    const { toPng, toSvg } = await import('html-to-image')
    setExporting(true)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const url = await (kind === 'png' ? toPng : toSvg)(box.current, {
      backgroundColor: getComputedStyle(document.body).backgroundColor,
      pixelRatio: kind === 'png' ? 2 : 1,
      filter: (n) => !(n instanceof HTMLElement && n.classList.contains('react-flow__controls')),
    }).finally(() => setExporting(false))
    const a = document.createElement('a')
    a.href = url
    a.download = `${visual.title.replace(/[^\w-]+/g, '-').toLowerCase() || 'answer'}.${kind}`
    a.click()
  }
  // draw.io: the diagram as drawn (each box's measured place), to keep editing in draw.io / diagrams.net
  const exportDrawio = () => {
    if (visual.kind !== 'diagram') return
    const root = box.current?.querySelector<HTMLElement>('[data-scene-root]')
    if (!root) return
    const o = root.getBoundingClientRect()
    const rects: Record<string, SceneRect> = {}
    root.querySelectorAll<HTMLElement>('[data-scene-id]').forEach((el) => {
      const r = el.getBoundingClientRect()
      rects[el.dataset.sceneId!] = { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }
    })
    const url = URL.createObjectURL(new Blob([sceneDrawio(visual, rects)], { type: 'application/xml' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${visual.title.replace(/[^\w-]+/g, '-').toLowerCase() || 'diagram'}.drawio`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const copyMermaid = async () => {
    await navigator.clipboard.writeText(toMermaid(visual))
    toast.success(visual.kind === 'table' ? 'Table copied as Markdown' : 'Copied as Mermaid', {
      description: visual.kind === 'table' ? undefined : 'Paste it into GitHub, Notion or any Mermaid editor.',
    })
  }

  return (
    <figure className="my-1">
      <div ref={box} className="rounded-xl bg-card p-1">
        <figcaption className="mb-3 flex items-baseline gap-2 px-1">
          <span className="font-medium">{visual.title}</span>
          <span className="label-mono">
            {KIND_LABEL[visual.kind]}
            {visual.kind === 'diagram' && <> · {LAYOUT_LABEL[visual.layout]}</>}
            {visual.revised && <> · revised</>}
          </span>
        </figcaption>
        {visual.kind === 'diagram' && <SceneView v={visual} sources={sources} onCite={onCite} />}
        {visual.kind === 'flow' && <FlowView v={visual} sources={sources} onCite={onCite} />}
        {visual.kind === 'timeline' && <Timeline v={visual} sources={sources} onCite={onCite} />}
        {visual.kind === 'table' && <Table v={visual} sources={sources} onCite={onCite} />}
        {visual.kind === 'chart' && <ChartView v={visual} sources={sources} onCite={onCite} />}
        {exporting && (
          <p className="mt-3 border-t border-border px-1 pt-2 text-[11px] text-muted-foreground">
            {pages.length ? `From the document, page${pages.length > 1 ? 's' : ''} ${pages.join(', ')}` : 'From the document'} · checked and drawn by DocuMind
          </p>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-muted-foreground">
        {visual.verified && (
          <span className="mr-2 inline-flex items-center gap-1" title="Each item was checked against the passage it cites">
            <ShieldCheck className="size-3.5 text-success" /> Checked against the document
            {visual.dropped ? ` · ${visual.dropped} unsupported item${visual.dropped === 1 ? '' : 's'} left out` : ''}
          </span>
        )}
        <button onClick={() => exportImage('png')} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground">
          <Download className="size-3.5" /> PNG
        </button>
        <button onClick={() => exportImage('svg')} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground">
          <Download className="size-3.5" /> SVG
        </button>
        {visual.kind === 'diagram' && (
          <button onClick={exportDrawio} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground" title="Download for draw.io / diagrams.net, laid out as drawn">
            <Download className="size-3.5" /> draw.io
          </button>
        )}
        <button onClick={copyMermaid} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground">
          <Copy className="size-3.5" /> {visual.kind === 'table' ? 'Markdown' : 'Mermaid'}
        </button>
      </div>
      {visual.kind === 'diagram' && onAsk && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Shapes className="size-3.5" />
          <span className="mr-0.5">Redraw as</span>
          {RELAYOUT.filter(([id]) => id !== visual.layout).map(([id, label, ask]) => (
            <button key={id} onClick={() => onAsk(ask)} className="rounded-full border border-border px-2.5 py-0.5 hover:bg-muted hover:text-foreground">
              {label}
            </button>
          ))}
          <span className="ml-1">or ask to add, remove or rename parts</span>
        </div>
      )}
    </figure>
  )
}
