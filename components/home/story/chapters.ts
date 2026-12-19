import type { Point, Tone, View, World } from './world'

/**
 * The tour, as data. Each chapter says where to look and what happens while it's on screen. The example is one of the
 * sample documents in every library (the fictional Northwind report), and what it says is what that report says.
 */

export type ThreadItem =
  | { kind: 'you'; text: string }
  | { kind: 'answer'; text: string; cites?: number[]; web?: boolean }
  | { kind: 'checked' | 'files' | 'passages' | 'page' | 'diagram' | 'notebook' | 'approve' | 'where' | 'private' }

export interface Chapter {
  id: string
  name: string
  /** *stars* mark the italic word */
  title: string
  text: string
  view: View
  /** `at`: milliseconds after the chapter opens */
  beats: { at: number; run?: (w: World) => void; say?: ThreadItem }[]
}

const on = (ids: string[], tone?: Tone) => (w: World) => w.light(ids, tone)
const all = (...steps: ((w: World) => void)[]) => (w: World) => steps.forEach((s) => s(w))

const DOCS = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5']
const TILES = Array.from({ length: 16 }, (_, i) => `t${i}`)
const HITS = ['t2', 't5', 't7', 't8', 't14']
const BEST = ['t5', 't8']
const REST = HITS.filter((t) => !BEST.includes(t))

// the paths a question takes, drawn along the sheet's grid
const YOU_IN: Point[] = [[1.2, -6.0], [1.2, -3.0], [0, -3.0], [0, -1.3]]
const TO_INDEX: Point[] = [[-1.3, 0.3], [-2.4, 0.3], [-2.4, 4.0]]
const TO_MODEL: Point[] = [[1.3, 0], [3.2, 0], [3.2, -2.4], [4.4, -2.4]]
const MODEL_TO_CHECK: Point[] = [[5.1, -1.7], [5.1, 0.5]]
const CHECK_HOME: Point[] = [[4.4, 1.1], [3.2, 1.1], [3.2, 0.5], [1.3, 0.5]]

