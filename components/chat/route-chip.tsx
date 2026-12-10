'use client'

import { Bot, FileText, MessageCircle, RotateCcw, Telescope } from 'lucide-react'
import type { RouteInfo } from '@/lib/types'

const ROUTE = {
  rag: { label: 'Fast answer', icon: Telescope },
  agent: { label: 'Agent', icon: Bot },
  brief: { label: 'From the brief', icon: FileText },
  smalltalk: { label: 'Small talk', icon: MessageCircle },
} as const

const INTENT: Record<RouteInfo['intent'], string> = {
  fact: 'a direct question',
  opinion: 'asks for a judgement',
  multi_part: 'several parts',
  visual: 'a visual request',
  summary: 'a summary',
  smalltalk: 'small talk',
}

/**
 * C2 auto mode: how DocuMind chose to answer, and why. The reason is the backend's own wording
 * (services/routing.py); the switch re-asks the question in the other mode and keeps that mode for
 * this conversation.
 */
export function RouteChip({ route, onReask }: { route: RouteInfo; onReask?: (mode: 'rag' | 'agent') => void }) {
  const r = ROUTE[route.route] ?? ROUTE.rag
  const other = route.route === 'agent' ? ('rag' as const) : ('agent' as const)
  const by = route.source === 'model' ? `intent model, ${Math.round(route.confidence * 100)}% sure` : 'rules'
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground animate-in fade-in-0">
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2 py-0.5 text-foreground/80"
        title={`${route.reason}. Decided by the ${by} in ${route.ms} ms.`}
      >
        <r.icon className="size-3" />
        <span className="font-medium">{r.label}</span>
        <span className="text-muted-foreground">· {INTENT[route.intent] ?? route.intent}</span>
      </span>
      <span className="hidden sm:inline">{route.reason}</span>
      {onReask && route.route !== 'smalltalk' && (
        <button
          onClick={() => onReask(other)}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-muted-foreground underline-offset-2 hover:bg-accent hover:text-foreground"
          title={other === 'agent' ? 'Ask again with the research agent (slower, checks every claim)' : 'Ask again with a fast answer'}
        >
          <RotateCcw className="size-3" />
          {other === 'agent' ? 'Use the agent' : 'Fast answer instead'}
        </button>
      )}
    </div>
  )
}
