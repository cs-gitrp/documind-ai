import { Gauge, Home, Library, MessagesSquare, History, SlidersHorizontal } from 'lucide-react'

export const NAV_ITEMS = [
  { name: 'Home', href: '/', icon: Home, description: 'Overview and how it works' },
  { name: 'Library', href: '/documents', icon: Library, description: 'Upload and manage documents' },
  { name: 'Ask', href: '/chat', icon: MessagesSquare, description: 'Chat with a document' },
  { name: 'History', href: '/history', icon: History, description: 'Past conversations' },
  { name: 'Benchmarks', href: '/benchmarks', icon: Gauge, description: 'Retrieval quality study' },
  { name: 'Settings', href: '/settings', icon: SlidersHorizontal, description: 'Retrieval and appearance' },
] as const

export function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

export function pageTitle(pathname: string) {
  return NAV_ITEMS.find((n) => isActive(pathname, n.href))?.name ?? 'DocuMind'
}
