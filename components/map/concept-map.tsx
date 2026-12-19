'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Download, Loader2, Network, RotateCcw, ScanText, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useArtifact } from '@/lib/use-artifact'
import { plural } from '@/lib/format'
import { useTheme } from '@/lib/theme'
import type { ConceptMapData, MapNode } from '@/lib/types'
import { useOpenSource } from '@/components/chat/source-viewer'
import { UnreadNote } from '@/components/shared/unread-note'

/**
 * Community colours: the first three slots of the validated categorical palette (blue, orange, aqua). Checked
 * with the dataviz validator on DocuMind's own card surfaces with every pair compared (any two communities can
 * sit side by side): three hues pass in both themes, four don't. Smaller communities share a neutral grey.
 * Colour is never the only cue: every node shows its name.
 */
const COMMUNITY = ['var(--map-1)', 'var(--map-2)', 'var(--map-3)']
const OTHER = 'var(--map-other)'
const colour = (c: number) => COMMUNITY[c] ?? OTHER

const NODE_W = (label: string) => Math.min(220, Math.max(96, label.length * 7.2 + 34))
const NODE_H = 40

type ConceptNode = Node<{ node: MapNode; dim: boolean; selected: boolean }, 'concept'>

function ConceptNodeView({ data }: NodeProps<ConceptNode>) {
  const n = data.node
  return (
    <div
      className={cn(
        'flex h-10 items-center gap-2 rounded-lg border bg-card px-2.5 text-[12.5px] shadow-soft transition-opacity',
        data.selected ? 'border-ink ring-2 ring-ink/20' : 'border-border',
        data.dim && 'opacity-30',
      )}
      style={{ width: NODE_W(n.label) }}
      title={`${n.label}: ${n.description}`}
    >
      <Handle type="target" position={Position.Left} className="!size-1 !border-0 !bg-transparent" />
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: colour(n.community) }} aria-hidden="true" />
      <span className="truncate font-medium text-foreground">{n.label}</span>
      <Handle type="source" position={Position.Right} className="!size-1 !border-0 !bg-transparent" />
    </div>
  )
}

const nodeTypes = { concept: ConceptNodeView }

async function layout(data: ConceptMapData): Promise<Record<string, { x: number; y: number }>> {
  const ELK = (await import('elkjs/lib/elk.bundled.js')).default
  const elk = new ELK()
  const g = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'stress',
      'elk.stress.desiredEdgeLength': '150',
      'elk.spacing.nodeNode': '36',
    },
    children: data.nodes.map((n) => ({ id: n.id, width: NODE_W(n.label), height: NODE_H })),
    edges: data.edges.map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
  })
  return Object.fromEntries((g.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }]))
}

function MapCanvas({ data, onSelect, selected }: { data: ConceptMapData; selected: string | null; onSelect: (id: string | null) => void }) {
  const [pos, setPos] = useState<Record<string, { x: number; y: number }> | null>(null)
  const { fitView } = useReactFlow()
  const { resolved } = useTheme()

  useEffect(() => {
    let live = true
    layout(data).then((p) => live && setPos(p))
    return () => {
      live = false
    }
  }, [data])
  useEffect(() => {
    if (pos) requestAnimationFrame(() => fitView({ padding: 0.15, maxZoom: 1.1, duration: 300 }))
  }, [pos, fitView])

  const near = useMemo(() => {
    if (!selected) return null
    const s = new Set([selected])
    for (const e of data.edges) {
      if (e.source === selected) s.add(e.target)
      if (e.target === selected) s.add(e.source)
    }
    return s
  }, [data.edges, selected])

  const nodes: ConceptNode[] = useMemo(
    () =>
      pos
        ? data.nodes.map((n) => ({
            id: n.id,
            type: 'concept' as const,
            position: pos[n.id] ?? { x: 0, y: 0 },
            data: { node: n, dim: !!near && !near.has(n.id), selected: n.id === selected },
          }))
        : [],
    [data.nodes, pos, near, selected],
  )
  const edges: Edge[] = useMemo(
    () =>
      data.edges.map((e) => {
        const on = !!selected && (e.source === selected || e.target === selected)
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          label: on ? e.label : undefined,
          style: { stroke: on ? 'var(--foreground)' : 'var(--map-edge)', strokeWidth: on ? 1.6 : 1, opacity: near && !on ? 0.25 : 1 },
          labelStyle: { fontSize: 11, fill: 'var(--foreground)' },
          labelBgStyle: { fill: 'var(--card)' },
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: on ? 'var(--foreground)' : 'var(--map-edge)' },
        }
      }),
    [data.edges, selected, near],
  )

  if (!pos) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Laying out the map…
      </div>
    )
  }
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodeClick={(_, n) => onSelect(n.id === selected ? null : n.id)}
      onPaneClick={() => onSelect(null)}
      nodesConnectable={false}
      minZoom={0.2}
      proOptions={{ hideAttribution: true }}
      // React Flow colours itself with CSS light-dark(), which follows color-scheme: use the app's theme, not
      // the OS setting (a light app on a dark OS showed a black canvas).
      style={{ colorScheme: resolved, background: 'transparent' }}
      fitView
      fitViewOptions={{ padding: 0.15, maxZoom: 1.1 }}
    >
      <Background gap={24} size={1} color="var(--map-grid)" />
      <Controls showInteractive={false} position="bottom-left" />
    </ReactFlow>
  )
}

