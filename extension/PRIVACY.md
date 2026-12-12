# DocuMind browser extension: privacy policy

*Last changed 12 December 2026.*

DocuMind lets you add the page, PDF or YouTube video you're on to your own library, and ask questions about it. Every answer
shows the passage it came from. This page says what the extension reads, where it goes, and what you can do about it.

## The short of it

- **It reads nothing until you ask.** Only when you press Add, Fact-check, a quick action on the floating tile, or ask a
  question.
- **What you add goes to DocuMind's server, to answer you.** Nothing is sold, shown to advertisers, or used for adverts.
- **Your documents and conversations are deleted after 7 days.** You can delete them sooner, at any time.
- **No account is needed.**

## What the extension reads, and when

| When you | It reads | And sends |
| --- | --- | --- |
| Press **Add** (or drag the plug in) | The readable text of the current tab, or its YouTube transcript | The text, the page's title and address. For a PDF, only its address: the server fetches it |
| Press **Fact-check** | What you selected, or the page's readable text | That text (at most 8,000 characters) |
| Use a **quick action** on the tile | As for Add or Fact-check, for the tab you pressed it on | As above, plus the question |
| **Ask** a question | Nothing on the page | Your question |
| Use the **microphone** | Your recording | The recording, which Groq turns into text. It isn't kept |

It never reads pages in the background, and never reads your browsing history, cookies, passwords or other tabs.

## Where it goes

- **DocuMind's server** stores what you add as a document in your library, finds the passages that answer you, and keeps
  your conversation so follow-up questions make sense.
- To write answers, the question and the relevant passages go to the AI models DocuMind uses (Groq, Google Gemini,
  OpenRouter). Google's free service may use what it receives to improve its products, so don't add anything you couldn't
  risk being seen.
- When your documents don't cover a question, the question alone (never your documents) may be sent to a web search
  service (Wikipedia, Exa or Tavily). You can turn this off on DocuMind's website, under Settings.

## What is kept, and for how long

- **On DocuMind's server:** your documents, the index made from them, and your conversations, for 7 days. Then they're
  deleted.
- **In your browser:** a random library id (it's how DocuMind knows which documents are yours; it isn't linked to who you
  are), which conversation goes with each document, where you left the floating tile, and your settings. Removing the
  extension removes them.

## The floating tile

You can switch on a small DocuMind tile for sites you choose. Your browser asks your permission for each one. The tile
itself reads nothing: only pressing it, or one of its quick actions, does. Turning a site off gives its permission back.

## Linking to DocuMind on the web

If you type a pairing code from DocuMind's website, the extension and the website share one library. Pages you added
before linking come along with it.

## Your choices

- **Delete** any document or conversation on DocuMind's website, at any time.
- **Unlink** in the extension's Settings, to go back to a separate library.
- **Remove the extension** to delete everything it kept in your browser.

## Questions

Open an issue at [github.com/cs-gitrp/documind-ai/issues](https://github.com/cs-gitrp/documind-ai/issues). Leave out
anything private: issues are public.
