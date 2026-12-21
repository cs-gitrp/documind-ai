'use client'

/** The whole app broke, styles and all: this page carries its own. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#faf8f4', color: '#1d1b18', font: '16px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif' }}>
        <title>Something went wrong · DocuMind</title>
        <main style={{ maxWidth: '30rem', padding: '2rem' }}>
          <h1 style={{ margin: 0, fontSize: '2.4rem', lineHeight: 1.05, letterSpacing: '-0.04em' }}>Something came loose</h1>
          <p style={{ margin: '1rem 0 1.6rem', color: '#6b665f' }}>DocuMind ran into a problem. Your documents and conversations are safe.</p>
          <button onClick={reset} style={{ border: 0, borderRadius: 99, padding: '0.7rem 1.2rem', background: '#c74318', color: '#fff', font: 'inherit', fontWeight: 500, cursor: 'pointer' }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  )
}
