/** U2: how answers are written. Saved in this browser; "standard" changes nothing. */
export type ReadingLevel = 'simple' | 'standard' | 'expert'

const KEY = 'documind_reading_level'

export function getReadingLevel(): ReadingLevel {
  if (typeof window === 'undefined') return 'standard'
  const v = localStorage.getItem(KEY)
  return v === 'simple' || v === 'expert' ? v : 'standard'
}

export function setReadingLevel(level: ReadingLevel) {
  localStorage.setItem(KEY, level)
}
