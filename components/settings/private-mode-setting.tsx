'use client'

import { useEffect, useState } from 'react'
import { Check, Loader2, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import {
  PRIVATE_MODELS,
  deleteCachedModel,
  isModelCached,
  isPrivateMode,
  loadEngine,
  onPrivateModeChange,
  privateModel,
  setPrivateMode,
  setPrivateModel,
  webgpuStatus,
} from '@/lib/private-llm'

/** Private mode: answers written by a model running in this browser (lib/private-llm.ts). */
export function PrivateModeSetting() {
  const [on, setOn] = useState(false)
  const [model, setModel] = useState<string>(PRIVATE_MODELS[0].id)
  const [gpu, setGpu] = useState<{ ok: boolean; reason?: string } | null>(null)
  const [cached, setCached] = useState<boolean | null>(null)
  const [loading, setLoading] = useState<number | null>(null)

  useEffect(() => {
    const sync = () => {
      setOn(isPrivateMode())
      setModel(privateModel())
    }
    sync()
    webgpuStatus().then(setGpu)
    return onPrivateModeChange(sync)
  }, [])

  useEffect(() => {
    setCached(null)
    isModelCached().then(setCached)
  }, [model])

  const download = async () => {
    setLoading(0)
    try {
      await loadEngine(({ progress }) => setLoading(progress))
      setCached(true)
      toast.success('The private model is ready on this device')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'The model could not load.')
    } finally {
      setLoading(null)
    }
  }

  const remove = async () => {
    await deleteCachedModel()
    setCached(false)
    toast.success('Downloaded models removed from this browser')
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-6 rounded-lg border border-border p-4">
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            <Lock className="size-4 text-muted-foreground" /> Answer on this device
          </p>
          <p className="text-[13.5px] leading-relaxed text-muted-foreground">
            The answer is written by a model running in your browser, on your GPU. No outside AI service sees your question
            or the answer. DocuMind’s server still searches your documents for the passages (it saves nothing from these
            chats), and the first answer downloads the model once. Answers are slower and simpler than DocuMind’s usual
            models; diagrams, the agent and web lookups aren’t available.
          </p>
          {gpu && !gpu.ok && <p className="text-[13.5px] text-amber-600 dark:text-amber-400">{gpu.reason}</p>}
        </div>
        <button
          role="switch"
          aria-checked={on}
          aria-label="Answer on this device"
          disabled={gpu !== null && !gpu.ok && !on}
          onClick={() => setPrivateMode(!on)}
          className={cn(
            'relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-40',
            on ? 'bg-ink' : 'bg-muted-foreground/30',
          )}
        >
          <span className={cn('inline-block size-4 rounded-full bg-background shadow-soft transition-transform', on ? 'translate-x-[18px]' : 'translate-x-0.5')} />
        </button>
      </div>

      {on && (
        <div className="rounded-lg border border-border p-4">
          <p className="mb-2 text-[13.5px] font-medium text-muted-foreground">Model</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {PRIVATE_MODELS.map((m) => (
              <button
                key={m.id}
                onClick={() => setPrivateModel(m.id)}
                className={cn(
                  'rounded-lg border p-3 text-left transition-colors',
                  model === m.id ? 'border-ink bg-muted/40' : 'border-border hover:bg-muted/30',
                )}
              >
                <span className="flex items-center justify-between text-sm font-medium">
                  {m.label} {model === m.id && <Check className="size-4" />}
                </span>
                <span className="block text-[13.5px] text-muted-foreground">
                  {m.size} · {m.note}
                </span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-[13.5px] text-muted-foreground">
            {loading !== null ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="size-3.5 animate-spin" /> Downloading and loading · {Math.round(loading * 100)}%
              </span>
            ) : cached ? (
              <>
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <Check className="size-3.5" /> Downloaded to this browser
                </span>
                <button onClick={remove} className="underline-offset-2 hover:text-foreground hover:underline">
                  Remove downloaded models
                </button>
              </>
            ) : (
              <button
                onClick={download}
                disabled={gpu !== null && !gpu.ok}
                className="inline-flex h-8 items-center rounded-lg border border-border px-3 font-medium text-foreground hover:bg-muted disabled:opacity-50"
              >
                Download now
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
