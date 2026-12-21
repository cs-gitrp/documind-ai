'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Check, Loader2, MessageSquarePlus, RotateCcw, ScanText } from 'lucide-react'
import { toast } from 'sonner'
import { addComment, changeComment, deleteComment, listComments, type CommentReply, type CommentThread } from '@/lib/team'
import { plural, timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { btn } from '@/components/shared/brand'
import { Avatar } from '@/components/collections/share-dialog'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const MAX = 2000
/** Tells an open discussion to reload after a comment is posted from somewhere else on the page. */
const POSTED = 'documind:commented'

/** The shared collection that comments made here belong to (null: not in one, so there's nothing to comment in). */
const Scope = createContext<string | null>(null)

export function CommentScope({ collectionId, children }: { collectionId: string | null; children: React.ReactNode }) {
  return <Scope.Provider value={collectionId}>{children}</Scope.Provider>
}

const failed = (what: string) => (e: unknown) => {
  toast.error(what, { description: e instanceof Error ? e.message : undefined })
}

/** A comment box. Ctrl/Cmd+Enter sends; a failed send keeps the text. */
function Box({ placeholder, label, onSend, autoFocus, onCancel, initial = '' }: {
  placeholder: string
  label: string
  onSend: (body: string) => Promise<unknown>
  autoFocus?: boolean
  onCancel?: () => void
  initial?: string
}) {
  const [text, setText] = useState(initial)
  const [busy, setBusy] = useState(false)
  const send = async () => {
    if (!text.trim() || busy) return
    setBusy(true)
    try {
      await onSend(text)
      setText('')
    } catch (e) {
      failed('Could not post it')(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="rounded-xl border border-border bg-card shadow-soft transition-colors focus-within:border-ink/35">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            send()
          }
        }}
        maxLength={MAX}
        rows={2}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        className="block max-h-60 min-h-[3.75rem] w-full resize-none bg-transparent px-3.5 pt-3 text-sm leading-relaxed outline-none [field-sizing:content] placeholder:text-muted-foreground/70"
      />
      <div className="flex items-center justify-end gap-1.5 px-2 pb-2">
        {text.length > MAX - 200 && <span className="mr-auto px-1.5 text-[11px] tabular-nums text-muted-foreground">{MAX - text.length} left</span>}
        {onCancel && (
          <button type="button" onClick={onCancel} className={cn(btn.ghost, 'h-7 px-2.5 text-xs')}>
            Cancel
          </button>
        )}
        <button type="button" onClick={send} disabled={!text.trim() || busy} className={cn(btn.primary, 'h-7 px-2.5 text-xs disabled:pointer-events-none disabled:opacity-40')} title="Ctrl+Enter">
          {busy && <Loader2 className="size-3 animate-spin" />} {label}
        </button>
      </div>
    </div>
  )
}

