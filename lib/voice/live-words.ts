/**
 * Words as they're spoken, for showing while someone talks (the question box, the call's "Hearing you").
 *
 * The browser's own speech recognition gives words within a few hundred milliseconds where it works (Chrome, Edge,
 * Safari). Brave and Firefox either lack it or refuse it ("network"); there the audio heard so far is sent to the
 * server's speech-to-text every 1.5 seconds instead (`Snapshots`), for the first 30 seconds of each utterance, so the
 * free audio quota isn't spent on long monologues. These words are only shown: the question asked is always the
 * server's transcript of the whole recording, which handles Hindi and the document's own terms better.
 */
import { transcribeAudio } from '@/lib/api'

type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

const BROKEN = 'documind_live_words_broken'

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === 'undefined' || sessionStorage.getItem(BROKEN)) return null
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export interface LiveWords {
  stop: () => void
}

/**
 * The browser's recognition, running until stopped. `onText` gets everything heard since the last `reset()`.
 * Null when the browser has none; `onBroken` when it turns out not to work here (then use snapshots).
 */
export function browserWords(lang: string, onText: (text: string) => void, onBroken: () => void): (LiveWords & { reset: () => void }) | null {
  const Rec = recognitionClass()
  if (!Rec) return null
  const rec = new Rec()
  rec.lang = lang === 'hi' ? 'hi-IN' : 'en-US'
  rec.continuous = true
  rec.interimResults = true
  let on = true
  let from = 0                                     // results before this belong to an earlier utterance
  let last: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> = []
  rec.onresult = (e) => {
    last = e.results
    let text = ''
    for (let i = from; i < e.results.length; i++) text += e.results[i][0].transcript
    onText(text.trim())
  }
  rec.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return
    if (['network', 'not-allowed', 'service-not-allowed', 'language-not-supported'].includes(e.error)) {
      sessionStorage.setItem(BROKEN, e.error)
      on = false
      onBroken()
    }
  }
  rec.onend = () => {
    if (!on) return
    from = 0
    try {
      rec.start()                                  // it ends itself after a while of silence: keep listening
    } catch {
      /* already started */
    }
  }
  try {
    rec.start()
  } catch {
    return null
  }
  return {
    reset: () => {
      from = last.length
      onText('')
    },
    stop: () => {
      on = false
      try {
        rec.abort()
      } catch {
        /* already stopped */
      }
    },
  }
}

/** The server's words for the audio heard so far, every 1.5 s, one request at a time, for up to 30 s. */
export class Snapshots {
  private timer = 0
  private busy = false
  private started = 0
  private stopped = false

  constructor(
    private audio: () => Blob | null,
    private onText: (text: string) => void,
    private docId?: string,
  ) {}

  start() {
    this.stopped = false
    this.started = performance.now()
    window.clearInterval(this.timer)
    this.timer = window.setInterval(() => void this.tick(), 1500)
  }

  private async tick() {
    if (this.busy || this.stopped) return
    if (performance.now() - this.started > 30_000) return this.stop()
    const blob = this.audio()
    if (!blob || blob.size < 8000) return
    this.busy = true
    try {
      const name = blob.type.includes('wav') ? 'partial.wav' : 'partial.webm'
      const res = await transcribeAudio(blob, name, this.docId)
      if (!this.stopped && res.text) this.onText(res.text)
    } catch {
      /* a missed preview isn't worth a message: the full transcript follows */
    } finally {
      this.busy = false
    }
  }

  stop() {
    this.stopped = true
    window.clearInterval(this.timer)
  }
}

/**
 * Both together: the browser's words when it gives any within 1.8 s of someone starting to talk, otherwise the
 * server's previews. `begin` when they start talking, `end` when they stop, `stop` when done for good.
 */
export function liveText(opts: { lang: string; audio: () => Blob | null; docId?: string; onText: (text: string) => void }) {
  let active = false
  let heardHere = false                           // the browser gave words for this utterance
  let timer = 0
  const snaps = new Snapshots(opts.audio, (t) => active && !heardHere && opts.onText(t), opts.docId)
  let browser = browserWords(
    opts.lang,
    (t) => {
      if (t && active) {
        heardHere = true
        snaps.stop()
      }
      opts.onText(t)
    },
    () => {
      browser = null
      if (active && !heardHere) snaps.start()
    },
  )
  return {
    begin() {
      active = true
      heardHere = false
      browser?.reset()
      window.clearTimeout(timer)
      if (!browser) snaps.start()
      else timer = window.setTimeout(() => active && !heardHere && snaps.start(), 1800)
    },
    end() {
      active = false
      window.clearTimeout(timer)
      snaps.stop()
    },
    stop() {
      this.end()
      browser?.stop()
      browser = null
    },
  }
}