function NodeDetail({ node, data, onClose, onSelect }: { node: MapNode; data: ConceptMapData; onClose: () => void; onSelect: (id: string) => void }) {
  const viewer = useOpenSource()
  const label = (id: string) => data.nodes.find((n) => n.id === id)?.label ?? id
  const links = data.edges.filter((e) => e.source === node.id || e.target === node.id)
  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col border-l border-border bg-card">
      <div className="flex items-start gap-2 border-b border-border p-4">
        <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: colour(node.community) }} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-medium leading-snug">{node.label}</p>
          <p className="label-mono mt-0.5">{node.type}</p>
        </div>
        <button onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close details">
          <X className="size-4" />
        </button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-[13px]">
        <p className="leading-relaxed text-foreground/90">{node.description}</p>
        {node.support && (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-success" /> {node.support === 'yes' ? 'Checked against the document' : 'Partly supported by the document'}
          </p>
        )}
        {links.length > 0 && (
          <div>
            <p className="label-mono mb-1.5">Links</p>
            <ul className="space-y-1">
              {links.map((e) => {
                const other = e.source === node.id ? e.target : e.source
                return (
                  <li key={e.id}>
                    <button onClick={() => onSelect(other)} className="w-full rounded-md px-1.5 py-1 text-left hover:bg-muted">
                      {e.source === node.id ? (
                        <>
                          <span className="text-muted-foreground">{e.label}</span> <span className="font-medium">{label(e.target)}</span>
                        </>
                      ) : (
                        <>
                          <span className="font-medium">{label(e.source)}</span> <span className="text-muted-foreground">{e.label}</span>
                        </>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
        <div>
          <p className="label-mono mb-1.5">Where the document says it</p>
          <ul className="space-y-1">
            {node.cites.map((c) => (
              <li key={c.chunk_id}>
                {viewer ? (
                  <button
                    onClick={() => viewer.open({ page: c.page, chunkId: c.chunk_id })}
                    className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <ScanText className="size-3.5" /> Page {c.page} · passage #{c.chunk_id}
                  </button>
                ) : (
                  <span className="px-1.5 text-muted-foreground">Page {c.page} · passage #{c.chunk_id}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  )
}

function Legend({ data }: { data: ConceptMapData }) {
  // Name each coloured community after its best-connected concept.
  const groups = [0, 1, 2]
    .map((c) => ({ c, members: data.nodes.filter((n) => n.community === c).sort((a, b) => b.degree - a.degree) }))
    .filter((g) => g.members.length)
  const others = data.nodes.filter((n) => n.community > 2).length
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {groups.map((g) => (
        <span key={g.c} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: colour(g.c) }} aria-hidden="true" />
          {g.members[0].label}
          {g.members.length > 1 ? ` + ${g.members.length - 1}` : ''}
        </span>
      ))}
      {others > 0 && (
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: OTHER }} aria-hidden="true" /> other topics ({others})
        </span>
      )}
    </div>
  )
}

function MapBody({ docId, filename }: { docId: string; filename: string }) {
  const { state, retry } = useArtifact<ConceptMapData>(docId, 'map', true)
  const [selected, setSelected] = useState<string | null>(null)
  const canvas = useRef<HTMLDivElement>(null)

  const exportImage = useCallback(
    async (kind: 'png' | 'svg') => {
      const el = canvas.current?.querySelector<HTMLElement>('.react-flow__viewport')
      if (!el) return
      const { toPng, toSvg } = await import('html-to-image')
      const bg = getComputedStyle(document.body).backgroundColor
      const url = await (kind === 'png' ? toPng : toSvg)(canvas.current!.querySelector<HTMLElement>('.react-flow')!, {
        backgroundColor: bg,
        filter: (n) => !(n instanceof HTMLElement && (n.classList.contains('react-flow__controls') || n.classList.contains('react-flow__background'))),
      })
      const a = document.createElement('a')
      a.href = url
      a.download = `${filename.replace(/\.[a-z0-9]+$/i, '')}-map.${kind}`
      a.click()
      toast.success(`Map saved as ${kind.toUpperCase()}`)
    },
    [filename],
  )

  if (state.status === 'ready') {
    const data = state.artifact.payload
    const node = data.nodes.find((n) => n.id === selected)
    if (!data.nodes.length) {
      return <p className="p-8 text-sm text-muted-foreground">No concepts could be mapped and checked for this document.</p>
    }
    const s = data.stats
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2.5">
          <Legend data={data} />
          <div className="ml-auto flex items-center gap-1">
            <button onClick={() => exportImage('png')} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
              <Download className="size-3.5" /> PNG
            </button>
            <button onClick={() => exportImage('svg')} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
              <Download className="size-3.5" /> SVG
            </button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1">
          <div ref={canvas} className="relative min-w-0 flex-1">
            <ReactFlowProvider>
              <MapCanvas data={data} selected={selected} onSelect={setSelected} />
            </ReactFlowProvider>
          </div>
          {node && <NodeDetail node={node} data={data} onClose={() => setSelected(null)} onSelect={setSelected} />}
        </div>
        {!!s.windows_failed && <UnreadNote docId={docId} kind="map" missed={s.windows_failed} of={s.windows} onStarted={retry} className="mx-4 mb-3" />}
        <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
          {plural(data.nodes.length, 'concept')} and {plural(data.edges.length, 'link')} from {plural(s.passages, 'passage')}. Every one cites the passages it comes from and was
          checked against them{s.dropped_unsupported ? `; ${s.dropped_unsupported} that the text didn’t support were left out` : ''}. Click a concept for
          its passages.
        </p>
      </div>
    )
  }
  if (state.status === 'failed') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sm text-muted-foreground">
        <p>{state.message}</p>
        <button onClick={retry} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-foreground hover:bg-muted">
          <RotateCcw className="size-3.5" /> Try again
        </button>
      </div>
    )
  }
  const progress = state.status === 'working' ? state.artifact.progress : null
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-sm text-muted-foreground" aria-live="polite">
      <Network className="size-6 pulse-text" />
      <p>{progress?.message ?? 'Mapping the document…'}</p>
      {progress?.pct !== undefined && (
        <span className="h-1 w-48 overflow-hidden rounded-full bg-border">
          <span className="block h-full bg-ink transition-[width]" style={{ width: `${progress.pct}%` }} />
        </span>
      )}
      <p className="max-w-sm text-center text-xs">Every concept and link is checked against the passage it comes from, so the first map takes a few minutes for a long document. It's saved for next time.</p>
    </div>
  )
}

/** S3: the document's concept map, in a wide panel. Generated on first open, then cached. */
export function ConceptMap({ docId, filename, onClose }: { docId: string; filename: string; onClose: () => void }) {
  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-3 px-6 pb-3 pt-6 sm:px-8 [&>svg]:hidden">
        <Network className="size-4 text-muted-foreground" />
        <p className="min-w-0 truncate font-display text-[1.6rem]">Map of <span className="text-muted-foreground">{filename.replace(/\.[a-z0-9]+$/i, '')}</span></p>
        <button onClick={onClose} className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close the map">
          <X className="size-4" />
        </button>
      </div>
      <MapBody docId={docId} filename={filename} />
    </div>
  )
}
