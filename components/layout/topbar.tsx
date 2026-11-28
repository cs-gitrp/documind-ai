'use client'

import Link from 'next/link'
import { Menu, Search } from 'lucide-react'
import { LogoMark, Wordmark, btn } from '@/components/shared/brand'

/** Small-screen bar: menu, brand, search. Desktop uses the sidebar instead. */
export function MobileBar({ onMenuClick, onSearchClick }: { onMenuClick: () => void; onSearchClick: () => void }) {
  return (
    <header className="glass sticky top-0 z-20 flex h-13 shrink-0 items-center gap-1 border-b border-border px-2 lg:hidden">
      <button onClick={onMenuClick} className={btn.icon} aria-label="Open menu">
        <Menu />
      </button>
      <Link href="/" className="flex items-center gap-2 px-1" aria-label="DocuMind home">
        <LogoMark className="size-6" />
        <Wordmark />
      </Link>
      <button onClick={onSearchClick} className={`${btn.icon} ml-auto`} aria-label="Search">
        <Search />
      </button>
    </header>
  )
}
