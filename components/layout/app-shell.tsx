'use client'

import { ViewTransition, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Toaster } from 'sonner'
import { ThemeProvider, useTheme } from '@/lib/theme'
import { WorkspaceProvider } from '@/lib/workspace'
import { ConfirmProvider } from '@/components/shared/confirm'
import { Dock, RunningHead } from './running-head'
import { CommandPalette } from './command-palette'
import { ServerWakeCard } from './server-status'
import { COLOPHON_PAGES, Colophon } from './colophon'

/** PRD 2.3: the installable app reads offline (public/sw.js). Production builds only: dev reloads stay untouched. */
function OfflineSupport() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])
  return null
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <OfflineSupport />
      <WorkspaceProvider>
        <ConfirmProvider>
          <ShellFrame>{children}</ShellFrame>
          <ThemedToaster />
        </ConfirmProvider>
      </WorkspaceProvider>
    </ThemeProvider>
  )
}

function ThemedToaster() {
  const { resolved } = useTheme()
  return (
    <Toaster
      theme={resolved}
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast: '!rounded-xl !border-border !bg-popover !text-popover-foreground !shadow-float !font-sans',
          description: '!text-muted-foreground',
          actionButton: '!bg-ink !text-ink-foreground !rounded-md',
        },
      }}
    />
  )
}

function ShellFrame({ children }: { children: React.ReactNode }) {
  const [paletteOpen, setPaletteOpen] = useState(false)
  const pathname = usePathname()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Shared conversations, print views, the assistant sign-in (consent) page and team invites stand alone: no bar, palette or app chrome, page scrolls normally.
  if (pathname?.startsWith('/share/') || pathname?.startsWith('/print/') || pathname === '/authorize' || pathname === '/join') {
    return (
      <main id="main" className="min-h-dvh bg-background print:bg-white">
        {children}
      </main>
    )
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <a
        href="#main"
        className="sr-only z-100 rounded-lg bg-ink px-3 py-2 text-ink-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <RunningHead onSearch={() => setPaletteOpen(true)} />

      {/* Each page is a sheet. The nav says which way it turns; anything else lifts the next sheet up. */}
      <ViewTransition
        key={pathname}
        enter={{ 'turn-forward': 'turn-forward', 'turn-back': 'turn-back', default: 'sheet-up' }}
        exit={{ 'turn-forward': 'turn-forward', 'turn-back': 'turn-back', default: 'sheet-up' }}
        default="none"
      >
        <main id="main" className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-background scrollbar-thin">
          <ServerWakeCard />
          {children}
          {COLOPHON_PAGES.has(pathname) && <Colophon />}
        </main>
      </ViewTransition>

      {pathname !== '/chat' && <Dock />}
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}
