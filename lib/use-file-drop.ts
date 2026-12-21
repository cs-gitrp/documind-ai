'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Files dropped anywhere on the page. Returns how many are being held over it (0 = none); `onMove` follows them, for
 * something that leans towards the file. A drop another element already took is left alone.
 */
export function useFileDrop(onFiles: (files: File[]) => void, { on = true, onMove }: { on?: boolean; onMove?: (x: number, y: number) => void } = {}) {
  const [held, setHeld] = useState(0)
  const latest = useRef({ onFiles, onMove })
  useEffect(() => {
    latest.current = { onFiles, onMove }
  })
  useEffect(() => {
    if (!on) return
    let depth = 0
    const has = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const enter = (e: DragEvent) => {
      if (!has(e)) return
      depth++
      setHeld(Math.max(1, e.dataTransfer!.items.length))
    }
    const leave = (e: DragEvent) => {
      if (has(e) && --depth <= 0) {
        depth = 0
        setHeld(0)
      }
    }
    const move = (e: DragEvent) => {
      if (!has(e)) return
      e.preventDefault()
      latest.current.onMove?.(e.clientX, e.clientY)
    }
    const drop = (e: DragEvent) => {
      depth = 0
      setHeld(0)
      if (!has(e) || e.defaultPrevented) return
      e.preventDefault()
      latest.current.onFiles(Array.from(e.dataTransfer!.files))
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', move)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', move)
      window.removeEventListener('drop', drop)
    }
  }, [on])
  return held
}
