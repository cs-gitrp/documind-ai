import type { MetadataRoute } from 'next'

/** PRD 2.3: DocuMind installs as an app (desktop and phone), opens straight to a new chat, and reads offline. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'DocuMind',
    short_name: 'DocuMind',
    description: 'Answers grounded in your documents, with the exact passages they came from.',
    start_url: '/chat',
    scope: '/',
    display: 'standalone',
    background_color: '#1c1b19',
    theme_color: '#1c1b19',
    categories: ['productivity', 'education', 'utilities'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'New chat', url: '/chat', description: 'Ask across your library' },
      { name: 'Library', url: '/documents', description: 'Your documents' },
      { name: 'Upload', url: '/documents?upload=1', description: 'Add a document' },
    ],
  }
}
