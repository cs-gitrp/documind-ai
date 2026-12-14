'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { AppWindow, ExternalLink, Monitor, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Server, Sun, UserRound, X } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useWorkspace, type ServerState } from '@/lib/workspace'
import { useTheme, type Theme } from '@/lib/theme'
import { GithubIcon, Kbd, LogoMark, Wordmark } from '@/components/shared/brand'
import { NAV_ITEMS, isActive } from './nav'
import { useFeatures } from '@/lib/features'
import { useAccount } from '@/lib/account'

interface SidebarProps {
  mobileOpen: boolean
  collapsed: boolean
  onToggleCollapsed: () => void
  onCloseMobile: () => void
  onOpenSearch: () => void
}

const SERVER_LABEL: Record<ServerState, string> = {
  ready: 'Connected to server',
  waking: 'Waking up the server…',
  connecting: 'Connecting…',
  down: 'Server unreachable',
}

const THEMES: { id: Theme; icon: typeof Sun; label: string }[] = [
  { id: 'light', icon: Sun, label: 'Light' },
  { id: 'dark', icon: Moon, label: 'Dark' },
  { id: 'system', icon: Monitor, label: 'System' },
]

export function Sidebar({ mobileOpen, collapsed, onToggleCollapsed, onCloseMobile, onOpenSearch }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const { sessions, storage, serverState, documents } = useWorkspace()
  const { theme, setTheme } = useTheme()
  const features = useFeatures()?.features
  const rail = collapsed && !mobileOpen
  const recent = sessions.slice(0, 8)
  const [activeSession, setActiveSession] = useState<string | null>(null)
  useEffect(() => {
    setActiveSession(pathname === '/chat' ? sessionStorage.getItem('documind_session_id') : null)
  }, [pathname, sessions])

  const newChat = () => {
    sessionStorage.removeItem('documind_session_id')
    router.push(`/chat?new=${Date.now()}`)
    onCloseMobile()
  }

  const usedPct = storage ? Math.min(100, (storage.total_mb / (storage.max_mb || 100)) * 100) : 0

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-40 flex flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width,transform] duration-300 ease-[var(--ease-out-expo)] lg:relative lg:translate-x-0',
        rail ? 'w-[60px]' : 'w-[248px]',
        mobileOpen ? 'translate-x-0 shadow-float' : '-translate-x-full',
      )}
      aria-label="Primary"
    >
      {/* Brand */}
      <div className={cn('flex h-14 shrink-0 items-center px-4', rail && 'justify-center px-0')}>
        <Link href="/" className="flex items-center gap-2.5 rounded-md" aria-label="DocuMind home">
          <LogoMark />
          {!rail && <Wordmark />}
        </Link>
        <button
          onClick={onCloseMobile}
          className="ml-auto inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent lg:hidden"
          aria-label="Close menu"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Actions */}
      <div className={cn('flex gap-1.5 px-3 pb-3', rail && 'flex-col px-2.5')}>
        <button
          onClick={newChat}
          className={cn(
            'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-ink text-[13px] font-medium text-ink-foreground shadow-soft transition hover:bg-ink/88 active:scale-[0.98]',
            rail && 'size-9 flex-none',
          )}
          title="New chat"
        >
          <Plus className="size-4" />
          {!rail && 'New chat'}
        </button>
        <button
          onClick={onOpenSearch}
          className={cn(
            'flex h-8 items-center justify-center gap-1 rounded-lg border border-sidebar-border bg-card px-2 text-muted-foreground shadow-soft transition hover:text-foreground',
            rail && 'size-9 px-0',
          )}
          title="Search (Ctrl K)"
          aria-label="Search"
        >
          <Search className="size-3.5" />
          {!rail && <Kbd className="h-4 border-0 bg-transparent shadow-none">Ctrl K</Kbd>}
        </button>
      </div>

      {/* Navigation */}
      <nav className={cn('space-y-px px-3', rail && 'px-2.5')}>
        {NAV_ITEMS.filter((item) => !item.feature || features?.[item.feature]).map((item) => {
          const active = isActive(pathname, item.href)
          const Icon = item.icon
          const count = item.href === '/documents' ? documents.length : item.href === '/history' ? sessions.length : 0
          return (
            <Link
              key={item.href}
              href={item.href}
              title={rail ? item.name : undefined}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors',
                rail && 'justify-center px-0',
                active
                  ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground',
              )}
            >
              <Icon className={cn('size-4 shrink-0', active ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground')} strokeWidth={active ? 2.1 : 1.8} />
              {!rail && <span className="truncate">{item.name}</span>}
              {!rail && count > 0 && <span className="ml-auto font-mono text-[11px] tabular-nums text-muted-foreground">{count}</span>}
            </Link>
          )
        })}
      </nav>

      {/* Recent */}
      {!rail ? (
        <div className="mt-5 min-h-0 flex-1 overflow-y-auto px-3 scrollbar-thin">
          <p className="px-2.5 pb-1.5 text-[11px] font-medium text-muted-foreground">Recent</p>
          {recent.length === 0 ? (
            <p className="px-2.5 text-xs leading-relaxed text-muted-foreground/80">Conversations you start will show up here.</p>
          ) : (
            <ul className="space-y-px">
              {recent.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/chat?sessionId=${s.id}&docId=${s.documentId}`}
                    className={cn(
                      'block truncate rounded-lg px-2.5 py-1.5 text-[13px] transition-colors',
                      activeSession === s.id
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                        : 'text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground',
                    )}
                    title={`${s.title} · ${s.documentName}`}
                  >
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* Footer */}
      <div className={cn('shrink-0 space-y-3 border-t border-sidebar-border p-3', rail && 'px-2.5')}>
        {features?.accounts && <AccountChip rail={rail} onNavigate={onCloseMobile} />}
        {!rail && storage && (
          <div className="px-1">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Storage</span>
              <span className="font-mono tabular-nums">
                {storage.total_mb.toFixed(1)} / {storage.max_mb} MB
              </span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-border">
              <div className="h-full rounded-full bg-ink/70 transition-[width] duration-700" style={{ width: `${Math.max(1.5, usedPct)}%` }} />
            </div>
          </div>
        )}

        <div className={cn('flex items-center gap-1', rail && 'flex-col')}>
          {!rail ? (
            <div className="flex rounded-lg border border-sidebar-border bg-card p-0.5 shadow-soft" role="radiogroup" aria-label="Theme">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  role="radio"
                  aria-checked={theme === t.id}
                  aria-label={t.label}
                  title={t.label}
                  onClick={(e) => setTheme(t.id, { x: e.clientX, y: e.clientY })}
                  className={cn(
                    'flex size-6 items-center justify-center rounded-md transition-colors',
                    theme === t.id ? 'bg-sidebar-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <t.icon className="size-3.5" />
                </button>
              ))}
            </div>
          ) : (
            <button
              onClick={(e) => setTheme(theme === 'dark' ? 'light' : 'dark', { x: e.clientX, y: e.clientY })}
              className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Moon className="size-4" /> : <Sun className="size-4" />}
            </button>
          )}

          <span
            className={cn('flex size-8 items-center justify-center', !rail && 'ml-auto')}
            title={SERVER_LABEL[serverState]}
            aria-label={SERVER_LABEL[serverState]}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                serverState === 'ready' && 'bg-success',
                serverState === 'down' && 'bg-destructive',
                serverState === 'waking' && 'animate-pulse bg-brand',
                serverState === 'connecting' && 'bg-muted-foreground/40',
              )}
            />
          </span>
          <SourceMenu side={rail ? 'right' : 'top'} />
          <button
            onClick={onToggleCollapsed}
            className="hidden size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground lg:flex"
            aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'}
            title={`${rail ? 'Expand' : 'Collapse'} sidebar (Ctrl \\)`}
          >
            {rail ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>
      </div>
    </aside>
  )
}

/** A1: who is signed in (or a way to sign in); both lead to Settings → Account. */
function AccountChip({ rail, onNavigate }: { rail: boolean; onNavigate: () => void }) {
  const account = useAccount()
  if (account.status !== 'signed_in' && account.status !== 'anonymous') return null
  const signedIn = account.status === 'signed_in'
  const label = signedIn ? account.user.name || account.user.email || 'Your account' : 'Sign in to sync'
  return (
    <Link
      href="/settings#account"
      onClick={onNavigate}
      title={signedIn ? `Signed in: ${label}` : 'Sign in to keep your library on every device'}
      aria-label={signedIn ? `Account: ${label}` : 'Sign in'}
      className={cn(
        'flex items-center gap-2.5 rounded-lg text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground',
        rail ? 'size-8 justify-center' : 'px-1.5 py-1.5',
      )}
    >
      {signedIn && account.user.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={account.user.image} alt="" className="size-6 shrink-0 rounded-full border border-sidebar-border" referrerPolicy="no-referrer" />
      ) : (
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-sidebar-border bg-card">
          <UserRound className="size-3.5" />
        </span>
      )}
      {!rail && <span className={cn('truncate', signedIn && 'text-foreground')}>{label}</span>}
    </Link>
  )
}

const REPOS = [
  {
    label: 'Frontend',
    repo: 'cs-gitrp/documind-AI',
    url: 'https://github.com/cs-gitrp/documind-AI',
    icon: AppWindow,
    description:
      'This Next.js app: the chat with citations and evidence panel, the document library, history and settings. Talks to the backend over its REST API.',
  },
  {
    label: 'Backend',
    repo: 'cs-gitrp/documind-backend',
    url: 'https://github.com/cs-gitrp/documind-backend',
    icon: Server,
    description:
      'The FastAPI service behind it: document ingestion, hybrid BM25 + FAISS search with reranking, Groq answers, the agent and the eval pipeline.',
  },
]

/** The two repos are independent, so say what lives where. */
function SourceMenu({ side }: { side: 'top' | 'right' }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground aria-expanded:bg-sidebar-accent aria-expanded:text-foreground"
        aria-label="Source code on GitHub"
        title="Source code"
      >
        <GithubIcon className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="start" sideOffset={8} className="w-80 p-1.5">
        <p className="label-mono px-2 pb-1.5 pt-1">Source code · two repositories</p>
        {REPOS.map((r) => (
          <DropdownMenuItem
            key={r.repo}
            onClick={() => window.open(r.url, '_blank', 'noopener')}
            className="cursor-pointer items-start gap-3 rounded-md px-2 py-2.5"
          >
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-surface">
              <r.icon className="size-3.5 text-muted-foreground" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-medium">
                {r.label}
                <ExternalLink className="size-3 text-muted-foreground" />
              </span>
              <span className="block font-mono text-[11px] text-muted-foreground">{r.repo}</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{r.description}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
