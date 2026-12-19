'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, Blocks, Check, Monitor, Moon, RotateCcw, Sun } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { useTheme, type Theme } from '@/lib/theme'
import { useWorkspace } from '@/lib/workspace'
import { clearStorage, getSettings, updateSettings } from '@/lib/api'
import type { RagSettings } from '@/lib/types'
import { PageHeader } from '@/components/shared/brand'
import { useConfirm } from '@/components/shared/confirm'
import { ConnectAssistant } from '@/components/settings/connect-assistant'
import { VoiceSetting } from '@/components/settings/voice-setting'
import { ReadingLevelSetting } from '@/components/settings/reading-level-setting'
import { WebLookupSetting } from '@/components/settings/web-lookup-setting'
import { ExtensionPairing } from '@/components/settings/extension-pairing'
import { TelegramLink, useTelegram } from '@/components/settings/telegram-link'
import { PrivateModeSetting } from '@/components/settings/private-mode-setting'
import { AccountSection } from '@/components/settings/account-section'
import { useAccount } from '@/lib/account'
import { useFeature } from '@/lib/features'

const DEFAULTS: RagSettings = { temperature: 0.3, chunk_size: 1024, chunk_overlap: 128, response_mode: 'balanced' }

const MODES: { id: RagSettings['response_mode']; label: string; sample: string }[] = [
  { id: 'concise', label: 'Concise', sample: 'Two or three sentences. The answer, nothing more.' },
  { id: 'balanced', label: 'Balanced', sample: 'A clear answer with the key supporting points.' },
  { id: 'detailed', label: 'Detailed', sample: 'Comprehensive: every relevant detail the passages contain.' },
]

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t border-border py-8 first:border-t-0 first:pt-0 md:grid-cols-[240px_1fr] md:gap-10">
      <div>
        <h2 className="text-sm font-medium">{title}</h2>
        {description && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  marks,
  help,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
  format: (v: number) => string
  marks?: [string, string, string]
  help?: string
}) {
  const fill = ((value - min) / (max - min)) * 100
  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between">
        <label className="text-sm font-medium">{label}</label>
        <span className="rounded-md bg-surface-2 px-2 py-0.5 font-mono text-xs text-foreground">{format(value)}</span>
      </div>
      <input
        type="range"
        className="range w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${fill}%` } as React.CSSProperties}
        aria-label={label}
      />
      {marks && (
        <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
          {marks.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
      )}
      {help && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{help}</p>}
    </div>
  )
}

