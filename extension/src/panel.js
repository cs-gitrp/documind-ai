// DocuMind side panel (D4): add the page / PDF / YouTube video you're on, ask about it, jump to what answers cite.
import { CONFIG } from './config.js'
import {
  ApiError, ask, checkText, claimPairing, features, forgetSession, getChunk, getSettings, importText, importUrl, listDocuments,
  rememberSession, sessionFor, setSettings, transcribe,
} from './lib/api.js'
import { parseStream } from './lib/stream.js'

const $ = (id) => document.getElementById(id)
const state = { tab: null, docs: [], doc: null, busy: false, pinnedTab: null }

// Tests open the panel as a normal page bound to a tab: panel.html?tab=<id>
const params = new URLSearchParams(location.search)
if (params.get('tab')) state.pinnedTab = Number(params.get('tab'))

function status(msg, error = false) {
  $('status').textContent = msg || ''
  $('status').classList.toggle('error', !!error)
}

function pageStatus(msg, error = false) {
  state.pageError = error ? (state.tab?.url || '') : null      // an error stays until the user acts or changes tab
  $('page-status').textContent = msg || ''
  $('page-status').classList.toggle('error', !!error)
}

// ── Which tab, which document ──

/** A URL as DocuMind stores it: no fragment; a YouTube video by its id alone. */
function canonical(url) {
  try {
    const u = new URL(url)
    u.hash = ''
    if (/(^|\.)youtube\.com$/.test(u.hostname) && u.pathname === '/watch' && u.searchParams.get('v')) {
      return `https://www.youtube.com/watch?v=${u.searchParams.get('v')}`
    }
    return u.toString()
  } catch {
    return url
  }
}

function kindOf(url) {
  try {
    const u = new URL(url)
    if (/(^|\.)youtube\.com$/.test(u.hostname) && u.pathname === '/watch') return 'youtube'
    if (/\.pdf$/i.test(u.pathname)) return 'pdf'
    if (u.protocol === 'http:' || u.protocol === 'https:') return 'page'
  } catch {
    /* not a URL */
  }
  return null
}

async function currentTab() {
  if (state.pinnedTab) return chrome.tabs.get(state.pinnedTab)
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  return tab
}

async function refreshTab() {
  const tab = await currentTab().catch(() => null)
  state.tab = tab || null
  const kind = tab?.url ? kindOf(tab.url) : null
  $('kind').textContent = kind === 'youtube' ? 'Video' : kind === 'pdf' ? 'PDF' : 'Page'
  $('page-title').textContent = tab?.title || 'Open a web page, PDF or YouTube video'
  $('page-host').textContent = tab?.url && kind ? new URL(tab.url).hostname : 'This page can’t be added (browser and extension pages are private).'
  $('add').disabled = !kind || state.busy
  $('check').disabled = !kind || kind !== 'page' || state.busy
  const match = kind ? state.docs.find((d) => d.source_url && canonical(d.source_url) === canonical(tab.url)) : null
  if (match) {
    $('add').textContent = match.status === 'indexed' ? 'Added' : 'Adding…'
    $('add').disabled = true
    pageStatus(match.status === 'indexed' ? 'In your library.' : match.progress || 'Indexing…')
    selectDoc(match.id)
  } else {
    $('add').textContent = kind === 'youtube' ? 'Add this video' : kind === 'pdf' ? 'Add this PDF' : 'Add this page'
    if (!state.busy && state.pageError !== (tab?.url || '')) pageStatus('')
  }
}

async function refreshDocs() {
  try {
    state.docs = await listDocuments()
  } catch (e) {
    status(e.message, true)
    return
  }
  const sel = $('doc')
  const keep = sel.value
  sel.replaceChildren(new Option('Choose a document…', ''))
  for (const d of state.docs.filter((x) => x.status === 'indexed')) sel.add(new Option(d.filename, d.id))
  if (keep && state.docs.some((d) => d.id === keep)) sel.value = keep
  updateDoc()
}

function selectDoc(id) {
  if ($('doc').value !== id && [...$('doc').options].some((o) => o.value === id)) {
    $('doc').value = id
    updateDoc()
  }
}

