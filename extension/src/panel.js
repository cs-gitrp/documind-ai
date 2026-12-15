// DocuMind side panel (D4): add the page / PDF / YouTube video you're on, ask about it, jump to what answers cite.
import { CONFIG } from './config.js'
import {
  ApiError, ask, checkText, claimPairing, features, forgetSession, getChunk, getSettings, importText, importUrl, listDocuments,
  rememberSession, sessionFor, setSettings, transcribe,
} from './lib/api.js'
import { SITES, setSite, sitesOn } from './lib/sites.js'
import { parseStream } from './lib/stream.js'
import { Cord } from './ui/cord.js'
import { icon, picker } from './ui/picker.js'

const $ = (id) => document.getElementById(id)
const state = { tab: null, docs: [], doc: null, busy: false, pinnedTab: null }

// Tests open the panel as a normal page bound to a tab: panel.html?tab=<id>
const params = new URLSearchParams(location.search)
if (params.get('tab')) state.pinnedTab = Number(params.get('tab'))

/** An element: el('p', 'class', 'text' or children…). Text is always text, never HTML. */
function el(tag, className, ...kids) {
  const e = document.createElement(tag)
  if (className) e.className = className
  e.append(...kids.filter((k) => k !== null && k !== undefined))
  return e
}

function status(msg, error = false) {
  // settings cover the desk, so what happens there is said there
  const box = $('settings').hidden ? $('status') : $('pair-status')
  for (const id of ['status', 'pair-status']) {
    $(id).textContent = $(id) === box ? msg || '' : ''
    $(id).classList.toggle('error', !!error && $(id) === box)
  }
  clearTimeout(state.quiet)
  if (msg && !error && !/…$/.test(msg)) state.quiet = setTimeout(() => status(''), 6000)     // said and done
}

// ── The page's tag ──

const cord = new Cord($('cord'), {
  onPlug: () => !$('add').disabled && addPage(),
  onNear: (near) => $('page').toggleAttribute('data-near', near),
})

/** none (can't be added) | new | reading | added */
function showTag(to, kind) {
  const page = $('page')
  if (kind !== undefined) page.dataset.kind = kind || ''
  if (page.dataset.state === to) return
  page.dataset.state = to
  cord.set(to === 'none' ? 'none' : to === 'added' ? 'plugged' : 'loose')
  swing()
}

function swing() {
  const page = $('page')
  page.classList.remove('swing')
  void page.offsetWidth
  page.classList.add('swing')
}

function pageStatus(msg, error = false) {
  state.pageError = error ? (state.tab?.url || '') : null      // an error stays until the user acts or changes tab
  $('page-status').textContent = msg || ''
  $('page-status').classList.toggle('error', !!error)
}

// ── Which tab, which document ──

/** DocuMind's own website (a shared chat there is a page like any other). */
function isHome(url) {
  try {
    const u = new URL(url)
    return CONFIG.webs.includes(u.origin) && !u.pathname.startsWith('/share/')
  } catch {
    return false
  }
}

