import { Blocks, Boxes, FolderOpen, Gauge, Home, Library, MessagesSquare, History, NotebookPen, SlidersHorizontal } from 'lucide-react'

/** feature: shown only when the backend reports that feature on (an older backend hides the page). */
export const NAV_ITEMS: { name: string; href: string; icon: typeof Home; description: string; feature?: string }[] = [
  { name: 'Home', href: '/', icon: Home, description: 'Overview and how it works' },
  { name: 'Library', href: '/documents', icon: Library, description: 'Upload and manage documents' },
  { name: 'Collections', href: '/collections', icon: FolderOpen, description: 'Group documents and ask across them', feature: 'collections' },
  { name: 'Notebook', href: '/notebook', icon: NotebookPen, description: 'Pinned answers and passages, and reports from them', feature: 'notebook' },
  { name: 'Ask', href: '/chat', icon: MessagesSquare, description: 'Chat with a document' },
  { name: 'History', href: '/history', icon: History, description: 'Past conversations' },
  { name: 'Connectors', href: '/connectors', icon: Blocks, description: 'Connect Notion and other apps', feature: 'connectors' },
  { name: 'Benchmarks', href: '/benchmarks', icon: Gauge, description: 'Retrieval quality study' },
  { name: 'Models', href: '/models', icon: Boxes, description: 'The models DocuMind trained, with their numbers', feature: 'models_page' },
  { name: 'Settings', href: '/settings', icon: SlidersHorizontal, description: 'Retrieval and appearance' },
]

export function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

export function pageTitle(pathname: string) {
  return NAV_ITEMS.find((n) => isActive(pathname, n.href))?.name ?? 'DocuMind'
}
