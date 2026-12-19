'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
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
import { AlertCircle, Check, ChevronLeft, Loader2, Network, RotateCcw, Waypoints, X } from 'lucide-react'
import { getCollectionMap } from '@/lib/api'
import { plural, stripExt } from '@/lib/format'
import { useTheme } from '@/lib/theme'
import { collectionHref } from '@/lib/collection-href'
import { cn } from '@/lib/utils'
import { Panel, btn } from '@/components/shared/brand'
import { PassageSheet, type PassageRef } from '@/components/compare/passage-sheet'
import { PinScope } from '@/components/notebook/pin-button'
import type { CollectionMapEdge, CollectionMapNode, CollectionMapState } from '@/lib/types'

/**
 * Document colours: the same three validated categorical slots as the single-document map (blue, orange, aqua),
 * given to the three documents with the most concepts; the rest share the neutral grey. A concept several
 * documents share is drawn in ink with a ring, so it never depends on colour; every node shows its name and the
 * detail panel names its documents.
 */
const SLOTS = ['var(--map-1)', 'var(--map-2)', 'var(--map-3)']
const OTHER = 'var(--map-other)'
const NODE_W = (label: string, shared: boolean) => Math.min(240, Math.max(shared ? 128 : 100, label.length * 7.2 + (shared ? 66 : 34)))
const POLL_MS = 4000

type MapData = NonNullable<CollectionMapState['map']>
type FlowNode = Node<{ node: CollectionMapNode; colour: (id: string) => string; dim: boolean; selected: boolean }, 'concept'>

function ConceptView({ data }: NodeProps<FlowNode>) {
  const n = data.node
  return (
    <div
      className={cn(
        'flex h-10 items-center gap-2 rounded-lg border bg-card px-2.5 text-[12.5px] shadow-soft transition-opacity',
        n.shared ? 'border-ink/70 ring-2 ring-ink/15' : 'border-border',
        data.selected && 'border-ink ring-2 ring-ink/30',
        data.dim && 'opacity-25',
      )}
      style={{ width: NODE_W(n.label, n.shared) }}
      title={n.shared ? `${n.label}: in ${n.docs.length} documents` : n.label}
    >
      <Handle type="target" position={Position.Left} className="!size-1 !border-0 !bg-transparent" />
      <span className="flex shrink-0 -space-x-1" aria-hidden="true">
        {n.docs.slice(0, 3).map((d) => (
          <span key={d} className="size-2.5 rounded-full ring-2 ring-card" style={{ background: data.colour(d) }} />
        ))}
      </span>
      <span className={cn('truncate text-foreground', n.shared ? 'font-semibold' : 'font-medium')}>{n.label}</span>
      {n.shared && <span className="ml-auto shrink-0 rounded bg-ink px-1 font-mono text-[9px] font-semibold text-ink-foreground">{n.docs.length}</span>}
      <Handle type="source" position={Position.Right} className="!size-1 !border-0 !bg-transparent" />
    </div>
  )
}
const nodeTypes = { concept: ConceptView }

async function layout(nodes: CollectionMapNode[], edges: CollectionMapEdge[]) {
  const ELK = (await import('elkjs/lib/elk.bundled.js')).default
  const g = await new ELK().layout({
    id: 'root',
    layoutOptions: { 'elk.algorithm': 'stress', 'elk.stress.desiredEdgeLength': '160', 'elk.spacing.nodeNode': '38' },
    children: nodes.map((n) => ({ id: n.id, width: NODE_W(n.label, n.shared), height: 40 })),
    edges: edges.map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
  })
  return Object.fromEntries((g.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }]))
}

