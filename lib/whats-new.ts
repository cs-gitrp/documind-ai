/**
 * What's new, newest first. Add to the top when something people will notice ships; `id` never changes (it's how the app
 * knows what someone has already seen). Only what is really live goes here; what isn't goes in COMING, without dates.
 */
export interface News {
  id: string
  when: string
  /** *stars* mark the italic word */
  title: string
  text: string
  points?: { what: string; text: string; href?: string }[]
}

export const NEWS: News[] = [
  {
    id: '2026-12-new-look',
    when: 'December 2026',
    title: 'A whole new *DocuMind*',
    text: 'Every page has been redrawn around one idea: ink, paper and a highlighter. The line you need should be the thing you see.',
    points: [
      { what: 'Library', text: 'A shelf of books you can search inside.', href: '/documents' },
      { what: 'Ask', text: 'Your question is the headline, and the evidence is slips of paper beside the answer.', href: '/chat' },
      { what: 'Collections', text: 'Folders you can ask as one, and share with a team.', href: '/collections' },
      { what: 'Notebook', text: 'Pin what matters, then have it written up as a report.', href: '/notebook' },
      { what: 'Connectors', text: 'Plug your apps in by their cords. Pull hard to unplug one.', href: '/connectors' },
    ],
  },
  {
    id: '2026-12-everywhere',
    when: 'December 2026',
    title: 'Ask from *anywhere*',
    text: 'DocuMind now comes with you.',
    points: [
      { what: 'Browser extension', text: 'Ask any page, PDF or YouTube video. The answer is highlighted on the page itself.', href: '/connectors?connector=extension' },
      { what: 'Telegram', text: 'Ask by message or voice note from your phone.', href: '/connectors?connector=telegram' },
      { what: 'Coding assistants', text: 'Claude Code, Cursor and VS Code can search your library and check facts against it.', href: '/connectors?connector=assistants' },
    ],
  },
  {
    id: '2026-12-answers',
    when: 'December 2026',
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
    when: 'December 2026',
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

/** On the way. No dates: it's here when it's good. */
export const COMING: { what: string; text: string }[] = [
  { what: 'Inside ChatGPT and Claude', text: 'Ask your library from the assistant you already use, with the same citations.' },
  { what: 'The extension in the stores', text: 'One click to install from Edge, Firefox and Chrome.' },
  { what: 'Answers that join the dots', text: 'Following how ideas connect across dozens of documents, not only what each one says.' },
  { what: 'Slack', text: 'Share an answer, with its sources, to a channel.' },
]

export const LATEST = NEWS[0].id
