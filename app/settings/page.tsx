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
import { MarkerRow } from '@/components/shared/marker'
import { Page, PageTitle } from '@/components/shared/page'
import { Rise } from '@/components/shared/rise'
import { Spy } from '@/components/shared/spy'
import { useConfirm } from '@/components/shared/confirm'
import { ConnectAssistant } from '@/components/settings/connect-assistant'
import { VoiceSetting } from '@/components/settings/voice-setting'
import { ReadingLevelSetting } from '@/components/settings/reading-level-setting'
import { WebLookupSetting } from '@/components/settings/web-lookup-setting'
import { ExtensionPairing } from '@/components/settings/extension-pairing'
import { TelegramLink, useTelegram } from '@/components/settings/telegram-link'
import { PrivateModeSetting } from '@/components/settings/private-mode-setting'
import { AccountSection } from '@/components/settings/account-section'
import { CursorSetting } from '@/components/settings/cursor-setting'
import { useAccount } from '@/lib/account'
import { useFeature } from '@/lib/features'

const DEFAULTS: RagSettings = { temperature: 0.3, chunk_size: 1024, chunk_overlap: 128, response_mode: 'balanced' }

const GROUPS = [
  ['answers', 'Answers'],
  ['look', 'Look'],
  ['voice', 'Voice and privacy'],
  ['you', 'You and your apps'],
  ['machine', 'Under the hood'],
] as const

const MODES: { id: RagSettings['response_mode']; label: string; sample: string }[] = [
  { id: 'concise', label: 'Concise', sample: 'Two or three sentences. The answer, nothing more.' },
  { id: 'balanced', label: 'Balanced', sample: 'A clear answer with the key supporting points.' },
  { id: 'detailed', label: 'Detailed', sample: 'Comprehensive: every relevant detail the passages contain.' },
]

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-border py-9 [h2+&]:border-t-0 [h2+&]:pt-0">
      <h3 className="text-[19px] font-medium tracking-[-0.015em]">{title}</h3>
      {description && <p className="mt-1.5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">{description}</p>}
      <div className="mt-6 min-w-0">{children}</div>
    </section>
  )
}

/** A group of settings, under its own heading. */
function Group({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div id={id} className="scroll-mt-10 pb-16">
      <h2 className="mb-7 font-display text-[clamp(1.8rem,1.2rem+1.6vw,2.7rem)]">
        <Rise text={title} />
      </h2>
      {children}
    </div>
  )
}

const ASKED = 'Can we leave the lease early?'
const ANSWERS: Record<RagSettings['response_mode'], React.ReactNode[]> = {
  concise: [<>Yes, with 45 days of written notice <b>1</b>.</>],
  balanced: [
    <>Yes. Either side can end the lease by giving 45 days of written notice <b>1</b>.</>,
    <>You’d get the deposit back within 21 days, less any damage beyond fair wear <b>1</b>.</>,
  ],
  detailed: [
    <>Yes. Either side can end the lease early by giving 45 days of written notice <b>1</b>. That is longer than the 30 days in last year’s lease <b>2</b>.</>,
    <>The deposit, equal to two months of rent, comes back within 21 days of leaving, less the cost of damage beyond fair wear <b>1</b>.</>,
    <>Rent stays due until the notice runs out, on the first working day of each month, with a 5 percent fee after ten days <b>1</b>.</>,
  ],
}

