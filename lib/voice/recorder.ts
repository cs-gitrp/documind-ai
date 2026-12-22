/**
 * T1 push-to-talk recording: microphone -> compressed audio for the server's speech-to-text.
 * Echo cancellation and noise suppression on; a live input level for the meter; a hard one-minute cap.
 */

export const MAX_SECONDS = 60

export interface Recording {
  /** 0..1 input level, for the meter */
  level: () => number
  /** the audio so far, while still recording (for showing words as they're said) */
  snapshot: () => Blob
  /** stop and get the audio */
  stop: () => Promise<Blob>
  /** stop and throw the audio away */
  cancel: () => void
}

function mimeType(): string {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  return options.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? ''
}

export function voiceSupported(): boolean {
  return typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
}

export async function startRecording(onAutoStop?: () => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  })
  const type = mimeType()
  const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  recorder.start(250)

  const ctx = new AudioContext()
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 512
  ctx.createMediaStreamSource(stream).connect(analyser)
  const buf = new Uint8Array(analyser.fftSize)

  const release = () => {
    stream.getTracks().forEach((t) => t.stop())
    ctx.close().catch(() => {})
  }
  const timer = setTimeout(() => onAutoStop?.(), MAX_SECONDS * 1000)

  return {
    level: () => {
      analyser.getByteTimeDomainData(buf)
      let peak = 0
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128))
      return Math.min(1, peak / 64)
    },
    snapshot: () => new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }),
    stop: () =>
      new Promise<Blob>((resolve) => {
        clearTimeout(timer)
        recorder.onstop = () => {
          release()
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }))
        }
        recorder.state === 'inactive' ? recorder.onstop?.(new Event('stop')) : recorder.stop()
      }),
    cancel: () => {
      clearTimeout(timer)
      if (recorder.state !== 'inactive') recorder.stop()
      release()
    },
  }
}

/** File name with the right extension for the server (Whisper detects the format from it). */
export function audioFilename(blob: Blob): string {
  const t = blob.type
  return `question.${t.includes('mp4') ? 'm4a' : t.includes('ogg') ? 'ogg' : t.includes('wav') ? 'wav' : 'webm'}`
}
