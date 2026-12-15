// Injected into the tab when the user clicks a citation in the side panel. Defines:
//   globalThis.__documindHighlight(passage) -> { found }   scrolls to the cited text on the page and highlights it
//   globalThis.__documindSeek(seconds)      -> { found }   plays a YouTube video from that moment
// Matching ignores case, whitespace and punctuation differences between the indexed text and the page.
;(() => {
  const STYLE_ID = 'documind-highlight-style'
  const NAME = 'documind-citation'

  function normalised(s) {
    return s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
  }

  /** The page's visible text as one string, with a map from each character back to its text node. */
  function index() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement
        if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(p.tagName)) return NodeFilter.FILTER_REJECT
        return n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
      },
    })
    let text = ''
    const map = []                                   // for each char of `text`: [node, offset]
    let lastSpace = true
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const v = normalised(n.nodeValue)
      for (let i = 0; i < v.length; i++) {
        const c = /\s/.test(v[i]) ? ' ' : v[i]
        if (c === ' ' && lastSpace) continue
        text += c
        map.push([n, i])
        lastSpace = c === ' '
      }
      if (!lastSpace) {
        text += ' '
        map.push([n, n.nodeValue.length])
        lastSpace = true
      }
    }
    return { text, map }
  }

  /** Word runs to look for, most distinctive first: the start, then the middle, then the end of the passage. */
  function anchors(passage) {
    const ws = normalised(passage).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
    if (ws.length <= 10) return [ws.join(' ')]
    const take = (from, n) => ws.slice(from, from + n).join(' ')
    const mid = Math.max(0, Math.floor(ws.length / 2) - 5)
    // Skip the first two words: indexed passages often start mid-sentence after a chunk boundary.
    return [take(2, 12), take(mid, 10), take(Math.max(0, ws.length - 10), 10), take(0, 8)].filter((a) => a.split(' ').length >= 5)
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = `::highlight(${NAME}) { background-color: #ffe066; color: #1c1a16; }
      mark.${NAME} { background: #ffe066; color: #1c1a16; border-radius: 2px; }`
    document.documentElement.appendChild(style)
  }

  function clearOld() {
    if (globalThis.CSS?.highlights) CSS.highlights.delete(NAME)
    document.querySelectorAll(`mark.${NAME}`).forEach((m) => m.replaceWith(...m.childNodes))
  }

  /** Where the passage ends on the page: its last words, searched just after the start (else the anchor's end). */
  function endOf(passage, text, from, anchorEnd) {
    const ws = normalised(passage).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
    const span = normalised(passage).length
    for (const n of [8, 6, 4]) {
      if (ws.length < n + 6) continue
      const tail = ws.slice(-n).join(' ')
      const at = text.indexOf(tail, from)
      if (at !== -1 && at - from < span * 1.6) return at + tail.length - 1
    }
    return anchorEnd
  }

  /** Draws the highlighter from one end of the passage to the other. */
  let drawing = 0
  function draw(map, from, to) {
    const run = ++drawing
    const range = document.createRange()
    range.setStart(map[from][0], map[from][1])
    const reach = (k) => {
      const [node, offset] = map[k]
      range.setEnd(node, Math.min(offset + 1, node.nodeValue.length))
      CSS.highlights.set(NAME, new Highlight(range))
    }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden
    if (still) return reach(to)
    reach(from)
    const wait = 420                                  // while the page scrolls to it
    const time = Math.max(450, Math.min(1500, (to - from) * 4.5))
    const start = performance.now() + wait
    const frame = (now) => {
      if (run !== drawing) return
      const t = Math.max(0, Math.min(1, (now - start) / time))
      try {
        reach(from + Math.round((to - from) * (1 - (1 - t) ** 2)))
      } catch {
        return                                        // the page changed under it
      }
      if (t < 1) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }

  globalThis.__documindHighlight = (passage) => {
    drawing++
    clearOld()
    const { text, map } = index()
    for (const a of anchors(passage)) {
      let at = text.indexOf(a)
      if (at === -1) continue
      const anchorEnd = at + a.length - 1
      // the words before the anchor, as far back as the page still agrees with the passage
      const whole = normalised(passage).replace(/\s+/g, ' ').trim()
      for (let i = whole.indexOf(a); i > 0 && at > 0 && whole[i - 1] === text[at - 1]; i--) at--
      while (text[at] === ' ') at++
      const end = endOf(passage, text, at, anchorEnd)
      const last = Math.min(end, map.length - 1)
      const [sn, so] = map[at]
      const [en, eo] = map[last]
      ensureStyle()
      if (globalThis.CSS?.highlights && globalThis.Highlight) {
        draw(map, at, last)
      } else {
        const range = document.createRange()
        range.setStart(sn, so)
        range.setEnd(en, Math.min(eo + 1, en.nodeValue.length))
        try {
          const mark = document.createElement('mark')
          mark.className = NAME
          range.surroundContents(mark)
        } catch {
          const sel = getSelection()
          sel.removeAllRanges()
          sel.addRange(range)
        }
      }
      const el = sn.parentElement
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return { found: true }
    }
    return { found: false }
  }

  globalThis.__documindSeek = (seconds) => {
    const video = document.querySelector('video')
    if (!video) return { found: false }
    video.currentTime = Math.max(0, Number(seconds) || 0)
    video.play?.().catch(() => {})
    video.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return { found: true }
  }
})()
