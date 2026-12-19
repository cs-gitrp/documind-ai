// pdf.js is about 1 MB: it is loaded the first time a page has to be drawn.
type PdfJs = typeof import('pdfjs-dist')
let loading: Promise<PdfJs> | null = null

export function loadPdfJs(): Promise<PdfJs> {
  loading ??= import('pdfjs-dist').then((m) => {
    m.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs'
    return m
  }).catch((e) => {
    loading = null // offline for a moment: the next try starts again
    throw e
  })
  return loading
}
