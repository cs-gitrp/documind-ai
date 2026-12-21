/** A new issue on DocuMind's public GitHub page, started for the person. Nothing is sent until they send it. */
export function reportUrl({ what = '', detail }: { what?: string; detail?: string } = {}) {
  const page = typeof window === 'undefined' ? '' : window.location.pathname.replace(/\/(share|collections|print)\/.+/, '/$1/…') // never a private link
  const body = ['**What happened?**', '', '', '**What did you expect?**', '', '', '---', `Page: ${page || '/'}${detail ? `\nReference: ${detail}` : ''}`, '(This is public. Please leave out anything private, such as text from your documents.)'].join('\n')
  return `https://github.com/cs-gitrp/documind-AI/issues/new?${new URLSearchParams({ title: what, body })}`
}
