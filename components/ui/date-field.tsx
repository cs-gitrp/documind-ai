'use client'

import { useEffect, useRef, useState } from 'react'
import { Popover } from '@base-ui/react/popover'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

const pad = (n: number) => String(n).padStart(2, '0')
/** Dates here are plain calendar days ("2026-12-18"), never moments, so no time zone can move them. */
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const day = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const addDays = (s: string, n: number) => {
  const d = day(s)
  d.setDate(d.getDate() + n)
  return iso(d)
}
const addMonths = (s: string, n: number) => {
  const d = day(s)
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate()
  return iso(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)))
}
/** Weeks start on Monday. */
const weekday = (s: string) => (day(s).getDay() + 6) % 7
const KEYS: Record<string, (s: string) => string> = {
  ArrowLeft: (s) => addDays(s, -1),
  ArrowRight: (s) => addDays(s, 1),
  ArrowUp: (s) => addDays(s, -7),
  ArrowDown: (s) => addDays(s, 7),
  Home: (s) => addDays(s, -weekday(s)),
  End: (s) => addDays(s, 6 - weekday(s)),
  PageUp: (s) => addMonths(s, -1),
  PageDown: (s) => addMonths(s, 1),
}

/** A day, picked from a small calendar. `value` is "2026-12-18", or empty for none. */
export function DateField({ value, onChange, label, className }: { value: string; onChange: (v: string) => void; label: string; className?: string }) {
  const today = iso(new Date())
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(value || today) // the day the keyboard is on; its month is the one shown
  const grid = useRef<HTMLDivElement>(null)
  const onDay = useRef<HTMLButtonElement>(null)
  const moved = useRef(false)

  useEffect(() => {
    if (moved.current) grid.current?.querySelector<HTMLElement>(`[data-day="${at}"]`)?.focus()
    moved.current = false
  }, [at])

  const first = day(`${at.slice(0, 7)}-01`)
  const lead = weekday(iso(first))
  const start = addDays(iso(first), -lead)
  const weeks = Math.ceil((lead + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7)
  const pick = (s: string) => {
    onChange(s)
    setOpen(false)
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        if (o) setAt(value || today)
        setOpen(o)
      }}
    >
      <Popover.Trigger
        aria-label={`${label}: ${value ? day(value).toLocaleDateString(undefined, { dateStyle: 'full' }) : 'none chosen'}`}
        className={cn(
          'flex h-10 w-full cursor-pointer items-center gap-2 rounded-lg border border-input bg-card px-3 text-left text-base outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring data-popup-open:border-ink/40 sm:text-sm',
          className,
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate tabular-nums', value ? 'text-foreground' : 'text-muted-foreground')}>
          {value ? day(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Choose a day'}
        </span>
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={8} collisionPadding={12} className="isolate z-[60]">
          <Popover.Popup className="menu-sheet w-[18.5rem]" initialFocus={onDay} aria-label={label}>
            <div className="p-2">
              <div className="flex items-center justify-between pb-2 pl-1.5">
                <p className="text-[15px] font-medium" aria-live="polite">
                  {first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                </p>
                <span className="flex">
                  <button type="button" onClick={() => setAt(addMonths(at, -1))} className="day-turn" aria-label="Month before">
                    <ChevronLeft className="size-4" />
                  </button>
                  <button type="button" onClick={() => setAt(addMonths(at, 1))} className="day-turn" aria-label="Month after">
                    <ChevronRight className="size-4" />
                  </button>
                </span>
              </div>
              <div className="grid grid-cols-7 pb-1 text-center text-[11px] text-muted-foreground" aria-hidden="true">
                {Array.from({ length: 7 }, (_, i) => (
                  // 1 January 2024 was a Monday
                  <span key={i}>{day(addDays('2024-01-01', i)).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2)}</span>
                ))}
              </div>
              <div
                ref={grid}
                className="grid grid-cols-7"
                onKeyDown={(e) => {
                  const move = KEYS[e.key]
                  if (!move) return
                  e.preventDefault()
                  moved.current = true
                  setAt(move(at))
                }}
              >
                {Array.from({ length: weeks * 7 }, (_, i) => {
                  const s = addDays(start, i)
                  return (
                    <button
                      key={s}
                      ref={s === at ? onDay : undefined}
                      type="button"
                      data-day={s}
                      data-out={s.slice(0, 7) !== at.slice(0, 7) || undefined}
                      data-today={s === today || undefined}
                      data-on={s === value || undefined}
                      aria-pressed={s === value}
                      aria-label={day(s).toLocaleDateString(undefined, { dateStyle: 'full' })}
                      tabIndex={s === at ? 0 : -1}
                      onClick={() => pick(s)}
                      className="day"
                    >
                      {day(s).getDate()}
                    </button>
                  )
                })}
              </div>
              <div className="mt-2 flex justify-between border-t border-hairline pt-2 text-[13px]">
                <button type="button" onClick={() => pick(today)} className="day-link">
                  Today
                </button>
                {value && (
                  <button type="button" onClick={() => pick('')} className="day-link text-muted-foreground">
                    No date
                  </button>
                )}
              </div>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
