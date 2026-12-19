'use client'

import { Globe } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fileExt, stripExt, wholeWords } from '@/lib/format'
import { useThumb } from '@/lib/thumbs'
import type { DocumentItem } from '@/lib/types'

const IMAGE = /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i

/** A file name as a title: no extension, no underscores. */
export const titleOf = (filename: string) => stripExt(filename).replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || filename

export const kindOf = (doc: Pick<DocumentItem, 'filename' | 'fileType'>) => (IMAGE.test(doc.filename) ? fileExt(doc.filename) : doc.fileType || fileExt(doc.filename, 'doc')).replace('.', '').toLowerCase()

/**
 * The document itself, as a sheet of paper: its real first page when that's a small PDF, otherwise its opening
 * words, set the way that kind of file looks. Paper stays paper in both themes.
 */
export function Cover({ doc, className, live = true }: { doc: DocumentItem; className?: string; live?: boolean }) {
  const { ref, url } = useThumb(live ? doc : { ...doc, sizeBytes: 0 })
  const kind = kindOf(doc)
  const title = titleOf(doc.filename)
  const failed = doc.status === 'failed' || doc.status === 'error'
  const reading = doc.status === 'processing'
  const thick = doc.pages > 60 ? 3 : doc.pages > 8 ? 2 : doc.pages > 1 ? 1 : 0

  return (
    <div ref={ref} className={cn('cover', className)} data-kind={IMAGE.test(doc.filename) ? 'img' : doc.sourceUrl ? 'web' : kind} data-thick={thick} data-state={failed ? 'failed' : reading ? 'reading' : undefined} aria-hidden="true">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="cover-page" draggable={false} />
      ) : (
        <div className="cover-type">
          {doc.sourceUrl && kind !== 'pdf' && (
            <span className="cover-bar">
              <Globe className="size-[4cqw]" />
            </span>
          )}
          <p className="cover-title">
            <span>{title}</span>
          </p>
          <span className="cover-rule" />
          {doc.summary && !failed ? (
            <p className="cover-text">{wholeWords(doc.summary)}</p>
          ) : (
            <span className="cover-lines">
              {[100, 94, 98, 88, 96, 72, 97, 91, 60].map((w, i) => (
                <i key={i} style={{ width: `${w}%` }} />
              ))}
            </span>
          )}
        </div>
      )}
      {reading && <span className="cover-scan" />}
      <span className="cover-tag">{kind}</span>
    </div>
  )
}
