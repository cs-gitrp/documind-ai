/**
 * T2 hands-free conversation: Silero voice-activity detection in the browser (ONNX Runtime, WebAssembly).
 * It hears when the user starts and stops talking, so there's nothing to press: each finished utterance
 * becomes a WAV clip for speech-to-text. Assets are self-hosted in /vad/ (scripts/copy-assets.mjs) and
 * loaded only when hands-free starts (~17 MB, cached by the browser afterwards).
 */

export interface HandsFree {
  /** stop listening for a moment (while thinking), keep the microphone */
  pause: () => Promise<void>
  resume: () => Promise<void>
  destroy: () => Promise<void>
}

export async function startHandsFree(opts: {
  /** the user started talking (used for barge-in: stop speaking the answer) */
  onSpeechStart: () => void
  /** the user finished an utterance */
  onUtterance: (wav: Blob) => void
  /** a short noise that wasn't speech */
  onMisfire?: () => void
}): Promise<HandsFree> {
  const { MicVAD, utils } = await import('@ricky0123/vad-web')
  const vad = await MicVAD.new({
    model: 'v5',
    baseAssetPath: '/vad/',
    onnxWASMBasePath: '/vad/',
    positiveSpeechThreshold: 0.6,
    negativeSpeechThreshold: 0.4,
    redemptionMs: 700, // a pause this long ends the question
    preSpeechPadMs: 300,
    minSpeechMs: 350, // shorter blips (a cough, a click) are ignored
    getStream: () =>
      navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      }),
    onSpeechStart: opts.onSpeechStart,
    onVADMisfire: () => opts.onMisfire?.(),
    onSpeechEnd: (audio: Float32Array) => {
      const wav = utils.encodeWAV(audio)
      opts.onUtterance(new Blob([wav], { type: 'audio/wav' }))
    },
    startOnLoad: true,
  })
  return { pause: () => vad.pause(), resume: () => vad.start(), destroy: () => vad.destroy() }
}
