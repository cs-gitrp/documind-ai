'use client'

import { useEffect, useMemo, useState } from 'react'
import { Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, type Edge, type Node, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { Source, VisualAnswer } from '@/lib/types'
import { useTheme } from '@/lib/theme'
import { Chips, type Cite } from './visual-answer'

type Flow = Extract<VisualAnswer, { kind: 'flow' }>
type StepNode = Node<{ text: string; cites: number[]; n: number; sources: Source[]; onCite?: Cite }, 'step'>

const W = 230
const H = (text: string) => 44 + Math.max(0, Math.ceil(text.length / 30) - 1) * 18

function StepView({ data }: NodeProps<StepNode>) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-[13px] leading-snug shadow-soft" style={{ width: W }}>
      <Handle type="target" position={Position.Top} className="!size-1 !border-0 !bg-transparent" />
      <span className="mr-1.5 font-mono text-[10.5px] text-muted-foreground">{data.n}</span>
      {data.text}
      <Chips cites={data.cites} sources={data.sources} onCite={data.onCite} />
      <Handle type="source" position={Position.Bottom} className="!size-1 !border-0 !bg-transparent" />
    </div>
  )
}

const nodeTypes = { step: StepView }

/** S4 flowchart: top-down layered layout (ELK), branches labelled with their condition. */
function FlowCanvas({ v, sources, onCite }: { v: Flow; sources: Source[]; onCite?: Cite }) {
  const [pos, setPos] = useState<Record<string, { x: number; y: number }> | null>(null)
  const { resolved } = useTheme()

  useEffect(() => {
    let live = true
    import('elkjs/lib/elk.bundled.js').then(async ({ default: ELK }) => {
      const g = await new ELK().layout({
        id: 'flow',
        layoutOptions: { 'elk.algorithm': 'layered', 'elk.direction': 'DOWN', 'elk.spacing.nodeNode': '28', 'elk.layered.spacing.nodeNodeBetweenLayers': '40' },
        children: v.steps.map((s) => ({ id: s.id, width: W, height: H(s.text) })),
        edges: v.arrows.map((a, i) => ({ id: `e${i}`, sources: [a.from], targets: [a.to] })),
      })
      if (live) setPos(Object.fromEntries((g.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }])))
    })
    return () => {
      live = false
    }
  }, [v])

  const nodes: StepNode[] = useMemo(
    () => (pos ? v.steps.map((s, i) => ({ id: s.id, type: 'step' as const, position: pos[s.id], data: { text: s.text, cites: s.cites, n: i + 1, sources, onCite } })) : []),
    [pos, v.steps, sources, onCite],
  )
  // A label repeated on several arrows says nothing per arrow (shown once below the chart instead).
  const repeated = useMemo(() => {
    const n = new Map<string, number>()
    v.arrows.forEach((a) => a.label && n.set(a.label, (n.get(a.label) ?? 0) + 1))
    return new Set([...n].filter(([, c]) => c > 1).map(([l]) => l))
  }, [v.arrows])
  const edges: Edge[] = useMemo(
    () =>
      v.arrows.map((a, i) => ({
        id: `e${i}`,
        source: a.from,
        target: a.to,
        label: a.label && !repeated.has(a.label) ? a.label : undefined,
        labelStyle: { fontSize: 11, fill: 'var(--foreground)' },
        labelBgStyle: { fill: 'var(--card)' },
        style: { stroke: 'var(--map-edge)', strokeWidth: 1.2 },
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: 'var(--map-edge)' },
      })),
    [v.arrows, repeated],
  )
  const height = pos ? Math.max(...v.steps.map((s) => (pos[s.id]?.y ?? 0) + H(s.text))) + 24 : 240
  return (
    <>
    <div style={{ height: Math.min(height, 620) }} className="w-full">
      {pos && (
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.08, maxZoom: 1 }}
          nodesConnectable={false}
          nodesDraggable={false}
          zoomOnScroll={false}
          preventScrolling={false}
          panOnDrag={height > 620}
          proOptions={{ hideAttribution: true }}
          style={{ colorScheme: resolved, background: 'transparent' }}
        />
      )}
    </div>
    {repeated.size > 0 && (
      <p className="mt-1 px-1 text-xs text-muted-foreground">Arrows: {[...repeated].join('; ')}</p>
    )}
    </>
  )
}

export function FlowView(props: { v: Flow; sources: Source[]; onCite?: Cite }) {
  return (
    <ReactFlowProvider>
      <FlowCanvas {...props} />
    </ReactFlowProvider>
  )
}
