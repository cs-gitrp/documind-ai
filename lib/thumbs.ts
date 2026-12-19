'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { getDownloadUrl } from './api'
import { loadPdfJs } from './pdf'
import type { DocumentItem } from './types'

/** Bigger files keep their typeset cover: a thumbnail isn't worth downloading megabytes for. */
const MAX_BYTES = 3 * 1024 * 1024
const WIDTH = 460
const KEY = 'documind_thumb:'

/** How many covers of a document are on screen: nothing is downloaded for one that has gone by its turn. */
const wanted = new Map<string, number>()
const want = (id: string, by: 1 | -1) => wanted.set(id, (wanted.get(id) ?? 0) + by)
const done = new Map<string, Promise<string | null>>()
let queue: Promise<unknown> = Promise.resolve()

const drawable = (d: DocumentItem) => d.status === 'indexed' && d.fileType === 'pdf' && d.sizeBytes > 0 && d.sizeBytes <= MAX_BYTES

async function draw(doc: DocumentItem): Promise<string | null> {
  let task: ReturnType<Awaited<ReturnType<typeof loadPdfJs>>['getDocument']> | null = null
  try {
    const pdfjs = await loadPdfJs()
    task = pdfjs.getDocument({ url: getDownloadUrl(doc, true) })
    const pdf = await task.promise
    const page = await pdf.getPage(1)
    const size = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: WIDTH / size.width })
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = Math.min(Math.round(viewport.height), Math.round(WIDTH * 1.5))
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise
    return canvas.toDataURL('image/webp', 0.72)
  } catch {
    return null // the typeset cover stays
  } finally {
    task?.destroy()
  }
}

/** Page one of a PDF as a picture: drawn one document at a time, kept until the tab closes, then forgotten. */
function thumb(doc: DocumentItem): Promise<string | null> {
  let p = done.get(doc.id)
  if (!p) {
    try {
      const saved = sessionStorage.getItem(KEY + doc.id)
      if (saved) p = Promise.resolve(saved)
    } catch {
      /* storage blocked: draw it */
    }
    p ??= (queue = queue.then(() => (wanted.get(doc.id) ? draw(doc) : null))).then((url) => {
      if (!url) done.delete(doc.id)
      try {
        if (url) sessionStorage.setItem(KEY + doc.id, url as string)
      } catch {
        /* full: it's drawn again next time */
      }
      return url as string | null
    })
    done.set(doc.id, p)
  }
  return p
}

/** The picture of a document's first page, once its cover is on screen. */
export function useThumb(doc: DocumentItem) {
  const [url, setUrl] = useState<string | null>(null)
  const io = useRef<IntersectionObserver | null>(null)
  const can = drawable(doc)
  useEffect(() => () => io.current?.disconnect(), [])
  const ref = useCallback(
    (el: HTMLElement | null) => {
      io.current?.disconnect()
      if (!el || !can) return
      let live = true
      let asked = false
      io.current = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return
          io.current?.disconnect()
          asked = true
          want(doc.id, 1)
          thumb(doc).then((u) => live && u && setUrl(u))
        },
        { rootMargin: '200px' },
      )
      io.current.observe(el)
      return () => {
        live = false
        if (asked) want(doc.id, -1)
        io.current?.disconnect()
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doc.id, can],
  )
  return { ref, url }
}