function Canvas({
  nodes,
  edges,
  colour,
  selected,
  onSelect,
}: {
  nodes: CollectionMapNode[]
  edges: CollectionMapEdge[]
  colour: (id: string) => string
  selected: string | null
  onSelect: (id: string | null) => void
}) {
  const [pos, setPos] = useState<Record<string, { x: number; y: number }> | null>(null)
  const { fitView } = useReactFlow()
  const { resolved } = useTheme()
  useEffect(() => {
    let live = true
    setPos(null)
    layout(nodes, edges).then((p) => live && setPos(p))
    return () => {
      live = false
    }
  }, [nodes, edges])
  useEffect(() => {
    if (pos) requestAnimationFrame(() => fitView({ padding: 0.15, maxZoom: 1.1, duration: 300 }))
  }, [pos, fitView])
  const near = useMemo(() => {
    if (!selected) return null
    const s = new Set([selected])
    for (const e of edges) {
      if (e.source === selected) s.add(e.target)
      if (e.target === selected) s.add(e.source)
    }
    return s
  }, [edges, selected])

  const flowNodes: FlowNode[] = useMemo(
    () =>
      pos
        ? nodes.map((n) => ({
            id: n.id,
            type: 'concept' as const,
            position: pos[n.id] ?? { x: 0, y: 0 },
            data: { node: n, colour, dim: !!near && !near.has(n.id), selected: n.id === selected },
          }))
        : [],
    [nodes, pos, near, selected, colour],
  )
  const flowEdges: Edge[] = useMemo(
    () =>
      edges.map((e) => {
        const on = !!selected && (e.source === selected || e.target === selected)
        const stroke = on || e.shared ? 'var(--foreground)' : 'var(--map-edge)'
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          label: on ? e.label : undefined,
          style: { stroke, strokeWidth: on ? 1.8 : e.shared ? 1.5 : 1, opacity: near && !on ? 0.2 : e.shared && !on ? 0.7 : 1 },
          labelStyle: { fontSize: 11, fill: 'var(--foreground)' },
          labelBgStyle: { fill: 'var(--card)' },
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: stroke },
        }
      }),
    [edges, selected, near],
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
      nodes={flowNodes}
      edges={flowEdges}
      nodeTypes={nodeTypes}
      onNodeClick={(_, n) => onSelect(n.id === selected ? null : n.id)}
      onPaneClick={() => onSelect(null)}
      nodesConnectable={false}
      minZoom={0.15}
      proOptions={{ hideAttribution: true }}
      style={{ colorScheme: resolved, background: 'transparent' }}
      fitView
    >
      <Background gap={24} size={1} color="var(--map-grid)" />
      <Controls showInteractive={false} position="bottom-left" />
    </ReactFlow>
  )
}

