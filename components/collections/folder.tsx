import { cn } from '@/lib/utils'
import { Cover } from '@/components/documents/cover'
import type { DocumentItem } from '@/lib/types'

const TONES = ['clay', 'ochre', 'slate', 'linen', 'moss'] as const

/** A collection keeps its colour for life. */
export const toneOf = (id: string) => TONES[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 17) % TONES.length]

/** A folder with its first pages showing. It opens a little when you reach for it. */
export function Folder({ id, docs, children, className, blank = false }: { id: string; docs: DocumentItem[]; children?: React.ReactNode; className?: string; blank?: boolean }) {
  return (
    <div className={cn('folder', blank && 'folder-blank', className)} data-tone={blank ? undefined : toneOf(id)}>
      <span className="folder-back" />
      <span className="folder-sheets" aria-hidden="true">
        {docs.slice(0, 3).map((d, i) => (
          <span key={d.id} className="folder-sheet" style={{ ['--n' as string]: i - (Math.min(docs.length, 3) - 1) / 2 }}>
            <Cover doc={d} />
          </span>
        ))}
      </span>
      <div className="folder-front">{children}</div>
    </div>
  )
}
