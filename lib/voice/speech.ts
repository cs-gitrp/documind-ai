/**
 * T1 spoken answers: turn streamed Markdown into plain sentences and speak each one as soon as it's
 * complete, so the first words play while the rest is still being written.
 *
 * Uses the browser's own voices (instant, no download, Hindi where the system has it). The Kokoro neural
 * voice can be swapped in later behind the same `Speaker` interface (TRD §6 T1, decision of 4 Dec 2026).
 */

import { getVoiceEngine, kokoro } from './kokoro'

const REASONING = 'My reasoning (not stated in the document)'

/** Markdown answer -> what should be said: no citations, symbols, list markers or links. */
export function speakable(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(new RegExp(`\\*\\*${REASONING.replace(/[()]/g, '\\$&')}\\*\\*`, 'g'), 'My own reasoning, which the document does not state:')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // links and images -> their text
    .replace(/\[(W?\d{1,2})\]|【\d{1,2}(?:†[^】]*)?】|[[(]Chunks? \d+[\])]/gi, '') // citations stay on screen
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '') // headings, quotes, list markers
    .replace(/(\*\*|__|\*|_|`|~~)/g, '')
    .replace(/\|/g, ', ')
    .replace(/%/g, ' percent')
    .replace(/\s+([.,;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

const LONG_CLAUSE = 90 // characters: past this, a comma is a good enough place to start speaking

/**
 * Index just after the last complete sentence in `text` at or after `from` (or -1). If there's no sentence end
 * yet but the pending text is already long, break at the last comma/semicolon/dash instead: a model that writes
 * one long sentence would otherwise be silent until it finished (seen in testing: 23 s to first audio).
 */
export function lastBoundary(text: string, from: number): number {
  const re = /[.!?।]["'”’)\]]?(?=\s)/g
  re.lastIndex = from
  let end = -1
  for (let m = re.exec(text); m; m = re.exec(text)) end = m.index + m[0].length
  if (end >= 0 || text.length - from < LONG_CLAUSE) return end
  const clause = /[,;:]|\s[–—-]\s/g
  clause.lastIndex = from + 40 // not a tiny fragment
  for (let m = clause.exec(text); m; m = clause.exec(text)) end = m.index + m[0].length
  return end
}

/**
 * True when what the microphone heard is mostly the answer's own words coming back through the speakers
 * (laptop speakers + mic: echo cancellation doesn't always catch the system voice).
 */
export function isEcho(heard: string, answer: string): boolean {
  // The answer's own voice coming back through the speakers repeats its words in order; a follow-up on the same
  // topic shares many of its words but not their order ("what was the revenue" over an answer about revenue).
  // So runs of three words are compared, and a short phrase must be wholly inside the answer.
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  const h = words(heard)
  const a = words(answer)
  if (!h.length || !a.length) return false
  const said = ` ${a.join(' ')} `
  if (h.length < 3) return said.includes(` ${h.join(' ')} `)
  const runs = h.slice(0, -2).map((_, i) => h.slice(i, i + 3).join(' '))
  return runs.filter((r) => said.includes(` ${r} `)).length / runs.length >= 0.4
}

export type SpeakerState = 'idle' | 'speaking'

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const voices = typeof speechSynthesis !== 'undefined' ? speechSynthesis.getVoices() : []
  const base = lang.toLowerCase().slice(0, 2)
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(base))
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.lang.toLowerCase() === (base === 'en' ? 'en-us' : `${base}-in`) ? 1 : 0)
  return matching.sort((a, b) => score(b) - score(a))[0]
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

/** Hindi voices exist on most systems but not all: the UI says so instead of reading Hindi with an English voice. */
export function hasVoiceFor(lang: string): boolean {
  return !!pickVoice(lang)
}

export class Speaker {
  private said = 0
  private pending = 0
  private stopped = false
  private firstStart: number | null = null

  private unavailable = false
  /** The answer being spoken, as plain words (to tell the user's voice from the answer's own echo). */
  text = ''

  constructor(
    private lang = 'en',
    private onState?: (s: SpeakerState) => void,
    /** Called once, when the first sentence starts playing (for the time-to-first-audio metric). */
    private onFirstAudio?: (at: number) => void,
    /** Called once if this device has no voice for the language (we show the answer instead of misreading it). */
    private onUnavailable?: () => void,
    /** A live spoken answer: the natural voice is used only if it runs faster than real time (WebGPU). */
    private live = false,
  ) {}

  /** Give the answer so far; complete sentences not yet spoken are queued. `final` speaks the rest. */
  feed(markdown: string, final = false) {
    if (this.stopped || !canSpeak()) return
    const text = speakable(markdown)
    this.text = text
    const end = final ? text.length : lastBoundary(text, this.said)
    if (end <= this.said) return
    const chunk = text.slice(this.said, end).trim()
    this.said = end
    if (chunk) this.say(chunk)
  }

  // ── Natural voice (Kokoro): sentences are synthesised in a worker and played in order via Web Audio ──
  private chain: Promise<void> = Promise.resolve()
  private source: AudioBufferSourceNode | null = null
  private gain: GainNode | null = null
  private static ctx: AudioContext | null = null

  private started() {
    if (this.firstStart === null) {
      this.firstStart = performance.now()
      this.onFirstAudio?.(this.firstStart)
    }
    this.onState?.('speaking')
  }

  private finished() {
    this.pending = Math.max(0, this.pending - 1)
    if (!this.pending) this.onState?.('idle')
  }

  private sayNatural(sentence: string) {
    this.pending++
    const audio = kokoro.synth(sentence) // starts now; the worker renders while earlier sentences play
    this.chain = this.chain.then(async () => {
      if (this.stopped) return this.finished()
      let clip: { samples: Float32Array; rate: number }
      try {
        clip = await audio
      } catch {
        this.pending = Math.max(0, this.pending - 1)
        return this.saySystem(sentence) // one bad sentence falls back to the system voice
      }
      if (this.stopped) return this.finished()
      const ctx = (Speaker.ctx ??= new AudioContext())
      await ctx.resume().catch(() => {})
      const buffer = ctx.createBuffer(1, clip.samples.length, clip.rate)
      buffer.copyToChannel(clip.samples as Float32Array<ArrayBuffer>, 0)
      const src = ctx.createBufferSource()
      src.buffer = buffer
      if (!this.gain) {
        this.gain = ctx.createGain()
        this.gain.connect(ctx.destination)
      }
      src.connect(this.gain)
      this.source = src
      await new Promise<void>((resolve) => {
        src.onended = () => resolve()
        this.started()
        src.start()
      })
      this.source = null
      this.finished()
    })
  }

  private say(sentence: string) {
    // On the CPU (WebAssembly) Kokoro is about real time or slower: fine for Read aloud, too slow to start a
    // live answer within ~2 s, so live answers keep the instant system voice there (measured 4 Dec 2026).
    const fastEnough = kokoro?.device === 'webgpu' || !this.live
    if (this.lang === 'en' && getVoiceEngine() === 'natural' && kokoro?.loaded && fastEnough) return this.sayNatural(sentence)
    this.saySystem(sentence)
  }

  private saySystem(sentence: string) {
    // An English voice reading Devanagari is gibberish. The voice list loads asynchronously, so an empty
    // list means "not known yet" (try; the browser picks its hi-IN default); a loaded list without Hindi means no.
    if (this.lang !== 'en' && speechSynthesis.getVoices().length > 0 && !pickVoice(this.lang)) {
      if (!this.unavailable) {
        this.unavailable = true
        this.onUnavailable?.()
      }
      return
    }
    const u = new SpeechSynthesisUtterance(sentence)
    u.lang = this.lang === 'hi' ? 'hi-IN' : 'en-US'
    const voice = pickVoice(this.lang)
    if (voice) u.voice = voice
    u.rate = 1.02
    u.onstart = () => this.started()
    u.onend = u.onerror = () => this.finished()
    this.pending++
    speechSynthesis.speak(u)
  }

  /**
   * Someone may be talking over the answer: lower the natural voice while we find out (the system voice can't change
   * its volume mid-sentence, so it carries on). `false` brings it back.
   */
  duck(on: boolean) {
    const g = this.gain
    if (!g || this.stopped) return
    const t = g.context.currentTime
    g.gain.cancelScheduledValues(t)
    g.gain.setTargetAtTime(on ? 0.3 : 1, t, 0.06)
  }

  /** They are talking over it: the natural voice fades out (about 0.3 s), the system voice stops; later feeds are ignored. */
  fadeOut() {
    const g = this.gain
    if (!g || !this.source) return this.stop()
    this.stopped = true
    const t = g.context.currentTime
    g.gain.cancelScheduledValues(t)
    g.gain.setTargetAtTime(0, t, 0.09)
    if (canSpeak()) speechSynthesis.cancel()
    window.setTimeout(() => this.stop(), 320)
  }

  /** Stop now (barge-in or the stop button); later feeds are ignored. */
  stop() {
    this.stopped = true
    this.pending = 0
    if (canSpeak()) speechSynthesis.cancel()
    try {
      this.source?.stop()
    } catch {
      /* already stopped */
    }
    this.onState?.('idle')
  }

  get speaking() {
    return this.pending > 0
  }
}