/** 2.1 collection map (PLAN-2.1 E2): one map across the collection's documents, bridges first. */
export function CollectionMap({ id, name }: { id: string; name: string }) {
  const [state, setState] = useState<CollectionMapState | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [bridges, setBridges] = useState(false)
  const [open, setOpen] = useState<PassageRef>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout>
    const poll = (start: boolean) =>
      getCollectionMap(id, start)
        .then((s) => {
          if (!live) return
          setState(s)
          if (s.status === 'working') timer = setTimeout(() => poll(false), POLL_MS)
        })
        .catch((e) => live && setFailed(e instanceof Error ? e.message : 'Could not reach the server.'))
    setFailed(null)
    poll(true)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [id, tick])

  const data = state?.map ?? null
  // On a phone the whole map is too small to read: start with what connects the documents (once, when it exists).
  const narrowStart = useRef(false)
  useEffect(() => {
    if (!narrowStart.current && data && data.shared_concepts > 0 && window.innerWidth < 640) {
      narrowStart.current = true
      setBridges(true)
    }
  }, [data])
  const docs = state?.documents ?? []
  const nameOf = (d: string) => docs.find((x) => x.id === d)?.filename ?? 'Document'
  // the three documents with the most concepts get a colour
  const colourOf = useMemo(() => {
    const count = new Map<string, number>()
    for (const n of data?.nodes ?? []) for (const d of n.docs) count.set(d, (count.get(d) ?? 0) + 1)
    const ranked = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([d]) => d)
    const slot = new Map(ranked.slice(0, SLOTS.length).map((d, i) => [d, SLOTS[i]]))
    return (d: string) => slot.get(d) ?? OTHER
  }, [data])
  const view = useMemo(() => {
    if (!data || !bridges) return data ? { nodes: data.nodes, edges: data.edges } : null
    const keep = new Set(data.nodes.filter((n) => n.shared).map((n) => n.id))
    for (const e of data.edges) {
      if (keep.has(e.source) || keep.has(e.target)) {
        keep.add(e.source)
        keep.add(e.target)
      }
    }
    return { nodes: data.nodes.filter((n) => keep.has(n.id)), edges: data.edges.filter((e) => keep.has(e.source) && keep.has(e.target)) }
  }, [data, bridges])
  const node = data?.nodes.find((n) => n.id === selected) ?? null

  return (
    <PinScope collectionId={id}>
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3 sm:px-6">
          <Link href={name ? collectionHref({ id, name }) : `/collections/${id}`} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-3.5" /> {name || 'Collection'}
          </Link>
          <h1 className="flex items-center gap-2 text-sm font-medium">
            <Network className="size-4 text-muted-foreground" aria-hidden="true" /> Map across {plural(docs.length || 0, 'document')}
          </h1>
          {data && (
            <span className="text-xs tabular-nums text-muted-foreground">
              {plural(data.nodes.length, 'concept')} · {data.shared_concepts} shared · {plural(data.edges.length, 'link')}
            </span>
          )}
          {data && data.shared_concepts > 0 && (
            <button
              onClick={() => setBridges((b) => !b)}
              aria-pressed={bridges}
              className={cn(
                'ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                bridges ? 'border-ink bg-ink text-ink-foreground' : 'border-border text-muted-foreground hover:bg-surface hover:text-foreground',
              )}
            >
              <Waypoints className="size-3.5" /> What connects them
            </button>
          )}
        </div>

        {/* documents: colour key and progress */}
        {docs.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border/70 px-4 py-2 text-xs sm:px-6">
            {docs.map((d) => (
              <span key={d.id} className="inline-flex min-w-0 max-w-[16rem] items-center gap-1.5 text-muted-foreground" title={d.error || d.filename}>
                {d.status === 'working' ? (
                  <Loader2 className="size-3 shrink-0 animate-spin" />
                ) : d.status === 'failed' ? (
                  <AlertCircle className="size-3 shrink-0 text-destructive" />
                ) : (
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: d.status === 'ready' ? colourOf(d.id) : 'var(--border)' }} />
                )}
                <span className="truncate">{stripExt(d.filename)}</span>
                {d.status === 'working' && <span className="shrink-0 text-[11px]">{d.progress?.message ?? 'mapping…'}</span>}
              </span>
            ))}
            {data && data.shared_concepts > 0 && (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="rounded bg-ink px-1 font-mono text-[9px] font-semibold text-ink-foreground">2</span> in several documents
              </span>
            )}
            {state && state.skipped > 0 && <span className="text-muted-foreground">+{state.skipped} not mapped (limit 12)</span>}
          </div>
        )}

        <div className="relative flex min-h-0 flex-1">
          <div className="relative min-w-0 flex-1">
            {failed ? (
              <Centre>
                <p className="font-medium">Couldn’t load the map</p>
                <p className="mt-1 text-sm text-muted-foreground">{failed}</p>
                <button onClick={() => setTick((t) => t + 1)} className={cn(btn.secondary, 'mt-4')}>
                  <RotateCcw className="size-4" /> Try again
                </button>
              </Centre>
            ) : !state ? (
              <Centre>
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </Centre>
            ) : state.status === 'empty' ? (
              <Centre>
                <p className="font-medium">No documents to map yet</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">Add finished documents to this collection, then come back.</p>
              </Centre>
            ) : !data || !view ? (
              <Centre>
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
                <p className="mt-3 font-medium">Mapping each document</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  Each document’s concepts are found and checked against its text first; the collection map joins them. This takes a
                  minute or two per document, once.
                </p>
              </Centre>
            ) : (
              <ReactFlowProvider>
                <Canvas nodes={view.nodes} edges={view.edges} colour={colourOf} selected={selected} onSelect={setSelected} />
              </ReactFlowProvider>
            )}
          </div>

          {node && (
            <aside className="absolute inset-y-0 right-0 z-10 flex w-[min(320px,100%)] flex-col border-l border-border bg-card shadow-raised sm:static sm:shadow-none">
              <div className="flex items-start gap-2 border-b border-border p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug">{node.label}</p>
                  <p className="label-mono mt-0.5">
                    {node.type}
                    {node.shared ? ` · in ${node.docs.length} documents` : ''}
                  </p>
                </div>
                <button onClick={() => setSelected(null)} className={btn.iconSm} aria-label="Close details">
                  <X />
                </button>
              </div>
              <div className="flex-1 space-y-5 overflow-y-auto p-4 text-[13px]">
                {node.docs.map((d) => {
                  const desc = node.descriptions.find((x) => x.doc_id === d)
                  const cites = node.cites.filter((c) => c.doc_id === d)
                  return (
                    <section key={d}>
                      <p className="flex items-center gap-1.5 text-xs font-medium">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ background: colourOf(d) }} aria-hidden="true" />
                        <span className="truncate">{stripExt(nameOf(d))}</span>
                        {desc?.support === 'yes' && <Check className="size-3 shrink-0 text-success" aria-label="Checked against the document" />}
                      </p>
                      {desc?.text && <p className="mt-1 leading-relaxed text-foreground/90">{desc.text}</p>}
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {cites.map((c) => (
                          <button
                            key={`${c.doc_id}-${c.chunk_id}`}
                            onClick={() => setOpen({ doc: { id: d, filename: nameOf(d) }, cite: c })}
                            className="rounded border border-border bg-surface px-1.5 py-px font-mono text-[10px] tabular-nums text-muted-foreground hover:border-ink/30 hover:text-foreground"
                          >
                            p. {c.page}
                          </button>
                        ))}
                      </span>
                    </section>
                  )
                })}
                <Links node={node} data={data!} onSelect={setSelected} nameOf={nameOf} />
              </div>
            </aside>
          )}
        </div>
      </div>
      <PassageSheet open={open} onClose={() => setOpen(null)} />
    </PinScope>
  )
}

