import { fileExt, formatBytes } from './format'

/** What can be added, wherever it's added from. Images become searchable one-page PDFs on the server. */
export const ALLOWED = ['pdf', 'docx', 'txt', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff']
export const ACCEPT = ALLOWED.map((e) => `.${e}`).join(',')
export const MAX_BYTES = 25 * 1024 * 1024

/** Why a file can't be added, or null when it can. */
export function refusal(file: File): { title: string; description: string } | null {
  if (!ALLOWED.includes(fileExt(file.name)))
    return { title: `${file.name}: unsupported type`, description: 'Upload a PDF, DOCX, TXT or an image (JPG, PNG, WebP…).' }
  if (file.size > MAX_BYTES) return { title: `${file.name} is too large`, description: `The limit is ${formatBytes(MAX_BYTES)} per file.` }
  return null
}