function updateDoc() {
  const id = $('doc').value
  const changed = state.doc?.id !== id
  state.doc = state.docs.find((d) => d.id === id) || null
  $('send').disabled = !state.doc || state.busy
  $('question').placeholder = state.doc ? `Ask about ${state.doc.filename}…` : 'Add the page or choose a document first'
  if (state.doc) {
    $('open-web').hidden = false
    getSettings().then((s) => ($('open-web').href = `${s.web}/chat?docId=${state.doc.id}`))
  } else {
    $('open-web').hidden = true
  }
  if (changed) $('chat').replaceChildren()
}

// ── Adding the page ──

async function inject(tabId, files, func, args = []) {
  if (files.length) await chrome.scripting.executeScript({ target: { tabId }, files })
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func, args })
  return res?.result
}

/** Run in the tab; if the click grant doesn't cover it, ask for this one site (never all sites). */
async function inTab(tab, files, func, args) {
  try {
    return await inject(tab.id, files, func, args)
  } catch (e) {
    const origin = new URL(tab.url).origin
    const granted = await chrome.permissions.request({ origins: [`${origin}/*`] }).catch(() => false)
    if (!granted) throw new Error(`DocuMind needs your permission to read ${new URL(tab.url).hostname}. Click Add again and allow it.`)
    return inject(tab.id, files, func, args)
  }
}

async function addPage() {
  const tab = state.tab
  if (!tab?.url) return
  state.busy = true
  $('add').disabled = true
  $('send').disabled = true
  pageStatus('Reading the page…')
  try {
    let created
    const kind = kindOf(tab.url)
    let captured = null
    if (kind !== 'pdf') {
      captured = await inTab(tab, ['vendor/Readability.js', 'page/capture.js'], () => globalThis.__documindCapture())
      if (!captured) throw new Error('Couldn’t read this page.')
      if (captured.error) throw new Error(captured.error)
    }
    if (kind === 'pdf' || captured?.kind === 'pdf') {
      if (!/^https?:/.test(tab.url)) throw new Error('This PDF is on your computer: upload it in DocuMind instead.')
      pageStatus('Fetching the PDF…')
      created = await importUrl(tab.url)
    } else {
      pageStatus(captured.kind === 'youtube' ? `Sending the transcript (${captured.pages.length} parts)…` : 'Sending the text…')
      created = await importText(captured)
    }
    pageStatus('Indexing…')
    await waitIndexed(created.id)
  } catch (e) {
    pageStatus(e instanceof ApiError || e instanceof Error ? e.message : String(e), true)
  } finally {
    state.busy = false
    await refreshDocs()
    await refreshTab()
  }
}

// ── Checking the page against the library (inside the app: an email, a draft, a doc) ──

const MARK = { supported: ['✓', 'ok', 'Supported'], partial: ['~', 'part', 'Partly supported'],
  unsupported: ['✗', 'no', 'Not supported'], 'not covered': ['–', 'na', 'Not in your documents'] }