function Links({ node, data, onSelect, nameOf }: { node: CollectionMapNode; data: MapData; onSelect: (id: string) => void; nameOf: (d: string) => string }) {
  const label = (id: string) => data.nodes.find((n) => n.id === id)?.label ?? id
  const links = data.edges.filter((e) => e.source === node.id || e.target === node.id)
  if (!links.length) return null
  return (
    <div>
      <p className="label-mono mb-1.5">Links</p>
      <ul className="space-y-1">
        {links.map((e) => (
          <li key={e.id}>
            <button
              onClick={() => onSelect(e.source === node.id ? e.target : e.source)}
              className="w-full rounded-md px-1.5 py-1 text-left hover:bg-muted"
              title={`From ${e.docs.map((d) => stripExt(nameOf(d))).join(' and ')}`}
            >
              {e.source === node.id ? (
                <>
                  <span className="text-muted-foreground">{e.label}</span> <span className="font-medium">{label(e.target)}</span>
                </>
              ) : (
                <>
                  <span className="font-medium">{label(e.source)}</span> <span className="text-muted-foreground">{e.label}</span>
                </>
              )}
              {e.shared && <span className="ml-1.5 text-[10px] text-muted-foreground">· in {e.docs.length} documents</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Centre({ children }: { children: React.ReactNode }) {
  return <Panel className="absolute inset-6 flex flex-col items-center justify-center border-dashed px-6 text-center shadow-none">{children}</Panel>
}
