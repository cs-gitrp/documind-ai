// Injected into the tab the user chose to add (after their click; nothing runs on pages otherwise).
// Defines globalThis.__documindCapture(), which returns what DocuMind should index:
//   { kind: 'page', title, url, pages: [{ text }] }              readable article text, split at headings
//   { kind: 'youtube', title, url, pages: [{ text, start_s }] }   the video's transcript in ~1 minute parts
//   { kind: 'pdf', title, url }                                   a PDF tab (the server fetches public PDF links)
//   { error }                                                     nothing readable
// Needs vendor/Readability.js injected first (Mozilla Readability, Apache-2.0).
;(() => {
  const MIN_WORDS = 20
  const SECTION_WORDS = 120          // shorter sections are merged into the next one
  const PART_SECONDS = 60            // YouTube transcript part length

  const words = (s) => (s.match(/\S+/g) || []).length
  const clean = (s) => s.replace(/[ \t ]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()

  /** Block-level text of an article's HTML, with headings marking section starts. */
  function sections(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html') // inert: scripts in it never run
    const out = []
    let cur = { title: '', lines: [] }
    const push = () => {
      const text = clean(cur.lines.join('\n'))
      if (text) out.push({ text: cur.title ? `${cur.title}\n\n${text}` : text })
    }
    const walk = (node) => {
      for (const el of node.children) {
        const tag = el.tagName
        if (/^H[1-3]$/.test(tag)) {
          push()
          cur = { title: clean(el.textContent || ''), lines: [] }
        } else if (/^(P|LI|BLOCKQUOTE|PRE|TD|TH|DD|DT|FIGCAPTION|H[4-6])$/.test(tag)) {
          const t = clean(el.textContent || '')
          if (t) cur.lines.push(tag === 'LI' ? `- ${t}` : t)
        } else if (el.children.length) {
          walk(el)
        } else {
          const t = clean(el.textContent || '')
          if (t) cur.lines.push(t)
        }
      }
    }
    walk(doc.body)
    push()
    // Merge short sections forward so each part has enough text to search well.
    const merged = []
    for (const s of out) {
      const last = merged[merged.length - 1]
      if (last && words(last.text) < SECTION_WORDS) last.text = `${last.text}\n\n${s.text}`
      else merged.push({ ...s })
    }
    return merged
  }

  function pageCapture() {
    let title = (document.title || location.hostname).trim()
    let pages = []
    try {
      const article = new Readability(document.cloneNode(true), { charThreshold: 300 }).parse()
      if (article?.title?.trim()) title = article.title.trim()       // without the site's " - Wikipedia" suffix
      if (article && words(article.textContent || '') >= MIN_WORDS) pages = sections(article.content)
    } catch {
      /* Readability can fail on unusual pages: fall back to the visible text */
    }
    if (!pages.length || words(pages.map((p) => p.text).join(' ')) < MIN_WORDS) {
      const text = clean(document.body?.innerText || '')
      pages = text ? [{ text }] : []
    }
    if (words(pages.map((p) => p.text).join(' ')) < MIN_WORDS) {
      return { error: 'There’s too little readable text on this page (it may still be loading, or need a login).' }
    }
    return { kind: 'page', title, url: location.href.split('#')[0], at: location.href, pages }
  }

  // ── YouTube ──

  function playerResponse(html) {
    const key = 'ytInitialPlayerResponse = '
    const i = html.indexOf(key)
    if (i === -1) return null
    let depth = 0
    for (let j = i + key.length; j < html.length; j++) {
      const c = html[j]
      if (c === '{') depth++
      else if (c === '}' && --depth === 0) {
        try {
          return JSON.parse(html.slice(i + key.length, j + 1))
        } catch {
          return null
        }
      } else if (c === '"') {
        for (j++; j < html.length && html[j] !== '"'; j++) if (html[j] === '\\') j++    // skip strings
      }
    }
    return null
  }

  async function captionTrack(videoId) {
    // The watch page HTML has the caption tracks; fetching it (same site) works after in-page navigation too.
    const html = await (await fetch(`/watch?v=${encodeURIComponent(videoId)}`, { credentials: 'include' })).text()
    const tracks = playerResponse(html)?.captions?.playerCaptionsTracklistRenderer?.captionTracks || []
    if (!tracks.length) return null
    const lang = (navigator.language || 'en').slice(0, 2)
    const pick = (pred) => tracks.find(pred)
    const track = pick((t) => t.languageCode?.startsWith(lang) && t.kind !== 'asr') || pick((t) => t.languageCode?.startsWith('en') && t.kind !== 'asr')
      || pick((t) => t.languageCode?.startsWith(lang)) || pick((t) => t.languageCode?.startsWith('en')) || tracks[0]
    const res = await fetch(`${track.baseUrl}&fmt=json3`, { credentials: 'include' })
    const data = res.ok ? JSON.parse((await res.text()) || '{}') : {}
    const segs = (data.events || [])
      .filter((e) => e.segs)
      .map((e) => ({ start: (e.tStartMs || 0) / 1000, text: e.segs.map((s) => s.utf8 || '').join('').replace(/\s+/g, ' ').trim() }))
      .filter((s) => s.text)
    return segs.length ? segs : null
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  async function transcriptPanel() {
    // The transcript YouTube shows under "Show transcript" (same text as the captions, with timestamps). The
    // captions URL itself now answers empty without a proof-of-origin token, so this is the dependable path.
    // Two layouts: transcript-segment-view-model (since 2025) and ytd-transcript-segment-renderer (older).
    const SEG = 'transcript-segment-view-model, ytd-transcript-segment-renderer'
    const seg = () => document.querySelectorAll(SEG)
    let opened = false
    if (!seg().length) {
      const button = document.querySelector('ytd-video-description-transcript-section-renderer button') ||
        [...document.querySelectorAll('button')].find((b) => /^show transcript$/i.test((b.getAttribute('aria-label') || b.textContent || '').trim()))
      if (!button) return null
      button.click()
      opened = true
      for (let i = 0; i < 60 && !seg().length; i++) await sleep(250)
      await sleep(500)                               // let the list finish rendering
    }
    const toSeconds = (t) => t.trim().split(':').reduce((acc, x) => acc * 60 + Number(x), 0)
    const segs = [...seg()].map((el) => ({
      start: toSeconds(el.querySelector('.ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp')?.textContent || '0'),
      text: (el.querySelector('.ytAttributedStringHost, .segment-text')?.textContent || '').replace(/\s+/g, ' ').trim(),
    })).filter((s) => s.text && Number.isFinite(s.start))
    if (opened) {                                    // leave the page as it was
      const close = [...document.querySelectorAll('button')].find((b) => /^close transcript$/i.test((b.getAttribute('aria-label') || '').trim()))
      close?.click()
    }
    return segs.length ? segs : null
  }

  function parts(segs) {
    const out = []
    for (const s of segs) {
      const last = out[out.length - 1]
      if (last && s.start - last.start_s < PART_SECONDS) last.text += ` ${s.text}`
      else out.push({ start_s: Math.floor(s.start), text: s.text })
    }
    return out
  }

  async function youtubeCapture() {
    const id = new URLSearchParams(location.search).get('v')
    if (!id) return { error: 'Open a YouTube video (a watch page) to add its transcript.' }
    let segs = null
    try {
      segs = await captionTrack(id)
    } catch {
      segs = null
    }
    if (!segs) segs = await transcriptPanel()
    if (!segs) return { error: 'This video has no captions or transcript DocuMind can read.' }
    const title = (document.title || 'YouTube video').replace(/\s*-\s*YouTube\s*$/, '').replace(/^\(\d+\)\s*/, '')
    return { kind: 'youtube', title, url: `https://www.youtube.com/watch?v=${id}`, pages: parts(segs) }
  }

  /** Google Docs draws text on a canvas; its own plain-text export (same site, your sign-in) has the words. */
  async function googleDocCapture(id) {
    const res = await fetch(`https://docs.google.com/document/d/${id}/export?format=txt`, { credentials: 'include' })
    if (!res.ok) return { error: 'Google Docs didn’t share this document’s text (you may only have view access without download).' }
    const text = clean((await res.text()).replace(/\r/g, ''))
    if (words(text) < MIN_WORDS) return { error: 'This document has too little text to answer questions about.' }
    const pages = []
    let cur = []
    for (const para of text.split(/\n{2,}/)) {
      cur.push(para)
      if (words(cur.join(' ')) > SECTION_WORDS * 4) {
        pages.push({ text: cur.join('\n\n') })
        cur = []
      }
    }
    if (cur.length) pages.push({ text: cur.join('\n\n') })
    return { kind: 'page', title: document.title.replace(/\s*-\s*Google Docs\s*$/, '') || 'Google Doc',
             url: `https://docs.google.com/document/d/${id}/edit`, pages }
  }

  /** On DocuMind itself: the guide it publishes (public/about-documind.txt), not the words that happen to be on screen. */
  async function guideCapture() {
    const res = await fetch('/about-documind.txt', { credentials: 'omit' }).catch(() => null)
    if (!res?.ok || !/text\/plain/.test(res.headers.get('content-type') || '')) return null
    const pages = (await res.text()).replace(/\r/g, '').split(/^(?=## )/m).map((s) => ({ text: clean(s.replace(/^#+ /gm, '')) }))
      .filter((s) => words(s.text) >= MIN_WORDS)
    return pages.length ? { kind: 'page', title: 'About DocuMind', url: `${location.origin}/`, pages } : null
  }

  globalThis.__documindCapture = async (home = false) => {
    try {
      if (home) {
        const guide = await guideCapture()
        if (guide) return guide
      }
      if (document.contentType === 'application/pdf') {
        return { kind: 'pdf', title: document.title || 'PDF', url: location.href }
      }
      if (/(^|\.)youtube\.com$/.test(location.hostname) && location.pathname === '/watch') return await youtubeCapture()
      const gdoc = location.hostname === 'docs.google.com' && location.pathname.match(/^\/document\/(?:u\/\d+\/)?d\/([\w-]{20,})/)
      if (gdoc) return await googleDocCapture(gdoc[1])
      return pageCapture()
    } catch (e) {
      return { error: `Couldn’t read this page (${e && e.message ? e.message : e}).` }
    }
  }
})()