/** What the choices beside it do to an answer. */
function Sample({ mode, temperature }: { mode: RagSettings['response_mode']; temperature: number }) {
  return (
    <div className="sheet rounded-[4px] p-7 shadow-float sm:p-9" aria-live="polite">
      <p className="text-[13px] text-muted-foreground">A sample answer</p>
      <p className="mt-3 font-display text-[1.6rem]">{ASKED}</p>
      <div key={mode} className="mt-5 space-y-3 text-[15.5px] leading-[1.65] [&_b]:mx-0.5 [&_b]:inline-flex [&_b]:h-[18px] [&_b]:min-w-[18px] [&_b]:items-center [&_b]:justify-center [&_b]:rounded-[4px] [&_b]:bg-highlight [&_b]:font-mono [&_b]:text-[10.5px] [&_b]:font-semibold">
        {ANSWERS[mode].map((t, i) => (
          <p key={i} className="stagger-in" style={{ ['--i' as string]: i * 3 }}>
            {t}
          </p>
        ))}
      </div>
      <p className="mt-6 border-t border-border pt-4 text-[14px] text-muted-foreground">
        {temperature <= 0.3 ? 'It keeps close to the words on the page.' : temperature <= 0.8 ? 'It puts things in its own words.' : 'It writes freely, and may wander from the page.'}
      </p>
    </div>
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
        <label className="text-[15px] font-medium">{label}</label>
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

/** Shows how the length and overlap carve up text. */
function ChunkPreview({ size, overlap }: { size: number; overlap: number }) {
  const total = 4096
  const stride = Math.max(1, size - overlap)
  const chunks: { start: number; len: number }[] = []
  for (let s = 0; s < total && chunks.length < 12; s += stride) chunks.push({ start: s, len: Math.min(size, total - s) })
  return (
    <div className="rounded-xl border border-border bg-surface/60 p-4">
      <div className="mb-3 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>How 4,096 characters are cut</span>
        <span className="tabular-nums">{chunks.length}{chunks.length === 12 ? '+' : ''} passages</span>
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
          <span className="size-2 rounded-full bg-ink/55" /> passage
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-highlight" /> shared with the one before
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

  // "Sign in" elsewhere links to #account, which only exists once the server has said accounts are on
  const hasAccount = accountsOn && account.status !== 'off'
  useEffect(() => {
    if (hasAccount && window.location.hash === '#account') document.getElementById('account')?.scrollIntoView({ block: 'center' })
  }, [hasAccount])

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
    <Page>
      <PageTitle title={'Make it *yours*'}>How DocuMind answers, what it may see, and how it looks.</PageTitle>
      <div className="mt-14 grid grid-cols-[minmax(0,1fr)] gap-x-20 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <div className="spy-row -mx-5 mb-8 overflow-x-auto px-5 py-3 scrollbar-none lg:hidden">
          <Spy items={GROUPS} label="Settings" />
        </div>
        <div className="hidden lg:block">
          <div className="sticky top-10">
            <Spy items={GROUPS} vertical label="Settings" />
          </div>
        </div>
        <div className="min-w-0 max-w-4xl xl:max-w-none">
          <Group id="answers" title="Answers">
      <div className="grid items-start gap-x-12 gap-y-8 pb-9 xl:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <div>
          <h3 className="text-[19px] font-medium tracking-[-0.015em]">How much it writes</h3>
          <p className="mt-1.5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">It looks in the same places either way.</p>
          <MarkerRow role="radiogroup" aria-label="How much it writes" className="-mx-3 mt-5 flex">
            {MODES.map((m) => (
              <button
                key={m.id}
                role="radio"
                aria-checked={draft.response_mode === m.id}
                onClick={() => set('response_mode', m.id)}
                className={cn('rounded-md px-3 py-1 text-[17px] transition-colors', draft.response_mode === m.id ? 'font-medium' : 'text-muted-foreground hover:text-foreground')}
              >
                {m.label}
              </button>
            ))}
          </MarkerRow>
          <p className="mt-2 text-[14px] text-muted-foreground">{MODES.find((m) => m.id === draft.response_mode)?.sample}</p>
          <div className="mt-9">
            <Slider
              label={`Freedom: ${tempLabel.toLowerCase()}`}
              value={draft.temperature}
              min={0}
              max={1.5}
              step={0.05}
              onChange={(v) => set('temperature', v)}
              format={(v) => v.toFixed(2)}
              marks={['Precise', 'Balanced', 'Creative']}
              help="Lower keeps answers tied to the page. For asking about documents, 0.2 to 0.4 works best."
            />
          </div>
          <SaveRow show={styleDirty} saving={saving} onSave={save} onDiscard={discard} />
        </div>
        <Sample mode={draft.response_mode} temperature={draft.temperature} />
      </div>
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
          </Group>
          <Group id="look" title="Look">
      <Section title="Paper or ink" description="Follows your system unless you choose.">
        <div className="grid grid-cols-3 gap-3">
          {THEMES.map((t) => (
            <button
              key={t.id}
              onClick={(e) => setTheme(t.id, { x: e.clientX, y: e.clientY })}
              aria-pressed={theme === t.id}
              className={cn(
                'group overflow-hidden rounded-2xl border bg-card text-left transition-[transform,border-color,box-shadow] duration-300 ease-[var(--ease-out-expo)] hover:-translate-y-1 hover:shadow-raised',
                theme === t.id ? 'border-brand ring-2 ring-brand/25' : 'border-border',
              )}
            >
              <div
                className={cn(
                  'flex h-32 gap-2 p-4 sm:h-40',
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
              <div className="flex items-center gap-2.5 px-4 py-3.5 text-[15px]">
                <t.icon className="size-4 text-muted-foreground" />
                {t.label}
                {theme === t.id && <Check className="ml-auto size-4" />}
              </div>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Cursor" description="DocuMind's own, in the colours of the page, or the one your computer uses. Saved in this browser.">
        <CursorSetting />
      </Section>
          </Group>
          <Group id="voice" title="Voice and privacy">
      <Section title="Voice" description="How answers to spoken questions are read aloud. Saved in this browser.">
        <VoiceSetting />
      </Section>
      {privateOn && (
        <Section title="Private mode" description="Keep questions and answers away from every outside AI service.">
          <PrivateModeSetting />
        </Section>
      )}
          </Group>
          <Group id="you" title="You and your apps">
      {hasAccount && (
        <Section title="Account" description="Optional. The same library on every device you sign in on.">
          <div id="account" className="scroll-mt-24">
            <AccountSection />
          </div>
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
              <span className="block text-xs text-muted-foreground">Connect Notion, pair the extension, or create a key for Claude Code, Cursor or VS Code.</span>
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
      {telegram.status?.enabled && (
        <Section title="Telegram" description="Your library in your pocket: ask by message or voice note.">
          <TelegramLink status={telegram.status} refresh={telegram.refresh} />
        </Section>
      )}
      {!connectorsOn && (
        <Section
          title="Connect an AI assistant"
          description="Use your library from Claude, Cursor or VS Code over the Model Context Protocol. Your assistant searches, cites and fact-checks against these documents."
        >
          <ConnectAssistant />
        </Section>
      )}
          </Group>
          <Group id="machine" title="Under the hood">
      <Section
        title="How documents are cut up"
        description="Each one is cut into passages so the right one can be found. This applies to documents you add after saving."
      >
        <div className="space-y-6">
          <Slider
            label="Length of a passage"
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
            help="Words shared by neighbours, so a sentence on the edge is never lost."
          />
          <ChunkPreview size={draft.chunk_size} overlap={draft.chunk_overlap} />
          <p className="text-xs text-muted-foreground">These are yours: they change nothing for anyone else.</p>
        </div>
        <SaveRow show={chunkDirty} saving={saving} onSave={save} onDiscard={discard} />
      </Section>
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
      <Section title="Start over">
        <div className="flex flex-col gap-4 rounded-xl border border-destructive/25 bg-destructive/[0.03] p-5 sm:flex-row sm:items-center">
          <AlertTriangle className="size-5 shrink-0 text-destructive" />
          <div className="flex-1">
            <p className="text-sm font-medium">Delete all documents</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Removes every file you uploaded, and everything made from it. Conversations stay in History.</p>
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
          </Group>
        </div>
      </div>
    </Page>
  )
}
