import { cn } from '@/lib/utils'
import { fileExt } from '@/lib/format'
import type { DocStatus } from '@/lib/types'
import { Rise } from './rise'

/* ── Buttons ─────────────────────────────────────────── */

const btnBase =
  'inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-[background-color,color,box-shadow,transform,opacity] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0'

export const btn = {
  primary: cn(btnBase, 'rounded-full h-9 bg-ink px-3.5 text-ink-foreground shadow-soft hover:bg-ink/88'),
  secondary: cn(btnBase, 'rounded-full h-9 border border-border bg-card px-3.5 text-foreground shadow-soft hover:bg-surface'),
  ghost: cn(btnBase, 'h-9 px-3 text-muted-foreground hover:bg-accent hover:text-foreground'),
  accent: cn(btnBase, 'rounded-full h-9 bg-brand px-3.5 text-brand-foreground shadow-soft hover:bg-brand/90'),
  danger: cn(btnBase, 'rounded-full h-9 border border-destructive/30 px-3.5 text-destructive hover:bg-destructive hover:text-white'),
  icon: cn(btnBase, 'size-9 text-muted-foreground hover:bg-accent hover:text-foreground'),
  iconSm: cn(btnBase, 'size-7 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-3.5'),
}

/* ── Identity ────────────────────────────────────────── */

/** DocuMind mark: an ink page with one passage highlighted. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={cn('size-7', className)} aria-hidden="true">
      <rect x="0.5" y="0.5" width="27" height="27" rx="7.5" className="fill-ink" />
      <rect x="7" y="7.5" width="11" height="2" rx="1" className="fill-ink-foreground" opacity="0.55" />
      <rect x="6" y="12.6" width="16" height="4.2" rx="1.4" className="fill-brand" />
      <rect x="7" y="13.6" width="13" height="2" rx="1" className="fill-ink-foreground" />
      <rect x="7" y="19.5" width="8" height="2" rx="1" className="fill-ink-foreground" opacity="0.55" />
    </svg>
  )
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={cn('text-[15px] font-semibold tracking-[-0.02em]', className)}>DocuMind</span>
}

export function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-4', className)} fill="currentColor" aria-hidden="true">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.3-1.69-1.3-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  )
}

/* ── Documents ───────────────────────────────────────── */

const TYPE_TINT: Record<string, string> = {
  pdf: 'bg-[oklch(0.58_0.17_28)]',
  docx: 'bg-[oklch(0.52_0.13_255)]',
  txt: 'bg-[oklch(0.5_0.01_70)]',
  img: 'bg-[oklch(0.55_0.13_160)]',
}
// a picture is stored as a one-page PDF, but its badge says what the person uploaded
const IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff'])

/** A tiny page thumbnail with a type tab, instead of a generic icon. */
export function FileBadge({
  filename,
  type,
  size = 'md',
  className,
}: {
  filename: string
  type?: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const named = fileExt(filename, '')
  const ext = (IMAGE_EXT.has(named) ? named : type || named || 'doc').replace('.', '').toLowerCase()
  const dims = { sm: 'h-8 w-[26px]', md: 'h-10 w-8', lg: 'h-14 w-11' }[size]
  return (
    <span className={cn('relative inline-flex shrink-0', dims, className)} aria-hidden="true">
      <span className="absolute inset-0 rounded-[5px] border border-border bg-card shadow-soft [clip-path:polygon(0_0,72%_0,100%_22%,100%_100%,0_100%)]" />
      <span className="absolute right-0 top-0 h-[22%] w-[28%] rounded-bl-[3px] border-b border-l border-border bg-surface-2" />
      <span className="absolute inset-x-[18%] top-[34%] space-y-[3px]">
        <span className="block h-px bg-muted-foreground/30" />
        <span className="block h-px w-4/5 bg-muted-foreground/30" />
        {size !== 'sm' && <span className="block h-px w-3/5 bg-muted-foreground/30" />}
      </span>
      <span
        className={cn(
          'absolute -left-[3px] bottom-[18%] rounded-[3px] px-[3px] font-mono font-semibold uppercase leading-none text-white',
          size === 'lg' ? 'py-[3px] text-[8.5px]' : 'py-[2px] text-[7px]',
          TYPE_TINT[IMAGE_EXT.has(ext) ? 'img' : ext] || TYPE_TINT.txt,
        )}
      >
        {ext.slice(0, 4)}
      </span>
    </span>
  )
}

const STATUS: Record<string, { label: string; dot: string; text: string }> = {
  indexed: { label: 'Ready', dot: 'bg-success', text: 'text-muted-foreground' },
  processing: { label: 'Indexing', dot: 'bg-warning pulse-text', text: 'text-warning' },
  failed: { label: 'Failed', dot: 'bg-destructive', text: 'text-destructive' },
  error: { label: 'Failed', dot: 'bg-destructive', text: 'text-destructive' },
}

export function StatusPill({ status, className }: { status: DocStatus | string; className?: string }) {
  const s = STATUS[status] || STATUS.error
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs', s.text, className)}>
      <span className={cn('size-1.5 rounded-full', s.dot)} />
      {s.label}
    </span>
  )
}

/** Relevance meter for a 0..1 score, drawn like a highlighter stroke. */
export function ScoreMeter({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className={cn('h-1 w-full overflow-hidden rounded-full bg-border/70', className)}>
      <div className="h-full rounded-full bg-evidence transition-[width] duration-700 ease-out" style={{ width: `${Math.max(3, v * 100)}%` }} />
    </div>
  )
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border bg-card px-1 font-mono text-[10px] text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]',
        className,
      )}
    >
      {children}
    </kbd>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0 space-y-2">
        {eyebrow && <p className="label-mono">{eyebrow}</p>}
        <h1 className="page-title text-foreground">{typeof title === 'string' ? <Rise text={title} /> : title}</h1>
        {description && <p className="max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Plain surface. Add `spotlight` + a useSpotlightGroup parent for the cursor edge light. */
export function Panel({
  className,
  children,
  interactive = false,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        'relative rounded-xl border border-border bg-card shadow-soft',
        interactive && 'spotlight transition-[box-shadow,transform] duration-200 hover:shadow-raised',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

/** @deprecated use Panel */
export const GlowCard = Panel
