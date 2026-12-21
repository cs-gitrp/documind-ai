'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useConfirm } from '@/components/shared/confirm'
import { deleteDocument, renameDocument } from '@/lib/api'
import { useWorkspace } from '@/lib/workspace'
import { fileExt, stripExt } from '@/lib/format'
import type { DocumentItem } from '@/lib/types'

/** Delete with confirmation + toast; returns true if deleted. */
export function useDeleteDocument() {
  const confirm = useConfirm()
  const { refresh } = useWorkspace()
  return async (doc: DocumentItem) => {
    const ok = await confirm({
      title: `Delete “${doc.filename}”?`,
      description: 'The file, its search index and its conversations will be removed. This cannot be undone.',
      confirmLabel: 'Delete document',
      destructive: true,
    })
    if (!ok) return false
    try {
      await deleteDocument(doc.id)
      toast.success('Document deleted')
      await refresh()
      return true
    } catch (e) {
      toast.error('Could not delete', { description: e instanceof Error ? e.message : undefined })
      return false
    }
  }
}

export function RenameDialog({
  doc,
  open,
  onOpenChange,
}: {
  doc: DocumentItem | null
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { refresh } = useWorkspace()
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const ext = doc ? fileExt(doc.filename) : ''

  useEffect(() => {
    if (open && doc) setName(stripExt(doc.filename))
  }, [open, doc])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!doc || !name.trim()) return
    setSaving(true)
    try {
      await renameDocument(doc.id, ext ? `${name.trim()}.${ext}` : name.trim())
      await refresh()
      toast.success('Renamed')
      onOpenChange(false)
    } catch (err) {
      toast.error('Could not rename', { description: err instanceof Error ? err.message : undefined })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="space-y-4">
          <DialogTitle className="font-display text-[1.45rem]">Rename document</DialogTitle>
          <div className="flex items-center overflow-hidden rounded-lg border border-input bg-background focus-within:border-ink/40">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 flex-1 bg-transparent px-3 text-sm outline-none"
              aria-label="Document name"
            />
            {ext && <span className="border-l border-border bg-surface px-3 py-2.5 font-mono text-xs text-muted-foreground">.{ext}</span>}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="lg" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="lg"
              disabled={saving || !name.trim()}
              className="bg-ink text-ink-foreground hover:bg-ink/85"
            >
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