/** Shows how chunk size and overlap carve up text. */
function ChunkPreview({ size, overlap }: { size: number; overlap: number }) {
  const total = 4096
  const stride = Math.max(1, size - overlap)
  const chunks: { start: number; len: number }[] = []
  for (let s = 0; s < total && chunks.length < 12; s += stride) chunks.push({ start: s, len: Math.min(size, total - s) })
  return (
    <div className="rounded-xl border border-border bg-surface/60 p-4">
      <div className="mb-3 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>How a 4,096-character passage is split</span>
        <span className="tabular-nums">{chunks.length}{chunks.length === 12 ? '+' : ''} chunks</span>
      </div>
      <div className="relative space-y-1">
        {chunks.map((c, i) => (
          <div key={i} className="relative h-2.5">
            <div
              className="absolute h-full rounded-full bg-ink/55 transition-all duration-300"
              style={{ left: `${(c.start / total) * 100}%`, width: `${(c.len / total) * 100}%`, opacity: 0.55 + (i % 2) * 0.35 }}
            />
            {i > 0 && overlap > 0 && (
              <div
                className="absolute h-full rounded-full bg-highlight transition-all duration-300"
                style={{ left: `${(c.start / total) * 100}%`, width: `${(Math.min(overlap, c.len) / total) * 100}%` }}
              />
            )}
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-4 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-ink/55" /> chunk
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-highlight" /> shared with previous chunk
        </span>
      </div>
    </div>
  )
}

/** Save/discard shown in the page flow, right under the section that changed. */
function SaveRow({ show, saving, onSave, onDiscard }: { show: boolean; saving: boolean; onSave: () => void; onDiscard: () => void }) {
  return (
    <div
      className={cn(
        'grid transition-[grid-template-rows,opacity,margin] duration-300 ease-[var(--ease-out-expo)]',
        show ? 'mt-6 grid-rows-[1fr] opacity-100' : 'mt-0 grid-rows-[0fr] opacity-0',
      )}
      aria-hidden={!show}
    >
      <div className="overflow-hidden">
        <div className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2.5" role="status">
          <span className="size-1.5 shrink-0 rounded-full bg-warning" />
          <p className="flex-1 text-sm text-muted-foreground">Unsaved changes</p>
          <button
            onClick={onDiscard}
            tabIndex={show ? 0 : -1}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <RotateCcw className="size-3.5" /> Discard
          </button>
          <button
            onClick={onSave}
            disabled={saving}
            tabIndex={show ? 0 : -1}
            className="inline-flex h-8 items-center rounded-md bg-ink px-3.5 text-sm font-medium text-ink-foreground transition hover:bg-ink/85 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function SettingsPage() {
  const readingLevelOn = useFeature('reading_level')
  const webLookupOn = useFeature('web_lookup')
  const pairingOn = useFeature('pairing')
  const accountsOn = useFeature('accounts')
  const connectorsOn = useFeature('connectors')
  const telegram = useTelegram()
  const privateOn = useFeature('private_mode')
  const account = useAccount()
  const { theme, setTheme } = useTheme()
  const { storage, refresh } = useWorkspace()
  const confirm = useConfirm()
  const [saved, setSaved] = useState<RagSettings | null>(null)
  const [draft, setDraft] = useState<RagSettings>(DEFAULTS)
  const [saving, setSaving] = useState(false)
  const [clearing, setClearing] = useState(false)

  useEffect(() => {
    getSettings()
      .then((s) => {
        const mode = (['concise', 'balanced', 'detailed'] as const).includes(s.response_mode) ? s.response_mode : 'balanced'
        const v = { ...DEFAULTS, ...s, response_mode: mode }
        setSaved(v)
        setDraft(v)
      })
      .catch(() => toast.error('Could not load settings'))
  }, [])

  const styleDirty = !!saved && (saved.temperature !== draft.temperature || saved.response_mode !== draft.response_mode)
  const chunkDirty = !!saved && (saved.chunk_size !== draft.chunk_size || saved.chunk_overlap !== draft.chunk_overlap)
  const discard = () => saved && setDraft(saved)
  const set = <K extends keyof RagSettings>(k: K, v: RagSettings[K]) => setDraft((d) => ({ ...d, [k]: v }))

  const save = async () => {
    setSaving(true)
    try {
      await updateSettings({
        temperature: draft.temperature,
        chunk_size: draft.chunk_size,
        chunk_overlap: draft.chunk_overlap,
        response_mode: draft.response_mode,
      })
      const chunkingChanged = saved && (saved.chunk_size !== draft.chunk_size || saved.chunk_overlap !== draft.chunk_overlap)
      setSaved(draft)
      toast.success('Settings saved', {
        description: chunkingChanged ? 'New chunking applies to documents you upload from now on.' : undefined,
      })
    } catch {
      toast.error('Could not save settings')
    } finally {
      setSaving(false)
    }
  }

  const wipe = async () => {
    const ok = await confirm({
      title: 'Delete all your documents?',
      description: 'Every document you uploaded and its search index will be permanently removed. This cannot be undone.',
      confirmLabel: 'Delete everything',
      destructive: true,
    })
    if (!ok) return
    setClearing(true)
    try {
      await clearStorage()
      await refresh()
      toast.success('All documents removed')
    } catch {
      toast.error('Could not clear storage')
    } finally {
      setClearing(false)
    }
  }

  const THEMES: { id: Theme; label: string; icon: typeof Sun }[] = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ]

  const usedPct = storage ? Math.min(100, (storage.total_mb / (storage.max_mb || 100)) * 100) : 0
  const tempLabel = draft.temperature <= 0.3 ? 'Precise' : draft.temperature <= 0.8 ? 'Balanced' : 'Creative'

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 pb-16 sm:px-6 lg:px-10">
      <PageHeader eyebrow="Settings" title="Make it *yours*" description="Tune how DocuMind retrieves and writes, and how it looks." className="mb-10" />

      {accountsOn && account.status !== 'off' && (
        <Section title="Account" description="Optional. Keeps your library on every device you sign in on.">
          <div id="account" className="scroll-mt-24">
            <AccountSection />
          </div>
        </Section>
      )}

      <Section title="Appearance" description="Follows your system by default.">
        <div className="grid grid-cols-3 gap-3">
          {THEMES.map((t) => (
            <button
              key={t.id}
              onClick={() => setTheme(t.id)}
              aria-pressed={theme === t.id}
              className={cn(
                'group overflow-hidden rounded-xl border bg-card text-left shadow-soft transition-all',
                theme === t.id ? 'border-ink/60 ring-3 ring-ink/8' : 'border-border hover:border-ink/25',
              )}
            >
              <div
                className={cn(
                  'flex h-20 gap-1.5 p-2.5',
                  t.id === 'light' && 'bg-[#f5f2ec]',
                  t.id === 'dark' && 'bg-[#1d1c1a]',
                  t.id === 'system' && 'bg-linear-to-r from-[#f5f2ec] from-50% to-[#1d1c1a] to-50%',
                )}
              >
                <div className={cn('w-1/4 rounded-md', t.id === 'dark' ? 'bg-white/10' : 'bg-black/5')} />
                <div className="flex flex-1 flex-col gap-1.5">
                  <div className={cn('h-2 w-2/3 rounded-full', t.id === 'dark' ? 'bg-white/25' : 'bg-black/15')} />
                  <div className="h-2 w-1/2 rounded-full bg-[#e2552b]/80" />
                  <div className={cn('mt-auto h-4 rounded-md', t.id === 'dark' ? 'bg-white/10' : 'bg-white shadow-sm')} />
                </div>
              </div>
              <div className="flex items-center gap-2 px-3 py-2.5 text-sm">
                <t.icon className="size-4 text-muted-foreground" />
                {t.label}
                {theme === t.id && <Check className="ml-auto size-4" />}
              </div>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Answer style" description="How much the model writes. Retrieval is the same in every mode.">
        <div className="grid gap-2 sm:grid-cols-3">
          {MODES.map((m) => (
            <button
              key={m.id}
              onClick={() => set('response_mode', m.id)}
              aria-pressed={draft.response_mode === m.id}
              className={cn(
                'rounded-xl border bg-card p-4 text-left shadow-soft transition-all',
                draft.response_mode === m.id ? 'border-ink/60 ring-3 ring-ink/8' : 'border-border hover:border-ink/25',
              )}
            >
              <span className="flex h-5 items-center justify-between text-sm font-medium">
                {m.label}
                {draft.response_mode === m.id && <Check className="size-4" />}
              </span>
              <span className="mt-1.5 block text-xs leading-relaxed text-muted-foreground">{m.sample}</span>
            </button>
          ))}
        </div>
        <div className="mt-6">
          <Slider
            label={`Temperature · ${tempLabel}`}
            value={draft.temperature}
            min={0}
            max={1.5}
            step={0.05}
            onChange={(v) => set('temperature', v)}
            format={(v) => v.toFixed(2)}
            marks={['Precise', 'Balanced', 'Creative']}
            help="Lower keeps answers tightly tied to the passages. For document Q&A, 0.2 to 0.4 works best."
          />
        </div>
        <SaveRow show={styleDirty} saving={saving} onSave={save} onDiscard={discard} />
      </Section>

      {readingLevelOn && (
        <Section
          title="Reading level"
          description="How answers are written. The facts and citations are the same at every level. Saved in this browser."
        >
          <ReadingLevelSetting />
        </Section>
      )}

      {webLookupOn && (
        <Section title="Beyond your document" description="What happens when a question goes past what the document says. Saved in this browser.">
          <WebLookupSetting />
        </Section>
      )}

      {connectorsOn ? (
        <Section title="Apps and assistants" description="Notion, the browser extension and AI assistants now live together.">
          <Link
            href="/connectors"
            className="group flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-soft transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-raised"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <Blocks className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">Open Connectors</span>
              <span className="block text-xs text-muted-foreground">Connect Notion, pair the extension, or create a key for Claude, Cursor or VS Code.</span>
            </span>
            <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Link>
        </Section>
      ) : (
        pairingOn && (
          <Section title="Browser extension" description="Ask about the page you're on without leaving it.">
            <ExtensionPairing />
          </Section>
        )
      )}

      {privateOn && (
        <Section title="Private mode" description="Keep questions and answers away from every outside AI service.">
          <PrivateModeSetting />
        </Section>
      )}

      {telegram.status?.enabled && (
        <Section title="Telegram" description="Your library in your pocket: ask by message or voice note.">
          <TelegramLink status={telegram.status} refresh={telegram.refresh} />
        </Section>
      )}

      <Section title="Voice" description="How answers to spoken questions are read aloud. Saved in this browser.">
        <VoiceSetting />
      </Section>

      <Section
        title="Chunking"
        description="How documents are split before embedding. Applies to documents uploaded after you save."
      >
        <div className="space-y-6">
          <Slider
            label="Chunk size"
            value={draft.chunk_size}
            min={256}
            max={2048}
            step={128}
            onChange={(v) => set('chunk_size', Math.max(v, draft.chunk_overlap + 128))}
            format={(v) => `${v} chars`}
            marks={['Precise', '', 'More context']}
          />
          <Slider
            label="Overlap"
            value={draft.chunk_overlap}
            min={0}
            max={512}
            step={32}
            onChange={(v) => set('chunk_overlap', Math.min(v, draft.chunk_size - 128))}
            format={(v) => `${v} chars`}
            help="Shared text between neighbouring chunks, so a sentence that straddles a boundary is never lost."
          />
          <ChunkPreview size={draft.chunk_size} overlap={draft.chunk_overlap} />
          <p className="text-xs text-muted-foreground">These settings are shared by everyone using this DocuMind server.</p>
        </div>
        <SaveRow show={chunkDirty} saving={saving} onSave={save} onDiscard={discard} />
      </Section>

      {!connectorsOn && (
        <Section
          title="Connect an AI assistant"
          description="Use your library from Claude, Cursor or VS Code over the Model Context Protocol. Your assistant searches, cites and fact-checks against these documents."
        >
          <ConnectAssistant />
        </Section>
      )}

      <Section title="Storage" description="Space used by your uploaded files and their indexes.">
        <div className="rounded-xl border border-border bg-card p-5 shadow-soft">
          <div className="flex items-baseline justify-between">
            <p className="text-2xl font-semibold tabular-nums tracking-tight">
              {storage?.total_mb.toFixed(1) ?? '·'} <span className="text-sm font-normal text-muted-foreground">MB of {storage?.max_mb ?? 100} MB</span>
            </p>
            <span className="text-xs text-muted-foreground">{usedPct.toFixed(0)}%</span>
          </div>
          <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-ink transition-[width] duration-700" style={{ width: `${storage ? (storage.documents_mb / storage.max_mb) * 100 : 0}%` }} />
            <div className="h-full bg-muted-foreground/45 transition-[width] duration-700" style={{ width: `${storage ? (storage.index_mb / storage.max_mb) * 100 : 0}%` }} />
          </div>
          <div className="mt-3 flex gap-5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-ink" /> Files {storage?.documents_mb.toFixed(1) ?? 0} MB
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-muted-foreground/45" /> Indexes {storage?.index_mb.toFixed(1) ?? 0} MB
            </span>
          </div>
        </div>
      </Section>

      <Section title="Danger zone">
        <div className="flex flex-col gap-4 rounded-xl border border-destructive/25 bg-destructive/[0.03] p-5 sm:flex-row sm:items-center">
          <AlertTriangle className="size-5 shrink-0 text-destructive" />
          <div className="flex-1">
            <p className="text-sm font-medium">Delete all documents</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Removes every file you uploaded and its index. Conversations stay in History.</p>
          </div>
          <button
            onClick={wipe}
            disabled={clearing}
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-destructive/30 px-4 text-sm font-medium text-destructive transition hover:bg-destructive hover:text-white disabled:opacity-50"
          >
            {clearing ? 'Deleting…' : 'Delete all'}
          </button>
        </div>
      </Section>

    </div>
  )
}
