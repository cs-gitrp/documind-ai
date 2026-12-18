'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Toaster } from 'sonner'
import { ThemeProvider, useTheme } from '@/lib/theme'
import { WorkspaceProvider } from '@/lib/workspace'
import { ConfirmProvider } from '@/components/shared/confirm'
import { Sidebar } from './sidebar'
import { MobileBar } from './topbar'
import { CommandPalette } from './command-palette'
import { ServerWakeCard } from './server-status'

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
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const pathname = usePathname()

  useEffect(() => setMobileOpen(false), [pathname])

  useEffect(() => {
    setCollapsed(localStorage.getItem('documind_sidebar') === 'collapsed')
  }, [])

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      localStorage.setItem('documind_sidebar', c ? 'open' : 'collapsed')
      return !c
    })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      } else if (mod && e.key === '\\') {
        e.preventDefault()
        toggleCollapsed()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Shared conversations, print views, the assistant sign-in (consent) page and team invites stand alone: no sidebar, palette or app chrome, page scrolls normally.
  if (pathname?.startsWith('/share/') || pathname?.startsWith('/print/') || pathname === '/authorize' || pathname === '/join') {
    return (
      <main id="main" className="min-h-dvh bg-background print:bg-white">
        {children}
      </main>
    )
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <a
        href="#main"
        className="sr-only z-100 rounded-lg bg-ink px-3 py-2 text-ink-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      <Sidebar
        mobileOpen={mobileOpen}
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        onCloseMobile={() => setMobileOpen(false)}
        onOpenSearch={() => setPaletteOpen(true)}
      />

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 animate-in fade-in-0 duration-200 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileBar onMenuClick={() => setMobileOpen(true)} onSearchClick={() => setPaletteOpen(true)} />
        <main id="main" className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin">
          <ServerWakeCard />
          <div key={pathname} className="page-enter h-full">
            {children}
          </div>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}
