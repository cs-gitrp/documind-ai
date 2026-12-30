/**
 * What's new, newest first, grouped into editions the way a book is. No dates on screen: a month ages, an edition
 * doesn't. Add to the top when something people will notice ships; `id` never changes (it's how the app knows what
 * someone has already seen). Only what is really live goes here; what isn't goes in COMING.
 */
export interface News {
  id: string
  /** the edition it shipped in (EDITIONS) */
  edition: number
  /** *stars* mark the italic word */
  title: string
  text: string
  points?: { what: string; text: string; href?: string }[]
}

export const NEWS: News[] = [
  {
    id: '2026-12-pictures',
    edition: 2,
    title: 'Pictures, *drawn* for you',
    text: 'DocuMind can now draw. A picture sets the scene; the facts still come from your files, with their passages beside them.',
    points: [
      { what: 'Ask for one', text: 'Pick Image under the question, or just say “draw an image of…”.', href: '/chat' },
      { what: 'On your pages', text: 'Explainers and reports open with a picture under their title.' },
      { what: 'Always labelled', text: 'Every picture says it’s an AI illustration, not something from your document.' },
      { what: 'Only a description leaves', text: 'The artist gets a short description of the picture, never your files, and each picture is checked before you see it.', href: '/privacy' },
    ],
  },
  {
    id: '2026-12-thinks-it-through',
    edition: 2,
    title: 'Answers that *think it through*',
    text: 'When your file doesn’t say a thing outright, DocuMind now works it out from what it does say, and keeps its working apart from the facts.',
    points: [
      { what: 'Its reasoning', text: 'A sum or a term worked out from your passages, marked as reasoning, never as something your file states.', href: '/chat' },
      { what: 'The right one', text: 'When the web only knows another company or person with the same name as one in your file, it says so instead of answering about them.' },
      { what: 'About itself', text: 'Ask who made DocuMind, or whether it’s an AI, and it answers plainly.' },
    ],
  },
  {
    id: '2026-12-plugged-in',
    edition: 2,
    title: 'Your apps, *plugged in*',
    text: 'Every app on the switchboard now connects, and the small things got the same care as the big ones.',
    points: [
      { what: 'Drive and Dropbox', text: 'Pick files straight from either. Only the ones you pick are read.', href: '/documents' },
      { what: 'GitHub and Calendar', text: 'Open an issue or put a deadline in your calendar, once you say yes.', href: '/connectors' },
      { what: 'Words as you speak', text: 'What you say appears while you say it, and in a call you can talk over an answer: it stops to listen.' },
      { what: 'Hover tips', text: 'Every tip is a slip of paper in DocuMind’s own type, with its shortcut beside it.' },
    ],
  },
  {
    id: '2026-12-extension-store',
    edition: 2,
    title: 'Every page gets a *margin*',
    text: 'The browser extension is in Microsoft’s own store now, and it has a page here where you can try it first.',
    points: [
      { what: 'For Edge', text: 'From the store, in one press. It keeps itself up to date.', href: '/extension#get' },
      { what: 'For Chrome and Brave', text: 'The same extension, as a ZIP you load yourself.', href: '/extension#get' },
      { what: 'Try it first', text: 'It sits beside its own page. Drag the plug in and ask.', href: '/extension' },
    ],
  },
  {
    id: '2026-12-new-look',
    edition: 2,
    title: 'A whole new *DocuMind*',
    text: 'Every page has been redrawn around one idea: ink, paper and a highlighter. The line you need should be the thing you see.',
    points: [
      { what: 'Library', text: 'A shelf of books you can search inside.', href: '/documents' },
      { what: 'Ask', text: 'Your question is the headline, and the evidence is slips of paper beside the answer. Drop a file anywhere on it.', href: '/chat' },
      { what: 'Collections', text: 'Folders you can ask as one, and share with a team.', href: '/collections' },
      { what: 'Notebook', text: 'Pin what matters, then have it written up as a report.', href: '/notebook' },
      { what: 'Connectors', text: 'Plug your apps in by their cords. Pull hard to unplug one.', href: '/connectors' },
    ],
  },
  {
    id: '2026-12-everywhere',
    edition: 2,
    title: 'Ask from *anywhere*',
    text: 'DocuMind now comes with you.',
    points: [
      { what: 'Browser extension', text: 'Ask any page, PDF or YouTube video. The answer is highlighted on the page itself.', href: '/extension' },
      { what: 'Telegram', text: 'Ask by message or voice note from your phone.', href: '/connectors?connector=telegram' },
      { what: 'AI assistants', text: 'Claude, Cursor and VS Code can search your library and check facts against it.', href: '/connectors?connector=assistants' },
    ],
  },
  {
    id: '2026-12-answers',
    edition: 2,
    title: 'Answers that *find* more',
    text: 'Broad questions used to come back empty when the answer was right there. Not any more.',
    points: [
      { what: 'Deadlines', text: '“What’s due next month?” gathers every date from every file, in order.', href: '/chat' },
      { what: 'Two questions in one', text: 'Each half is looked up for itself, and only what your files don’t cover goes to the web.' },
      { what: 'What’s missing', text: 'When an answer covers only part of what you asked, it says which part.' },
    ],
  },
  {
    id: '2026-12-make',
    edition: 2,
    title: 'Make something *of it*',
    text: 'An answer doesn’t have to stay an answer.',
    points: [
      { what: 'Pages and diagrams', text: 'Explainers, infographics, mind maps and reports, every fact checked against your files.', href: '/chat' },
      { what: 'Study', text: 'Quizzes and flashcards from anything you upload.' },
      { what: 'Listen', text: 'Two voices talk your document through.' },
      { what: 'Act', text: 'Put a deadline in your calendar or open a ticket, once you say yes.' },
    ],
  },
]

/** The editions, newest first. A new one starts when DocuMind changes enough to feel like a different book. */
export const EDITIONS: { n: number; name: string; text: string }[] = [
  { n: 2, name: 'The second edition', text: 'Redrawn from the first page to the last, and taken everywhere you read.' },
  { n: 1, name: 'The first edition', text: 'Where it started: ask your PDFs and Word files, and every answer shows the passage it came from, checked claim by claim.' },
]

/** In the works: what already works, getting closer. Never "missing", and no dates. */
export const COMING: { what: string; text: string }[] = [
  { what: 'Closer to Claude and ChatGPT', text: 'They can already read your library with a key. Soon, one click and a yes.' },
  { what: 'The extension in Firefox', text: 'You can try it today from a ZIP. Soon, one that stays.' },
  { what: 'Joining the dots', text: 'Answers that follow an idea from one document to the next.' },
  { what: 'Into Slack', text: 'Answers you can share today by link, dropped right into a channel.' },
]

export const LATEST = NEWS[0].id
