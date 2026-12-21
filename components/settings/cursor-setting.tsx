'use client'

import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { CREASES, POINTING, useCursorChoice, type CursorChoice } from '@/components/layout/site-cursor'

const CHOICES: { id: CursorChoice; label: string; hint: string }[] = [
  { id: 'documind', label: 'DocuMind’s', hint: 'Glides a little, turns into a hand over anything you can press, and stays dark on light things and light on dark ones' },
  { id: 'system', label: 'Your computer’s', hint: 'Exactly what you see everywhere else' },
]

/** The two cursors, each drawn on its card so you can see what you're choosing. */
export function CursorSetting() {
  const [choice, setChoice] = useCursorChoice()
  return (
    <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Cursor">
      {CHOICES.map((c) => (
        <button
          key={c.id}
          role="radio"
          aria-checked={choice === c.id}
          onClick={() => setChoice(c.id)}
          className={cn(
            'flex items-center gap-4 rounded-2xl border bg-card p-4 text-left transition-[transform,border-color,box-shadow] duration-300 ease-[var(--ease-out-expo)] hover:-translate-y-0.5 hover:shadow-raised',
            choice === c.id ? 'border-brand ring-2 ring-brand/25' : 'border-border',
          )}
        >
          <span className="flex h-14 w-20 shrink-0 items-center justify-center gap-2 rounded-xl bg-surface" aria-hidden="true">
            {c.id === 'documind' ? (
              <>
                <svg viewBox="0 0 24 24" className="size-5 overflow-visible">
                  <path d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.12 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.12a.5.5 0 0 1-.95.06z"
                    fill="var(--foreground)" stroke="var(--background)" strokeWidth="1.6" strokeLinejoin="round" paintOrder="stroke" />
                </svg>
                <svg viewBox="0 0 16 20" className="h-[21px] w-[17px] overflow-visible">
                  <path d={POINTING} fill="var(--foreground)" stroke="var(--background)" strokeWidth="1.7" strokeLinejoin="round" paintOrder="stroke" />
                  <path d={CREASES} fill="none" stroke="var(--background)" strokeWidth="0.7" strokeLinecap="round" />
                </svg>
              </>
            ) : (
              <svg viewBox="0 0 12 19" className="h-5 w-auto">
                <path d="M1 1v15l3.6-3.4 2.3 5.3 2.2-1-2.3-5.1H12z" fill="#fff" stroke="#000" strokeWidth="1" strokeLinejoin="round" />
              </svg>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-[15px]">
              {c.label}
              {choice === c.id && <Check className="ml-auto size-4" />}
            </span>
            <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{c.hint}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