async function checkPage() {
  const tab = state.tab
  if (!tab?.url) return
  const box = $('check-result')
  box.hidden = false
  box.replaceChildren(Object.assign(document.createElement('p'), { className: 'muted small', textContent: 'Reading what to check…' }))
  $('check').disabled = true
  try {
    // the selection if there is one, else the page's readable text (the open email or document)
    const picked = await inTab(tab, [], () => String(globalThis.getSelection?.() || '').trim())
    let text = picked && picked.split(/\s+/).length >= 5 ? picked : ''
    if (!text) {
      const captured = await inTab(tab, ['vendor/Readability.js', 'page/capture.js'], () => globalThis.__documindCapture())
      if (!captured || captured.error) throw new Error(captured?.error || 'Couldn’t read this page.')
      text = captured.pages.map((p) => p.text).join('\n\n')
    }
    text = text.slice(0, 8000)
    box.firstChild.textContent = 'Checking each claim against your documents…'
    const r = await checkText(text)
    const head = Object.assign(document.createElement('p'), { className: 'verdict' })
    head.textContent = r.claims.length
      ? `${r.verdict[0].toUpperCase()}${r.verdict.slice(1)}: ${r.counts.supported} of ${r.claims.length} claims backed by your documents`
      : 'No factual claims to check here.'
    const list = document.createElement('ul')
    for (const c of r.claims) {
      const [sym, cls, label] = MARK[c.verdict] || MARK.unsupported
      const li = document.createElement('li')
      const mark = Object.assign(document.createElement('span'), { className: `mark ${cls}`, textContent: sym, title: label })
      const body = document.createElement('div')
      body.append(document.createTextNode(c.text))
      if (c.source) body.append(Object.assign(document.createElement('div'), { className: 'src', textContent: `${c.source.filename}, page ${c.source.page}` }))
      if (c.evidence) body.append(Object.assign(document.createElement('blockquote'), { textContent: c.evidence }))
      li.append(mark, body)
      list.append(li)
    }
    box.replaceChildren(head, list)
  } catch (e) {
    box.replaceChildren(Object.assign(document.createElement('p'), { className: 'small error', textContent: e.message || String(e) }))
  } finally {
    $('check').disabled = false
  }
}

async function waitIndexed(id) {
  for (let i = 0; i < 400; i++) {
    const d = (await listDocuments()).find((x) => x.id === id)
    if (!d) throw new Error('The document disappeared while it was being indexed.')
    if (d.status === 'indexed') {
      state.docs = await listDocuments()
      await refreshDocs()
      selectDoc(id)
      pageStatus('Added. Ask anything about it.')
      return
    }
    if (d.status === 'failed') throw new Error(d.error || 'Indexing failed.')
    pageStatus(d.progress || (d.queue_position > 1 ? `Waiting in line · ${d.queue_position - 1} ahead` : 'Indexing…'))
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error('Indexing is taking unusually long; check DocuMind later.')
}

// ── Answers ──

/** A tiny, safe Markdown subset (paragraphs, lists, bold) with citation chips; text only, never HTML. */
function renderAnswer(text, sources, webSources) {
  const frag = document.createDocumentFragment()
  const blocks = text.split(/\n{2,}/)
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim())
    if (!lines.length) continue
    if (lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) {
      const list = document.createElement(/^\s*\d/.test(lines[0]) ? 'ol' : 'ul')
      for (const l of lines) {
        const li = document.createElement('li')
        inline(li, l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''), sources, webSources)
        list.append(li)
      }
      frag.append(list)
    } else {
      const p = document.createElement('p')
      inline(p, lines.join(' ').replace(/^#+\s*/, ''), sources, webSources)
      frag.append(p)
    }
  }
  return frag
}

function inline(el, text, sources, webSources) {
  const re = /\*\*(.+?)\*\*|\[(W?)(\d{1,2})\]|【(\d{1,2})(?:†[^】]*)?】/g
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index > last) el.append(text.slice(last, m.index))
    if (m[1] !== undefined) {
      const b = document.createElement('strong')
      b.textContent = m[1]
      el.append(b)
    } else {
      const web = m[2] === 'W'
      const n = Number(m[3] || m[4])
      if (web && webSources?.[n - 1]) {
        const a = document.createElement('a')
        a.className = 'cite'
        a.textContent = `W${n}`
        a.href = webSources[n - 1].url
        a.target = '_blank'
        a.rel = 'noopener noreferrer nofollow'
        a.title = `${webSources[n - 1].site} · ${webSources[n - 1].title}`
        el.append(a)
      } else if (!web && n >= 1 && (!sources || n <= sources.length)) {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'cite'
        b.textContent = String(n)
        b.title = sources?.[n - 1] ? `Page ${sources[n - 1].page}: show it` : 'Source'
        b.addEventListener('click', () => showSource(n, sources))
        el.append(b)
      } else {
        el.append(m[0])
      }
    }
    last = m.index + m[0].length
  }
  if (last < text.length) el.append(text.slice(last))
}

