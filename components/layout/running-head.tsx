'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Popover } from '@base-ui/react/popover'
import { AppWindow, ArrowUpRight, ChevronDown, Menu, Monitor, Moon, Plus, Search, Server, Sun, UserRound } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWorkspace, type ServerState } from '@/lib/workspace'
import { useTheme, type Theme } from '@/lib/theme'
import { useFeatures } from '@/lib/features'
import { useAccount } from '@/lib/account'
import { getConnectors } from '@/lib/api'
import { GithubIcon, Kbd, LogoMark, Wordmark, btn } from '@/components/shared/brand'
import { MarkerRow } from '@/components/shared/marker'
import { ReportLink, useNews } from './news'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { NAV_ITEMS, isActive, turnTo, type NavItem } from './nav'

const SERVER: Record<ServerState, { label: string; dot: string }> = {
  ready: { label: 'Connected', dot: 'bg-success' },
  waking: { label: 'Waking up the server', dot: 'animate-pulse bg-brand' },
  connecting: { label: 'Connecting', dot: 'bg-muted-foreground/40' },
  down: { label: 'Server unreachable', dot: 'bg-destructive' },
}

const THEMES: { id: Theme; icon: typeof Sun; label: string }[] = [
  { id: 'light', icon: Sun, label: 'Light' },
  { id: 'dark', icon: Moon, label: 'Dark' },
  { id: 'system', icon: Monitor, label: 'System' },
]

const REPOS = [
  { label: 'Frontend', repo: 'cs-gitrp/documind-AI', url: 'https://github.com/cs-gitrp/documind-AI', icon: AppWindow },
  { label: 'Backend', repo: 'cs-gitrp/documind-backend', url: 'https://github.com/cs-gitrp/documind-backend', icon: Server },
]

function useNav() {
  const features = useFeatures()?.features
  const on = (n: NavItem) => !n.feature || features?.[n.feature]
  const of = (g: NavItem['group']) => NAV_ITEMS.filter((n) => n.group === g && on(n))
  return { main: of('main'), show: of('show'), more: of('more') }
}

/** How many apps are plugged in, for the little cord beside Connectors. Asked once the server is up, and again on leaving the page. */
function useConnected(pathname: string) {
  const on = useFeatures()?.features?.connectors
  const { serverState } = useWorkspace()
  const onPage = isActive(pathname, '/connectors')
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!on || serverState !== 'ready' || onPage) return
    let live = true
    getConnectors().then((d) => live && setCount(d?.connectors.filter((c) => c.connected && !c.expired).length ?? 0))
    return () => {
      live = false
    }
  }, [on, serverState, onPage])
  return count
}

/** A plugged-in cord from the patch board, with how many apps hang on it. Only there when something is connected. */
function CordMark({ count }: { count: number }) {
  return (
    <span className="cord-mark" title={`${count} app${count === 1 ? '' : 's'} connected`}>
      <svg viewBox="0 0 14 10" aria-hidden="true">
        <path d="M1 8.5C4 8.5 4.5 3 8 3" />
        <rect x="8" y="1" width="4" height="4" rx="1" />
        <path d="M12 2.2h1.4M12 3.8h1.4" />
      </svg>
      <span className="tabular-nums">{count}</span>
      <span className="sr-only"> connected</span>
    </span>
  )
}

export function useNewChat() {
  const router = useRouter()
  return () => {
    // an open chat starts again with the same document or collection
    if (!window.dispatchEvent(new Event('documind:new-chat', { cancelable: true }))) return
    sessionStorage.removeItem('documind_session_id')
    router.push(`/chat?new=${Date.now()}`)
  }
}

