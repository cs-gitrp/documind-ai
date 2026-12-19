'use client'

import Link from 'next/link'
import { ArrowRight, Plus } from 'lucide-react'
import { useWorkspace } from '@/lib/workspace'
import { plural, timeAgo } from '@/lib/format'
import { useReveal } from '@/lib/motion'
import { FileBadge, StatusPill, btn } from '@/components/shared/brand'
import { UploadDropzone } from '@/components/documents/upload-dropzone'
import { Rise } from '@/components/shared/rise'

/** The person's own files and chats. Drawn first as an outline, like everything on the sheet, then inked in. */
export function Desk() {
  const { documents, sessions, loading } = useWorkspace()
  const a = useReveal<HTMLDivElement>()
  const b = useReveal<HTMLDivElement>()
  const c = useReveal<HTMLDivElement>()
  const newChat = `/chat?new=1`

  return (
    <section id="desk" aria-labelledby="desk-title" className="relative overflow-hidden border-t border-border">
      <div className="hero-rules pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto w-full max-w-[86rem] px-5 pb-24 pt-28 sm:px-10">
        <header className="mb-12 flex flex-wrap items-end justify-between gap-6">
          <h2 id="desk-title" className="font-display text-[clamp(2.2rem,1.2rem+3.6vw,4.2rem)]">
            <Rise text={'Your *desk*,\nas you left it'} />
          </h2>
          <Link href={newChat} className={btn.accent + ' !h-11 !rounded-full !px-5'}>
            <Plus /> Start a new chat
          </Link>
        </header>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div ref={a} className="blueprint rounded-[22px]">
            <div className="p-5 sm:p-6">
              <div className="flex items-baseline justify-between">
                <h3 className="text-[17px] font-medium">Documents</h3>
                <Link href="/documents" className="group inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
                  All {documents.length || ''} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
              {loading ? (
                <div className="mt-4 space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-surface-2" />)}</div>
              ) : documents.length === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">Nothing here yet. Drop your first file beside this.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border">
                  {documents.slice(0, 6).map((d) => (
                    <li key={d.id}>
                      <Link href={d.status === 'indexed' ? `/chat?docId=${d.id}` : '/documents'} className="group flex items-center gap-4 py-3">
                        <FileBadge filename={d.filename} type={d.fileType} size="sm" className="transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] group-hover:text-brand">{d.filename}</span>
                          <span className="block text-xs text-muted-foreground">{plural(d.pages, 'page')}, {timeAgo(d.uploadedAt)}</span>
                        </span>
                        <StatusPill status={d.status} className="hidden sm:inline-flex" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-5">
            <div ref={b} className="blueprint rounded-[22px]">
              <div className="p-5 sm:p-6">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-[17px] font-medium">Recent chats</h3>
                  <Link href="/history" className="group inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
                    All {sessions.length || ''} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
                {sessions.length === 0 ? (
                  <p className="mt-4 text-sm text-muted-foreground">Questions you ask are kept here, with their sources.</p>
                ) : (
                  <ul className="mt-2">
                    {sessions.slice(0, 4).map((s) => (
                      <li key={s.id}>
                        <Link href={`/chat?sessionId=${s.id}&docId=${s.documentId}`} className="group block py-2">
                          <span className="block truncate text-[15px] group-hover:text-brand">{s.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">{s.documentName}, {timeAgo(s.updatedAt)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div ref={c} className="blueprint rounded-[22px]">
              <div className="p-2">
                <UploadDropzone compact />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
