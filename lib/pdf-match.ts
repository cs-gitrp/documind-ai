/**
 * S2: find a passage inside a PDF page's text items (pdf.js text layer) so it can be highlighted.
 *
 * The passage comes from PyMuPDF's extraction; pdf.js splits and spaces the same text differently
 * (items per run, hyphenation, ligatures, curly quotes). So both sides are normalised to letters and
 * digits only, then matched: exactly, else by the passage's opening and closing words (anchors), else by
 * the longest stretch found. Pure function: the viewer and the highlight eval run the same code.
 */

export type MatchQuality = 'exact' | 'anchors' | 'partial' | 'none'

export interface PageMatch {
  /** indices of the text items that hold the passage, in order */
  items: number[]
  quality: MatchQuality
}

const LIGATURES: Record<string, string> = { ﬀ: 'ff', ﬁ: 'fi', ﬂ: 'fl', ﬃ: 'ffi', ﬄ: 'ffl', ﬅ: 'st', ﬆ: 'st' }

/** Lowercase letters and digits only (ligatures expanded, accents stripped). */
export function normalise(text: string): string {
  return text
    .replace(/[ﬀ-ﬆ]/g, (c) => LIGATURES[c] ?? c)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

const ANCHOR = 40
const WINDOW = 30

export function matchPassage(items: string[], passage: string): PageMatch {
  // Concatenate normalised items, remembering which item each character came from.
  let joined = ''
  const owner: number[] = []
  items.forEach((t, i) => {
    const n = normalise(t)
    joined += n
    for (let k = 0; k < n.length; k++) owner.push(i)
  })
  const target = normalise(passage)
  if (!target || !joined) return { items: [], quality: 'none' }

  const range = (start: number, end: number): number[] => {
    const set = new Set<number>()
    for (let k = start; k < end && k < owner.length; k++) set.add(owner[k])
    return [...set].sort((a, b) => a - b)
  }

  const exact = joined.indexOf(target)
  if (exact >= 0) return { items: range(exact, exact + target.length), quality: 'exact' }

  // Anchors: the passage's first and last ~40 characters, in order, roughly the right distance apart.
  if (target.length > ANCHOR * 2) {
    const head = joined.indexOf(target.slice(0, ANCHOR))
    const tail = head >= 0 ? joined.indexOf(target.slice(-ANCHOR), head) : -1
    if (head >= 0 && tail > head && tail + ANCHOR - head <= target.length * 1.5) {
      return { items: range(head, tail + ANCHOR), quality: 'anchors' }
    }
  }

  // Partial: highlight every 30-char window of the passage found on the page (e.g. a passage that
  // continues on the next page, or text pdf.js reads in a different order).
  const hits = new Set<number>()
  let found = 0
  for (let k = 0; k + WINDOW <= target.length; k += WINDOW) {
    const at = joined.indexOf(target.slice(k, k + WINDOW))
    if (at >= 0) {
      found++
      range(at, at + WINDOW).forEach((i) => hits.add(i))
    }
  }
  const windows = Math.max(1, Math.floor(target.length / WINDOW))
  if (found / windows >= 0.3) return { items: [...hits].sort((a, b) => a - b), quality: 'partial' }
  return { items: [], quality: 'none' }
}
