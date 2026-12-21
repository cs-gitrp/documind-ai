# DocuMind browser extension

Ask the web page, PDF or YouTube video you're on. The extension sends what you choose to DocuMind, then
answers your questions about it. Every answer cites the text, and clicking a citation shows you the passage.

- **Web pages:** the readable text of the page (Mozilla Readability), split at its headings. A citation
  highlights the exact passage on the page.
- **PDFs:** the PDF link is imported by the server (scanned pages are OCR'd). A citation shows the page
  number and opens the passage in DocuMind.
- **YouTube:** the video's transcript, with the start time of each part. A citation plays the video from
  that moment.
- **Voice:** press the mic to ask out loud.
- **One library with the web app:** pair once and both show the same documents.

Works in Chrome, Edge, Brave and other Chromium browsers (side panel, version 116+) and Firefox 140+ (sidebar).

## Install

**Microsoft Edge:** [get it from the Edge store](https://microsoftedge.microsoft.com/addons/detail/documind-ask-this-page/khninghpnnakalgdnogjjhclcgnpkinl).
It updates itself.

For any other browser, download the ZIP from the
[latest release](https://github.com/cs-gitrp/documind-ai/releases/tag/extension-v1.0.0), or build it yourself (below).

**Chrome, Brave, Edge (from the ZIP):**

1. Unzip `documind-chromium-<version>.zip` into a folder you'll keep.
2. Open `chrome://extensions` (`brave://extensions`, `edge://extensions`).
3. Turn on **Developer mode** and click **Load unpacked**, then choose that folder.
4. Pin DocuMind from the extensions menu if you like.

**Firefox:** install it from Firefox Add-ons once it's listed. To try a build before that, open
`about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose
`documind-firefox-<version>.zip`. Temporary add-ons are removed when Firefox closes.

## Use

1. Open a page, PDF or YouTube video, then click the DocuMind button (or press **Alt+Shift+D**). The page hangs at the
   top of the panel.
2. Click **Add this page** (or PDF or video), or drag the loose plug into it. It's ready in a few seconds; large or scanned
   PDFs take longer.
3. Ask. Point at a citation to see the slip of paper it comes from; click either to see the line on the page, drawn with a
   highlighter.
4. **Check it** compares what the page says (or just what you've selected) with your own documents.

**On the sites you use:** in Settings, switch on YouTube, Google Docs, Gmail, Notion and others, or every site. It's on for
DocuMind's own website from the start, where the extension answers from DocuMind's guide. A DocuMind tile floats
on those sites: press it to open the panel, or point at it for quick actions (the main points, a plain explanation, a
fact-check; with text selected, they're about that). Drag it anywhere; it stays where you put it.

**Pair with the web app:** in DocuMind on the web, open **Settings → Browser extension → Show a pairing
code**. In the extension, open Settings (the gear) and type the code. Codes last 10 minutes and work once.
To go back to a separate library for this browser, use the link under the code box.

## Privacy and permissions

Nothing is read or sent until you click **Add**, **Fact-check** or a quick action, or ask a question. Then the extension sends the page's text and
its address (or the PDF link) to the DocuMind server, and your question, or the recording if you used the mic.

| Permission | Why |
|---|---|
| `activeTab` | Read the tab you clicked the DocuMind button on, and only that tab |
| `scripting` | Run the reader (and the citation highlighter) in that tab |
| `storage` | Remember your library id, and which chat goes with each document, on this device |
| `sidePanel` (Chromium) | Show the panel beside the page |
| Access to DocuMind's server and website | Talk to the DocuMind API, and show the floating tile on DocuMind itself |
| Optional: the sites you switch the floating tile on for, or every site | Show the tile there; it reads nothing until you press it |
| Optional: one site at a time | If the click didn't grant access to a tab (for example after you navigated), DocuMind asks for that site only |

The microphone is asked for the first time you press the mic, in a small DocuMind page, because a side panel
can't show the browser's prompt.

## Build

Needs Node 22+. No dependencies.

```bash
cd extension
node build.mjs          # dist/chromium, dist/firefox and their ZIPs (production server only)
node build.mjs --dev    # may also use a local backend (http://127.0.0.1:8000) and web app (localhost:3100)
node build.mjs --test   # --dev plus access to every page, for automated browser tests only; never publish it
```

In a dev build, Settings lets you choose the server. The ZIPs are reproducible: the same sources give the same
bytes.

Check the Firefox build with Mozilla's linter: `npx web-ext lint -s dist/firefox`. Four warnings are expected:
no Android minimum (the extension is desktop only), a `sidePanel` call that only runs on Chromium, and two
`innerHTML` uses inside Mozilla's own Readability.

## Layout

| Path | What |
|---|---|
| `src/panel.html`, `panel.js`, `panel.css` | The panel: the page's tag, chat, citations, settings and pairing |
| `src/ui/cord.js`, `ui/picker.js` | The cord the page hangs from; the document list |
| `src/fonts/` | Geist, Geist Mono and Newsreader (SIL Open Font License, see `OFL-*.txt`) |
| `src/background.js` | Opens the panel from the toolbar; creates this browser's library id on install |
| `src/lib/api.js`, `lib/stream.js` | DocuMind API client and the answer stream parser |
| `src/page/capture.js` | Runs in the tab: page text (Readability) or the YouTube transcript |
| `src/page/highlight.js` | Runs in the tab: highlights a cited passage, or seeks the video |
| `src/page/bubble.js` | Runs on the sites switched on in Settings: the DocuMind tile |
| `src/mic.html`, `mic.js` | One-time microphone permission page |
| `src/vendor/Readability.js` | Mozilla Readability (Apache-2.0, see `vendor/Readability.LICENSE.md`) |
| `build.mjs` | Writes each browser's manifest and the ZIPs |

## Publishing

- **Microsoft Edge Add-ons:** live since 19 December 2026. A new version goes up from Partner Center.
- **Firefox Add-ons (AMO):** free; upload the Firefox ZIP from the developer dashboard.
  - AMO asks for the data collection shown above, which is already declared in the manifest.
  - AMO may also ask for source code, because `vendor/Readability.js` is a copy of a library; point it to
    this folder.
- **Chrome Web Store:** charges a one-time US$5 developer fee. Until then, Chrome and Brave users load the ZIP
  unpacked as above.
