import { Blocks, Boxes, Wrench, FolderOpen, Gauge, Home, Library, MessagesSquare, History, NotebookPen, Puzzle, SlidersHorizontal } from 'lucide-react'

export interface NavItem {
  name: string
  href: string
  icon: typeof Home
  description: string
  /** main: your own work (ask, gather, keep). show: what DocuMind reaches and how well, after a divider. more: the quieter pages. */
  group: 'home' | 'main' | 'show' | 'more'
  /** shown only when the backend reports that feature on (an older backend hides the page) */
  feature?: string
}

export const NAV_ITEMS: NavItem[] = [
  { name: 'Home', href: '/', icon: Home, description: 'Overview and how it works', group: 'home' },
  { name: 'Ask', href: '/chat', icon: MessagesSquare, description: 'Chat with your documents', group: 'main' },
  { name: 'Library', href: '/documents', icon: Library, description: 'Upload and manage documents', group: 'main' },
  { name: 'Collections', href: '/collections', icon: FolderOpen, description: 'Group documents and ask across them', group: 'main', feature: 'collections' },
  { name: 'Notebook', href: '/notebook', icon: NotebookPen, description: 'Pinned answers and passages, and reports from them', group: 'main', feature: 'notebook' },
  { name: 'Extension', href: '/extension', icon: Puzzle, description: 'DocuMind beside any page, for Edge, Chrome and Brave', group: 'show' },
  { name: 'Connectors', href: '/connectors', icon: Blocks, description: 'Notion, Drive, GitHub and other apps', group: 'show', feature: 'connectors' },
  { name: 'Benchmarks', href: '/benchmarks', icon: Gauge, description: 'How well it finds the right line, measured', group: 'show' },
  { name: 'Inside', href: '/inside', icon: Wrench, description: 'How it works, taken apart and measured', group: 'show' },
  { name: 'History', href: '/history', icon: History, description: 'Every past conversation', group: 'more' },
  { name: 'Models', href: '/models', icon: Boxes, description: 'The small models DocuMind trained', group: 'more', feature: 'models_page' },
  { name: 'Settings', href: '/settings', icon: SlidersHorizontal, description: 'Answers, privacy, voice and appearance', group: 'more' },
]

export function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

/** Pages live side by side in the order of the nav: going right turns the sheet forward, going left turns it back. */
export function turnTo(pathname: string, href: string): string[] {
  const at = NAV_ITEMS.findIndex((n) => isActive(pathname, n.href))
  const to = NAV_ITEMS.findIndex((n) => isActive(href.split(/[?#]/)[0], n.href))
  return at < 0 || to < 0 || at === to ? [] : [to > at ? 'turn-forward' : 'turn-back']
}

export function pageTitle(pathname: string) {
  return NAV_ITEMS.find((n) => isActive(pathname, n.href))?.name ?? 'DocuMind'
}
