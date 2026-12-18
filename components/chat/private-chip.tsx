'use client'

import { useEffect, useState } from 'react'
import { Lock, X } from 'lucide-react'
import { isPrivateMode, modelLabel, onPrivateModeChange, privateModel, setPrivateMode } from '@/lib/private-llm'

/** Shown in the composer while private mode is on: answers come from the model in this browser. Click to turn off. */
export function PrivateChip() {
  const [on, setOn] = useState(false)
  const [model, setModel] = useState('')
  useEffect(() => {
    const sync = () => {
      setOn(isPrivateMode())
      setModel(modelLabel(privateModel()))
    }
    sync()
    return onPrivateModeChange(sync)
  }, [])
  if (!on) return null
  return (
    <button
      type="button"
      onClick={() => setPrivateMode(false)}
      title={`Private mode: ${model} answers in this browser; no outside AI service sees your question. Click to turn off.`}
      className="group inline-flex h-8 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/8 px-2.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-500/15 dark:text-emerald-300"
    >
      <Lock className="size-3.5" />
      <span className="hidden sm:inline">On this device</span>
      <X className="size-3 opacity-50 group-hover:opacity-100" />
    </button>
  )
}
