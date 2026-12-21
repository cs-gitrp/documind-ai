# Working on the DocuMind website

Read [DESIGN.md](DESIGN.md) before touching anything people see.

- **Run:** the backend on port 8001, then `npm run build` and `npx next start -p 3100`. Always `npm run build`, never
  `next build`: it copies the PDF viewer's files first. `NEXT_PUBLIC_API_URL` says where the backend is.
- **Every call to the backend** is in `lib/api.ts`; `lib/chat-stream.ts` reads an answer as it arrives. Features appear only
  when `/api/features` says the backend has them (`useFeature`).
- **New outside address?** The content policy in `proxy.ts` blocks it until it's listed there.
- **The browser extension** is in `extension/`: plain modules, no bundler. Run `node build.mjs --dev` from that folder. The
  guide it answers from is `public/about-documind.txt`; keep it true when a feature changes.
- **What's new** for people goes in `lib/whats-new.ts`, and only once it's live.
- **Before calling it done:** `npx tsc --noEmit`, the build, and a look in a real browser in both themes at phone and
  desktop size.
- Don't commit `next-env.d.ts`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
