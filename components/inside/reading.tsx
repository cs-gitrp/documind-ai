'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { Knob, Plate, useOnScreen } from './kit'

/** 2.1 Every file is opened in a separate process with hard limits, so a hostile file can only kill its own reader. */
export function Sandbox() {
  const [bad, setBad] = useState(false)
  useEffect(() => {
    if (!bad) return
    const t = window.setTimeout(() => setBad(false), 3600)
    return () => clearTimeout(t)
  }, [bad])
  const limits = [
    ['Time', '180 s'],
    ['Memory', '2 GB'],
    ['Pages', '2,000'],
    ['Text', '20 M characters'],
  ]
  return (
    <Plate
      no="2.1"
      title="A sandbox for every file"
      caption="A PDF can be built to hang a parser or eat all memory. Each upload is read in a child process with hard limits; if it breaks one, only that process dies, and the server answering everyone else never notices."
      specs={[
        { label: 'Readers', value: 'PyMuPDF · python-docx · text', src: 'services/safe_parse.py' },
        { label: 'Links', value: '3 redirects · 10 s · 20 MB, private addresses refused', src: 'services/parsers.py' },
      ]}
    >
      <div className={cn('sandbox', bad && 'is-bad')}>
        <div className="sandbox-api">
          <span className="label-mono">API process</span>
          <span className="sandbox-pulse">answering</span>
        </div>
        <div className="sandbox-box">
          <span className="label-mono">child process</span>
          <span className="sandbox-file">{bad ? 'zip-bomb.pdf' : 'lease.pdf'}</span>
          <ul className="sandbox-limits">
            {limits.map(([k, v]) => (
              <li key={k}>
                <span>{k}</span>
                <span className="label-mono">{v}</span>
              </li>
            ))}
          </ul>
          <span className="sandbox-verdict">{bad ? 'Over the memory limit: reader stopped' : 'Read: 14 pages'}</span>
        </div>
        <Knob on={bad} onClick={() => setBad(true)} className="sandbox-knob">
          Send a hostile file
        </Knob>
      </div>
    </Plate>
  )
}

/** 2.2 A scan becomes text: the reading order follows the columns, and the text is laid back into the PDF. */
export function Ocr() {
  const [ref, on] = useOnScreen<HTMLDivElement>()
  return (
    <Plate
      no="2.2"
      title="Scans, read like text"
      caption="A photo of a page has no text to search. DocuMind reads it on the CPU, keeps the order of the columns, and lays the words back into the PDF as an invisible layer, so you can select and highlight them."
      specs={[
        { label: 'Reader', value: 'RapidOCR, PP-OCRv6, 200 dpi', src: 'services/pages.py' },
        { label: 'Speed', value: 'about 4 s a page' },
        { label: 'Words right', value: '99.3–100%' },
        { label: 'Found after', value: 'Hit@5 0.979, same as a born-digital PDF' },
      ]}
    >
      <div ref={ref} className={cn('ocr', on && 'is-on')}>
        <div className="ocr-page">
          {[0, 1].map((col) => (
            <div key={col} className="ocr-col">
              {Array.from({ length: 15 }, (_, i) => (
                <span key={i} className="ocr-line" style={{ ['--i' as string]: col * 15 + i, ['--w' as string]: `${62 + ((i * 37 + col * 11) % 34)}%` }}>
                  <span className="ocr-order label-mono">{col * 15 + i + 1}</span>
                </span>
              ))}
            </div>
          ))}
          <span className="ocr-scan" />
        </div>
      </div>
    </Plate>
  )
}

/** 2.3 The cut: drag the size and overlap and watch the same document become a different set of passages. */
export function Passages() {
  const LENGTH = 9000 // a worked example: a 9,000-character document
  const [size, setSize] = useState(1024)
  const [overlap, setOverlap] = useState(128)
  const step = Math.max(1, size - Math.min(overlap, size - 1))
  const count = Math.max(1, Math.ceil((LENGTH - size) / step) + 1)
  const cuts = Array.from({ length: Math.min(count, 60) }, (_, i) => ({ start: i * step, end: Math.min(LENGTH, i * step + size) }))
  return (
    <Plate
      no="2.3"
      title="Cut into passages"
      caption="Too small and a passage loses its meaning; too big and the right line drowns in the rest. The overlap keeps a sentence from being cut in half at a seam. You can change both in Settings; these are the defaults."
      specs={[
        { label: 'Default', value: '1,024 characters, 128 overlap', src: 'config.py' },
        { label: 'Your range', value: '256–2,048 · 0–512 · top 1–10', src: 'services/rag_settings.py' },
      ]}
    >
      <div className="cutter">
        <div className="cutter-doc" aria-hidden="true">
          {cuts.map((c, i) => (
            <span
              key={i}
              className="cutter-cut"
              style={{ left: `${(c.start / LENGTH) * 100}%`, width: `${((c.end - c.start) / LENGTH) * 100}%`, ['--row' as string]: i % 2 }}
            />
          ))}
        </div>
        <p className="cutter-count">
          <span className="cutter-num">{count}</span> passages from a 9,000-character document
        </p>
        <label className="cutter-knob">
          <span>Size</span>
          <input type="range" min={256} max={2048} step={64} value={size} onChange={(e) => setSize(+e.target.value)} />
          <span className="label-mono">{size}</span>
        </label>
        <label className="cutter-knob">
          <span>Overlap</span>
          <input type="range" min={0} max={512} step={16} value={overlap} onChange={(e) => setOverlap(+e.target.value)} />
          <span className="label-mono">{overlap}</span>
        </label>
        {(size !== 1024 || overlap !== 128) && (
          <button type="button" className="cutter-reset" onClick={() => (setSize(1024), setOverlap(128))}>
            Back to the defaults
          </button>
        )}
      </div>
    </Plate>
  )
}

/** 2.4 The same embeddings, half the memory: the switch that made the free server big enough. */
export function Onnx() {
  const [onnx, setOnnx] = useState(true)
  return (
    <Plate
      no="2.4"
      title="Embeddings without PyTorch"
      caption="PyTorch alone took about 435 MB of a small free server. The embedding model now runs on ONNX Runtime: the vectors are identical, and so is every benchmark number."
      specs={[
        { label: 'Model', value: 'all-MiniLM-L6-v2 · multilingual-e5-small for other languages', src: 'services/embeddings.py' },
        { label: 'Same vectors', value: 'cosine 1.0 across 234 texts', src: 'docs/CASE_STUDY.md' },
      ]}
    >
      <div className="onnx">
        <div className="onnx-switch" role="radiogroup" aria-label="Runtime">
          <Knob on={!onnx} onClick={() => setOnnx(false)}>
            PyTorch
          </Knob>
          <Knob on={onnx} onClick={() => setOnnx(true)}>
            ONNX Runtime
          </Knob>
        </div>
        <div className="onnx-meter" style={{ ['--mb' as string]: onnx ? 370 : 710 }}>
          <span className="onnx-fill" />
          <span className="onnx-num">
            <span className="onnx-big">{onnx ? '~370' : '~710'}</span> MB under load
          </span>
        </div>
        <p className="onnx-same label-mono">Benchmark: identical either way</p>
      </div>
    </Plate>
  )
}
