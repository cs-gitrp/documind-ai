'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'theme'

/**
 * Runs before React hydrates (inlined in <head>) so the page never flashes
 * the wrong theme on load.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem('${STORAGE_KEY}')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}})()`

interface ThemeContextValue {
  theme: Theme
  resolved: 'light' | 'dark'
  setTheme: (t: Theme, origin?: { x: number; y: number }) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

function systemPrefersDark() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('system')
  const [resolved, setResolved] = useState<'light' | 'dark'>('light')

  const apply = useCallback((t: Theme) => {
    const dark = t === 'dark' || (t === 'system' && systemPrefersDark())
    document.documentElement.classList.toggle('dark', dark)
    setResolved(dark ? 'dark' : 'light')
  }, [])

  useEffect(() => {
    const saved = (localStorage.getItem(STORAGE_KEY) as Theme | null) || 'system'
    setThemeState(saved)
    apply(saved)
  }, [apply])

  // Follow OS changes while on "system".
  useEffect(() => {
    if (theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => apply('system')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [theme, apply])

  const setTheme = useCallback(
    (t: Theme, origin?: { x: number; y: number }) => {
      localStorage.setItem(STORAGE_KEY, t)
      setThemeState(t)
      const willBeDark = t === 'dark' || (t === 'system' && systemPrefersDark())
      const changes = willBeDark !== document.documentElement.classList.contains('dark')
      const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } }
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (changes && doc.startViewTransition && !reduced) {
        // Circular reveal from wherever the switch was clicked.
        const root = document.documentElement
        root.style.setProperty('--vt-x', `${origin?.x ?? window.innerWidth}px`)
        root.style.setProperty('--vt-y', `${origin?.y ?? 0}px`)
        root.classList.add('theme-turn') // the whole window changes at once, the bar included
        doc.startViewTransition(() => apply(t)).finished.finally(() => root.classList.remove('theme-turn'))
      } else {
        apply(t)
      }
    },
    [apply],
  )

  return <ThemeContext.Provider value={{ theme, resolved, setTheme }}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
