'use client'

import { useFeature } from '@/lib/features'
import { useEffect, useState } from 'react'
import { Check, Copy, Eye, EyeOff, KeyRound, Loader2, LogIn, Unplug } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { API_BASE, createDeviceLink, getClientId, getMcpConnections, revokeMcpConnection } from '@/lib/api'
import { useAccount } from '@/lib/account'

type Client = { id: string; label: string; where: string; lang: 'bash' | 'json' | 'python'; snippet: (url: string, key: string) => string }

const CLIENTS: Client[] = [
  {
    id: 'claude-code',
    label: 'Claude Code',
    where: 'Run in a terminal',
    lang: 'bash',
    snippet: (url, key) => `claude mcp add --transport http documind ${url} \\\n  --header "Authorization: Bearer ${key}"`,
  },
  {
    id: 'cursor',
    label: 'Cursor',
    where: '~/.cursor/mcp.json',
    lang: 'json',
    snippet: (url, key) =>
      JSON.stringify({ mcpServers: { documind: { url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2),
  },
  {
    id: 'vscode',
    label: 'VS Code',
    where: '.vscode/mcp.json',
    lang: 'json',
    snippet: (url, key) =>
      JSON.stringify({ servers: { documind: { type: 'http', url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2),
  },
  {
    id: 'desktop',
    label: 'Claude Desktop',
    where: 'claude_desktop_config.json · runs a local copy of the backend',
    lang: 'json',
    snippet: (_url, key) =>
      JSON.stringify(
        {
          mcpServers: {
            documind: {
              command: '/path/to/documind-backend/venv/bin/python',
              args: ['-m', 'mcp_server'],
              cwd: '/path/to/documind-backend',
              env: { DOCUMIND_CLIENT_ID: key },
            },
          },
        },
        null,
        2,
      ),
  },
  {
    // the same key works for the REST API (interactive docs at /docs) and the Python SDK
    id: 'python',
    label: 'Python',
    where: 'pip install "git+https://github.com/cs-gitrp/documind-backend#subdirectory=sdk/python"',
    lang: 'python',
    snippet: (url, key) =>
      [
        'from documind_sdk import DocuMind',
        '',
        `dm = DocuMind(api_key="${key}", base_url="${url.replace(/\/mcp$/, '')}")`,
        'a = dm.ask("What are the key deadlines?")          # cited answer across your library',
        'print(a.text)',
        'table = dm.extract_table("extract the vendor, amount and due date from these invoices")',
        'open("table.csv", "w").write(table.csv)',
        'print(dm.research("how do these policies treat remote work?").markdown)',
      ].join('\n'),
  },
  {
    id: 'curl',
    label: 'REST',
    where: 'Any language · interactive docs at /docs on the server',
    lang: 'bash',
    snippet: (url, key) =>
      `curl -N ${url.replace(/\/mcp$/, '')}/api/chat/ \\\n  -H "X-Client-Id: ${key}" -H "Content-Type: application/json" \\\n  -d '{"query": "What are the key deadlines?", "mode": "auto"}'`,
  },
]

const CAPABILITIES: [string, string][] = [
  ['search_documents', 'Hybrid search; your assistant writes the answer from cited passages'],
  ['verify_answer', 'Fact-checks any answer claim by claim, with verbatim quotes'],
  ['ask', 'A finished answer from the DocuMind agent, with progress as it works'],
  ['get_passage', 'Reads around a passage for context'],
  ['extract_table', 'One cited row per document, as CSV too: "the vendor and amount from these invoices"'],
  ['research', 'A plan researched across your documents (and the web) into a cited report'],
  ['get_brief', 'A document’s cited summary, key numbers, outline and glossary'],
  ['get_actions', 'Deadlines, obligations and to-dos, each with its passage'],
  ['map_document', 'A document’s main ideas and how they connect, with pages'],
]

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        } catch {
          toast.error('Could not copy. Select the text and copy it manually.')
        }
      }}
      aria-label={label}
      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-[13.5px] text-muted-foreground transition hover:border-ink/25 hover:text-foreground"
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {done ? 'Copied' : 'Copy'}
    </button>
  )
}

/** Assistants that signed in through DocuMind (Claude.ai, ChatGPT…), each with Disconnect. */
function SignedInAssistants() {
  const [list, setList] = useState<{ id: string; name: string; connected_at: string; last_used_at: string | null }[] | null>(null)
  const load = () => getMcpConnections().then((r) => setList(r.connections)).catch(() => setList([]))
  useEffect(() => {
    load()
  }, [])
  if (!list?.length) return null
  return (
    <ul className="divide-y divide-border border-t border-border">
      {list.map((c) => (
        <li key={c.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
          <span className="size-2 shrink-0 rounded-full bg-success" />
          <span className="min-w-0 flex-1 truncate">
            {c.name}
            <span className="ml-2 text-[13.5px] text-muted-foreground">
              {c.last_used_at ? `used ${new Date(c.last_used_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : `connected ${new Date(c.connected_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}
            </span>
          </span>
          <button
            type="button"
            onClick={async () => {
              try {
                await revokeMcpConnection(c.id)
                toast.success(`${c.name} disconnected`)
                load()
              } catch (e) {
                toast.error('Could not disconnect', { description: e instanceof Error ? e.message : undefined })
              }
            }}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-[13.5px] text-muted-foreground transition hover:border-destructive/40 hover:text-destructive"
          >
            <Unplug className="size-3.5" /> Disconnect
          </button>
        </li>
      ))}
    </ul>
  )
}

export function ConnectAssistant() {
  const [key, setKey] = useState('')
  const [reveal, setReveal] = useState(false)
  const [active, setActive] = useState(CLIENTS[0].id)
  const [creating, setCreating] = useState(false)
  // A1: signed in, the assistant gets its own revocable key for the account (shown once); anonymous, the browser's id.
  const signedIn = useAccount().status === 'signed_in'
  const inside = useFeature('assistant_sign_in') // adding DocuMind from inside Claude or ChatGPT: until it's set up, on its way
  useEffect(() => setKey(signedIn ? '' : getClientId()), [signedIn])

  const createKey = async () => {
    setCreating(true)
    try {
      const link = await createDeviceLink('assistant')
      setKey(link.key)
      setReveal(true)
    } catch (e) {
      toast.error('Could not create a key', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setCreating(false)
    }
  }

  const url = `${API_BASE.replace(/\/$/, '')}/mcp`
  const client = CLIENTS.find((c) => c.id === active) ?? CLIENTS[0]
  const masked = key ? `${key.slice(0, 4)}${'•'.repeat(8)}${key.slice(-4)}` : signedIn ? '<your access key>' : '…'
  const shown = client.snippet(url, reveal ? key : masked)

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
        <div className="flex gap-3 px-4 py-3.5">
          <LogIn className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium">Claude.ai, ChatGPT and other apps that sign in</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">
              Add a custom connector with the server URL below. The app opens DocuMind to ask your OK, so there’s no key to copy.
            </p>
          </div>
          <CopyButton text={`${API_BASE.replace(/\/$/, '')}/mcp`} label="Copy server URL for sign-in" />
        </div>
        {!inside && <p className="border-t border-border px-4 py-2.5 text-[13px] text-muted-foreground">Planned: we’re setting this one up. Until then, the key below works today.</p>}
        <SignedInAssistants />
      </div>

      <p className="text-[13.5px] font-medium text-muted-foreground">Or with a key (Claude Code, Cursor, VS Code)</p>
      <div className="divide-y divide-border rounded-2xl border border-border bg-card shadow-soft">
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="w-20 shrink-0 text-[13.5px] text-muted-foreground">Server</span>
          <code className="min-w-0 flex-1 truncate font-mono text-[13.5px]">{url}</code>
          <CopyButton text={url} label="Copy server URL" />
        </div>
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="w-20 shrink-0 text-[13.5px] text-muted-foreground">Access key</span>
          {signedIn && !key ? (
            <>
              <span className="min-w-0 flex-1 text-[13.5px] text-muted-foreground">Create a key for your account’s library</span>
              <button
                type="button"
                onClick={createKey}
                disabled={creating}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-[13.5px] font-medium transition hover:border-ink/25 disabled:opacity-50"
              >
                {creating ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
                Create key
              </button>
            </>
          ) : (
            <>
          <code className="min-w-0 flex-1 truncate font-mono text-[13.5px]">{reveal ? key : masked}</code>
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            aria-label={reveal ? 'Hide access key' : 'Show access key'}
            className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            {reveal ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </button>
          <CopyButton text={key} label="Copy access key" />
            </>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
        <div role="tablist" aria-label="AI assistant" className="flex gap-1 overflow-x-auto border-b border-border p-1.5">
          {CLIENTS.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={c.id === active}
              onClick={() => setActive(c.id)}
              className={cn(
                'shrink-0 rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition',
                c.id === active ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <span className="truncate font-mono text-[12.5px] text-muted-foreground">{client.where}</span>
          {key && <CopyButton text={client.snippet(url, key)} label={`Copy ${client.label} setup`} />}
        </div>
        <pre className="overflow-x-auto px-4 pb-4 pt-2 font-mono text-[13.5px] leading-relaxed text-foreground">
          <code>{shown}</code>
        </pre>
      </div>

      <ul className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
        {CAPABILITIES.map(([name, what]) => (
          <li key={name} className="text-[13.5px] leading-relaxed text-muted-foreground">
            <code className="font-mono text-foreground">{name}</code> · {what}
          </li>
        ))}
      </ul>

      <p className="text-[13.5px] leading-relaxed text-muted-foreground">
        {signedIn
          ? 'The key opens your account’s library and is shown only once, so copy it now. Turn it off any time under Account. '
          : 'The access key is this browser’s library id. '}
        Anyone who has it can search and read your documents, so treat it like a password. All tools are read-only: an
        assistant can never upload, change or delete anything.
      </p>
    </div>
  )
}
