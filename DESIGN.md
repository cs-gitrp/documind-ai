# DocuMind's design

How DocuMind looks, moves and speaks, and how to add to it without breaking the spell. The values live in
`app/globals.css`; this says what they're for.

## The idea

**Ink, paper, highlighter.** You bring documents; DocuMind finds the line that matters. So the interface is a desk: warm
paper, dark ink, and one yellow highlighter that always means *this is the evidence*. One vermilion accent marks what you can do.

**Every page is a thing you already know.** That is the rule that makes the product. A new page starts with the question:
*what is this, on a desk?*

| Page | It is | What moves |
| --- | --- | --- |
| Home | A film that plays itself, then a 3D tour | A question becomes a cited answer; a world you walk through |
| Library | A bookshelf | Books pull out to their real first page; thickness is the page count |
| Collections | Folders | Sheets fan out of them |
| Ask | A page being written | Your question is the headline; evidence is slips of paper in the margin, joined to its sentence by a thread |
| Notebook | Clippings and a manuscript | Pinned notes, torn edges, a report that writes itself in |
| History | A logbook | Four weeks of marks; the page you point at opens beside it |
| Connectors | A switchboard | Cords that swing, stretch and unplug when you pull hard |
| Benchmarks | A wall of little pages | Each is one question; the yellow line is where the answer was found |
| Models | Specimen sheets | Each shows its one job, done |
| Settings | Plain, grouped, with a sample answer that changes as you choose | |
| Errors | A cord that has come out of its socket | It swings |

Page turns slide like sheets of paper; opening something lifts it up from below. The bar at the top never moves.

## Colour

| Token | Means | Never |
| --- | --- | --- |
| `--background`, `--surface`, `--card` | The desk and what lies on it. Warm, not blue | Pure black or white |
| `--ink` / `--foreground` | Words, primary buttons | |
| `--brand` (vermilion) | The one thing to do; the accent word | Large areas; more than one per view |
| `--highlight` (yellow) | **Evidence**, and "you are here" | Decoration, warnings, buttons |
| `--paper`, `.sheet` | A document. Paper stays paper **in both themes** | Turning it dark |
| `--success`, `--warning`, `--destructive` | Status only | Branding |

Both themes are designed, not inverted. In the dark, each layer is a visible step lighter than the one under it, with an edge:
things must never blend into each other or into a pattern behind them. Text contrast is at least 4.5:1. No gradients as
decoration, no glows, no purple.

## Type

- **Geist** for everything. Headlines are big, tight and calm (`.page-title`, `.font-display`).
- **Newsreader italic** for **one accent word** in a headline, in vermilion: write `*word*` inside `<Rise>` or `<PageTitle>`.
  One per headline; never a whole sentence.
- **Geist Mono** (`.label-mono`) for file types and numbers only.

## Pieces to reuse

| Need | Use |
| --- | --- |
| A page and its title | `Page`, `PageTitle` in `components/shared/page.tsx` |
| A headline that rises in | `Rise` (`plain` for a person's own words) |
| A list to choose from | `components/ui/choice.tsx`. **Never a native `<select>`** |
| A date | `components/ui/date-field.tsx` |
| A menu or popover | the `.menu-sheet` classes, via `dropdown-menu.tsx` |
| A dialog or side panel | `dialog.tsx`, `sheet.tsx` (they rise like paper) |
| Tabs or "you are here" | `MarkerRow`: a highlighter stroke that travels |
| A document | `Cover` (its real first page), `titleOf` for its name |
| Something went wrong | `components/shared/loose.tsx` |
| Waiting for an answer | `components/shared/leafing.tsx` |
| Nothing here yet | a dashed outline (`Blank`) that says what will be here and how to start |

## Motion

It explains, or it responds to you. It is never wallpaper.

- `--ease-out-expo` for arriving; a `linear()` spring with a small overshoot for physical things; 45-70 ms between siblings.
- Only transform and opacity. Anything bigger is canvas or three.js, sleeps off screen, and lowers its resolution when slow.
- Physics where there's an object: cords are ropes, tiles are thrown, books lean.
- 60 fps on a GT 730. `prefers-reduced-motion` gets a still, complete page.

## Words

Short, plain, warm; sentence case; curly apostrophes. Say what happened and what to do next ("The search didn't get through.
Try again"). No jargon in the interface (a *passage*, not a *chunk*), no exclamation marks.

**Honest always.** Real data, real features. What isn't set up yet is never hidden or greyed: it says "Planned" quietly where
someone goes to use it, with what works today. The home page tells the whole story as it is.

## Before it's finished

- [ ] Dark and light, at 360, 390, 820, 1440 and 1920 wide; nothing sideways, cut off or overlapping
- [ ] Empty, one, many, very long, loading, failed, offline
- [ ] Keyboard, touch (nothing that only shows on hover), reduced motion, an accessibility scan
- [ ] 60 fps while it moves, no console errors
- [ ] Every control is ours; corners, shadows and spacing match their neighbours
- [ ] Would it look at home beside the Library shelf? If it could belong to any other product, start again