function textFragmentUrl(url, passage) {
  const words = passage.replace(/\s+/g, ' ').trim().split(' ').filter((w) => /\w/.test(w)).slice(2, 10)
  return words.length >= 3 ? `${url.split('#')[0]}#:~:text=${encodeURIComponent(words.join(' '))}` : url
}

/** A citation: show the passage on the page (highlight), or play the video from that moment. */
async function showSource(n, sources) {
  const src = sources?.[n - 1]
  const doc = state.doc
  if (!src || !doc) return
  const tab = await currentTab().catch(() => null)
  const onThePage = tab?.url && doc.source_url && canonical(tab.url) === canonical(doc.source_url)
  if (doc.media?.kind === 'youtube') {
    const seconds = doc.media.timestamps?.[src.page - 1] ?? 0
    if (onThePage) {
      await inTab(tab, ['page/highlight.js'], (s) => globalThis.__documindSeek(s), [seconds]).catch((e) => status(e.message, true))
      status(`Playing from ${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}.`)
    } else {
      await chrome.tabs.create({ url: `${canonical(doc.source_url)}&t=${Math.floor(seconds)}s` })
    }
    return
  }
  // A PDF opens in the browser's own viewer, which extensions can't script; DocuMind's viewer
  // highlights the passage on its page instead.
  if (doc.file_type === 'pdf') {
    const s = await getSettings()
    await chrome.tabs.create({ url: `${s.web}/chat?docId=${doc.id}` })
    return
  }
  if (onThePage) {
    try {
      const full = await getChunk(doc.id, src.chunk_id).then((c) => c.text).catch(() => src.text)
      const r = await inTab(tab, ['page/highlight.js'], (t) => globalThis.__documindHighlight(t), [full])
      if (r?.found) {
        status(`Highlighted on the page (passage ${n}).`)
        return
      }
      status('The page has changed since it was added; showing the passage in DocuMind instead.')
    } catch (e) {
      status(e.message, true)
    }
  }
  const s = await getSettings()
  const url = doc.source_url ? textFragmentUrl(doc.source_url, src.text) : `${s.web}/chat?docId=${doc.id}`
  await chrome.tabs.create({ url: onThePage ? `${s.web}/chat?docId=${doc.id}` : url })
}

async function sendQuestion(question) {
  if (!state.doc || !question.trim()) return
  const doc = state.doc
  state.busy = true
  $('send').disabled = true
  status('')
  $('chat').querySelector('.empty')?.remove()
  const q = document.createElement('div')
  q.className = 'msg-user'
  q.textContent = question
  const a = document.createElement('div')
  a.className = 'msg-answer caret'
  $('chat').append(q, a)
  a.scrollIntoView({ block: 'end' })
  try {
    const res = await ask({ question, docId: doc.id, sessionId: await sessionFor(doc.id) })
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let parsed = parseStream('')
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      parsed = parseStream(buffer)
      a.replaceChildren(renderAnswer(parsed.answer, null, null))
      if (parsed.web?.status === 'searching') {
        const w = document.createElement('p')
        w.className = 'muted small'
        w.textContent = 'Looking further on the web…'
        a.append(w)
      }
      a.scrollIntoView({ block: 'end' })
    }
    parsed = parseStream(buffer + decoder.decode())
    a.classList.remove('caret')
    const sources = parsed.sources || []
    a.replaceChildren(renderAnswer(parsed.answer, sources, null))
    if (parsed.webText) {
      const box = document.createElement('div')
      box.className = 'web'
      const label = document.createElement('p')
      label.className = 'web-label'
      label.textContent = 'From the web · not from your document'
      box.append(label, renderAnswer(parsed.webText, sources, parsed.web?.sources || []))
      a.append(box)
    }
    if (sources.length) {
      const chips = document.createElement('div')
      chips.className = 'sources'
      sources.forEach((s, i) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'source-chip'
        b.textContent = doc.media?.kind === 'youtube'
          ? `${i + 1} · ${fmtTime(doc.media.timestamps?.[s.page - 1] ?? 0)}`
          : `${i + 1} · ${doc.source_url && doc.file_type !== 'pdf' ? 'show' : `p.${s.page}`}`
        b.title = s.text
        b.addEventListener('click', () => showSource(i + 1, sources))
        chips.append(b)
      })
      a.append(chips)
    }
    if (parsed.sessionId) await rememberSession(doc.id, parsed.sessionId)
    if (!parsed.complete) status('The answer was cut off. Ask again.', true)
  } catch (e) {
    a.classList.remove('caret')
    a.replaceChildren()
    if (e instanceof ApiError && e.status === 404) await forgetSession(doc.id)
    status(e.status === 429 ? `Limit reached. ${e.message}` : e.message, true)
  } finally {
    state.busy = false
    $('send').disabled = !state.doc
  }
}

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

