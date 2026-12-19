import { cn } from '@/lib/utils'
import { Rise } from './rise'

/** The sheet a page is printed on: ruled at the top, as wide as the home page. */
export function Page({ children, className, width = 'wide' }: { children: React.ReactNode; className?: string; width?: 'wide' | 'text' }) {
  return (
    <div className="relative min-h-full overflow-x-clip">
      <div className="hero-rules pointer-events-none absolute inset-x-0 top-0 h-[26rem]" aria-hidden="true" />
      <div className={cn('relative mx-auto w-full px-5 pb-28 pt-[clamp(2rem,6vh,4.5rem)] sm:px-10', width === 'wide' ? 'max-w-[92rem]' : 'max-w-[68rem]', className)}>{children}</div>
    </div>
  )
}

/** A page's opening line. *Stars* mark the word in the book italic; \n breaks the line. */
export function PageTitle({ title, children, actions, className }: { title: string; children?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-x-10 gap-y-6', className)}>
      <div className="min-w-0">
        <h1 className="page-title">
          <Rise text={title} />
        </h1>
        {children && <div className="mt-4 max-w-[38rem] text-[15px] leading-relaxed text-muted-foreground">{children}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

/** Not drawn yet: the dashed outline of what goes here. */
export function Blank({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <div className={cn('rounded-3xl border-[1.5px] border-dashed border-foreground/20 px-6 py-14 text-center', className)}>{children}</div>
}