export const CHAPTERS: Chapter[] = [
  {
    id: 'bring',
    name: 'Bring it in',
    title: 'It starts with\nwhat you *have*',
    text: 'PDFs, Word files, photos of a page, a web link, Notion, Drive, Dropbox. Drop them in and they’re yours to ask.',
    view: { at: [-2.4, 0.2], dist: 41 },
    beats: [
      { at: 0, run: on(['core']) },
      { at: 350, say: { kind: 'files' }, run: (w) => w.send([8, -6], 'd2', 9, 'evidence', 0.2) },
      { at: 1100, run: on(['d0', 'd3']) },
      { at: 1500, run: on(['d1', 'd4']) },
      { at: 1900, run: on(['d2', 'd5']) },
      { at: 2400, run: all((w) => w.tag('d2', 'kept for you, searchable'), (w) => w.route([[-3.4, 0.4], [-1.3, 0.4]])) },
    ],
  },
  {
    id: 'read',
    name: 'Read',
    title: 'Every page is read\nand *remembered*',
    text: 'Each document is split into passages. Every passage keeps its page number, so an answer can always lead you back.',
    view: { at: [-2.6, 3.4], dist: 30 },
    beats: [
      { at: 0, run: all(on(DOCS), (w) => w.scan()) },
      { at: 500, run: all((w) => w.send('d4', [-2.4, 5.3], 16, 'evidence', 0.09), (w) => w.route([[-5.2, 3.5], [-5.2, 5.4], [-4.3, 5.4]], 'evidence')) },
      ...TILES.map((t, i) => ({ at: 1300 + i * 95, run: on([t]) })),
      { at: 3000, run: all(on(['index']), (w) => w.tag('index', 'by meaning, and by word')) },
    ],
  },
  {
    id: 'ask',
    name: 'Ask',
    title: 'You ask in\nplain *words*',
    text: 'Type it or say it, in English or Hindi. DocuMind chooses a quick answer or a careful one for each question, and says which.',
    view: { at: [0.4, -2.6], dist: 30 },
    beats: [
      { at: 0, run: on(['you']) },
      { at: 450, say: { kind: 'you', text: 'How much did Northwind make in Q3, and how fast did it grow?' }, run: (w) => w.route(YOU_IN) },
      { at: 1500, run: all(on(['core']), (w) => w.tag('core', 'quick answer')) },
    ],
  },
  {
    id: 'find',
    name: 'Find',
    title: 'It searches by meaning,\nand by the *exact* word',
    text: 'Two searches run side by side, then a second reader puts the best passages first.',
    view: { at: [-1.8, 3.4], dist: 29 },
    beats: [
      { at: 0, run: all(on(['core', 'index']), (w) => w.route(TO_INDEX)) },
      { at: 900, run: on(HITS) },
      { at: 1300, run: (w) => w.lift(HITS, 0.55) },
      { at: 2200, run: (w) => (w.unlight(REST), w.lift(REST, 0), w.lift(BEST, 1.15)) },
      { at: 2400, say: { kind: 'passages' } },
      { at: 2700, run: (w) => (w.send('t5', 'core', 3, 'evidence', 0.2), w.route([[-1.0, 5.2], [0, 5.2], [0, 1.3]], 'evidence')) },
    ],
  },
  {
    id: 'answer',
    name: 'Answer and check',
    title: 'One model writes.\nAnother *checks*',
    text: 'The answer is written from those passages, then its claims are checked against the ones they cite. If your files don’t say, it tells you.',
    view: { at: [2.4, -0.3], dist: 29 },
    beats: [
      { at: 0, run: on(['core']) },
      { at: 200, run: (w) => w.route(TO_MODEL) },
      { at: 900, run: all(on(['model']), (w) => w.tag('model', 'writing from 2 passages')) },
      { at: 1500, say: { kind: 'answer', text: 'Northwind made $48.2 million in Q3 2026, up 18% on the year before.', cites: [1] } },
      { at: 2100, run: (w) => w.route(MODEL_TO_CHECK) },
      { at: 2700, run: all(on(['check']), (w) => w.tag('check', 'claims matched to the page')) },
      { at: 3200, run: (w) => w.route(CHECK_HOME), say: { kind: 'checked' } },
    ],
  },
  {
    id: 'prove',
    name: 'Prove it',
    title: 'Every claim points\nto its *page*',
    text: 'Click a citation and the original opens at that sentence, highlighted. You never have to take its word for it.',
    view: { at: [-3.4, 1.8], dist: 29 },
    beats: [
      { at: 0, run: on(['core']) },
      { at: 200, run: (w) => w.route([[-1.3, 0.4], [-3.2, 0.4], [-3.2, 1.4], [-5.3, 1.4], [-5.3, 0.4]], 'evidence') },
      { at: 900, run: (w) => (w.light(['d2'], 'evidence'), w.lift(['d2'], 0.6), w.tag('d2', 'page 1, second line'), w.scan()) },
      { at: 1200, say: { kind: 'page' } },
    ],
  },
  {
    id: 'further',
    name: 'Look further',
    title: 'Not in your files?\nIt looks *further*',
    text: 'The web and the apps you connect can fill a gap. Anything from outside is labelled, so it never passes for your document.',
    view: { at: [5.4, 0.8], dist: 40 },
    beats: [
      { at: 0, run: on(['core']), say: { kind: 'you', text: 'What is SOC 2 Type II, the thing they have to renew?' } },
      { at: 700, run: (w) => w.route([[1.3, -0.4], [7.2, -0.4], [7.2, -2.4], [8.8, -2.4]], 'outside') },
      { at: 1100, run: (w) => w.route([[1.3, 0.4], [7.2, 0.4], [7.2, 2.3], [9.1, 2.3]], 'outside') },
      { at: 1600, run: all(on(['web']), (w) => w.tag('web', 'only when needed')) },
      { at: 1900, run: on(['notion', 'linear', 'calendar', 'github']) },
      { at: 2300, say: { kind: 'answer', web: true, text: 'An independent audit of how a company protects customer data, watched over several months.' } },
    ],
  },
  {
    id: 'make',
    name: 'Make something',
    title: 'Turn it into\nsomething *new*',
    text: 'A page, a diagram, a table across files, flashcards, a quiz, a spoken overview. The facts keep their sources.',
    view: { at: [2.4, 3.4], dist: 30 },
    beats: [
      { at: 0, run: on(['core']), say: { kind: 'you', text: 'Draw the quarter as a diagram' } },
      { at: 300, run: (w) => w.route([[0.4, 1.3], [0.4, 2.8], [3.1, 2.8], [3.1, 3.7]]) },
      ...['page', 'diagram', 'table', 'cards', 'sound'].map((id, i) => ({ at: 900 + i * 250, run: on([id]) })),
      { at: 2100, say: { kind: 'diagram' } },
    ],
  },
  {
    id: 'keep',
    name: 'Keep and share',
    title: 'Keep what *matters*,\nbring your team',
    text: 'Group files into collections, pin answers to a notebook, and share a collection so a whole team asks the same papers.',
    view: { at: [-2.0, -2.6], dist: 30 },
    beats: [
      { at: 0, run: on(['core']) },
      { at: 250, run: (w) => w.route([[-0.4, -1.3], [-0.4, -3.2], [-3.0, -3.2], [-3.0, -4.6]]) },
      { at: 700, run: (w) => w.route([[-1.3, -0.4], [-2.2, -0.4], [-2.2, -3.6], [-5.2, -3.6], [-5.2, -4.4]]) },
      { at: 1000, run: all(on(['coll']), (w) => w.tag('coll', 'maps, contradictions, team')) },
      { at: 1400, run: all(on(['note']), (w) => w.tag('note', 'pinned with its source')) },
      { at: 1700, say: { kind: 'notebook' } },
    ],
  },
  {
    id: 'act',
    name: 'Act',
    title: 'It can act,\nonce you say *yes*',
    text: 'Add a deadline to your calendar. Open a ticket in Linear, Jira or GitHub. Save to Notion. You see the exact change first.',
    view: { at: [5.0, 2.0], dist: 37 },
    beats: [
      { at: 0, run: on(['core']), say: { kind: 'you', text: 'Put the SOC 2 deadline in my calendar' } },
      { at: 800, say: { kind: 'approve' } },
      { at: 2300, run: (w) => w.route([[1.3, 0.4], [7.2, 0.4], [7.2, 4.0], [9.1, 4.0]], 'outside') },
      { at: 3100, run: all(on(['calendar']), (w) => w.tag('calendar', 'added, after your yes')) },
    ],
  },
  {
    id: 'anywhere',
    name: 'Anywhere',
    title: 'Ask from\nwherever you *are*',
    text: 'A side panel in your browser. A Telegram chat on your phone. Claude, Cursor or VS Code, reading the same library.',
    view: { at: [4.4, -6.6], dist: 44 },
    beats: [
      { at: 0, run: on(['core']) },
      { at: 250, run: all((w) => w.route([[1.6, -10.0], [1.6, -2.0], [0.5, -2.0], [0.5, -1.3]], 'outside'), on(['ext']), (w) => w.tag('ext', 'ask about this page')) },
      { at: 800, run: all((w) => w.route([[4.8, -10.0], [4.8, -2.6], [2.8, -2.6], [2.8, -0.4], [1.3, -0.4]], 'outside'), on(['phone']), (w) => w.tag('phone', 'type, speak, send a file')) },
      { at: 1400, run: all((w) => w.route([[7.9, -10.0], [7.9, -4.2], [3.4, -4.2], [3.4, 0.2], [1.3, 0.2]], 'outside'), on(['claude']), (w) => w.tag('claude', 'read-only')) },
      { at: 1800, say: { kind: 'where' } },
    ],
  },
  {
    id: 'private',
    name: 'Private',
    title: 'Or keep it\nto *yourself*',
    text: 'Private mode runs the model inside your own browser, so no outside AI company sees your question, your pages or the answer.',
    view: { at: [0.8, -0.6], dist: 42 },
    beats: [
      { at: 0, run: all(on(['core', 'you', ...DOCS]), (w) => w.seal(true)) },
      { at: 900, run: all(on(['model']), (w) => w.tag('model', 'in your own browser'), (w) => w.route(YOU_IN), (w) => w.route(TO_MODEL)) },
      { at: 1200, say: { kind: 'private' } },
    ],
  },
]
