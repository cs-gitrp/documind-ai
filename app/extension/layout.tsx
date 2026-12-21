import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'The browser extension',
  description: 'DocuMind beside any web page, PDF or YouTube video, with every answer’s line lit up on the page. Free for Edge, Chrome and Brave.',
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