// ── Voice ──

let recorder = null

async function toggleMic() {
  if (recorder) {
    recorder.stop()
    return
  }
  if (!state.doc) {
    status('Add the page or choose a document first.', true)
    return
  }
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (e) {
    // A side panel can't show the microphone prompt in Chrome: grant it once on an extension page.
    status('Allow the microphone in the tab that just opened, then try again.', true)
    await chrome.tabs.create({ url: chrome.runtime.getURL('mic.html') })
    return
  }
  const chunks = []
  recorder = new MediaRecorder(stream)
  recorder.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data)
  recorder.onstop = async () => {
    stream.getTracks().forEach((t) => t.stop())
    recorder = null
    $('mic').classList.remove('recording')
    status('Transcribing…')
    try {
      const { text } = await transcribe(new Blob(chunks, { type: 'audio/webm' }), state.doc?.id)
      status('')
      if (text?.trim()) await sendQuestion(text.trim())
      else status('Nothing was heard. Try again.', true)
    } catch (err) {
      status(err.message, true)
    }
  }
  recorder.start()
  $('mic').classList.add('recording')
  status('Listening… click the microphone again to stop.')
}

// ── Settings: pairing ──

// The bubble: a content script registered for the sites switched on here (Notion for now), with the browser's
// permission for exactly those sites, asked for when the switch is turned on.
const BUBBLE_SITES = [
  { id: 'notion', name: 'Notion', reg: 'documind-bubble', matches: ['https://notion.so/*', 'https://*.notion.so/*', 'https://*.notion.com/*', 'https://*.notion.site/*'] },
  { id: 'gmail', name: 'Gmail', reg: 'documind-bubble-gmail', matches: ['https://mail.google.com/*'] },
  { id: 'docs', name: 'Google Docs', reg: 'documind-bubble-docs', matches: ['https://docs.google.com/*'] },
  { id: 'slack', name: 'Slack', reg: 'documind-bubble-slack', matches: ['https://app.slack.com/*'] },
  { id: 'teams', name: 'Microsoft Teams', reg: 'documind-bubble-teams', matches: ['https://teams.microsoft.com/*', 'https://teams.live.com/*', 'https://teams.cloud.microsoft/*'] },
  { id: 'atlassian', name: 'Jira and Confluence', reg: 'documind-bubble-atlassian', matches: ['https://*.atlassian.net/*'] },
  { id: 'github', name: 'GitHub', reg: 'documind-bubble-github', matches: ['https://github.com/*'] },
  { id: 'linear', name: 'Linear', reg: 'documind-bubble-linear', matches: ['https://linear.app/*'] },
]

async function bubblesOn() {
  const regs = await chrome.scripting.getRegisteredContentScripts().catch(() => [])
  return new Set(regs.map((r) => r.id))
}

async function setBubble(site, on, box) {
  $('bubble-status').textContent = ''
  const regs = await bubblesOn()
  if (on) {
    const granted = await chrome.permissions.request({ origins: site.matches }).catch(() => false)
    if (!granted) {
      box.checked = false
      $('bubble-status').textContent = `The bubble needs permission for ${site.name}.`
      return
    }
    if (!regs.has(site.reg)) {
      await chrome.scripting.registerContentScripts([{ id: site.reg, matches: site.matches, js: ['page/bubble.js'], runAt: 'document_idle' }])
    }
    $('bubble-status').textContent = `On for ${site.name}. Reload any open ${site.name} tab to see it.`
  } else {
    if (regs.has(site.reg)) await chrome.scripting.unregisterContentScripts({ ids: [site.reg] })
    $('bubble-status').textContent = `Off for ${site.name}.`
  }
}

