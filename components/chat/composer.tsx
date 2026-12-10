'use client'

import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, Bot, Sparkles, Square, Telescope } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ChatMode } from '@/lib/types'
import { Kbd } from '@/components/shared/brand'

export interface ComposerHandle {
  focus: () => void
  setValue: (v: string) => void
}

const MODES: { id: ChatMode; label: string; icon: typeof Bot; hint: string }[] = [
  { id: 'auto', label: 'Auto', icon: Sparkles, hint: 'DocuMind picks a fast answer, the agent or the brief for each question, and says why.' },
  { id: 'rag', label: 'Retrieve', icon: Telescope, hint: 'Hybrid search + rerank, then one grounded answer. Fast.' },
  { id: 'agent', label: 'Agent', icon: Bot, hint: 'Splits multi-part questions, retries weak searches, and self-checks every claim. Slower, more careful.' },
]

export const Composer = forwardRef<
  ComposerHandle,
  {
    onSend: (text: string) => void
    onStop: () => void
    busy: boolean
    disabled?: boolean
    mode: ChatMode
    onModeChange: (m: ChatMode) => void
    placeholder?: string
    /** Extra controls left of the send button (voice input). */
    extra?: React.ReactNode
    /** The backend can route by itself (C2 auto mode). */
    autoAvailable?: boolean
  }
>(function Composer({ onSend, onStop, busy, disabled, mode, onModeChange, placeholder, extra, autoAvailable }, ref) {
  const [value, setValue] = useState('')
  const taRef = useRef<HTMLTextAreaElement>(null)

  useImperativeHandle(ref, () => ({
    focus: () => taRef.current?.focus(),
    setValue: (v) => {
      setValue(v)
      requestAnimationFrame(() => taRef.current?.focus())
    },
  }))

  // Auto-grow up to ~8 lines.
  useLayoutEffect(() => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = '0px'
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`
  }, [value])

  const send = () => {
    const text = value.trim()
    if (!text || busy || disabled) return
    onSend(text)
    setValue('')
  }

  const modes = MODES.filter((m) => m.id !== 'auto' || autoAvailable)
  const activeMode = modes.find((m) => m.id === mode) ?? modes[0]

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div
        className={cn(
          'relative overflow-hidden rounded-xl border bg-card shadow-raised transition-[border-color,box-shadow] duration-200',
          busy ? 'border-ink/30' : 'border-border focus-within:border-ink/40',
        )}
      >
        {busy && <span className="absolute inset-x-0 top-0 h-px overflow-hidden" aria-hidden="true"><span className="block h-full w-1/3 bg-brand animate-scan" /></span>}
        <textarea
          ref={taRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
          rows={1}
          disabled={disabled}
          placeholder={placeholder || 'Ask a question about this document…'}
          className="block max-h-[200px] w-full resize-none bg-transparent px-4 pb-1.5 pt-3.5 text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed"
          aria-label="Message"
        />
        <div className="flex items-center gap-2 px-2.5 pb-2.5 pt-1">
          <div className="flex rounded-lg bg-surface p-0.5" role="radiogroup" aria-label="Answer mode">
            {modes.map((m) => (
              <button
                key={m.id}
                role="radio"
                aria-checked={mode === m.id}
                title={m.hint}
                onClick={() => onModeChange(m.id)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-all duration-200',
                  mode === m.id ? 'bg-card font-medium text-foreground shadow-soft' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <m.icon className="size-3.5" />
                {m.label}
              </button>
            ))}
          </div>
          <span className="hidden truncate text-[11px] text-muted-foreground xl:block">{activeMode.hint}</span>
          {extra && <div className="ml-auto flex items-center gap-1">{extra}</div>}
          {busy ? (
            <button onClick={onStop} className={cn(!extra && 'ml-auto', 'flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink text-ink-foreground transition hover:bg-ink/85 active:scale-95')} aria-label="Stop generating" title="Stop">
              <Square className="size-3 fill-current" />
            </button>
          ) : (
            <button
              onClick={send}
              disabled={!value.trim() || disabled}
              className={cn(!extra && 'ml-auto', 'flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink text-ink-foreground transition hover:bg-ink/85 active:scale-95 disabled:bg-muted disabled:text-muted-foreground')}
              aria-label="Send"
            >
              <ArrowUp className="size-4" />
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 hidden items-center justify-center gap-1.5 text-[11px] text-muted-foreground sm:flex">
        <Kbd>Enter</Kbd> send <span className="text-border">·</span> <Kbd>Shift</Kbd><Kbd>Enter</Kbd> new line <span className="text-border">·</span> answers cite their sources
      </p>
    </div>
  )
})
