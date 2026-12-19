'use client'

import { useEffect, useRef, useState } from 'react'
import { BookmarkPlus, AlertCircle, Check, ChevronRight, Copy, Lightbulb, RotateCcw, Mic, ShieldAlert, Square, ThumbsDown, ThumbsUp, Volume2, X , Zap, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { formatTime } from '@/lib/format'
import { removeFeedback, sendFeedback } from '@/lib/api'
import { useFeature } from '@/lib/features'
import { Speaker, canSpeak } from '@/lib/voice/speech'
import type { ChatMessage, Feedback, FeedbackReason, GuardNotice } from '@/lib/types'
import { Rise } from '@/components/shared/rise'
import { Markdown } from './markdown'
import { AgentTrace, SelfCheck } from './agent-trace'
import { RouteChip } from './route-chip'
import { CoverageChips } from './coverage-chips'
import { WebPart, splitWeb } from './web-part'
import { SAVE_NAME, SaveAnswerDialog, useSaveTargets } from '@/components/connectors/save-to-notion'
import { APPS } from '@/components/connectors/app-icon'
import { VisualAnswerView } from '@/components/visual/visual-answer'
import { ImageCard, PageCard } from '@/components/visual/page-card'
import { PinButton } from '@/components/notebook/pin-button'
import { ExtractionView } from '@/components/visual/extraction-view'
import { ResearchView } from '@/components/visual/research-view'

const secs = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`)

/** What the prompt-injection guard did for this answer, in one quiet line. */
function GuardNote({ guard }: { guard: GuardNotice }) {
  const parts: string[] = []
  if (guard.leaked) parts.push('the model started repeating its internal instructions, so the answer was withheld')
  if (guard.blocked_urls.length)
    parts.push(`${guard.blocked_urls.length} link${guard.blocked_urls.length > 1 ? 's' : ''} not found in your document ${guard.blocked_urls.length > 1 ? 'were' : 'was'} disabled`)
  if (guard.images_removed) parts.push(`${guard.images_removed} image${guard.images_removed > 1 ? 's' : ''} not loaded`)
  if (guard.flagged.length)
    parts.push(
      `source${guard.flagged.length > 1 ? 's' : ''} ${guard.flagged.join(', ')} contain${guard.flagged.length > 1 ? '' : 's'} text addressed to an AI, treated as data`,
    )
  if (!parts.length) return null
  return (
    <p className="mt-3 flex items-start gap-2 rounded-lg border border-brand/25 bg-brand/[0.04] px-3 py-2 text-xs leading-relaxed text-foreground/80">
      <ShieldAlert className="mt-px size-3.5 shrink-0 text-brand" />
      <span>
        <span className="font-medium text-foreground">Injection guard:</span> {parts.join('; ')}.
      </span>
    </p>
  )
}

/** The backend labels opinion sections with this line (services/conversation.py REASONING_HEADING). */
const REASONING_HEADING = 'My reasoning (not stated in the document)'

/** Split an answer into its cited facts and the labelled reasoning section, if any. */
export function splitReasoning(content: string): [string, string] {
  const i = content.indexOf(REASONING_HEADING)
  if (i < 0) return [content, '']
  const lineStart = content.lastIndexOf('\n', i) + 1
  const lineEnd = content.indexOf('\n', i)
  return [content.slice(0, lineStart).trimEnd(), lineEnd < 0 ? '' : content.slice(lineEnd + 1).trim()]
}

const REASONS: { id: FeedbackReason; label: string }[] = [
  { id: 'wrong', label: 'Wrong' },
  { id: 'not_cited', label: 'Not backed by a source' },
  { id: 'incomplete', label: 'Incomplete' },
  { id: 'other', label: 'Something else' },
]

/** Optional detail after a thumbs-down: why, plus a short note. The vote itself is already saved. */
function FeedbackDetails({
  message,
  onDone,
  onSaved,
}: {
  message: ChatMessage
  onDone: () => void
  onSaved: (fb: Feedback) => void
}) {
  const [reason, setReason] = useState<FeedbackReason | null>(message.feedback?.reason ?? null)
  const [comment, setComment] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    if (!message.serverId) return
    setSaving(true)
    try {
      await sendFeedback(message.serverId, -1, reason, comment)
      onSaved({ rating: -1, reason })
      toast.success('Thanks, that helps improve DocuMind')
      onDone()
    } catch {
      toast.error('Could not save your feedback')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-3 rounded-lg border border-border bg-card p-3 shadow-soft animate-in fade-in-0 slide-in-from-top-1 duration-200">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium">What went wrong?</p>
        <button onClick={onDone} className="rounded p-0.5 text-muted-foreground hover:text-foreground" aria-label="Close">
          <X className="size-3.5" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Reason">
        {REASONS.map((r) => (
          <button
            key={r.id}
            role="radio"
            aria-checked={reason === r.id}
            onClick={() => setReason(reason === r.id ? null : r.id)}
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs transition-colors',
              reason === r.id ? 'border-ink/40 bg-surface-2 text-foreground' : 'border-border text-muted-foreground hover:border-ink/25 hover:text-foreground',
            )}
          >
            {r.label}
          </button>
        ))}
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value.slice(0, 500))}
        placeholder="Optional: what should it have said?"
        rows={2}
        className="mt-2 w-full resize-none rounded-md border border-border bg-background px-2.5 py-1.5 text-xs outline-none placeholder:text-muted-foreground focus:border-ink/30"
      />
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">Your note is deleted with the chat after 7 days.</span>
        <div className="flex gap-1.5">
          <button onClick={onDone} className="rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground">
            Skip
          </button>
          <button
            onClick={submit}
            disabled={saving || (!reason && !comment.trim())}
            className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground transition-opacity disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  )
}

const TOOL_LABELS: Record<string, string> = {
  search_document: 'Searched the document',
  search_all_documents: 'Searched all documents',
  calculate: 'Ran a calculation',
  extract_metadata: 'Read document metadata',
  summarize_section: 'Read a page range',
}

/** What was asked, set as the headline of its answer. Long questions are set smaller. */
export function UserMessage({ message, first }: { message: ChatMessage; first?: boolean }) {
  const n = message.content.length
  return (
    <div className={cn('ask-q', first && 'ask-q-first')}>
      <h2 className={cn('whitespace-pre-wrap', n < 70 ? 'text-[clamp(1.6rem,1.2rem+1.5vw,2.35rem)]' : n < 180 ? 'text-[clamp(1.35rem,1.1rem+0.9vw,1.75rem)]' : 'text-[1.12rem] !font-medium !leading-[1.45] !tracking-[-0.01em]')}>
        {n < 180 ? <Rise plain text={message.content} /> : message.content}
      </h2>
      {message.spoken && (
        <p className="mt-2 flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <Mic className="size-3.5" /> asked out loud
        </p>
      )}
    </div>
  )
}

/** Live status while an answer is pending. Only shows states the client actually knows. */
function Working({ message }: { message: ChatMessage }) {
  const lastTool = message.tools?.[message.tools.length - 1]
  const label = lastTool
    ? `${TOOL_LABELS[lastTool] || lastTool}…`
    : message.mode === 'agent'
      ? 'Working out what to look for…'
      : 'Looking through the pages…'
  return (
    <div className="flex items-center gap-5 py-2" aria-live="polite">
      <span className="leafing" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="pulse-text text-[16px] text-muted-foreground">{label}</span>
    </div>
  )
}

export function AssistantMessage({
  message,
  selected,
  evidence,
  onShowSources,
  onCite,
  onRegenerate,
  onReask,
  onFeedback,
  onAsk,
  isLast,
}: {
  message: ChatMessage
  selected: boolean
  /** its passages are the ones in the margin */
  evidence?: boolean
  onShowSources: () => void
  onCite: (n: number) => void
  onRegenerate?: () => void
  /** C2: re-ask the last question in another mode (auto-routed answers only). */
  onReask?: (mode: 'rag' | 'agent') => void
  /** Update this answer's rating in the conversation state. */
  onFeedback?: (fb: Feedback | null) => void
  /** Visuals 2: send a follow-up (e.g. "make it a tree" from the diagram's layout buttons); latest answer only. */
  onAsk?: (q: string) => void
  isLast: boolean
}) {
  const [copied, setCopied] = useState(false)
  const saveTargets = useSaveTargets()
  const [saving, setSaving] = useState(false)
  const saveNames = saveTargets.map((a) => SAVE_NAME[a])
  const saveLabel = `Save to ${saveNames.length > 1 ? `${saveNames.slice(0, -1).join(', ')} or ${saveNames.at(-1)}` : saveNames[0]}`
  const [asking, setAsking] = useState(false)
  const [reading, setReading] = useState(false)
  const readerRef = useRef<Speaker | null>(null)
  useEffect(() => () => readerRef.current?.stop(), [])
  const feedbackOn = useFeature('feedback')
  const canRate = feedbackOn && !!message.serverId && !!onFeedback && message.status === 'done'
  const rating = message.feedback?.rating

  // Optimistic: the icon flips at once; on failure it flips back.
  const vote = async (value: 1 | -1) => {
    if (!message.serverId || !onFeedback) return
    const before = message.feedback ?? null
    if (rating === value) {
      onFeedback(null)
      setAsking(false)
      try {
        await removeFeedback(message.serverId)
      } catch {
        onFeedback(before)
        toast.error('Could not remove your feedback')
      }
      return
    }
    onFeedback({ rating: value, reason: null })
    setAsking(value === -1)
    try {
      await sendFeedback(message.serverId, value)
    } catch {
      onFeedback(before)
      setAsking(false)
      toast.error('Could not save your feedback')
    }
  }
  const streaming = message.status === 'streaming'
  const sources = message.sources || []
  const pages = Array.from(new Set(sources.map((s) => s.page))).sort((a, b) => a - b)

  const copy = async () => {
    await navigator.clipboard.writeText(message.content)
    setCopied(true)
    toast.success('Copied to clipboard')
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <article className="ask-a group animate-in fade-in-0 duration-300" data-evidence={evidence || undefined}>
      {saveTargets.length > 0 && <SaveAnswerDialog message={message} targets={saveTargets} open={saving} onOpenChange={setSaving} />}
      {message.route && <RouteChip route={message.route} onReask={message.status === 'streaming' ? undefined : onReask} />}
      {message.private && <PrivateBadge info={message.private} />}
      {message.steps && message.steps.length > 0 && <AgentTrace steps={message.steps} live={streaming && !message.content} />}

      {!message.steps?.length && message.tools && message.tools.length > 0 && (
        <ol className="mb-3 space-y-1 border-l border-border pl-3">
          {message.tools.map((t, i) => (
            <li key={`${t}-${i}`} className="flex items-center gap-2 text-xs text-muted-foreground animate-in fade-in-0 slide-in-from-left-1">
              <span className="font-mono text-[10px] tabular-nums text-muted-foreground/70">{String(i + 1).padStart(2, '0')}</span>
              {TOOL_LABELS[t] || t}
            </li>
          ))}
        </ol>
      )}

      {streaming && !message.content && !message.steps?.length && <Working message={message} />}

      {message.content && (
        <div
          className={cn(
            streaming &&
              '[&_.prose-answer>*:last-child]:after:ml-0.5 [&_.prose-answer>*:last-child]:after:inline-block [&_.prose-answer>*:last-child]:after:h-[1.05em] [&_.prose-answer>*:last-child]:after:w-[2px] [&_.prose-answer>*:last-child]:after:translate-y-[3px] [&_.prose-answer>*:last-child]:after:bg-brand [&_.prose-answer>*:last-child]:after:animate-caret [&_.prose-answer>*:last-child]:after:content-[""]',
          )}
        >
          {message.visual?.kind === 'research' ? (
            <ResearchView v={message.visual} />
          ) : message.visual?.kind === 'extraction' ? (
            <ExtractionView v={message.visual} />
          ) : message.visual?.kind === 'page' || message.visual?.kind === 'image' ? (
            <>
              <p className="text-[15px] leading-relaxed">{message.content}</p>
              {message.visual.kind === 'page' ? <PageCard v={message.visual} /> : <ImageCard v={message.visual} />}
            </>
          ) : message.visual ? (
            <VisualAnswerView visual={message.visual} sources={sources} onCite={onCite} onAsk={onAsk} />
          ) : (() => {
            const [docPart] = splitWeb(message.content)
            const [facts, reasoning] = splitReasoning(docPart)
            const cites = sources.length || (streaming ? 10 : 0)
            return (
              <>
                {facts && <Markdown content={facts} sources={sources} onCite={onCite} citeCount={cites} />}
                {facts !== docPart && (
                  <div className="mt-4 rounded-lg border border-dashed border-border bg-surface/60 px-4 py-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Lightbulb className="size-3.5" /> DocuMind’s reasoning · not stated in the document
                    </p>
                    {reasoning && <Markdown content={reasoning} sources={sources} onCite={onCite} citeCount={cites} />}
                  </div>
                )}
              </>
            )
          })()}
        </div>
      )}

      {message.coverage && !streaming && <CoverageChips coverage={message.coverage} />}

      {(() => {
        const [, webText] = splitWeb(message.content)
        return webText !== null || message.web?.status === 'searching' ? (
          <WebPart text={webText} web={message.web} sources={sources} onCite={onCite} streaming={streaming} />
        ) : null
      })()}

      {message.cached && (
        <p
          className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground"
          title={`Earlier question: “${message.cached.question}”. Same numbers, names and settings; ${Math.round(message.cached.similarity * 100)}% similar in meaning.`}
        >
          <Zap className="size-3.5" /> Answered instantly from an earlier identical question
          {message.cached.created_at ? ` (${new Date(message.cached.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})` : ''}
        </p>
      )}

      {message.mode === 'agent' && message.content && <SelfCheck claims={message.claims} pending={streaming} />}

      {message.guard && <GuardNote guard={message.guard} />}

      {message.status === 'error' && (
        <p className="mt-2 flex items-center gap-2 text-sm text-destructive">
          <AlertCircle className="size-4" />
          {message.content ? 'The answer was cut off.' : 'Something went wrong while answering. Try again.'}
        </p>
      )}
      {message.status === 'stopped' && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Square className="size-3" /> Stopped
        </p>
      )}

      {!streaming && (sources.length > 0 || message.content) && (
        <div className="mt-4 flex flex-wrap items-center gap-x-1 gap-y-2">
          {sources.length > 0 && (
            <button
              onClick={onShowSources}
              className={cn(
                'group/src mr-2 inline-flex items-center gap-2.5 rounded-full border py-1.5 pl-2 pr-3 text-[13px] transition-colors',
                selected ? 'border-foreground/25 text-foreground' : 'border-border text-muted-foreground hover:border-foreground/25 hover:text-foreground',
              )}
            >
              <span className="flex -space-x-1">
                {sources.slice(0, 3).map((_, i) => (
                  <span key={i} className="slip-n !h-5 !min-w-5 !text-[10px] ring-2 ring-background">
                    {i + 1}
                  </span>
                ))}
              </span>
              {sources.length} source{sources.length > 1 ? 's' : ''}
              <span className="text-muted-foreground">page{pages.length > 1 ? 's' : ''} {pages.slice(0, 4).join(', ')}{pages.length > 4 ? '…' : ''}</span>
              <ChevronRight className="size-3 transition-transform group-hover/src:translate-x-0.5" />
            </button>
          )}
          {message.content && (
            <div
              className={cn(
                'flex items-center gap-0.5 text-muted-foreground opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-within:opacity-100',
                (rating || asking) && '[@media(hover:hover)]:opacity-100',
              )}
            >
              <button onClick={copy} className="inline-flex size-8 items-center justify-center rounded-full hover:bg-accent hover:text-foreground" aria-label="Copy answer" title="Copy">
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              </button>
              {message.serverId && message.status === 'done' && <PinButton target={{ kind: 'answer', messageId: message.serverId }} />}
              {canRate && (
                <>
                  <button
                    onClick={() => vote(1)}
                    className={cn('inline-flex size-8 items-center justify-center rounded-full hover:bg-accent hover:text-foreground', rating === 1 && 'bg-accent text-foreground')}
                    aria-label="Good answer"
                    aria-pressed={rating === 1}
                    title="Good answer"
                  >
                    <ThumbsUp className={cn('size-3.5', rating === 1 && 'fill-current')} />
                  </button>
                  <button
                    onClick={() => vote(-1)}
                    className={cn('inline-flex size-8 items-center justify-center rounded-full hover:bg-accent hover:text-foreground', rating === -1 && 'bg-accent text-foreground')}
                    aria-label="Bad answer"
                    aria-pressed={rating === -1}
                    title="Bad answer"
                  >
                    <ThumbsDown className={cn('size-3.5', rating === -1 && 'fill-current')} />
                  </button>
                </>
              )}
              {canSpeak() && (
                <button
                  onClick={() => {
                    if (reading) return readerRef.current?.stop()
                    const sp = new Speaker(message.voice?.lang ?? (/[ऀ-ॿ]/.test(message.content) ? 'hi' : 'en'), (st) => setReading(st === 'speaking'), undefined, () => toast.message('This device has no Hindi voice', { description: 'Chrome and Edge include Hindi voices.' }))
                    readerRef.current = sp
                    sp.feed(message.content, true)
                  }}
                  className={cn('inline-flex size-8 items-center justify-center rounded-full hover:bg-accent hover:text-foreground', reading && 'bg-accent text-foreground')}
                  aria-label={reading ? 'Stop reading aloud' : 'Read aloud'}
                  aria-pressed={reading}
                  title={reading ? 'Stop' : 'Read aloud'}
                >
                  <Volume2 className="size-3.5" />
                </button>
              )}
              {saveTargets.length > 0 && !streaming && (
                <button
                  onClick={() => setSaving(true)}
                  className="inline-flex size-8 items-center justify-center rounded-full hover:bg-accent hover:text-foreground"
                  aria-label={saveLabel}
                  title={saveLabel}
                >
                  {saveTargets.length === 1 ? APPS[saveTargets[0]].mark('size-4') : <BookmarkPlus className="size-3.5" />}
                </button>
              )}
              {isLast && onRegenerate && (
                <button onClick={onRegenerate} className="inline-flex size-8 items-center justify-center rounded-full hover:bg-accent hover:text-foreground" aria-label="Regenerate" title="Regenerate">
                  <RotateCcw className="size-3.5" />
                </button>
              )}
              <span className="ml-1.5 whitespace-nowrap font-mono text-[11px]">{formatTime(message.timestamp)}</span>
              {message.voice?.firstAudioMs !== undefined && (
                <span className="ml-2 hidden font-mono text-[11px] text-muted-foreground/80 md:inline" title="From the end of your question to the first spoken word">
                  · voice: heard in {secs(message.voice.heardMs ?? 0)} · first audio {secs(message.voice.firstAudioMs)}
                </span>
              )}
              {message.perf && (
                <span
                  className="ml-2 hidden min-w-0 truncate font-mono text-[11px] text-muted-foreground/80 md:inline"
                  title={`${message.perf.models.join(', ')}${message.perf.traced ? ' · traced in Langfuse' : ''}`}
                >
                  · {secs(message.perf.total_ms)} total · retrieval {secs(message.perf.retrieval_ms)} · LLM {secs(message.perf.llm_ms)} ·{' '}
                  {(message.perf.tokens_in + message.perf.tokens_out).toLocaleString()} tokens · {message.perf.llm_calls} call{message.perf.llm_calls === 1 ? '' : 's'}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {asking && canRate && rating === -1 && (
        <FeedbackDetails message={message} onDone={() => setAsking(false)} onSaved={(fb) => onFeedback?.(fb)} />
      )}
    </article>
  )
}

/** Private mode: this answer was written by a model in this browser; while it loads, how far along it is. */
function PrivateBadge({ info }: { info: NonNullable<ChatMessage['private']> }) {
  const loading = info.state === 'loading'
  const pct = Math.round((info.progress ?? 0) * 100)
  return (
    <div
      className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/8 px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300"
      title="Written by a model running in this browser. No outside AI service saw this question or answer; DocuMind's server only searched your documents, and saved nothing."
    >
      <Lock className="size-3.5" />
      {loading ? (
        <span className="inline-flex items-center gap-2">
          {pct > 0 ? `Loading ${info.model} on this device · ${pct}%` : `Starting ${info.model} on this device`}
          <span className="relative h-1 w-16 overflow-hidden rounded-full bg-emerald-500/15">
            <span className="absolute inset-y-0 left-0 rounded-full bg-emerald-500 transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </span>
        </span>
      ) : info.state === 'error' ? (
        <span>Private mode · {info.model}</span>
      ) : (
        <span className={cn(info.state === 'answering' && 'pulse-text')}>
          {info.state === 'answering' ? 'Writing on this device' : 'Answered on this device'} · {info.model}
        </span>
      )}
    </div>
  )
}
