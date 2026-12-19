'use client'

import { Select } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface Option<V extends string = string> {
  value: V
  label: string
  icon?: React.ReactNode
}

const LOOK = {
  /** in a form: the same box as a text field */
  field: 'h-10 w-full rounded-lg border border-input bg-card px-3 text-base sm:text-sm data-popup-open:border-ink/40',
  /** on a page, beside other controls */
  pill: 'h-10 max-w-64 rounded-full border border-border bg-card pl-4 pr-3 text-sm shadow-soft hover:border-foreground/25 data-popup-open:border-foreground/30',
  /** inside something that already has an edge */
  quiet: 'h-9 rounded-lg px-2.5 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground data-popup-open:bg-accent data-popup-open:text-foreground',
} as const

/**
 * One of several, drawn by DocuMind. Use it instead of a native select, whose list the browser draws in the
 * system's own style. Arrow keys, typing to find, Home/End and Escape all work.
 */
export function Choice<V extends string>({
  value,
  onChange,
  options,
  label,
  placeholder = 'Choose',
  look = 'field',
  disabled,
  align = 'start',
  className,
}: {
  value: V
  onChange: (v: V) => void
  options: Option<V>[]
  /** what it's for, for screen readers */
  label: string
  placeholder?: string
  look?: keyof typeof LOOK
  disabled?: boolean
  align?: 'start' | 'end'
  className?: string
}) {
  const now = options.find((o) => o.value === value)
  return (
    <Select.Root items={options} value={value} onValueChange={(v) => v !== null && onChange(v as V)} disabled={disabled} modal={false}>
      <Select.Trigger
        aria-label={label}
        className={cn(
          'group/choice inline-flex min-w-0 cursor-pointer items-center gap-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring data-disabled:cursor-default data-disabled:opacity-60',
          LOOK[look],
          className,
        )}
      >
        {now?.icon && <span className="flex w-5 shrink-0 items-center justify-center">{now.icon}</span>}
        <span className={cn('min-w-0 flex-1 truncate', !now && 'text-muted-foreground')}>{now?.label ?? placeholder}</span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-300 group-data-popup-open/choice:rotate-180" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={false} align={align} sideOffset={8} collisionPadding={12} className="isolate z-[60] outline-none">
          <Select.Popup className="menu-sheet min-w-[max(var(--anchor-width),10rem)] max-w-[min(26rem,calc(100vw-1.5rem))]">
            <Select.List className="menu-scroll max-h-[min(21rem,calc(var(--available-height)-1rem))]">
              {options.map((o) => (
                <Select.Item key={o.value} value={o.value} className="menu-item">
                  {o.icon && <span className="-my-2 flex w-6 shrink-0 items-center justify-center">{o.icon}</span>}
                  <Select.ItemText className="min-w-0 flex-1 truncate">
                    <span className="menu-mark">{o.label}</span>
                  </Select.ItemText>
                  <Select.ItemIndicator className="ml-2 shrink-0 text-brand">
                    <Check className="size-4" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}
