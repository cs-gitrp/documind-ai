'use client'

import '@/components/chat/ask.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowDown, ChevronDown, Columns2, FileSearch, FileStack, GraduationCap, Headphones, Library, ListChecks, Network, PanelLeft, Plus, ShieldAlert, Upload, Wand2 } from 'lucide-react'
import dynamic from 'next/dynamic'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useWorkspace } from '@/lib/workspace'
import { getChatSession, sendMessage, toSource, transcribeAudio, uploadDocument } from '@/lib/api'
import { friendlyStreamError, parseChatStream } from '@/lib/chat-stream'
import { parseDate, plural, wholeWords } from '@/lib/format'
import type { ChatMessage, ChatMode, DocBrief, DocumentItem, RouteInfo, Source } from '@/lib/types'
import { FileBadge, btn } from '@/components/shared/brand'
import { Rise } from '@/components/shared/rise'
import { Cover, titleOf } from '@/components/documents/cover'
import { Tilt } from '@/components/documents/document-sheet'
import { Threads } from '@/components/chat/threads'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { AssistantMessage, UserMessage } from '@/components/chat/message'
import { FollowUps } from '@/components/chat/follow-ups'
import { BriefBody, BriefCard, BriefProgress, Openings } from '@/components/chat/document-brief'
import { SourceViewerProvider } from '@/components/chat/source-viewer'
import { GlossaryProvider } from '@/components/chat/glossary'
import { getReadingLevel } from '@/lib/reading-level'
import { getWebLookup } from '@/lib/web-lookup'
import { AppsChip, useConnectedApps, useNotionInChat } from '@/components/connectors/notion-chip'
import { PrivateChip } from '@/components/chat/private-chip'
import { useNotionConnected } from '@/components/connectors/save-to-notion'

// S3: React Flow + ELK load only when a map is opened.
const ConceptMap = dynamic(() => import('@/components/map/concept-map').then((m) => m.ConceptMap), { ssr: false })
const ActionsPanel = dynamic(() => import('@/components/actions/actions-panel').then((m) => m.ActionsPanel), { ssr: false })
const ConsistencyPanel = dynamic(() => import('@/components/consistency/consistency-panel').then((m) => m.ConsistencyPanel), { ssr: false })
const TemplatesPanel = dynamic(() => import('@/components/templates/templates-panel').then((m) => m.TemplatesPanel), { ssr: false })
const StudyPanel = dynamic(() => import('@/components/study/study-panel').then((m) => m.StudyPanel), { ssr: false })
const AudioPanel = dynamic(() => import('@/components/audio/audio-panel').then((m) => m.AudioPanel), { ssr: false })
import { ShareButton } from '@/components/chat/share-dialog'
import { CommentScope } from '@/components/collections/comments'
import { CollectionChatHeader, CollectionChatIntro, useCollectionDetail } from '@/components/collections/collection-chat'
import { PinScope } from '@/components/notebook/pin-button'
import { VoiceControls, type Heard } from '@/components/chat/voice-controls'
import { HandsFreePanel, type HandsFreeState } from '@/components/chat/hands-free-panel'
import { isEcho, Speaker, type SpeakerState } from '@/lib/voice/speech'
import { startHandsFree, type HandsFree } from '@/lib/voice/hands-free'
import { liveText } from '@/lib/voice/live-words'
import { getVoiceEngine, kokoro } from '@/lib/voice/kokoro'
import { useFeature, useFeatures } from '@/lib/features'
import { useArtifact, type ArtifactState } from '@/lib/use-artifact'
import { EvidenceList, EvidencePanel, SourceMap } from '@/components/chat/evidence-panel'
import { Composer, type ComposerHandle } from '@/components/chat/composer'
import { NewChatHome } from '@/components/chat/new-chat-home'
import { BlankSheet, type Sending } from '@/components/chat/blank-sheet'
import { NothingYours, missedTheirs } from '@/components/chat/nothing-yours'
import { ACCEPT, refusal } from '@/lib/uploads'
import { useFileDrop } from '@/lib/use-file-drop'

const SUGGESTIONS = [
  { title: 'Summarise', prompt: 'Give me a concise summary of this document with its key points.' },
  { title: 'Key facts', prompt: 'List the most important facts, figures and dates in this document.' },
  { title: 'Explain simply', prompt: 'Explain the main idea of this document as if I were new to the topic.' },
  { title: 'Open questions', prompt: 'What limitations, risks or open questions does this document mention?' },
]

let idSeq = 0
const nextId = () => `m-${Date.now()}-${++idSeq}`

/** C2: the mode chosen for each conversation (an override from the route chip sticks to that conversation). */
const SESSION_MODES = 'documind_session_modes'
const sessionModes = {
  get(id: string): ChatMode | null {
    try {
      return JSON.parse(localStorage.getItem(SESSION_MODES) || '{}')[id] ?? null
    } catch {
      return null
    }
  },
  set(id: string, m: ChatMode) {
    try {
      const all = JSON.parse(localStorage.getItem(SESSION_MODES) || '{}')
      all[id] = m
      const ids = Object.keys(all)
      if (ids.length > 200) delete all[ids[0]]
      localStorage.setItem(SESSION_MODES, JSON.stringify(all))
    } catch {
      /* storage full or blocked: the choice just isn't remembered */
    }
  },
}

/** An auto-mode answer: keep the route, and show it as the pipeline it resolved to. */
const routed = (route: RouteInfo | undefined): Partial<ChatMessage> =>
  route ? { route, mode: route.route === 'agent' ? 'agent' : 'rag' } : {}

