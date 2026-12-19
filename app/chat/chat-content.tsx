'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowDown, Check, ChevronDown, FileSearch, FileStack, GraduationCap, Headphones, Library, ListChecks, Network, Plus, ShieldAlert, Upload } from 'lucide-react'
import dynamic from 'next/dynamic'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useWorkspace } from '@/lib/workspace'
import { getChatSession, sendMessage, toSource, transcribeAudio } from '@/lib/api'
import { friendlyStreamError, parseChatStream } from '@/lib/chat-stream'
import { parseDate, plural, stripExt } from '@/lib/format'
import type { ChatMessage, ChatMode, DocBrief, DocumentItem, RouteInfo, Source } from '@/lib/types'
import { FileBadge, btn } from '@/components/shared/brand'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { AssistantMessage, UserMessage } from '@/components/chat/message'
import { FollowUps } from '@/components/chat/follow-ups'
import { BriefBody, BriefCard, BriefProgress } from '@/components/chat/document-brief'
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
import { getVoiceEngine, kokoro } from '@/lib/voice/kokoro'
import { useFeature } from '@/lib/features'
import { useArtifact, type ArtifactState } from '@/lib/use-artifact'
import { EvidenceList, EvidencePanel, SourceMap } from '@/components/chat/evidence-panel'
import { Composer, type ComposerHandle } from '@/components/chat/composer'
import { NewChatHome } from '@/components/chat/new-chat-home'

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
  const { documents, sessions, loading, refresh } = useWorkspace()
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
  const initKey = useRef<string | null>(null)
  const pendingQuestion = useRef<string | null>(null)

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
  useEffect(() => {
    setEvidenceOpen(localStorage.getItem('documind_evidence') !== 'hidden')
  }, [])
  useEffect(() => {
    const saved = localStorage.getItem('documind_mode') as ChatMode | null
    if (saved === 'rag' || saved === 'agent') setMode(saved)
    else setMode(autoOn ? 'auto' : 'rag')
  }, [autoOn])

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
    pendingQuestion.current = qQuestion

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
    if (restoring || busy || !pendingQuestion.current) return
    if (params.get('collection') && !collectionId) return // 2.1: ask once the collection is in scope
    const q = pendingQuestion.current
    pendingQuestion.current = null
    send(q)
    // Drop ?q= from the URL without re-running initialisation (which would abort this request).
    const cleanQuery = new URLSearchParams(collectionId ? { collection: collectionId } : docId ? { docId } : undefined).toString()
    initKey.current = cleanQuery
    router.replace(cleanQuery ? `/chat?${cleanQuery}` : '/chat', { scroll: false })
  }, [docId, collectionId, params, restoring, busy, send, router])

  const stop = () => {
    abortRef.current?.abort()
    speakerRef.current?.stop()
  }

  // ── Voice (T1 push-to-talk, T2 hands-free) ──
  const askByVoice = (h: Heard) => sendRef.current?.(h.text, { voice: h })

  const endHandsFree = useCallback(() => {
    sessionToken.current = null
    handsFreeRef.current?.destroy().catch(() => {})
    handsFreeRef.current = null
    setHandsFree(null)
    setHeard('')
    speakerRef.current?.stop()
  }, [])

  const startHandsFreeConversation = async () => {
    if (handsFreeRef.current) return
    setHandsFree('loading')
    // Every callback checks it's still the live conversation: work in flight must not revive an ended one.
    const session = (sessionToken.current = {})
    const live = () => sessionToken.current === session
    try {
      const hf = await startHandsFree({
        onSpeechStart: () => {
          if (!live()) return
          // While the answer plays, the mic also hears the speakers and the room, so sound alone doesn't stop
          // it: barge-in waits for the clip's words (onUtterance). Otherwise show that we're hearing.
          if (speakerRef.current?.speaking || busyRef.current) return
          setHandsFree('hearing')
        },
        onMisfire: () => live() && setHandsFree((s) => (s === 'hearing' ? 'listening' : s)),
        onUtterance: async (wav) => {
          if (!live()) return
          const t0 = performance.now()
          const overAnswer = !!(speakerRef.current?.speaking || busyRef.current)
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
    router.push(`/chat?docId=${docId}&new=${Date.now()}`)
    composerRef.current?.focus()
  }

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

  // ── Render ──
  if (!loading && ready.length === 0 && docId) {
    return <NoDocuments processing={documents.some((d) => d.status === 'processing')} />
  }

  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id
  // The new chat screen: no document, nothing asked yet.
  const home = !docId && !collectionId && !params.has('collection') && messages.length === 0 && !restoring
  const pendingScope = scope.some((id) => documents.find((d) => d.id === id)?.status !== 'indexed')
  const scopeLabel = scope.length
    ? scope.length === 1
      ? documents.find((d) => d.id === scope[0])?.filename || '1 document'
      : `${scope.length} documents`
    : 'All your documents'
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
        doc ? `Ask about ${doc.filename}…` : collectionId ? `Ask across ${collection?.name ?? 'this collection'}…` : pendingScope ? 'Getting your documents ready…' : scope.length ? `Ask about ${scopeLabel}…` : 'Ask anything across your documents…'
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
            <VoiceControls disabled={busy || (docId ? !doc : pendingScope)} docId={doc?.id} onHeard={askByVoice} onHandsFree={startHandsFreeConversation} />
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
      <div className="flex min-w-0 flex-1 flex-col">
        {home ? (
          <NewChatHome scope={scope} onScope={setScope} composer={composerEl} />
        ) : (
        <>
        {/* Chat header */}
        <div className="flex items-center gap-2 border-b border-border/70 px-3 py-2 sm:px-5">
          {docId ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              className="flex min-w-[8.5rem] max-w-[70%] shrink-0 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-muted sm:max-w-md sm:shrink"
              aria-label="Choose document"
            >
              {doc ? <FileBadge filename={doc.filename} type={doc.fileType} size="sm" /> : <span className="size-7 animate-pulse rounded-lg bg-muted" />}
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{doc?.filename || 'Loading…'}</span>
                {doc && (
                  <span className="block truncate whitespace-nowrap text-[11px] text-muted-foreground">
                    {doc.pages} {doc.pages === 1 ? 'page' : 'pages'} · {doc.chunks} {doc.chunks === 1 ? 'chunk' : 'chunks'}
                  </span>
                )}
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 w-72 overflow-y-auto">
              <p className="px-2 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                Ask about
              </p>
              {ready.map((d) => (
                <DropdownMenuItem key={d.id} onClick={() => switchDoc(d.id)} className="cursor-pointer gap-2.5 py-1.5">
                  <FileBadge filename={d.filename} type={d.fileType} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{d.filename}</span>
                    <span className="block text-[11px] text-muted-foreground">{plural(d.pages, 'page')}</span>
                  </span>
                  {d.id === docId && <Check className="size-4" />}
                </DropdownMenuItem>
              ))}
              <Link
                href="/documents?upload=1"
                className="mt-1 flex items-center gap-2 rounded-md border-t border-border px-2 py-2 text-sm text-muted-foreground hover:text-foreground"
              >
                <Upload className="size-4" /> Upload another
              </Link>
            </DropdownMenuContent>
          </DropdownMenu>
          ) : collectionId ? (
            <CollectionChatHeader id={collectionId} c={collection} />
          ) : (
            <span className="flex min-w-0 items-center gap-2.5 px-2 py-1.5" title="This chat answers across these documents">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-card">
                <Library className="size-3.5 text-muted-foreground" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{scopeLabel}</span>
                <span className="block text-[11px] text-muted-foreground">Answers cite each document by name</span>
              </span>
            </span>
          )}

          {/* on a phone the tools scroll sideways instead of squeezing the document's name */}
          <div className="ml-auto flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {mapOn && doc && (
              <button
                onClick={() => setMapOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title="A concept map of this document: every concept and link cites its passage"
              >
                <Network className="size-4" aria-hidden="true" /> <span className="sr-only 2xl:not-sr-only">Map</span>
              </button>
            )}
            {actionsOn && doc && (
              <button
                onClick={() => setActionsOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title="Obligations, deadlines and to-dos in this document, with a calendar export"
              >
                <ListChecks className="size-4" aria-hidden="true" /> <span className="sr-only 2xl:not-sr-only">Actions</span>
              </button>
            )}
            {checkOn && doc && (
              <button
                onClick={() => setCheckOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title="Check the document against itself: contradictions, numbers that don't add up, missing sections"
              >
                <ShieldAlert className="size-4" aria-hidden="true" /> <span className="sr-only 2xl:not-sr-only">Check</span>
              </button>
            )}
            {templatesOn && doc && (
              <button
                onClick={() => setTemplatesOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title="One-click templates: contract review, paper digest, meeting actions, policy summary"
              >
                <FileStack className="size-4" aria-hidden="true" /> <span className="sr-only 2xl:not-sr-only">Templates</span>
              </button>
            )}
            {studyOn && doc && (
              <button
                onClick={() => setStudyOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title="Quiz and flashcards from this document, each answer checked against its passage"
              >
                <GraduationCap className="size-4" aria-hidden="true" /> <span className="sr-only 2xl:not-sr-only">Study</span>
              </button>
            )}
            {audioOn && doc && (
              <button
                onClick={() => setAudioOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title="A short two-voice audio overview of this document, with a transcript that cites every point"
              >
                <Headphones className="size-4" aria-hidden="true" /> <span className="sr-only 2xl:not-sr-only">Listen</span>
              </button>
            )}
            <ShareButton sessionId={sessionId} />
            <button
              onClick={newChat}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Plus className="size-4" /> <span className="hidden sm:inline">New chat</span>
            </button>
            <button
              onClick={() => (window.matchMedia('(min-width: 1280px)').matches ? toggleEvidence() : setMobileEvidence(true))}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors',
                evidenceOpen ? 'xl:bg-accent xl:text-foreground' : 'hover:bg-accent',
                'text-muted-foreground hover:text-foreground',
              )}
              aria-pressed={evidenceOpen}
            >
              <FileSearch className="size-4" />
              <span className="hidden sm:inline">Evidence</span>
              {evidenceSources.length > 0 && (
                <span className="rounded-[3px] bg-highlight px-1 font-mono text-[10px] font-semibold text-foreground">{evidenceSources.length}</span>
              )}
            </button>
          </div>
        </div>

        {/* Messages */}
        <div ref={scrollRef} onScroll={onScroll} className="relative min-h-0 flex-1 overflow-y-auto scrollbar-thin">
          {restoring ? (
            <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
              {[60, 85, 45].map((w, i) => (
                <div key={i} className={cn('h-12 animate-pulse rounded-xl bg-muted', i % 2 === 0 && 'ml-auto')} style={{ width: `${w}%` }} />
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
            <div className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6">
              {briefState.status === 'ready' && doc && <BriefCard brief={briefState.artifact.payload} doc={doc} />}
              {messages.map((m) =>
                m.role === 'user' ? (
                  <UserMessage key={m.id} message={m} />
                ) : (
                  <AssistantMessage
                    key={m.id}
                    message={m}
                    selected={evidenceMsg?.id === m.id}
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
              {(() => {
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
              className="sticky bottom-4 left-1/2 mx-auto flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs shadow-lg animate-in fade-in-0 slide-in-from-bottom-2"
            >
              <ArrowDown className="size-3.5" /> Latest
            </button>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-transparent px-3 pb-3 pt-2 sm:px-5 sm:pb-4">
          {handsFree && <HandsFreePanel state={handsFree} heard={heard} onEnd={endHandsFree} />}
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
          className="hidden w-[380px] shrink-0 border-l border-border bg-surface xl:flex"
        />
      )}

      {/* Evidence: bottom sheet on smaller screens */}
      <Sheet open={mobileEvidence} onOpenChange={setMobileEvidence}>
        <SheetContent side="bottom" className="xl:hidden">
          <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-border" />
          <div className="flex items-center gap-2 px-5 pb-2 pt-3">
            <FileSearch className="size-4 text-muted-foreground" />
            <SheetTitle>Evidence</SheetTitle>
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
      {mapOn && doc && (
        <Sheet open={mapOpen} onOpenChange={setMapOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(1280px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Map of {doc.filename}</SheetTitle>
            {mapOpen && <ConceptMap docId={doc.id} filename={doc.filename} onClose={() => setMapOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      {actionsOn && doc && (
        <Sheet open={actionsOpen} onOpenChange={setActionsOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(820px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Actions in {doc.filename}</SheetTitle>
            {actionsOpen && <ActionsPanel docId={doc.id} filename={doc.filename} onClose={() => setActionsOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      {checkOn && doc && (
        <Sheet open={checkOpen} onOpenChange={setCheckOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(820px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Check {doc.filename}</SheetTitle>
            {checkOpen && <ConsistencyPanel docId={doc.id} filename={doc.filename} onClose={() => setCheckOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      {templatesOn && doc && (
        <Sheet open={templatesOpen} onOpenChange={setTemplatesOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(820px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Templates for {doc.filename}</SheetTitle>
            {templatesOpen && <TemplatesPanel docId={doc.id} filename={doc.filename} onClose={() => setTemplatesOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      {studyOn && doc && (
        <Sheet open={studyOpen} onOpenChange={setStudyOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(900px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Study {doc.filename}</SheetTitle>
            {studyOpen && <StudyPanel docId={doc.id} filename={doc.filename} onClose={() => setStudyOpen(false)} />}
          </SheetContent>
        </Sheet>
      )}
      {audioOn && doc && (
        <Sheet open={audioOpen} onOpenChange={setAudioOpen}>
          <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-[min(820px,96vw)]" showCloseButton={false}>
            <SheetTitle className="sr-only">Listen to {doc.filename}</SheetTitle>
            {audioOpen && <AudioPanel docId={doc.id} filename={doc.filename} onClose={() => setAudioOpen(false)} />}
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
  const briefReady = brief?.status === 'ready' && doc
  if (briefReady) {
    return (
      <div className="px-5 py-12 sm:px-8">
        <div className="mx-auto w-full max-w-2xl">
          <EmptyChatHeader doc={doc} />
          <BriefBody brief={brief.artifact.payload} doc={doc} onAsk={onPick} onFill={onFill} />
        </div>
      </div>
    )
  }
  return (
    <div className="flex min-h-full flex-col justify-center px-5 py-12 sm:px-8">
      <div className="mx-auto w-full max-w-2xl">
        <EmptyChatHeader doc={doc} />
        {brief && brief.status !== 'idle' ? (
          <BriefProgress state={brief} onRetry={onRetryBrief} />
        ) : (
          doc?.summary && (
            <blockquote className="mt-7 border-l-2 border-evidence pl-4 text-[14px] leading-relaxed text-muted-foreground">
              <span className="line-clamp-3">{doc.summary}</span>
            </blockquote>
          )
        )}
        <GenericStarters onPick={onPick} onFill={onFill} />
      </div>
    </div>
  )
}

function EmptyChatHeader({ doc }: { doc?: DocumentItem }) {
  return (
    <>
      <p className="label-mono">Asking</p>
      {doc ? (
        <div className="mt-3 flex items-start gap-4">
          <FileBadge filename={doc.filename} type={doc.fileType} size="lg" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-[clamp(1.5rem,1.1rem+1.3vw,2.1rem)]">{stripExt(doc.filename)}</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {plural(doc.pages, 'page')} · {plural(doc.chunks, 'passage')} indexed · answers cite their passages
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-3 h-14 w-2/3 animate-pulse rounded-lg bg-muted" />
      )}
    </>
  )
}

function GenericStarters({ onPick, onFill }: { onPick: (p: string) => void; onFill: (p: string) => void }) {
  return (
    <>
      <p className="label-mono mt-10">Start with</p>
      <ul className="mt-3 divide-y divide-border border-y border-border">
        {SUGGESTIONS.map((s, i) => (
          <li key={s.title} className="group flex items-center animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-both" style={{ animationDelay: `${i * 50}ms` }}>
            <button onClick={() => onPick(s.prompt)} className="flex min-w-0 flex-1 flex-col gap-0.5 py-3 text-left sm:flex-row sm:items-baseline sm:gap-4">
              <span className="shrink-0 text-sm font-medium sm:w-28">{s.title}</span>
              <span className="text-sm text-muted-foreground transition-colors group-hover:text-foreground sm:truncate">{s.prompt}</span>
            </button>
            <button
              onClick={() => onFill(s.prompt)}
              className="ml-2 shrink-0 rounded-md px-2 py-1 text-xs text-muted-foreground opacity-0 transition hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
              title="Edit before asking"
            >
              Edit
            </button>
          </li>
        ))}
      </ul>
    </>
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