async function renderBubbleSites() {
  const on = await bubblesOn()
  $('bubble-sites').replaceChildren(
    ...BUBBLE_SITES.map((site) => {
      const label = document.createElement('label')
      label.className = 'check small'
      const box = document.createElement('input')
      box.type = 'checkbox'
      box.checked = on.has(site.reg)
      box.addEventListener('change', () => setBubble(site, box.checked, box))
      label.append(box, document.createTextNode(site.name))
      return label
    }),
  )
}

// Opened from the bubble: add that page (or select it if it's already in the library), once.
async function fromBubble() {
  const { openedFrom } = (await chrome.storage.session?.get('openedFrom').catch(() => ({}))) || {}
  if (!openedFrom || Date.now() - openedFrom.at > 60_000) return
  await chrome.storage.session.remove('openedFrom').catch(() => {})
  await refreshTab()
  if (state.tab?.id !== openedFrom.tabId) return
  if (!$('add').disabled) await addPage()
  $('question').focus()
}

async function showSettings(open) {
  $('settings').hidden = !open
  const s = await getSettings()
  $('library').textContent = s.paired ? 'Linked to your DocuMind' : 'This browser’s library'
  $('unpair').hidden = !s.paired
  await renderBubbleSites()
  $('version').textContent = `Version ${chrome.runtime.getManifest().version}${CONFIG.dev ? ' (development build)' : ''}`
  if (CONFIG.apis.length > 1) {
    $('server-row').hidden = false
    $('server').replaceChildren(...CONFIG.apis.map((a) => new Option(a, a)))
    $('server').value = s.api
  }
}

async function pair(e) {
  e.preventDefault()
  const code = $('pair-code').value.trim()
  if (!code) return
  try {
    const { client_id } = await claimPairing(code)
    await setSettings({ clientId: client_id, paired: true, sessions: {} })
    $('pair-code').value = ''
    status('Connected: this panel now uses your DocuMind library.')
    await showSettings(false)
    await refreshDocs()
    await refreshTab()
  } catch (err) {
    status(err.message, true)
  }
}

async function unpair() {
  await setSettings({ clientId: crypto.randomUUID(), paired: false, sessions: {} })
  status('This browser now uses its own library.')
  await showSettings(true)
  await refreshDocs()
  await refreshTab()
}

// ── Wiring ──

$('add').addEventListener('click', addPage)
$('check').addEventListener('click', checkPage)
$('doc').addEventListener('change', updateDoc)
$('composer').addEventListener('submit', (e) => {
  e.preventDefault()
  const q = $('question').value
  $('question').value = ''
  sendQuestion(q)
})
$('question').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    $('composer').requestSubmit()
  }
})
$('mic').addEventListener('click', toggleMic)
$('settings-btn').addEventListener('click', () => showSettings($('settings').hidden))
globalThis.addEventListener('documind:unlinked', async (e) => {
  state.docs = []
  state.doc = null
  await showSettings(true)
  $('pair-code').focus()
  status(e.detail, true)
  refreshDocs().catch(() => {})
})
$('pair-form').addEventListener('submit', pair)
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && changes.openedFrom?.newValue) fromBubble()
})
$('unpair').addEventListener('click', unpair)
$('server').addEventListener('change', async () => {
  await setSettings({ api: $('server').value, web: CONFIG.webs[CONFIG.apis.indexOf($('server').value)] || CONFIG.web })
  await refreshDocs()
  await refreshTab()
})
chrome.tabs.onActivated.addListener(() => refreshTab())
chrome.tabs.onUpdated.addListener((_id, info) => {
  if (info.status === 'complete' || info.url || info.title) refreshTab()
})

;(async () => {
  await showSettings(false)
  const f = await features()
  if (f && Object.keys(f).length && !f.pairing) $('settings-btn').title = 'Settings (pairing needs a newer DocuMind server)'
  await refreshDocs()
  await refreshTab()
  await fromBubble()
})()