/** A URL as DocuMind stores it: no fragment; a YouTube video by its id alone; DocuMind itself by its address. */
function canonical(url) {
  try {
    const u = new URL(url)
    if (isHome(url)) return `${u.origin}/`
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
  const moved = state.tab && tab && (state.tab.id !== tab.id || canonical(state.tab.url || '') !== canonical(tab.url || ''))
  state.tab = tab || null
  const kind = tab?.url ? kindOf(tab.url) : null
  const home = kind && isHome(tab.url)
  $('kind').textContent = !kind ? '' : home ? 'Guide' : kind === 'youtube' ? 'Video' : kind === 'pdf' ? 'PDF' : 'Page'
  $('page-title').firstElementChild.textContent = home ? 'About DocuMind' : (kind && tab?.title) || 'Open a web page, a PDF or a YouTube video'
  $('page-host').textContent = kind ? new URL(tab.url).hostname.replace(/^www\./, '') : tab?.url ? 'This tab is private to your browser' : ''
  $('add').disabled = !kind || state.busy
  $('check').disabled = !kind || kind !== 'page' || state.busy
  const match = kind ? state.docs.find((d) => d.source_url && canonical(d.source_url) === canonical(tab.url)) : null
  if (moved) {
    $('check-result').hidden = true
    cord.nudge()
    swing()
  }
  if (match) {
    const done = match.status === 'indexed'
    $('add-text').textContent = done ? 'Added' : 'Adding…'
    $('add').disabled = true
    showTag(done ? 'added' : 'reading', kind)
    pageStatus(done ? 'In your library' : match.progress || 'Reading it…')
    selectDoc(match.id)
  } else {
    $('add-text').textContent = home ? 'Add the guide' : kind === 'youtube' ? 'Add this video' : kind === 'pdf' ? 'Add this PDF' : 'Add this page'
    if (!state.busy) showTag(kind ? 'new' : 'none', kind)
    if (!state.busy && state.pageError !== (tab?.url || '')) pageStatus('')
  }
  showStarters()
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
  sel.replaceChildren(new Option('Choose a document', ''))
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
  const changed = (state.doc?.id || '') !== id
  state.doc = state.docs.find((d) => d.id === id) || null
  syncDoc()
  $('send').disabled = !state.doc || state.busy
  $('question').placeholder = state.doc ? 'Ask anything about it' : 'Add the page, or choose a document'
  if (state.doc) {
    $('open-web').hidden = false
    getSettings().then((s) => ($('open-web').href = `${s.web}/chat?docId=${state.doc.id}`))
  } else {
    $('open-web').hidden = true
  }
  if (changed) {
    $('chat').replaceChildren()
    status('')
  }
  showStarters()
}

// ── Before the first question ──

const STARTERS = {
  youtube: ['What happens in this video?', 'Give me the main points', 'What’s the one thing to remember?'],
  pdf: ['Summarise this', 'List every date and deadline', 'What should I watch out for?'],
  page: ['What is this about?', 'Give me the main points', 'What should I remember?'],
  home: ['What can DocuMind do?', 'How do I connect my apps?', 'How do I share with my team?'],
}

function showStarters() {
  const box = $('starters')
  const recent = state.docs.filter((d) => d.status === 'indexed').slice(0, 4)
  const key = $('chat').childElementCount ? 'none' : state.doc ? `doc:${state.doc.id}` : `empty:${recent.map((d) => d.id)}`
  if (box.dataset.key === key) return
  box.dataset.key = key
  if (key === 'none') return box.replaceChildren()
  const head = el('h2')
  if (!state.doc) {
    head.append('Ask ', el('em', '', 'anything'), ' on the web')
    const shelf = el('div', 'recent')
    recent.forEach((d, n) => {
      const kind = d.media?.kind === 'youtube' ? 'youtube' : d.file_type === 'pdf' ? 'pdf' : 'page'
      const mini = el('span', 'mini', el('i'), el('i'), el('i'), el('i'))
      const b = el('button', 'book', mini, el('span', '', d.filename.replace(/\.(pdf|docx|txt)$/i, '')))
      b.type = 'button'
      b.dataset.kind = kind
      b.style.setProperty('--n', n)
      b.addEventListener('click', () => {
        selectDoc(d.id)
        $('question').focus()
      })
      shelf.append(b)
    })
    box.replaceChildren(
      head,
      el('p', '', 'Add the page you’re on, then ask about it. Every answer shows you the exact line.'),
      ...(recent.length ? [el('h3', '', 'Or ask something you’ve already added'), shelf] : []),
    )
    return
  }
  head.append('Ask it ', el('em', '', 'anything'))
  const kind = state.doc.media?.kind === 'youtube' ? 'youtube' : state.doc.file_type === 'pdf' ? 'pdf' : isHome(state.doc.source_url) ? 'home' : 'page'
  const hand = el('div', 'hand')
  STARTERS[kind].forEach((q, n) => {
    const b = el('button', 'deal', el('span', '', q), icon('up'))
    b.type = 'button'
    b.style.setProperty('--n', n)
    b.addEventListener('click', () => !state.busy && sendQuestion(q))
    hand.append(b)
  })
  box.replaceChildren(head, hand)
}

// ── Adding the page ──

async function inject(tabId, files, func, args = []) {
  if (files.length) await chrome.scripting.executeScript({ target: { tabId }, files })
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func, args })
  return res?.result
}

