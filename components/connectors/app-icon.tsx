import { Asterisk, Bot, CalendarDays, FileText, Globe, Hash, Mail, MessageCircle, Puzzle, Send, SquareKanban, Triangle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { GithubIcon } from '@/components/shared/brand'
import { GoogleDriveIcon } from '@/components/shared/google-drive-icon'
import { DropboxIcon } from '@/components/shared/dropbox-icon'

/** Notion-style mark: a page tile with an N (drawn here; no third-party image). */
export function NotionMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="3.5" y="2.5" width="17" height="19" rx="3" fill="#fff" stroke="#111" strokeWidth="1.6" />
      <path d="M8.5 16.5V7.5h1.2l5 6.6V7.5h1.3v9h-1.2l-5-6.6v6.6z" fill="#111" />
    </svg>
  )
}

/** Each app's mark and the tint of its tile. */
export const APPS: Record<string, { tint: string; mark: (cls: string) => React.ReactNode }> = {
  notion: { tint: '#9b9a97', mark: (c) => <NotionMark className={c} /> },
  drive: { tint: '#1fa463', mark: (c) => <GoogleDriveIcon className={c} /> },
  dropbox: { tint: '#0061fe', mark: (c) => <DropboxIcon className={c} /> },
  web: { tint: '#5b8def', mark: (c) => <Globe className={cn(c, 'text-[#3f6fd8]')} strokeWidth={1.8} /> },
  extension: { tint: '#e2552b', mark: (c) => <Puzzle className={cn(c, 'text-[#d9461c]')} strokeWidth={1.8} /> },
  assistants: { tint: '#c06a3a', mark: (c) => <Bot className={cn(c, 'text-[#b4582a]')} strokeWidth={1.8} /> },
  claude: { tint: '#c96442', mark: (c) => <Asterisk className={cn(c, 'text-[#c15f3c]')} strokeWidth={2.2} /> },
  chatgpt: { tint: '#10a37f', mark: (c) => <MessageCircle className={cn(c, 'text-[#0e8f70]')} strokeWidth={1.9} /> },
  calendar: { tint: '#4285f4', mark: (c) => <CalendarDays className={cn(c, 'text-[#3b76d9]')} strokeWidth={1.8} /> },
  linear: { tint: '#5e6ad2', mark: (c) => <SquareKanban className={cn(c, 'text-[#5e6ad2]')} strokeWidth={1.8} /> },
  atlassian: { tint: '#2684ff', mark: (c) => <Triangle className={cn(c, 'text-[#2a6fd6]')} strokeWidth={1.8} /> },
  github: { tint: '#6e7681', mark: (c) => <GithubIcon className={cn(c, 'text-foreground')} /> },
  telegram: { tint: '#2aabee', mark: (c) => <Send className={cn(c, 'text-[#2592cf]')} strokeWidth={1.8} /> },
  slack: { tint: '#a259c6', mark: (c) => <Hash className={cn(c, 'text-[#8f4bb1]')} strokeWidth={2} /> },
  gmail: { tint: '#ea4335', mark: (c) => <Mail className={cn(c, 'text-[#d93b2e]')} strokeWidth={1.8} /> },
  docs: { tint: '#4285f4', mark: (c) => <FileText className={cn(c, 'text-[#3b76d9]')} strokeWidth={1.8} /> },
}

export function AppIcon({ id, size = 'md', className }: { id: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const app = APPS[id] ?? { tint: '#888', mark: (c: string) => <Globe className={c} /> }
  const box = size === 'lg' ? 'size-14 rounded-2xl' : size === 'sm' ? 'size-8 rounded-lg' : 'size-11 rounded-xl'
  const ico = size === 'lg' ? 'size-7' : size === 'sm' ? 'size-4' : 'size-5.5'
  return (
    <span
      className={cn('relative flex shrink-0 items-center justify-center border border-border bg-card shadow-soft', box, className)}
      style={{ backgroundImage: `radial-gradient(120% 90% at 30% 0%, ${app.tint}22, transparent 70%)` }}
    >
      {app.mark(ico)}
    </span>
  )
}