export default function ChatContent() {
  const params = useSearchParams()
  const router = useRouter()
  const { documents, sessions, loading, refresh, serverState } = useWorkspace()
  const ready = useMemo(() => documents.filter((d) => d.status === 'indexed'), [documents])

  const [docId, setDocId] = useState('')
  /** A chat across documents (no docId): the documents it was given; none = the whole library. */
  const [scope, setScope] = useState<string[]>([])
  /** 2.1: a chat over a collection asks across its documents at question time */
  const [collectionId, setCollectionId] = useState('')
  const collection = useCollectionDetail(collectionId)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [busy, setBusy] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [mode, setMode] = useState<ChatMode>('rag')
  const [evidenceFor, setEvidenceFor] = useState<string | null>(null)
  const [focus, setFocus] = useState<{ n: number; nonce: number } | null>(null)
  const [evidenceOpen, setEvidenceOpen] = useState(true)
  const [mobileEvidence, setMobileEvidence] = useState(false)
  const [threads, setThreads] = useState(false)
  const [thread, setThread] = useState<string | null>(null)
  const [atBottom, setAtBottom] = useState(true)

  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<ComposerHandle>(null)
  const connectedApps = useConnectedApps()
  const notionOnly = useNotionConnected()
  const notionConnected = connectedApps.length > 0 || notionOnly
  const [notionInChat, setNotionInChat] = useNotionInChat()
  // Voice: refs so callbacks created once (hands-free) always see the latest send/busy/speaker.
  const speakerRef = useRef<Speaker | null>(null)
  const busyRef = useRef(false)
  const sendRef = useRef<((text: string, opts?: { replaceLast?: boolean; voice?: Heard; mode?: ChatMode }) => Promise<void>) | null>(null)
  const handsFreeRef = useRef<HandsFree | null>(null)
  const thinkingRef = useRef(false)
  const sessionToken = useRef<object | null>(null)
  const docIdRef = useRef<string | undefined>(undefined)
  const [speech, setSpeech] = useState<SpeakerState>('idle')
  const [handsFree, setHandsFree] = useState<HandsFreeState | null>(null)
  const [heard, setHeard] = useState('')
  /** what they're saying right now, word by word (the call's "Hearing you") */
  const [hearing, setHearing] = useState('')
  const liveRef = useRef<{ words: ReturnType<typeof liveText> | null; talking: boolean; barged: boolean }>({ words: null, talking: false, barged: false })
  const initKey = useRef<string | null>(null)
  /** A question handed over by another page. State, not a ref: it arrives with the document it's about. */
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null)
  const [modeKnown, setModeKnown] = useState(false)

  const doc: DocumentItem | undefined = ready.find((d) => d.id === docId)
  // teammates' files in a shared collection: not in this library, but their pages can be opened
  const teamDocs = useMemo(
    () =>
      (collection?.documentList ?? []).map(
        (d) => ({ id: d.id, filename: d.filename, fileType: d.fileType, status: 'indexed', pages: d.pages ?? 1, downloadToken: d.downloadToken }) as DocumentItem,
      ),
    [collection],
  )
  const mapOn = useFeature('concept_map')
  const studyOn = useFeature('study')
  const actionsOn = useFeature('actions')
  const checkOn = useFeature('consistency')
  const compareOn = useFeature('compare')
  const templatesOn = useFeature('templates')
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [checkOpen, setCheckOpen] = useState(false)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [studyOpen, setStudyOpen] = useState(false)
  const audioOn = useFeature('audio_overview')
  const [audioOpen, setAudioOpen] = useState(false)
  const readingLevelOn = useFeature('reading_level')
  const webLookupOn = useFeature('web_lookup')
  const [mapOpen, setMapOpen] = useState(false)
  docIdRef.current = doc?.id
  // S1: the brief replaces the empty chat, then waits as a card at the top of the conversation.
  const briefOn = useFeature('brief')
  const { state: briefState, retry: retryBrief } = useArtifact<DocBrief>(doc?.id, 'brief', briefOn && !!doc)

  // C2: Auto is the default where the backend can route; a choice is remembered globally and per conversation.
  const autoOn = useFeature('auto_mode')
  const featuresIn = useFeatures() !== null
  useEffect(() => {
    setEvidenceOpen(localStorage.getItem('documind_evidence') !== 'hidden')
  }, [])
  useEffect(() => {
    const saved = localStorage.getItem('documind_mode') as ChatMode | null
    if (saved === 'rag' || saved === 'agent') setMode(saved)
    else setMode(autoOn ? 'auto' : 'rag')
    if (featuresIn) setModeKnown(true)
  }, [autoOn, featuresIn])
  useEffect(() => {
    const t = setTimeout(() => setModeKnown(true), 4000) // an older or sleeping server never says
    return () => clearTimeout(t)
  }, [])

  const changeMode = (m: ChatMode, forSession: string | null = sessionId) => {
    setMode(m)
    localStorage.setItem('documind_mode', m)
    if (forSession) sessionModes.set(forSession, m)
  }

  const mapSources = useCallback(
    (raw: unknown[] | undefined, forDoc: string): Source[] =>
      (raw || []).map((s) => {
        const src = s as { doc_id?: string; filename?: string }
        // a teammate's document (2.3) isn't in this library: the answer's own source names it
        const name = documents.find((d) => d.id === (src.doc_id || forDoc))?.filename || src.filename || 'Document'
        return { ...toSource(s, name), docId: src.doc_id || forDoc }
      }),
    [documents],
  )

  // ── Initialise from the URL (doc, session, question) once documents are loaded ──
  const paramKey = params.toString()
  useEffect(() => {
    if (loading) return
    if (initKey.current === paramKey) return
    initKey.current = paramKey

    abortRef.current?.abort()
    const qDoc = params.get('docId')
    const qSession = params.get('sessionId')
    const qQuestion = params.get('q')
    const qCollection = params.get('collection')
    const qDocs = params.get('docs')?.split(',').filter((id) => ready.some((d) => d.id === id)) ?? [] // several, picked in the library
    const isNew = params.has('new')

    // No document is picked in advance: without one in the link or the conversation, the chat asks across the
    // library until the person adds sources (the new chat screen).
    const saved = isNew ? null : sessionStorage.getItem('documind_session_id')
    const savedSession = saved ? sessions.find((s) => s.id === saved) : undefined
    const targetSession =
      qSession || (savedSession && (!qDoc || savedSession.documentId === qDoc) && (savedSession.collectionId || '') === (qCollection || '') ? saved : null)
    const sess = targetSession ? sessions.find((s) => s.id === targetSession) : undefined
    const inCollection = qCollection || sess?.collectionId || ''
    const target = inCollection ? '' : [qDoc, sess?.documentId].find((id) => id && ready.some((d) => d.id === id)) || ''
    setDocId(target)
    setCollectionId(inCollection)
    setScope(target || inCollection ? [] : qDocs.length ? qDocs : Array.isArray(sess?.sources) ? sess.sources : [])
    setMessages([])
    setEvidenceFor(null)
    setSessionId(null)
    setPendingQuestion(qQuestion)

    if (!targetSession) {
      if (isNew) sessionStorage.removeItem('documind_session_id')
      return
    }

    setRestoring(true)
    getChatSession(targetSession)
      .then((rows) => {
        if (!rows) {
          sessionStorage.removeItem('documind_session_id')
          if (qSession) toast.error('That conversation is no longer available')
          return
        }
        setSessionId(targetSession)
        sessionStorage.setItem('documind_session_id', targetSession)
        const kept = sessionModes.get(targetSession)
        if (kept && (kept !== 'auto' || autoOn)) setMode(kept)
        const restored: ChatMessage[] = rows.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          timestamp: parseDate(m.created_at),
          sources: m.role === 'assistant' ? mapSources(m.sources, target) : undefined,
          status: 'done',
          ...(m.role === 'assistant' && {
            serverId: m.id,
            feedback: m.feedback ?? null,
            ...((m.mode === 'rag' || m.mode === 'agent') && { mode: m.mode }),
            ...(m.route && { route: m.route }),
            ...(m.visual && { visual: m.visual }),
            ...(m.coverage && { coverage: m.coverage }),
            ...(m.web && { web: m.web }),
          }),
        }))
        setMessages(restored)
        const lastWithSources = [...restored].reverse().find((m) => m.sources?.length)
        setEvidenceFor(lastWithSources?.id ?? null)
      })
      .catch(() => toast.error('Could not load the conversation'))
      .finally(() => setRestoring(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, paramKey])

  // ── Sending ──
  const send = useCallback(
    async (text: string, opts: { replaceLast?: boolean; voice?: Heard; mode?: ChatMode } = {}) => {
      if (busyRef.current) return
      const controller = new AbortController()
      abortRef.current = controller
      const assistantId = nextId()
      const usedMode = opts.mode ?? mode
      const voice = opts.voice

      setMessages((prev) => {
        const base = opts.replaceLast
          ? prev.slice(0, -1)
          : [...prev, { id: nextId(), role: 'user' as const, content: text, timestamp: new Date(), spoken: !!voice }]
        return [
          ...base,
          { id: assistantId, role: 'assistant', content: '', timestamp: new Date(), status: 'streaming', ...(usedMode !== 'auto' && { mode: usedMode }), tools: [], ...(voice && { voice: { lang: voice.lang, heardMs: voice.heardMs } }) },
        ]
      })
      setBusy(true)
      busyRef.current = true
      setAtBottom(true)

      const patch = (p: Partial<ChatMessage>) =>
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, ...p } : m)))

      // T1: a voice question is answered aloud, sentence by sentence while it streams.
      speakerRef.current?.stop()
      const speaker = voice
        ? new Speaker(
            voice.lang,
            setSpeech,
            (at) => patch({ voice: { lang: voice.lang, heardMs: voice.heardMs, firstAudioMs: Math.round(at - voice.t0) } }),
            () => toast.message('This device has no Hindi voice', { description: 'The answer is on screen. Chrome and Edge include Hindi voices.' }),
            true,
          )
        : null
      speakerRef.current = speaker

      try {
        const res = await sendMessage({
          query: text,
          documentId: docId,
          documentIds: docId || collectionId ? undefined : scope,
          collectionId: collectionId || undefined,
          sessionId,
          mode: usedMode,
          signal: controller.signal,
          voice: !!voice,
          language: voice?.lang,
          level: readingLevelOn ? getReadingLevel() : undefined,
          web: webLookupOn ? getWebLookup() : undefined,
          notion: notionConnected ? notionInChat : undefined,
        })
        if (res.status === 404 && sessionId) {
          // Session vanished (deleted elsewhere): start a fresh one.
          setSessionId(null)
          sessionStorage.removeItem('documind_session_id')
          patch({ status: 'error', content: '' })
          toast.error('This conversation was removed. Starting a new one; ask again.')
          return
        }
        if (!res.ok || !res.body) {
          let detail = ''
          try {
            detail = (await res.json())?.detail || ''
          } catch {
            /* ignore */
          }
          patch({ status: 'error', content: '' })
          // R5: a 429 isn't a fault: the server says how long to wait (per-minute burst or the daily cap).
          if (res.status === 429) toast.warning('Limit reached', { description: detail || 'Please wait a moment and ask again.' })
          else toast.error('Could not get an answer', { description: detail || `Server responded ${res.status}` })
          return
        }

        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let parsed = parseChatStream('')
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          parsed = parseChatStream(buffer)
          patch({ content: parsed.answer, tools: parsed.tools, steps: parsed.steps, ...(parsed.claims !== undefined && { claims: parsed.claims }), ...routed(parsed.route), ...(parsed.web && { web: parsed.web }), ...(parsed.private && { private: parsed.private }) })
          speaker?.feed(parsed.answer)
          if (parsed.complete) break
        }
        parsed = parseChatStream(buffer + decoder.decode())

        const friendly = friendlyStreamError(parsed.answer)
        speaker?.feed(friendly || parsed.answer.trim(), true)
        const sources = mapSources(parsed.rawSources || [], docId)
        patch({
          content: friendly || parsed.answer.trim(),
          tools: parsed.tools,
          steps: parsed.steps,
          ...(parsed.claims !== undefined && { claims: parsed.claims }),
          ...(parsed.perf && { perf: parsed.perf }),
          ...(parsed.guard && { guard: parsed.guard }),
          ...(parsed.perf?.message_id && { serverId: parsed.perf.message_id }),
          ...routed(parsed.route),
          ...(parsed.visual && { visual: parsed.visual }),
          ...(parsed.coverage && { coverage: parsed.coverage }),
          ...(parsed.cached && { cached: parsed.cached }),
          ...(parsed.web && { web: parsed.web }),
          ...(parsed.private && { private: parsed.private }),
          sources,
          status: parsed.complete ? 'done' : 'error',
        })
        if (parsed.sessionId) {
          setSessionId(parsed.sessionId)
          sessionStorage.setItem('documind_session_id', parsed.sessionId)
          sessionStorage.setItem('documind_doc_id', docId)
        }
        if (sources.length) setEvidenceFor(assistantId)
        refresh()
      } catch (e) {
        if ((e as Error).name === 'AbortError') {
          patch({ status: 'stopped' })
        } else {
          patch({ status: 'error' })
          toast.error('Connection lost while answering')
        }
      } finally {
        setBusy(false)
        busyRef.current = false
        abortRef.current = null
      }
    },
    [docId, scope, collectionId, mode, sessionId, mapSources, refresh, readingLevelOn, notionConnected, notionInChat],
  )
  sendRef.current = send

  // Question handed over from the home page.
  useEffect(() => {
    if (restoring || busy || !pendingQuestion || !modeKnown) return
    if (params.get('collection') && !collectionId) return // 2.1: ask once the collection is in scope
    const q = pendingQuestion
    setPendingQuestion(null)
    send(q)
    // Drop ?q= from the URL without re-running initialisation (which would abort this request).
    const cleanQuery = new URLSearchParams(collectionId ? { collection: collectionId } : docId ? { docId } : undefined).toString()
    initKey.current = cleanQuery
    router.replace(cleanQuery ? `/chat?${cleanQuery}` : '/chat', { scroll: false })
  }, [pendingQuestion, modeKnown, docId, collectionId, params, restoring, busy, send, router])

  const stop = () => {
    abortRef.current?.abort()
    speakerRef.current?.stop()
  }

  // The new chat screen: no document, nothing asked yet.
  const home = !docId && !collectionId && !params.has('collection') && messages.length === 0 && !restoring

  // ── Adding files from here ──
  // Nothing of theirs yet: the samples are everyone's, and a file that couldn't be read gives nothing to ask.
  const fresh = !loading && serverState === 'ready' && !documents.some((d) => !d.demo && (d.status === 'indexed' || d.status === 'processing'))
  const fileRef = useRef<HTMLInputElement>(null)
  const [sending, setSending] = useState<Sending | null>(null)
  /** A question that found nothing because nothing was theirs: asked again once the document it's about is read. */
  const [kept, setKept] = useState<{ q: string; after: string; name: string } | null>(null)
  const chatNow = useRef(0)                 // which chat this is, so a slow upload never lands in the next one
  useEffect(() => {
    chatNow.current++
  }, [paramKey])
  const lastMessage = messages[messages.length - 1]
  const lastQuestion = [...messages].reverse().find((m) => m.role === 'user')?.content
  const emptyHanded = fresh && !docId && !collectionId && lastMessage?.role === 'assistant' ? missedTheirs(lastQuestion, lastMessage) : null

  const addFiles = async (files: File[]) => {
    const good = files.filter((f) => {
      const no = refusal(f)
      if (no) toast.error(no.title, { description: no.description })
      return !no
    })
    if (!good.length) return
    if (sending) return void toast.message('One at a time', { description: `${sending.name} is still on its way. Add this when it’s in.` })
    const chat = chatNow.current
    const question = emptyHanded ? lastQuestion : undefined
    const joins = home || !!question || (!docId && !collectionId && scope.length > 0)   // this chat is about what was dropped
    if (question) setKept({ q: question, after: lastMessage.id, name: good[0].name })
    const ids: string[] = []
    for (const f of good) {
      setSending({ name: f.name, progress: 0 })
      try {
        const r = await uploadDocument(f, (progress) => setSending({ name: f.name, progress }))
        ids.push(r.id)
      } catch (e) {
        toast.error(`${f.name} couldn’t be added`, { description: e instanceof Error ? e.message : undefined })
      }
    }
    await refresh()                         // one already running may have left before the upload did
    if (ids.length) await refresh()
    setSending(null)
    if (!ids.length) return setKept(null)
    if (chat === chatNow.current && joins) setScope((s) => [...s.filter((id) => !ids.includes(id)), ...ids])
    else toast.success(ids.length > 1 ? `${ids.length} documents are in your library` : `${good[0].name} is in your library`, { description: 'Being read now. This chat stays as it is.' })
  }
  const held = useFileDrop((files) => void addFiles(files))
  const pickFiles = () => fileRef.current?.click()

  // One that can't be read is let go of, so the chat isn't left waiting for it.
  useEffect(() => {
    const bad = scope.map((id) => documents.find((d) => d.id === id)).filter((d) => d && (d.status === 'failed' || d.status === 'error')) as DocumentItem[]
    if (!bad.length) return
    for (const d of bad) toast.error(`${d.filename} couldn’t be read`, { description: d.error || 'Try another copy of it.' })
    setScope((s) => s.filter((id) => !bad.some((d) => d.id === id)))
  }, [documents, scope])

  const scopeRead = scope.length > 0 && scope.every((id) => documents.find((d) => d.id === id)?.status === 'indexed')
  useEffect(() => {
    if (!kept || sending || busy) return
    if (!messages.some((m) => m.id === kept.after)) return setKept(null)      // they moved on
    if (scopeRead) {
      setKept(null)
      send(kept.q)
    } else if (!scope.length) setKept(null)
  }, [kept, sending, busy, messages, scopeRead, scope, send])

  // Read and ready: the cursor is where the question goes (not on phones, where it would bring up the keyboard).
  const wasReading = useRef(false)
  const reading = scope.length > 0 && !scopeRead
  useEffect(() => {
    if (wasReading.current && scopeRead && messages.length === 0 && window.matchMedia('(pointer: fine)').matches) composerRef.current?.focus()
    wasReading.current = reading
  }, [reading, scopeRead, messages.length])

  // ── Voice (T1 push-to-talk, T2 hands-free) ──
  const askByVoice = (h: Heard) => sendRef.current?.(h.text, { voice: h })

  const endHandsFree = useCallback(() => {
    sessionToken.current = null
    handsFreeRef.current?.destroy().catch(() => {})
    handsFreeRef.current = null
    liveRef.current.words?.stop()
    liveRef.current = { words: null, talking: false, barged: false }
    setHandsFree(null)
    setHeard('')
    setHearing('')
    speakerRef.current?.stop()
  }, [])

  const startHandsFreeConversation = async () => {
    if (handsFreeRef.current) return
    setHandsFree('loading')
    // Every callback checks it's still the live conversation: work in flight must not revive an ended one.
    const session = (sessionToken.current = {})
    const live = () => sessionToken.current === session
    const lr = liveRef.current
    // Words as they're said. Over the answer they can be its own voice coming back through the speakers: those are
    // never shown and never interrupt. Real words over it fade the voice out and stop the answer, as on a call.
    const onWords = (text: string) => {
      if (!live() || !lr.talking || !text) return
      const over = !!(speakerRef.current?.speaking || busyRef.current) && !lr.barged
      const real = (text.match(/[\p{L}\p{N}]+/gu) ?? []).length >= 2 && !isEcho(text, speakerRef.current?.text ?? '')
      if (over && !real) return
      if (over) {
        lr.barged = true
        speakerRef.current?.fadeOut()
        abortRef.current?.abort()
      }
      setHearing(text)
      setHandsFree('hearing')
    }
    try {
      const hf = await startHandsFree({
        onSpeechStart: () => {
          if (!live()) return
          lr.talking = true
          setHearing('')
          lr.words?.begin()
          // While the answer plays, the mic also hears the speakers and the room, so sound alone doesn't stop it:
          // the voice dips, and it's the words (onWords, or onUtterance) that decide. Otherwise show that we're hearing.
          if (speakerRef.current?.speaking || busyRef.current) return speakerRef.current?.duck(true)
          setHandsFree('hearing')
        },
        onMisfire: () => {
          if (!live()) return
          lr.talking = false
          lr.words?.end()
          speakerRef.current?.duck(false)
          setHearing('')
          setHandsFree((s) => (s === 'hearing' ? 'listening' : s))
        },
        onUtterance: async (wav) => {
          if (!live()) return
          lr.talking = false
          lr.words?.end()
          const t0 = performance.now()
          const barged = lr.barged
          lr.barged = false
          const overAnswer = !barged && !!(speakerRef.current?.speaking || busyRef.current)
          if (!overAnswer) {
            thinkingRef.current = true
            setHandsFree('thinking')
          }
          try {
            const res = await transcribeAudio(wav, 'utterance.wav', docIdRef.current)
            if (!live()) return
            // noise, or the answer's own voice coming back through the mic: keep going as if nothing was heard
            if (!res.text || (overAnswer && isEcho(res.text, speakerRef.current?.text ?? ''))) {
              thinkingRef.current = false
              speakerRef.current?.duck(false)
              setHearing('')
              if (!overAnswer) setHandsFree('listening')
              return
            }
            if (overAnswer) {
              // Barge-in: real words over the answer, so stop speaking (and writing) and take the new question.
              speakerRef.current?.stop()
              abortRef.current?.abort()
              thinkingRef.current = true
              setHandsFree('thinking')
            }
            setHeard(res.text)
            setHearing('')
            // A question asked while the previous answer was still being written replaces it.
            for (let i = 0; i < 40 && busyRef.current; i++) await new Promise((r) => setTimeout(r, 50))
            const lang = res.language === 'hi' ? 'hi' : 'en'
            await sendRef.current?.(res.text, { voice: { text: res.text, lang, t0, heardMs: Math.round(performance.now() - t0) } })
            thinkingRef.current = false
            if (live()) setHandsFree(speakerRef.current?.speaking ? 'speaking' : 'listening')
            if (/^\s*(bye|goodbye|good ?bye|that'?s all|stop|thank you,? bye)\b/i.test(res.text)) {
              setTimeout(endHandsFree, 2500) // let the goodbye be heard
            }
          } catch (e) {
            thinkingRef.current = false
            if (!live()) return
            toast.error((e as Error).message)
            setHandsFree('listening')
          }
        },
      })
      if (!live()) return void hf.destroy().catch(() => {})
      handsFreeRef.current = hf
      lr.words = liveText({ lang: 'en', docId: docIdRef.current, audio: () => hf.heardSoFar(), onText: onWords })
      setHandsFree('listening')
    } catch (e) {
      if (!live()) return
      setHandsFree(null)
      handsFreeRef.current = null
      const denied = (e as Error).name === 'NotAllowedError'
      toast.error(denied ? 'Microphone access is blocked' : 'Voice conversation couldn’t start', {
        description: denied ? 'Allow the microphone for this site, then try again.' : (e as Error).message,
      })
    }
  }

  // While hands-free: show "speaking" while the answer plays, then go back to listening.
  useEffect(() => {
    if (!handsFree || handsFree === 'loading' || handsFree === 'hearing') return
    if (speech === 'speaking') setHandsFree('speaking')
    else if (!busy && !thinkingRef.current && handsFree !== 'listening') setHandsFree('listening')
  }, [speech, busy, handsFree])

  useEffect(() => () => endHandsFree(), [endHandsFree])

  // Natural voice chosen in Settings: load it in the background (cached after the first time); until it is
  // ready, answers use the system voice.
  useEffect(() => {
    if (getVoiceEngine() === 'natural') kokoro.load().catch(() => {})
  }, [])

  const regenerate = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')
    if (lastUser) send(lastUser.content, { replaceLast: true })
  }

  /** C2 override: ask the last question again in the other mode, and keep that mode for this conversation. */
  const reask = (m: 'rag' | 'agent') => {
    const lastUser = [...messages].reverse().find((x) => x.role === 'user')
    if (!lastUser) return
    changeMode(m)
    send(lastUser.content, { replaceLast: true, mode: m })
  }

  const switchDoc = (id: string) => {
    if (id === docId) return
    abortRef.current?.abort()
    sessionStorage.removeItem('documind_session_id')
    router.push(`/chat?docId=${id}&new=${Date.now()}`)
  }

  const newChat = () => {
    abortRef.current?.abort()
    sessionStorage.removeItem('documind_session_id')
    router.push(`/chat?${docId ? `docId=${docId}&` : collectionId ? `collection=${collectionId}&` : ''}new=${Date.now()}`)
    composerRef.current?.focus()
  }

  const newChatRef = useRef(newChat)
  useEffect(() => {
    newChatRef.current = newChat
  })
  useEffect(() => {
    const onNew = (e: Event) => {
      e.preventDefault()
      newChatRef.current()
    }
    window.addEventListener('documind:new-chat', onNew)
    return () => window.removeEventListener('documind:new-chat', onNew)
  }, [])

  // ── Scrolling: stick to bottom while the user is there ──
  useEffect(() => {
    const el = scrollRef.current
    if (el && atBottom) el.scrollTop = el.scrollHeight
  }, [messages, atBottom])

  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80)
  }

  // ── Evidence ──
  const evidenceMsg =
    messages.find((m) => m.id === evidenceFor) || [...messages].reverse().find((m) => m.role === 'assistant' && m.sources?.length)
  const evidenceSources = evidenceMsg?.sources || []
  const evidenceQuestion = (() => {
    if (!evidenceMsg) return ''
    const idx = messages.findIndex((m) => m.id === evidenceMsg.id)
    return [...messages.slice(0, idx)].reverse().find((m) => m.role === 'user')?.content || ''
  })()

  const showEvidence = (msgId: string, n?: number) => {
    setEvidenceFor(msgId)
    if (n) setFocus({ n, nonce: Date.now() })
    if (window.matchMedia('(min-width: 1280px)').matches) {
      if (!evidenceOpen) toggleEvidence(true)
    } else {
      setMobileEvidence(true)
    }
  }

  const toggleEvidence = (open?: boolean) => {
    const next = open ?? !evidenceOpen
    setEvidenceOpen(next)
    localStorage.setItem('documind_evidence', next ? 'shown' : 'hidden')
  }

  // the list of conversations: there on wide screens, and remembered
  useEffect(() => {
    const saved = localStorage.getItem('documind_threads')
    setThreads(saved ? saved === 'open' : window.innerWidth >= 1560)
  }, [])
  const toggleThreads = useCallback(() => {
    setThreads((t) => {
      localStorage.setItem('documind_threads', t ? 'closed' : 'open')
      return !t
    })
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault()
        toggleThreads()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleThreads])

  // Reaching for a citation draws a line to its slip in the margin.
  const lit = useRef<HTMLElement | null>(null)
  const traceCite = (e: React.MouseEvent) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>('[data-cite]')
    const slip = chip?.closest('article[data-evidence]') ? document.querySelector<HTMLElement>(`.margin [data-slip="${chip.dataset.cite}"]`) : null
    if (lit.current === slip) return
    lit.current?.removeAttribute('data-lit')
    lit.current = slip
    if (!chip || !slip) return setThread(null)
    slip.dataset.lit = 'true'
    const f = chip.getBoundingClientRect()
    const t = slip.getBoundingClientRect()
    const box = slip.closest('.margin')!.getBoundingClientRect()
    const y2 = Math.min(Math.max(t.top + 26, box.top + 70), box.bottom - 24)
    const [x1, y1, x2] = [f.right + 2, f.top + f.height / 2, t.left - 8]
    if (x2 <= x1) return setThread(null)
    setThread(`M${x1} ${y1} C ${x1 + (x2 - x1) * 0.5} ${y1}, ${x2 - (x2 - x1) * 0.4} ${y2}, ${x2} ${y2}`)
  }

  // ── Render ──
  if (!loading && ready.length === 0 && docId) {
    return <NoDocuments processing={documents.some((d) => d.status === 'processing')} />
  }

  // The tools belong to one document: a chat opened on it, or a chat across the library narrowed to it
  const toolDoc = doc ?? (!collectionId && scope.length === 1 ? ready.find((d) => d.id === scope[0]) : undefined)
  const pair = !doc && !collectionId && scope.length === 2 ? scope.map((id) => ready.find((d) => d.id === id)).filter(Boolean) as DocumentItem[] : []
  const tools = toolDoc
    ? [
        mapOn && { icon: Network, label: 'Concept map', hint: 'Its ideas and how they link', run: () => setMapOpen(true) },
        actionsOn && { icon: ListChecks, label: 'To-dos and dates', hint: 'Obligations and deadlines, for your calendar', run: () => setActionsOpen(true) },
        checkOn && { icon: ShieldAlert, label: 'Check it', hint: 'Contradictions, and numbers that don’t add up', run: () => setCheckOpen(true) },
        templatesOn && { icon: FileStack, label: 'Templates', hint: 'Contract review, paper digest, meeting notes', run: () => setTemplatesOpen(true) },
        studyOn && { icon: GraduationCap, label: 'Study', hint: 'A quiz and flashcards', run: () => setStudyOpen(true) },
        audioOn && { icon: Headphones, label: 'Listen', hint: 'Two voices talk it through', run: () => setAudioOpen(true) },
      ].filter((t): t is Exclude<typeof t, false> => !!t)
    : pair.length === 2 && compareOn
      ? [{ icon: Columns2, label: 'Compare these two', hint: 'Side by side: where they agree and where they differ', run: () => router.push(`/compare?a=${pair[0].id}&b=${pair[1].id}`) }]
      : []

  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id
  const pendingScope = scope.some((id) => documents.find((d) => d.id === id)?.status !== 'indexed')
  const scopeLabel = scope.length
    ? scope.length === 1
      ? documents.find((d) => d.id === scope[0])?.filename || '1 document'
      : `${scope.length} documents`
    : 'All your documents'
  const appNames = connectedApps.map((a) => ({ notion: 'Notion', linear: 'Linear', atlassian: 'Jira', calendar: 'Calendar', github: 'GitHub' })[a] ?? a)
  const firstWords = appNames.length
    ? `Ask anything across ${appNames.length > 1 ? `${appNames.slice(0, -1).join(', ')} and ${appNames.at(-1)}` : appNames[0]}…`
    : ready.length ? 'Add a document, or try a sample…' : 'Add a document, then ask about it…'
  const composerEl = (
    <Composer
      ref={composerRef}
      autoAvailable={autoOn}
      createMenu
      onSend={(t) => send(t)}
      onStop={stop}
      busy={busy}
      disabled={docId ? !doc : pendingScope}
      mode={mode}
      onModeChange={changeMode}
      placeholder={
        doc ? `Ask about ${doc.filename}…` : collectionId ? `Ask across ${collection?.name ?? 'this collection'}…` : pendingScope ? 'Getting your documents ready…' : scope.length ? `Ask about ${scopeLabel}…` : home && fresh ? firstWords : 'Ask anything across your documents…'
      }
      extra={
        !handsFree && (
          <>
            {notionConnected && (
              <span className="hidden sm:inline-flex">
                <AppsChip apps={connectedApps.length ? connectedApps : ['notion']} on={notionInChat} onChange={setNotionInChat} />
              </span>
            )}
            <PrivateChip />
            <VoiceControls disabled={busy || (docId ? !doc : pendingScope)} docId={doc?.id} onHeard={askByVoice} onHandsFree={startHandsFreeConversation} onDraft={(t) => composerRef.current?.setValue(t)} />
          </>
        )
      }
    />
  )

  return (
    <PinScope collectionId={collectionId}>
    <CommentScope collectionId={collectionId && collection?.people ? collectionId : null}>
    <SourceViewerProvider doc={doc} extra={teamDocs}>
      <GlossaryProvider entries={briefState.status === 'ready' ? briefState.artifact.payload.glossary : []}>
    <div className="flex h-full min-h-0">
      {threads && <Threads active={sessionId} onClose={toggleThreads} />}
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          void addFiles(Array.from(e.currentTarget.files || []))
          e.currentTarget.value = ''
        }}
      />
      <div className="relative flex min-w-0 flex-1 flex-col">
        {!home && (
          <div className="pointer-events-none absolute inset-0 z-20 overflow-clip">
            <div className="hand">
              <BlankSheet resting={false} held={held} sending={sending} onPress={pickFiles} />
            </div>
          </div>
        )}
        {home ? (
          <NewChatHome scope={scope} onScope={setScope} composer={composerEl} fresh={fresh} held={held} sending={sending} onUpload={pickFiles} onFocus={() => composerRef.current?.focus()} onThreads={threads ? undefined : toggleThreads} />
        ) : (
        <>
        {/* what this chat is about, and what can be done with it */}
        <div className="flex h-14 shrink-0 items-center gap-1.5 border-b border-hairline px-3 sm:px-5">
          {!threads && (
            <button onClick={toggleThreads} className={cn(btn.icon, 'hidden rounded-full lg:inline-flex')} aria-label="Show conversations" title="Conversations (Ctrl \)">
              <PanelLeft />
            </button>
          )}
          {docId ? (
          <DropdownMenu>
            <DropdownMenuTrigger className="group flex min-w-0 items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-accent" aria-label="Choose document">
              {doc ? <Cover doc={doc} live={false} className="mini-cover w-[22px] shrink-0" /> : <span className="h-7 w-[22px] animate-pulse rounded-sm bg-muted" />}
              <span className="truncate text-[14.5px] font-medium">{doc ? titleOf(doc.filename) : 'Loading…'}</span>
              {doc && <span className="hidden shrink-0 text-[13px] text-muted-foreground md:inline">{plural(doc.pages, 'page')}</span>}
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-96 w-[min(22rem,92vw)]">
              <DropdownMenuItem className="gap-3" render={<Link href="/chat?new" onClick={() => sessionStorage.removeItem('documind_session_id')} />}>
                <span className="flex w-8 justify-center"><Library /></span> All your documents
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {ready.map((d) => (
                <DropdownMenuItem key={d.id} current={d.id === docId} onClick={() => switchDoc(d.id)} className="gap-3">
                  <FileBadge filename={d.filename} type={d.fileType} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate"><span className="menu-mark">{d.filename}</span></span>
                    <span className="block text-[12px] text-muted-foreground">{plural(d.pages, 'page')}</span>
                  </span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem className="gap-3 text-muted-foreground" render={<Link href="/documents?upload=1" />}>
                <span className="flex w-8 justify-center"><Upload /></span> Add another
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          ) : collectionId ? (
            <CollectionChatHeader id={collectionId} c={collection} />
          ) : (
            <span className="flex min-w-0 items-center gap-3 px-2" title="This chat answers across these documents">
              <Library className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate text-[14.5px] font-medium">{scopeLabel}</span>
            </span>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
            {tools.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger className={cn(btn.ghost, 'group rounded-full')} aria-label="More you can do with this document">
                  <Wand2 /> <span className="hidden md:inline">{toolDoc ? 'Do more with it' : 'Do more with them'}</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-[min(34rem,92vw)] p-2">
                  <div className="grid sm:grid-cols-2">
                    {tools.map((t) => (
                      <DropdownMenuItem key={t.label} onClick={t.run} className="cursor-pointer items-start gap-3.5 rounded-xl p-3">
                        <t.icon className="mt-0.5 size-[18px] text-muted-foreground" />
                        <span>
                          <span className="block text-[14px] font-medium">{t.label}</span>
                          <span className="block text-[12.5px] leading-snug text-muted-foreground">{t.hint}</span>
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <ShareButton sessionId={sessionId} />
            <button onClick={newChat} className={cn(btn.icon, 'rounded-full sm:hidden')} aria-label="New chat">
              <Plus />
            </button>
            <button
              onClick={() => (window.matchMedia('(min-width: 1280px)').matches ? toggleEvidence() : setMobileEvidence(true))}
              className={cn(btn.ghost, 'rounded-full', evidenceOpen && 'xl:text-foreground')}
              aria-pressed={evidenceOpen}
              title={evidenceOpen ? 'Hide the passages beside the answer' : 'Show the passages beside the answer'}
            >
              <FileSearch />
              <span className="hidden md:inline">Sources</span>
              {evidenceSources.length > 0 && <span className="slip-n !h-[18px] !min-w-[18px]">{evidenceSources.length}</span>}
            </button>
          </div>
        </div>

        {/* Messages */}
        <div ref={scrollRef} onScroll={() => { onScroll(); if (thread) setThread(null) }} onMouseOver={traceCite} onMouseLeave={traceCite} data-margin={evidenceOpen ? 'open' : undefined} className="relative min-h-0 flex-1 overflow-y-auto scrollbar-thin">
          {restoring ? (
            <div className="mx-auto max-w-[47rem] space-y-4 px-5 py-14 sm:px-8" aria-busy="true">
              <div className="mb-8 h-10 w-3/4 animate-pulse rounded-lg border-[1.5px] border-dashed border-border" />
              {[100, 94, 97, 62].map((w, i) => (
                <div key={i} className="h-4 animate-pulse rounded bg-muted" style={{ width: `${w}%`, animationDelay: `${i * 110}ms` }} />
              ))}
            </div>
          ) : messages.length === 0 && (collectionId || params.has('collection')) ? (
            <CollectionChatIntro c={collection} onPick={(p) => send(p)} onFill={(p) => composerRef.current?.setValue(p)} />
          ) : messages.length === 0 ? (
            <EmptyChat
              doc={doc}
              onPick={(p) => send(p)}
              onFill={(p) => composerRef.current?.setValue(p)}
              brief={briefOn ? briefState : null}
              onRetryBrief={retryBrief}
            />
          ) : (
            <div className="ask-turns mx-auto max-w-[47rem] space-y-8 px-5 pb-16 pt-12 sm:px-8">
              {briefState.status === 'ready' && doc && <BriefCard brief={briefState.artifact.payload} doc={doc} />}
              {messages.map((m) =>
                m.role === 'user' ? (
                  <UserMessage key={m.id} message={m} first={m.id === messages[0].id} />
                ) : (
                  <AssistantMessage
                    key={m.id}
                    message={m}
                    selected={evidenceMsg?.id === m.id}
                    evidence={evidenceOpen && evidenceMsg?.id === m.id}
                    isLast={m.id === lastAssistantId}
                    onShowSources={() => showEvidence(m.id)}
                    onCite={(n) => showEvidence(m.id, n)}
                    onRegenerate={!busy ? regenerate : undefined}
                    onReask={!busy && m.id === lastAssistantId ? reask : undefined}
                    onAsk={!busy && m.id === lastAssistantId ? (q) => send(q) : undefined}
                    onFeedback={(fb) => setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, feedback: fb } : x)))}
                  />
                ),
              )}
              {(emptyHanded || kept) && !busy && (
                <NothingYours web={emptyHanded === 'web'} samples={ready.some((d) => d.demo)} reading={kept?.name} onUpload={pickFiles} />
              )}
              {!emptyHanded && !kept && (() => {
                const last = messages[messages.length - 1]
                return last?.role === 'assistant' && last.status === 'done' && last.serverId && !busy ? (
                  <FollowUps key={last.serverId} messageId={last.serverId} onPick={(q) => send(q)} stick={atBottom} />
                ) : null
              })()}
            </div>
          )}

          {!atBottom && messages.length > 0 && (
            <button
              onClick={() => {
                setAtBottom(true)
                scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
              }}
              className="sticky bottom-4 left-1/2 mx-auto flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13px] text-ink-foreground shadow-float animate-in fade-in-0 slide-in-from-bottom-2"
            >
              <ArrowDown className="size-3.5" /> Latest
            </button>
          )}
        </div>

        {/* Composer */}
        <div className="relative px-3 pb-3 sm:px-8 sm:pb-6 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-14 before:bg-linear-to-t before:from-background before:to-transparent">
          {handsFree && <HandsFreePanel state={handsFree} heard={heard} hearing={hearing} onEnd={endHandsFree} />}
          {!handsFree && speech === 'speaking' && (
            <div className="mx-auto mb-2 flex w-full max-w-3xl justify-center">
              <button onClick={() => speakerRef.current?.stop()} className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs shadow-soft hover:bg-accent" aria-label="Stop reading aloud">
                <span className="size-2 animate-pulse rounded-full bg-evidence" /> Reading the answer aloud · Stop
              </button>
            </div>
          )}
          {composerEl}
        </div>
        </>
        )}
      </div>

      {/* Evidence: side panel on wide screens */}
      {evidenceOpen && !home && (
        <EvidencePanel
          sources={evidenceSources}
          question={evidenceQuestion}
          answer={evidenceMsg?.content ?? ''}
          claims={evidenceMsg?.claims}
          focus={focus}
          totalChunks={doc?.chunks ?? 0}
          docId={docId}
          onPick={(n) => setFocus({ n, nonce: Date.now() })}
          onClose={() => toggleEvidence(false)}
          className="margin hidden w-[clamp(22rem,28vw,27rem)] shrink-0 xl:flex"
        />
      )}

      {/* Evidence: bottom sheet on smaller screens */}
      <Sheet open={mobileEvidence} onOpenChange={setMobileEvidence}>
        <SheetContent side="bottom" className="xl:hidden">
          <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-border" />
          <div className="flex items-center gap-2 px-5 pb-2 pt-3">
            <SheetTitle className="font-display text-[1.5rem]">Where it came from</SheetTitle>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
            {evidenceSources.length ? (
              <>
                <SourceMap sources={evidenceSources.filter((s) => !s.docId || s.docId === docId)} totalChunks={doc?.chunks ?? 0} onPick={(n) => setFocus({ n, nonce: Date.now() })} />
                <EvidenceList sources={evidenceSources} question={evidenceQuestion} answer={evidenceMsg?.content ?? ''} claims={evidenceMsg?.claims} focus={focus} />
              </>
            ) : (
              <p className="py-10 text-center text-sm text-muted-foreground">No passages yet. Ask a question first.</p>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
      {thread && (
        <svg className="pointer-events-none fixed inset-0 z-40 size-full" aria-hidden="true">
          <path key={thread} d={thread} pathLength={1} className="draw-line fill-none" stroke="var(--brand)" strokeWidth="1.75" style={{ animationDuration: '420ms' }} />
        </svg>
      )}
      {mapOn && toolDoc && (
        <Sheet open={mapOpen} onOpenChange={setMapOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(1280px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Map of {toolDoc.filename}</SheetTitle>
            {mapOpen && <ConceptMap docId={toolDoc.id} filename={toolDoc.filename} onClose={() => setMapOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      {actionsOn && toolDoc && (
        <Sheet open={actionsOpen} onOpenChange={setActionsOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(820px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Actions in {toolDoc.filename}</SheetTitle>
            {actionsOpen && <ActionsPanel docId={toolDoc.id} filename={toolDoc.filename} onClose={() => setActionsOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      {checkOn && toolDoc && (
        <Sheet open={checkOpen} onOpenChange={setCheckOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(820px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Check {toolDoc.filename}</SheetTitle>
            {checkOpen && <ConsistencyPanel docId={toolDoc.id} filename={toolDoc.filename} onClose={() => setCheckOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      {templatesOn && toolDoc && (
        <Sheet open={templatesOpen} onOpenChange={setTemplatesOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(820px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Templates for {toolDoc.filename}</SheetTitle>
            {templatesOpen && <TemplatesPanel docId={toolDoc.id} filename={toolDoc.filename} onClose={() => setTemplatesOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      {studyOn && toolDoc && (
        <Sheet open={studyOpen} onOpenChange={setStudyOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(900px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Study {toolDoc.filename}</SheetTitle>
            {studyOpen && <StudyPanel docId={toolDoc.id} filename={toolDoc.filename} onClose={() => setStudyOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      {audioOn && toolDoc && (
        <Sheet open={audioOpen} onOpenChange={setAudioOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(820px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Listen to {toolDoc.filename}</SheetTitle>
            {audioOpen && <AudioPanel docId={toolDoc.id} filename={toolDoc.filename} onClose={() => setAudioOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      </GlossaryProvider>
    </SourceViewerProvider>
    </CommentScope>
    </PinScope>
  )
}

function EmptyChat({
  doc,
  onPick,
  onFill,
  brief,
  onRetryBrief,
}: {
  doc?: DocumentItem
  onPick: (p: string) => void
  onFill: (p: string) => void
  /** null when the backend has no briefs (older API): the generic starters show instead. */
  brief: ArtifactState<DocBrief> | null
  onRetryBrief: () => void
}) {
  return (
    <div className="mx-auto grid w-full max-w-[66rem] gap-x-14 gap-y-8 px-5 py-12 sm:px-8 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] lg:py-16">
      <Tilt className="hidden self-start md:sticky md:top-12 md:block">
        {doc ? <Cover doc={doc} className="drop-in cover-on w-full" /> : <span className="aspect-[1/1.32] w-full animate-pulse rounded-md border-[1.5px] border-dashed border-border" />}
      </Tilt>
      <div className="min-w-0">
        {doc ? (
          <>
            <h1 className="font-display text-[clamp(1.9rem,1.2rem+2.2vw,3.1rem)] [overflow-wrap:anywhere]">
              <Rise text={titleOf(doc.filename).replace(/\*/g, '')} />
            </h1>
            <p className="mt-3 text-[15px] text-muted-foreground">{plural(doc.pages, 'page')}, read and ready. Ask it anything.</p>
          </>
        ) : (
          <div className="h-14 w-2/3 animate-pulse rounded-lg border-[1.5px] border-dashed border-border" />
        )}
        {brief?.status === 'ready' && doc ? (
          <BriefBody brief={brief.artifact.payload} doc={doc} onAsk={onPick} onFill={onFill} />
        ) : (
          <>
            {brief && brief.status !== 'idle' ? (
              <BriefProgress state={brief} onRetry={onRetryBrief} />
            ) : (
              doc?.summary && <p className="mt-7 line-clamp-3 border-l-2 border-evidence pl-4 text-[15px] leading-relaxed text-muted-foreground">{wholeWords(doc.summary)}</p>
            )}
            <Openings items={SUGGESTIONS.map((x) => x.prompt)} onPick={onPick} onFill={onFill} />
          </>
        )}
      </div>
    </div>
  )
}

function NoDocuments({ processing }: { processing: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-5 text-center">
      <div className="w-44 space-y-2 rounded-xl border border-border bg-card p-4 shadow-raised" aria-hidden="true">
        <span className="block h-1.5 w-full rounded-full bg-border" />
        <span className="block h-1.5 w-5/6 rounded-full bg-border" />
        <span className={cn('block h-1.5 w-11/12 rounded-full', processing ? 'bg-highlight pulse-text' : 'bg-highlight')} />
        <span className="block h-1.5 w-2/3 rounded-full bg-border" />
      </div>
      <h1 className="mt-7 font-display text-2xl">{processing ? 'Indexing your document…' : 'Nothing to ask yet'}</h1>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {processing
          ? 'This takes a few seconds. The chat opens as soon as it is ready.'
          : 'DocuMind answers only from your own files. Add one and ask anything about it.'}
      </p>
      {!processing && (
        <Link href="/documents?upload=1" className={cn(btn.primary, 'mt-6')}>
          <Upload /> Upload a document
        </Link>
      )}
    </div>
  )
}