/** The bar every page hangs from, like the running head of a book: where you are, and where you can go. */
export function RunningHead({ onSearch }: { onSearch: () => void }) {
  const pathname = usePathname()
  const { main, show, more } = useNav()
  const connected = useConnected(pathname)
  const newChat = useNewChat()
  const here = more.find((n) => isActive(pathname, n.href))
  const [menu, setMenu] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const news = useNews()

  return (
    <header className="running-head relative z-30 flex h-[var(--bar)] shrink-0 items-center gap-2 border-b border-hairline bg-background px-3 sm:px-5 lg:px-7">
      <Link href="/" transitionTypes={turnTo(pathname, '/')} className="group flex shrink-0 items-center gap-2.5 rounded-md pr-2" aria-label="DocuMind home" aria-current={pathname === '/' ? 'page' : undefined}>
        <LogoMark className="size-7 transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-rotate-6" />
        <Wordmark className="lg:max-xl:sr-only" />
      </Link>

      <MarkerRow as="nav" aria-label="Primary" className="ml-2 hidden items-center lg:flex xl:ml-6">
        {[...main, ...show].map((n) => {
          const on = isActive(pathname, n.href)
          return (
            <span key={n.href} className="contents">
              {n === show[0] && <span className="head-divider" aria-hidden="true" />}
              <Link
                href={n.href}
                transitionTypes={turnTo(pathname, n.href)}
                aria-current={on ? 'page' : undefined}
                className={cn('head-link inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[14px] transition-colors xl:px-3', on ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground')}
              >
                {n.name}
                {n.href === '/connectors' && connected > 0 && <CordMark count={connected} />}
              </Link>
            </span>
          )
        })}
        <Popover.Root open={moreOpen} onOpenChange={setMoreOpen}>
          <Popover.Trigger
            data-marked={here ? 'true' : undefined}
            className={cn(
              'head-link group inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-[14px] transition-colors',
              here ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground data-popup-open:text-foreground',
            )}
          >
            {here?.name ?? 'More'}
            {news && <span className="size-1.5 rounded-full bg-brand" title="There’s something new" />}
            <ChevronDown className="size-3.5 transition-transform duration-300 group-data-popup-open:rotate-180" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner sideOffset={12} align="start" className="z-50">
              <Popover.Popup className="more-sheet w-[38rem] origin-top-left rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-float outline-none">
                <MoreBody items={more} pathname={pathname} onGo={() => setMoreOpen(false)} />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </MarkerRow>

      <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
        <button
          onClick={onSearch}
          className="hidden h-9 items-center gap-2 rounded-full border border-border bg-card pl-3 pr-2 text-[13px] text-muted-foreground transition hover:border-foreground/25 hover:text-foreground md:max-lg:flex xl:flex"
        >
          <Search className="size-3.5" /> <span className="pr-4 xl:pr-10">Find anything</span> <Kbd className="border-0 bg-transparent shadow-none">Ctrl K</Kbd>
        </button>
        <button onClick={onSearch} className={cn(btn.icon, 'md:max-lg:hidden xl:hidden')} aria-label="Search">
          <Search />
        </button>
        <ThemeFlip />
        <Account />
        <button onClick={newChat} className={cn(btn.primary, 'ml-1 hidden rounded-full sm:inline-flex')}>
          <Plus /> New chat
        </button>
        <button onClick={() => setMenu(true)} className={cn(btn.icon, 'lg:hidden')} aria-label="Open menu">
          <Menu />
        </button>
      </div>

      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent side="bottom" className="gap-0 overflow-y-auto p-3 pb-8">
          <SheetTitle className="px-3 pb-2 pt-3">Menu</SheetTitle>
          <div onClick={(e) => (e.target as HTMLElement).closest('a') && setMenu(false)}>
            <div className="mb-2 grid grid-cols-2 gap-1 sm:grid-cols-3">
              {[...main, ...show].map((n) => (
                <Link key={n.href} href={n.href} transitionTypes={turnTo(pathname, n.href)} className={cn('flex h-12 items-center gap-3 rounded-xl px-3 text-[15px]', isActive(pathname, n.href) ? 'bg-accent font-medium' : 'text-muted-foreground')}>
                  <n.icon className="size-4.5" /> {n.name}
                </Link>
              ))}
            </div>
            <MoreBody items={more} pathname={pathname} onGo={() => setMenu(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </header>
  )
}

/** The quieter pages, and the state of the machine: server, storage, theme, source. */
function MoreBody({ items, pathname, onGo }: { items: NavItem[]; pathname: string; onGo: () => void }) {
  const { storage, serverState } = useWorkspace()
  const { theme, setTheme } = useTheme()
  const news = useNews()
  const used = storage ? Math.min(100, (storage.total_mb / (storage.max_mb || 100)) * 100) : 0
  return (
    <>
      <ul className={cn('grid gap-1 sm:grid-cols-2', items.length === 3 && 'sm:grid-cols-3')}>
        {items.map((n, i) => (
          <li key={n.href} className="stagger-in" style={{ ['--i' as string]: i }}>
            <Link
              href={n.href}
              transitionTypes={turnTo(pathname, n.href)}
              onClick={onGo}
              className={cn('group flex h-full items-start gap-3.5 rounded-xl p-3 transition-colors hover:bg-accent', isActive(pathname, n.href) && 'bg-accent')}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-card shadow-soft transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:-rotate-6">
                <n.icon className="size-4.5 text-muted-foreground transition-colors group-hover:text-brand" />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-medium">{n.name}</span>
                <span className="block text-[13px] leading-snug text-muted-foreground">{n.description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl bg-surface px-4 py-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <span className={cn('size-1.5 rounded-full', SERVER[serverState].dot)} /> {SERVER[serverState].label}
        </span>
        {storage && (
          <span className="flex items-center gap-2" title={`${storage.total_mb.toFixed(1)} of ${storage.max_mb} MB of storage used`}>
            <span className="h-1 w-16 overflow-hidden rounded-full bg-border">
              <span className="block h-full rounded-full bg-evidence" style={{ width: `${Math.max(3, used)}%` }} />
            </span>
            <span className="tabular-nums">
              {storage.total_mb.toFixed(1)} of {storage.max_mb} MB
            </span>
          </span>
        )}
        <span className="flex rounded-lg border border-border bg-card p-0.5" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button
              key={t.id}
              role="radio"
              aria-checked={theme === t.id}
              aria-label={t.label}
              title={t.label}
              onClick={(e) => setTheme(t.id, { x: e.clientX, y: e.clientY })}
              className={cn('flex size-6 items-center justify-center rounded-md transition-colors', theme === t.id ? 'bg-accent text-foreground' : 'hover:text-foreground')}
            >
              <t.icon className="size-3.5" />
            </button>
          ))}
        </span>
        <span className="ml-auto flex items-center gap-3">
          <GithubIcon className="size-3.5" />
          {REPOS.map((r) => (
            <a key={r.repo} href={r.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 hover:text-foreground" title={r.repo}>
              {r.label} <ArrowUpRight className="size-3" />
            </a>
          ))}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 pb-1.5 pt-3 text-[13px] text-muted-foreground">
        <Link href="/whats-new" onClick={onGo} className={cn('inline-flex items-center gap-2 hover:text-foreground', news && 'font-medium text-foreground')}>
          What’s new {news && <span className="size-1.5 rounded-full bg-brand" />}
        </Link>
        <Link href="/privacy" onClick={onGo} className="hover:text-foreground">
          Privacy
        </Link>
        <Link href="/terms" onClick={onGo} className="hover:text-foreground">
          Terms
        </Link>
        <ReportLink onClick={onGo} className="ml-auto inline-flex items-center gap-0.5 hover:text-foreground">
          Report a problem <ArrowUpRight className="size-3" />
        </ReportLink>
      </div>
    </>
  )
}

function ThemeFlip() {
  const { resolved, setTheme } = useTheme()
  const dark = resolved === 'dark'
  return (
    <button
      onClick={(e) => setTheme(dark ? 'light' : 'dark', { x: e.clientX, y: e.clientY })}
      className={cn(btn.icon, 'relative hidden overflow-hidden rounded-full sm:inline-flex')}
      aria-label={dark ? 'Switch to light' : 'Switch to dark'}
      title={dark ? 'Switch to light' : 'Switch to dark'}
    >
      <Sun className={cn('absolute transition-transform duration-500 ease-[var(--ease-out-expo)]', dark && 'translate-y-8')} />
      <Moon className={cn('absolute transition-transform duration-500 ease-[var(--ease-out-expo)]', !dark && '-translate-y-8')} />
    </button>
  )
}

/** A1: who is signed in (or a way to sign in); both lead to Settings → Account. */
function Account() {
  const features = useFeatures()?.features
  const account = useAccount()
  if (!features?.accounts || (account.status !== 'signed_in' && account.status !== 'anonymous')) return null
  const signedIn = account.status === 'signed_in'
  const name = signedIn ? account.user.name || account.user.email || 'Your account' : ''
  return (
    <Link
      href="/settings#account"
      className={cn(btn.icon, 'rounded-full')}
      title={signedIn ? `Signed in: ${name}` : 'Sign in to keep your library on every device'}
      aria-label={signedIn ? `Account: ${name}` : 'Sign in'}
    >
      {signedIn && account.user.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={account.user.image} alt="" className="size-7 rounded-full" referrerPolicy="no-referrer" />
      ) : (
        <UserRound />
      )}
    </Link>
  )
}

/** Small screens: your four places and the first of the rest, under your thumb. */
export function Dock() {
  const pathname = usePathname()
  const { main, show } = useNav()
  return (
    <nav aria-label="Pages" className="dock z-30 flex shrink-0 items-stretch border-t border-hairline bg-background lg:hidden">
      {[...main, ...show].slice(0, 5).map((n) => {
        const on = isActive(pathname, n.href)
        return (
          <Link
            key={n.href}
            href={n.href}
            transitionTypes={turnTo(pathname, n.href)}
            aria-current={on ? 'page' : undefined}
            className={cn('flex h-14 flex-1 flex-col items-center justify-center gap-1 text-[10.5px]', on ? 'font-medium text-foreground' : 'text-muted-foreground')}
          >
            <span className={cn('flex h-6 w-11 items-center justify-center rounded-full transition-colors duration-300', on && 'bg-highlight')}>
              <n.icon className="size-[18px]" strokeWidth={on ? 2.1 : 1.8} />
            </span>
            {n.name}
          </Link>
        )
      })}
    </nav>
  )
}