/** On a passage, in a shared collection: say something about it to the others. */
export function CommentButton({ docId, chunkId, quote, className }: { docId: string; chunkId: number; quote: string; className?: string }) {
  const collectionId = useContext(Scope)
  const [open, setOpen] = useState(false)
  if (!collectionId) return null
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={cn('inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground', className)}
        aria-label="Comment on this passage"
        title="Comment for everyone in this collection"
      >
        <MessageSquarePlus className="size-3.5" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="gap-4 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Comment on this passage</DialogTitle>
            <DialogDescription>Everyone in the collection sees it.</DialogDescription>
          </DialogHeader>
          <Quote text={quote} />
          <Box
            autoFocus
            placeholder="What should they know?"
            label="Comment"
            onSend={async (body) => {
              await addComment(collectionId, { body, docId, chunkId })
              window.dispatchEvent(new Event(POSTED))
              setOpen(false)
              toast.success('Comment posted', { action: { label: 'Open discussion', onClick: () => (window.location.href = `/collections/${collectionId}#discussion`) } })
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}

function Quote({ text }: { text: string }) {
  return <p className="line-clamp-3 border-l-2 border-highlight pl-3 text-[13px] leading-relaxed text-muted-foreground">{text}</p>
}

export interface CommentPlace {
  docId: string
  docName: string
  chunkId: number | null
  page: number | null
}

/** 2.3: a shared collection's discussion: threads on the collection or on passages, newest activity first. */
export function Discussion({ collectionId, onOpen }: { collectionId: string; onOpen: (p: CommentPlace) => void }) {
  const [threads, setThreads] = useState<CommentThread[] | null>(null)
  const [error, setError] = useState(false)
  const [showDone, setShowDone] = useState(false)
  const section = useRef<HTMLElement>(null)
  const jumped = useRef(false)

  const load = useCallback(
    () =>
      listComments(collectionId).then(
        (t) => {
          setThreads(t)
          setError(false)
        },
        () => setError(true),
      ),
    [collectionId],
  )

  // other people write here too: look again now and then, and on coming back to the tab
  useEffect(() => {
    load()
    const again = () => document.visibilityState === 'visible' && load()
    const timer = setInterval(again, 30_000)
    document.addEventListener('visibilitychange', again)
    window.addEventListener(POSTED, load)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener(POSTED, load)
    }
  }, [load])

  useEffect(() => {
    if (threads && !jumped.current && window.location.hash === '#discussion') section.current?.scrollIntoView({ block: 'start' })
    if (threads) jumped.current = true
  }, [threads])

  const open = threads?.filter((t) => !t.resolved) ?? []
  const done = threads?.filter((t) => t.resolved) ?? []

  return (
    <section id="discussion" ref={section} aria-labelledby="talk-h" className="mt-10 scroll-mt-6">
      <h2 id="talk-h" className="label-mono mb-3">
        Discussion{open.length ? ` · ${open.length}` : ''}
      </h2>
      <Box placeholder="Say something to everyone here" label="Comment" onSend={async (body) => setThreads(await addComment(collectionId, { body }))} />
      {error && threads === null ? (
        <p className="mt-4 text-sm text-muted-foreground">
          The discussion couldn’t load.{' '}
          <button onClick={load} className="underline underline-offset-2 hover:text-foreground">
            Try again
          </button>
        </p>
      ) : threads === null ? (
        <div className="mt-4 h-20 animate-pulse rounded-xl bg-muted" />
      ) : open.length === 0 && done.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Nothing yet. To talk about one passage, search above and use <MessageSquarePlus className="inline size-3.5" aria-label="the comment button" /> on a result.
        </p>
      ) : null}
      <ul className="mt-4 space-y-3">
        {open.map((t) => (
          <Thread key={t.id} t={t} collectionId={collectionId} onThreads={setThreads} onOpen={onOpen} />
        ))}
      </ul>
      {done.length > 0 && (
        <>
          <button onClick={() => setShowDone(!showDone)} aria-expanded={showDone} className="mt-4 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
            {showDone ? 'Hide' : 'Show'} {plural(done.length, 'resolved thread')}
          </button>
          {showDone && (
            <ul className="mt-3 space-y-3 opacity-75">
              {done.map((t) => (
                <Thread key={t.id} t={t} collectionId={collectionId} onThreads={setThreads} onOpen={onOpen} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function Thread({ t, collectionId, onThreads, onOpen }: { t: CommentThread; collectionId: string; onThreads: (t: CommentThread[]) => void; onOpen: (p: CommentPlace) => void }) {
  const [replying, setReplying] = useState(false)
  return (
    <li className="rounded-xl border border-border bg-card p-4 shadow-soft">
      {t.docId && t.docName && (
        <div className="mb-3 space-y-2">
          <button
            onClick={() => onOpen({ docId: t.docId!, docName: t.docName!, chunkId: t.chunkId, page: t.page })}
            className="inline-flex max-w-full items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ScanText className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate font-medium">{t.docName}</span>
            {t.page != null && <span className="shrink-0 font-mono text-[10px]">p. {t.page}</span>}
          </button>
          {t.quote && <Quote text={t.quote} />}
        </div>
      )}
      <Words c={t} collectionId={collectionId} onThreads={onThreads} />
      {t.replies.length > 0 && (
        <ul className="mt-3 space-y-3 border-l border-border pl-4">
          {t.replies.map((r) => (
            <li key={r.id}>
              <Words c={r} collectionId={collectionId} onThreads={onThreads} />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3">
        {replying ? (
          <Box
            autoFocus
            placeholder="Reply"
            label="Reply"
            onCancel={() => setReplying(false)}
            onSend={async (body) => {
              onThreads(await addComment(collectionId, { body, parentId: t.id }))
              setReplying(false)
            }}
          />
        ) : (
          <div className="flex gap-1">
            <button onClick={() => setReplying(true)} className={cn(btn.ghost, '-ml-2 h-7 px-2 text-xs')}>
              Reply
            </button>
            <button
              onClick={() => changeComment(collectionId, t.id, { resolved: !t.resolved }).then(onThreads).catch(failed('Could not change it'))}
              className={cn(btn.ghost, 'h-7 px-2 text-xs')}
            >
              {t.resolved ? <RotateCcw className="size-3.5" /> : <Check className="size-3.5" />} {t.resolved ? 'Reopen' : 'Resolve'}
            </button>
          </div>
        )}
      </div>
    </li>
  )
}

/** One comment or reply. */
function Words({ c, collectionId, onThreads }: { c: CommentReply; collectionId: string; onThreads: (t: CommentThread[]) => void }) {
  const [editing, setEditing] = useState(false)
  const [sure, setSure] = useState(false)
  if (c.deleted) return <p className="text-sm italic text-muted-foreground">This comment was deleted.</p>
  return (
    <div className="group/c flex gap-2.5">
      <Avatar name={c.author} className="size-6 text-[10px]" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
          <span className="truncate text-sm font-medium text-foreground">{c.author}</span>
          <span title={c.createdAt.toLocaleString()}>{timeAgo(c.createdAt)}</span>
          {c.edited && <span>edited</span>}
          {!editing && (
            <span className="flex gap-2 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-within:opacity-100 [@media(hover:hover)]:group-hover/c:opacity-100">
              {c.mine && (
                <button onClick={() => setEditing(true)} className="hover:text-foreground">
                  Edit
                </button>
              )}
              {c.canDelete && (
                <button
                  onClick={() => (sure ? deleteComment(collectionId, c.id).then(onThreads).catch(failed('Could not delete it')) : setSure(true))}
                  onBlur={() => setSure(false)}
                  className={cn('hover:text-foreground', sure && 'font-medium text-destructive hover:text-destructive')}
                >
                  {sure ? 'Delete for everyone?' : 'Delete'}
                </button>
              )}
            </span>
          )}
        </p>
        {editing ? (
          <div className="mt-1.5">
            <Box
              autoFocus
              initial={c.body}
              placeholder="Edit your comment"
              label="Save"
              onCancel={() => setEditing(false)}
              onSend={async (body) => {
                onThreads(await changeComment(collectionId, c.id, { body }))
                setEditing(false)
              }}
            />
          </div>
        ) : (
          <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/90">{c.body}</p>
        )}
      </div>
    </div>
  )
}
