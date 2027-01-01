import type { Metadata } from 'next'
import Link from 'next/link'
import { Plain } from '@/components/shared/plain'
import { ReportLink } from '@/components/layout/news'

export const metadata: Metadata = { title: 'Privacy', description: 'What DocuMind does with your documents and questions, who else sees them, and how to delete them.' }

// Keep this true: when a service that sees people's data is added, changed or removed, change it here the same day.
const SEES: [string, string][] = [
  ['Groq, Google Gemini and OpenRouter', 'The AI models that write answers. They get your question, the passages needed to answer it, and the last few messages of the chat. Google may use what is sent through its free service to improve its products.'],
  ['Groq', 'Also turns spoken questions into text, so it gets the recording.'],
  ['Exa, Tavily and Wikipedia', 'Web look-up. They get a search made from your question, never text from your documents. It happens only when your documents don’t have the answer, and you can turn it off in Settings.'],
  ['Cloudflare', 'Draws a picture when you ask for one. It gets only a short description of the picture, never text from your documents.'],
  ['Hugging Face', 'Runs DocuMind’s server, where your documents and conversations are stored. Backup copies are encrypted before they are saved there.'],
  ['Vercel', 'Runs this website and counts page visits.'],
  ['Langfuse', 'May keep a record of questions, passages and answers, so problems can be found and answers improved. It is filed under a code, not your name.'],
  ['Apps you connect', 'Notion, Google Calendar, Linear, Jira, Confluence, GitHub or Telegram: only once you connect them, and only what you ask them for.'],
]

export default function PrivacyPage() {
  return (
    <Plain
      title={'What happens\nto your *files*'}
      updated="29 December 2026"
      short={[
        'You don’t need an account. If you sign in, DocuMind doesn’t keep your email address.',
        'Your documents are yours. They aren’t sold, shown to anyone else, or used for adverts.',
        'To answer you, parts of your documents are sent to AI companies. Don’t add anything you couldn’t risk being seen.',
        'Documents and conversations are deleted after 7 days. You can delete them sooner, at any time.',
      ]}
      clauses={[
        {
          id: 'what',
          title: 'What DocuMind keeps',
          body: (
            <>
              <p>
                <b>What you add and ask:</b> your documents, the searchable index made from them, your questions, the answers, and anything you pin, name or comment on.
              </p>
              <p>
                <b>A library id:</b> a random code kept in your browser, which is how DocuMind knows which library is yours. There is no name or email behind it. Anyone who gets that code can open your library, so treat it like a password.
              </p>
              <p>
                <b>If you sign in</b> with Google or GitHub: a one-way fingerprint of your email address and account number, so the same library opens on your other devices. The email address itself isn’t stored.
              </p>
              <p>There are no advertising cookies and no tracking across other websites.</p>
            </>
          ),
        },
        {
          id: 'who',
          title: 'Who else sees it',
          body: (
            <>
              <p>DocuMind is built on other companies’ services. These are the ones that can see something of yours, and what:</p>
              <dl className="divide-y divide-border border-y border-border">
                {SEES.map(([who, what]) => (
                  <div key={who} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
                    <dt className="font-medium text-foreground">{who}</dt>
                    <dd className="text-[15px]">{what}</dd>
                  </div>
                ))}
              </dl>
              <p>
                <b>Private mode</b>, in <Link href="/settings">Settings</Link>, runs the AI model inside your own browser instead. DocuMind’s server still searches your documents, but no AI company sees your question or the answer.
              </p>
            </>
          ),
        },
        {
          id: 'long',
          title: 'How long it’s kept',
          body: (
            <>
              <p>Documents, conversations, pins and collections are deleted 7 days after they were added or last used, whether or not you’re signed in. What you delete leaves the backup copies too, old versions included, usually within half an hour.</p>
              <p>
                To delete sooner: delete a document in your <Link href="/documents">Library</Link>, a conversation in <Link href="/history">History</Link>, or all your documents in <Link href="/settings">Settings</Link>. Deleting a document in the Library also removes the conversations that were only about it. If you signed in, deleting your account removes all of it at once.
              </p>
            </>
          ),
        },
        {
          id: 'training',
          title: 'Training DocuMind’s own models',
          body: (
            <>
              <p>
                DocuMind may use records of questions and answers to train its own smaller AI models, so that more answers come from DocuMind itself instead of the AI companies listed above. A record holds the question, the passages used to answer it and the answer.
              </p>
              <p>
                <b>Before a record is used,</b> names, email addresses, phone numbers, ID numbers and similar details are removed from it. Records used for training are filed under a code, not your name, and are kept for at most 90 days.
              </p>
              <p>
                <b>Never used:</b> conversations in private mode, and anything you delete. Deleting a document, a conversation or all your documents in <Link href="/settings">Settings</Link> also takes it out of every future training set.
              </p>
              <p>
                Models trained this way run only inside DocuMind and aren’t published. The models DocuMind shares openly are trained only on public documents and generated examples, never on your questions.
              </p>
            </>
          ),
        },
        {
          id: 'google',
          title: 'Google and other apps',
          body: (
            <>
              <p>
                <b>Google Drive:</b> DocuMind can open only the files you pick, uses Google’s permission once to copy each one, and doesn’t keep it.
              </p>
              <p>
                <b>Google Calendar:</b> if you connect it, DocuMind reads your events to answer your questions about them, and adds an event only after showing it to you and getting your yes.
              </p>
              <p>
                DocuMind’s use of information received from Google APIs follows the{' '}
                <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">
                  Google API Services User Data Policy
                </a>
                , including its Limited Use requirements. It isn’t used for advertising or to train AI models.
              </p>
              <p>
                Sign-ins to connected apps are stored encrypted. Disconnecting an app in <Link href="/connectors">Connectors</Link> deletes DocuMind’s sign-in to it.
              </p>
            </>
          ),
        },
        {
          id: 'extension',
          title: 'The browser extension',
          body: (
            <>
              <p>The extension reads a page only when you press something: Add, Fact-check, or a quick action. Then it sends that page’s text and address to your library. It doesn’t watch what you browse, and the floating button reads nothing by itself.</p>
              <p>It uses your microphone only while you’re recording a question.</p>
            </>
          ),
        },
        {
          id: 'sharing',
          title: 'When you share',
          body: <p>A shared chat can be read by anyone who has its link, until you turn the link off. People you invite to a collection can read everything in that collection, and can keep copies of what they read. They can’t see the rest of your library.</p>,
        },
        {
          id: 'ask',
          title: 'Questions',
          body: (
            <p>
              DocuMind is made and run by one person, Chandan Singh. The quickest way to ask about your privacy is to <ReportLink>open an issue on GitHub</ReportLink>. Issues are public, so please leave private details out.
            </p>
          ),
        },
      ]}
    />
  )
}