/** A site as a permission: no port, which Firefox's patterns don't allow. */
const originOf = (url) => `${new URL(url).protocol}//${new URL(url).hostname}/*`

/** In a click: asks for the site that was refused a moment ago (Firefox only lets a click ask). */
async function askAgain() {
  const origin = state.askFor
  state.askFor = null
  if (origin && state.tab?.url && originOf(state.tab.url) === origin) await chrome.permissions.request({ origins: [origin] }).catch(() => false)
}

/** Run in the tab; if the click grant doesn't cover it, ask for this one site (never all sites). */
async function inTab(tab, files, func, args) {
  try {
    return await inject(tab.id, files, func, args)
  } catch (e) {
    const origins = [originOf(tab.url)]
    const granted = await chrome.permissions.request({ origins }).catch(() => false)
    if (!granted) {
      state.askFor = origins[0]
      throw new Error(`DocuMind needs your permission to read ${new URL(tab.url).hostname}. Press it again and allow it.`)
    }
    return inject(tab.id, files, func, args)
  }
}

async function addPage() {
  const tab = state.tab
  if (!tab?.url) return
  state.busy = true
  $('add').disabled = true
  $('send').disabled = true
  showTag('reading')
  pageStatus('Reading the page…')
  try {
    let created
    const kind = kindOf(tab.url)
    let captured = null
    if (kind !== 'pdf') {
      captured = await inTab(tab, ['vendor/Readability.js', 'page/capture.js'], (home) => globalThis.__documindCapture(home), [isHome(tab.url)])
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
    pageStatus('Getting it ready…')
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

const VERDICT = {
  supported: ['ok', 'Backed up'], partial: ['part', 'Partly backed up'],
  unsupported: ['no', 'Not what your documents say'], 'not covered': ['na', 'Not in your documents'],
}

async function checkPage() {
  const tab = state.tab
  if (!tab?.url) return
  const box = $('check-result')
  const looking = el('p', '', 'Reading what to check…')
  box.hidden = false
  box.replaceChildren(el('div', 'looking', leafing(), looking))
  $('chat-scroll').scrollTo({ top: 0, behavior: 'smooth' })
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
    looking.textContent = 'Checking each claim against your documents…'
    const r = await checkText(text)
    if (!r.claims.length) {
      box.replaceChildren(el('p', 'verdict', 'Nothing to check', el('small', '', 'There are no factual claims here.')))
      return
    }
    const head = el('p', 'verdict', `${r.counts.supported} of ${r.claims.length} backed up`, el('small', '', picked && text === picked.slice(0, 8000) ? 'What you selected, against your documents' : 'What this page says, against your documents'))
    const tally = el('div', 'tally')
    const list = el('ul')
    r.claims.forEach((c, n) => {
      const [cls, label] = VERDICT[c.verdict] || VERDICT.unsupported
      const bar = el('i', cls)
      bar.style.setProperty('--n', n)
      bar.title = label
      tally.append(bar)
      const src = c.source ? el('span', 'claim-src', el('b', '', `${c.source.filename}, page ${c.source.page}`), c.evidence || '') : null
      list.append(el('li', cls, el('p', 'claim-says', label), el('p', 'claim', c.text), src))
    })
    box.replaceChildren(head, tally, list)
  } catch (e) {
    box.replaceChildren(el('p', 'say error', e.message || String(e)))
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
      pageStatus('In your library')
      return
    }
    if (d.status === 'failed') throw new Error(d.error || 'Indexing failed.')
    pageStatus(d.progress || (d.queue_position > 1 ? `Waiting in line · ${d.queue_position - 1} ahead` : 'Getting it ready…'))
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error('Indexing is taking unusually long; check DocuMind later.')
}

// ── Answers ──

function leafing() {
  return el('span', 'leafing', el('i'), el('i'), el('i'))
}

const ITEM = /^\s*([-*•]|\d+[.)])\s+/
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

/** A small, safe Markdown subset (headings, lists, tables, bold) with citation chips; text only, never HTML. */
function renderAnswer(text, sources, webSources) {
  const frag = document.createDocumentFragment()
  const lines = text.split('\n')
  const into = (node, t) => {
    inline(node, t, sources, webSources)
    return node
  }
  for (let i = 0; i < lines.length; ) {
    const l = lines[i]
    if (!l.trim()) {
      i++
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) {
      frag.append(el('hr'))
      i++
    } else if (/^#{1,6}\s/.test(l)) {
      frag.append(into(el(/^#{1,2}\s/.test(l) ? 'h3' : 'h4'), l.replace(/^#+\s*/, '').replace(/^\*\*(.*)\*\*$/, '$1')))
      i++
    } else if (l.includes('|') && /^\s*\|?[\s:|-]*-{2,}[\s:|-]*$/.test(lines[i + 1] || '')) {
      const table = el('table')
      const tr = (row, tag) => el('tr', '', ...row.map((c) => into(el(tag), c)))
      table.append(tr(cells(l), 'th'))
      for (i += 2; i < lines.length && lines[i].includes('|'); i++) table.append(tr(cells(lines[i]), 'td'))
      frag.append(el('div', 'table', table))
    } else if (ITEM.test(l)) {
      const list = el(/^\s*\d/.test(l) ? 'ol' : 'ul')
      if (list.tagName === 'OL') list.start = parseInt(l, 10) || 1
      for (; i < lines.length && lines[i].trim(); i++) {
        if (ITEM.test(lines[i]) || !list.lastElementChild) list.append(into(el('li'), lines[i].replace(ITEM, '')))
        else into(list.lastElementChild, ` ${lines[i].trim()}`)
      }
      frag.append(list)
    } else {
      const para = []
      for (; i < lines.length && lines[i].trim() && !ITEM.test(lines[i]) && !/^#{1,6}\s/.test(lines[i]) && !(para.length && lines[i].trim().startsWith('|')); i++) para.push(lines[i].trim())
      frag.append(into(el('p'), para.join(' ')))
    }
  }
  return frag
}

function inline(into, text, sources, webSources) {
  const re = /\*\*(.+?)\*\*|\[(W?)(\d{1,2})\]|【(\d{1,2})(?:†[^】]*)?】|`([^`]+)`|(?<![\w*])\*(?![\s*])([^*]+?)\*(?![\w*])/g
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index > last) into.append(text.slice(last, m.index))
    if (m[1] !== undefined) {
      const b = el('strong')
      inline(b, m[1], sources, webSources)           // a citation inside bold is still a citation
      into.append(b)
    } else if (m[5] !== undefined) {
      into.append(el('code', '', m[5]))
    } else if (m[6] !== undefined) {
      into.append(el('em', '', m[6]))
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
        into.append(a)
      } else if (!web && n >= 1 && (!sources || n <= sources.length)) {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'cite'
        b.textContent = String(n)
        b.title = sources?.[n - 1] ? `Page ${sources[n - 1].page}: show it` : 'Source'
        b.dataset.n = n
        b.addEventListener('click', () => showSource(n, sources, b))
        into.append(b)
      } else {
        into.append(m[0])
      }
    }
    last = m.index + m[0].length
  }
  if (last < text.length) into.append(text.slice(last))
}

function textFragmentUrl(url, passage) {
  const words = passage.replace(/\s+/g, ' ').trim().split(' ').filter((w) => /\w/.test(w)).slice(2, 10)
  return words.length >= 3 ? `${url.split('#')[0]}#:~:text=${encodeURIComponent(words.join(' '))}` : url
}

/** Reads a slip in full, where it is. */
async function openSlip(slip, doc, src) {
  if (!slip || slip.classList.toggle('open') === false || slip.dataset.full) return
  slip.dataset.full = 'yes'
  const text = slip.querySelector('.slip-text')
  text.textContent = (await getChunk(doc.id, src.chunk_id).then((c) => c.text).catch(() => src.text)).replace(/\s+/g, ' ').trim()
}

/** A citation: show the passage on the page (highlight), or play the video from that moment. */
async function showSource(n, sources, from) {
  const src = sources?.[n - 1]
  const doc = state.doc
  if (!src || !doc) return
  if (isHome(doc.source_url)) {
    const turn = from?.closest('.turn')
    if (!turn?.querySelector(`.slip[data-n="${n}"]`)) turn?.querySelector('.more-slips')?.click()
    const slip = turn?.querySelector(`.slip[data-n="${n}"]`)
    if (from !== slip) slip?.classList.remove('open')
    await openSlip(slip, doc, src)
    slip?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    return
  }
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

const CITED = /\[(\d{1,2})\]|【(\d{1,2})/g

/** Where the answer came from, as slips of paper: the ones it cites, then the rest behind a button. */
function slips(doc, sources, answer) {
  const cited = new Set([...answer.matchAll(CITED)].map((m) => Number(m[1] || m[2])))
  const box = el('div', 'sources')
  const video = doc.media?.kind === 'youtube'
  const slip = (src, i, k) => {
    const where = video ? `At ${fmtTime(doc.media.timestamps?.[src.page - 1] ?? 0)}` : doc.file_type === 'pdf' ? `Page ${src.page}` : isHome(doc.source_url) ? 'DocuMind’s guide' : doc.source_url ? 'On this page' : `Page ${src.page}`
    const go = isHome(doc.source_url) ? el('span', 'slip-go', 'Read') : el('span', 'slip-go', video ? 'Play' : 'Show', icon('out'))
    const b = el('button', 'slip', el('span', 'slip-top', el('span', 'slip-n', String(i + 1)), where, go), el('span', 'slip-text', src.text.replace(/\s+/g, ' ').trim()))
    b.type = 'button'
    b.dataset.n = i + 1
    b.style.setProperty('--n', k)
    b.addEventListener('click', () => showSource(i + 1, sources, b))
    return b
  }
  const all = sources.map((src, i) => [src, i])
  const first = all.filter(([, i]) => cited.has(i + 1))
  const rest = first.length ? all.filter(([, i]) => !cited.has(i + 1)) : []
  ;(first.length ? first : all).forEach(([src, i], k) => box.append(slip(src, i, k)))
  if (rest.length) {
    const more = el('button', 'more-slips', `${rest.length} more it read`)
    more.type = 'button'
    more.addEventListener('click', () => more.replaceWith(...rest.map(([src, i], k) => slip(src, i, k))))
    box.append(more)
  }
  return box
}

/** A citation and its slip light up together. */
function link(turn) {
  const light = (e, on) => {
    const n = e.target.closest?.('[data-n]')?.dataset.n
    if (n) turn.querySelectorAll(`[data-n="${n}"]`).forEach((x) => x.classList.toggle('lit', on))
  }
  for (const [type, on] of [['pointerover', true], ['pointerout', false], ['focusin', true], ['focusout', false]]) turn.addEventListener(type, (e) => light(e, on))
}

async function sendQuestion(question) {
  if (!state.doc || !question.trim()) return
  const doc = state.doc
  state.busy = true
  $('send').disabled = true
  status('')
  const q = el('div', 'msg-user', question)
  const a = el('div', 'msg-answer', el('div', 'looking', leafing(), 'Finding the lines that answer it…'))
  const turn = el('section', 'turn', q, a)
  $('chat').append(turn)
  showStarters()
  link(turn)
  const scroll = $('chat-scroll')
  // the question to the top, as a headline; then follow the answer down while the reader stays at its end
  turn.style.minHeight = `${scroll.clientHeight - 30}px`
  turn.scrollIntoView({ block: 'start', behavior: 'smooth' })
  try {
    const res = await ask({ question, docId: doc.id, sessionId: await sessionFor(doc.id), web: !isHome(doc.source_url) })
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let parsed = parseStream('')
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      parsed = parseStream(buffer)
      if (parsed.answer) {
        a.classList.add('caret')
        a.replaceChildren(renderAnswer(parsed.answer, null, null))
      }
      if (parsed.web?.status === 'searching') {
        a.classList.remove('caret')
        a.append(el('div', 'looking', leafing(), 'Looking further on the web…'))
      }
    }
    parsed = parseStream(buffer + decoder.decode())
    a.classList.remove('caret')
    const sources = parsed.sources || []
    a.replaceChildren(renderAnswer(parsed.answer, sources, null))
    if (parsed.webText) {
      a.append(el('div', 'web', el('p', 'web-label', 'From the web · not from your document'), renderAnswer(parsed.webText, sources, parsed.web?.sources || [])))
    }
    if (sources.length) a.append(slips(doc, sources, parsed.answer))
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
    if (state.tab) $('add').disabled = !kindOf(state.tab.url || '') || $('page').dataset.state === 'added'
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

async function setBubble(site, on, box) {
  const says = $('bubble-status')
  says.textContent = ''
  // asked before anything is awaited: Firefox only lets a click ask, and forgets the click after that
  if (on && !(await chrome.permissions.request({ origins: site.matches }).catch(() => false))) {
    box.checked = false
    says.textContent = `Your browser didn’t give DocuMind permission for ${site.id === 'all' ? 'every site' : site.name}.`
    return
  }
  await setSite(site, on)
  says.textContent = site.id === 'all' ? (on ? 'On for every site.' : 'Off, except where it’s switched on below.') : `${on ? 'On' : 'Off'} for ${site.name}.`
}

async function renderBubbleSites() {
  const on = await sitesOn()
  $('bubble-sites').replaceChildren(
    ...SITES.map((site) => {
      const box = document.createElement('input')
      box.type = 'checkbox'
      box.role = 'switch'
      box.id = `bubble-${site.id}`
      box.checked = on.has(site.id)
      box.addEventListener('change', () => setBubble(site, box.checked, box))
      const name = site.id === 'all' ? el('span', 'site-all', el('b', '', site.name), el('small', '', 'Your browser will ask. DocuMind still reads a page only when you press something.')) : el('span', '', site.name)
      return el('label', site.id === 'all' ? 'site all' : 'site', icon(site.icon), name, box)
    }),
  )
}

// What the tile's quick actions ask, once the page is in the library.
const QUICK = {
  points: () => 'Give me the main points.',
  simple: () => 'Explain this simply, in plain words.',
  remember: () => 'What should I remember from this?',
  explain: explainSelection,
  what: () => 'What can DocuMind do?',
  how: () => `How do I use ${PLACES[new URL(state.tab.url).pathname.split('/')[1]] ?? 'DocuMind'}?`,
}
/** DocuMind's own pages, as its guide calls them. */
const PLACES = { documents: 'Library', chat: 'Ask', collections: 'Collections', notebook: 'Notebook', history: 'History', connectors: 'Connectors', benchmarks: 'Benchmarks', models: 'Models', settings: 'Settings' }

/** What's selected on the page, as a question about it. */
async function explainSelection() {
  const text = (await inTab(state.tab, [], () => String(globalThis.getSelection?.() || '').trim())).replace(/\s+/g, ' ')
  if (!text) return null
  return `Explain this part in plain words: “${text.length > 400 ? `${text.slice(0, 400)}…` : text}”`
}

// Opened from the tile: do what was asked. A fact-check needs only the page's text; anything else adds the page first
// (or finds it in the library).
async function fromBubble() {
  const { openedFrom } = (await chrome.storage.session?.get('openedFrom').catch(() => ({}))) || {}
  if (!openedFrom || Date.now() - openedFrom.at > 60_000) return
  await chrome.storage.session.remove('openedFrom').catch(() => {})
  await refreshTab()
  if (state.tab?.id !== openedFrom.tabId) return
  if (!$('settings').hidden) await showSettings(false)
  const { then } = openedFrom
  if (then === 'check') return checkPage()
  const question = await Promise.resolve(QUICK[then]?.()).catch(() => null)
  if (!$('add').disabled) await addPage()
  for (let i = 0; i < 60 && $('page').dataset.state === 'reading'; i++) {      // it was already on its way in
    await new Promise((r) => setTimeout(r, 1500))
    await refreshDocs()
    await refreshTab()
  }
  if (question && $('page').dataset.state === 'added' && !state.busy) return sendQuestion(question)
  $('question').focus()
}

async function showSettings(open) {
  const was = !$('settings').hidden
  $('settings').hidden = !open
  document.querySelector('.desk').inert = open
  if (open && !was) {
    $('pair-status').textContent = $('bubble-status').textContent = ''
    $('settings-close').focus({ preventScroll: true })
  } else if (was && !open) $('settings-btn').focus({ preventScroll: true })
  const s = await getSettings()
  $('library').textContent = s.paired ? 'Your library' : 'This browser only'
  $('library').dataset.on = s.paired
  $('link').dataset.on = s.paired
  $('link-says').replaceChildren(
    ...(s.paired
      ? ['Plugged in to your DocuMind. Pages you add here show up there too.']
      : ['Share one library with DocuMind on the web: open ', el('b', '', 'Connectors → Browser extension'), ' there, and type the code it shows.']),
  )
  $('pair-form').hidden = s.paired
  $('unpair').hidden = !s.paired
  await renderBubbleSites()
  $('version').textContent = `Version ${chrome.runtime.getManifest().version}${CONFIG.dev ? ' (development build)' : ''}`
  if (CONFIG.apis.length > 1) {
    $('server-row').hidden = false
    $('server').replaceChildren(...CONFIG.apis.map((a) => new Option(a, a)))
    $('server').value = s.api
    syncServer()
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
    status('')
    await showSettings(true)                    // the cord joins up, and the line under it says so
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

const syncDoc = picker($('doc'))
const syncServer = picker($('server'))

$('add').addEventListener('click', () => askAgain().then(addPage))
$('check').addEventListener('click', () => askAgain().then(checkPage))
$('doc').addEventListener('change', updateDoc)
$('composer').addEventListener('submit', (e) => {
  e.preventDefault()
  const q = $('question').value
  if (!state.doc || state.busy || !q.trim()) return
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
$('settings-close').addEventListener('click', () => showSettings(false))
$('settings').addEventListener('keydown', (e) => e.key === 'Escape' && showSettings(false))
// the code is four and four; the dash types itself
$('pair-code').addEventListener('input', (e) => {
  const at = $('pair-code')
  if (e.inputType?.startsWith('delete') || at.selectionStart !== at.value.length) return
  const raw = at.value.replace(/[^a-z0-9]/gi, '').slice(0, 8)
  at.value = raw.length >= 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw
})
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
  showStarters()
  await refreshDocs()
  await refreshTab()
  await fromBubble()
})()
