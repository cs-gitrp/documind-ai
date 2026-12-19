'use client'

/**
 * Personal data in a document: what the scan after upload found (masked, grouped by kind, with pages), and a copy
 * with the chosen kinds truly removed. Rules find formatted data; DocuMind's own entity model finds names,
 * addresses, dates of birth and health information.
 */

import { useEffect, useState } from 'react'
import { Download, Loader2, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { downloadRedacted, getArtifactById } from '@/lib/api'
import type { DocumentItem } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

type Item = { kind: string; value: string; masked: string; pages: number[]; source: 'rule' | 'model' }
type Scan = { items: Item[]; counts: Record<string, number>; total: number; labels: Record<string, string>; names_model: boolean }

export function PrivacyBadge({ doc }: { doc: DocumentItem }) {
  const [open, setOpen] = useState(false)
  if (!doc.privacy?.total) return null
  return (
    <>
      <button
        onClick={(e) => {
          e.stopPropagation()
          setOpen(true)
        }}
        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[4px] border border-amber-500/40 bg-amber-500/10 px-1.5 py-px text-[10.5px] font-medium leading-4 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
        title={`${doc.privacy.total} ${doc.privacy.total === 1 ? 'piece' : 'pieces'} of personal data found: see what, and download a redacted copy`}
      >
        <ShieldAlert className="size-3" /> Personal data
      </button>
      <PrivacyDialog doc={doc} open={open} onOpenChange={setOpen} />
    </>
  )
}

function PrivacyDialog({ doc, open, onOpenChange }: { doc: DocumentItem; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [scan, setScan] = useState<Scan | null>(null)
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open || !doc.privacy) return
    getArtifactById<Scan>(doc.privacy.artifact_id)
      .then((a) => {
        if (!a.payload) return
        setScan(a.payload)
        setChosen(new Set(Object.keys(a.payload.counts)))
      })
      .catch((e) => toast.error('Couldn’t load the scan', { description: (e as Error).message }))
  }, [open, doc.privacy])

  const kinds = scan ? Object.keys(scan.counts) : []
  const toggle = (k: string) =>
    setChosen((s) => {
      const n = new Set(s)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" onClick={(e) => e.stopPropagation()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="size-4 text-amber-600 dark:text-amber-300" /> Personal data in {doc.filename}
          </DialogTitle>
          <DialogDescription>
            Found after upload: exact formats by rules, names and addresses by DocuMind’s own entity model. Values are masked here.
          </DialogDescription>
        </DialogHeader>
        {!scan ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading the scan
          </div>
        ) : (
          <div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1">
            {kinds.map((k) => (
              <section key={k} className={cn('rounded-lg border border-border p-3 transition-opacity', !chosen.has(k) && 'opacity-50')}>
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={chosen.has(k)} onChange={() => toggle(k)} className="accent-[var(--brand)]" />
                  {scan.labels[k] ?? k}
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">{scan.counts[k]}</span>
                </label>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {scan.items
                    .filter((it) => it.kind === k)
                    .slice(0, 12)
                    .map((it, i) => (
                      <li key={i} className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11.5px]" title={`Page ${it.pages.join(', ')}`}>
                        {it.masked}
                        <span className="ml-1.5 text-muted-foreground">p.{it.pages.slice(0, 3).join(',')}</span>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
            {!scan.names_model && (
              <p className="text-xs text-muted-foreground">The entity model isn’t loaded on this server, so names and addresses weren’t looked for.</p>
            )}
          </div>
        )}
        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="text-xs text-muted-foreground">The copy has the text removed, and on scanned pages the pixels blacked out.</p>
          <button
            disabled={!scan || chosen.size === 0 || busy}
            onClick={async () => {
              setBusy(true)
              try {
                await downloadRedacted(doc.id, [...chosen])
              } catch (e) {
                toast.error('Couldn’t make the redacted copy', { description: (e as Error).message })
              } finally {
                setBusy(false)
              }
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-sm font-medium text-ink-foreground hover:opacity-90 disabled:opacity-50"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} Redacted copy
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
