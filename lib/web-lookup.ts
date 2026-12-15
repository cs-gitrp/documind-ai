/** C4: look things up on the web when the document doesn't cover them. On by default; saved in this browser. */
const KEY = 'documind_web_lookup'

export function getWebLookup(): boolean {
  if (typeof window === 'undefined') return true
  return localStorage.getItem(KEY) !== 'off'
}

export function setWebLookup(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off')
}

/** The line the server puts before the web part of an answer (routers/chat.py WEB_LABEL). */
export const WEB_LABEL = '**From the web** · not from your document'
/** Connectors: the line before the part answered from the person's Notion (routers/chat.py NOTION_LABEL). */
export const NOTION_LABEL = '**From your Notion** · not from your document'
/** Connectors: the part answered from several connected apps (routers/chat.py APPS_LABEL). */
export const APPS_LABEL = '**From your connected apps** · not from your document'

/** The letter a citation shows for where its passage came from. */
export const SOURCE_LETTER: Record<string, string> = { notion: 'N', linear: 'L', jira: 'J', confluence: 'C', calendar: 'E', github: 'G' }
export const letterFor = (provider?: string) => SOURCE_LETTER[provider ?? ''] ?? 'W'
