import type { Metadata } from 'next'
import Link from 'next/link'
import { Plain } from '@/components/shared/plain'
import { ReportLink } from '@/components/layout/news'

export const metadata: Metadata = { title: 'Terms', description: 'The rules for using DocuMind, in plain words.' }

export default function TermsPage() {
  return (
    <Plain
      title={'The *terms*'}
      updated="14 December 2026"
      short={[
        'DocuMind is free to use, and comes as it is.',
        'It can be wrong. Check the source before you rely on an answer.',
        'Add only what you’re allowed to add, and keep your own copies.',
      ]}
      clauses={[
        {
          id: 'answers',
          title: 'Its answers',
          body: (
            <>
              <p>DocuMind’s answers are written by AI. It shows you where each one came from so you can check, and it can still make mistakes: miss something, misread it, or cite the wrong line.</p>
              <p>Nothing it says is legal, medical, financial or other professional advice. For anything that matters, read the source, and ask someone qualified.</p>
            </>
          ),
        },
        {
          id: 'yours',
          title: 'What you add',
          body: (
            <>
              <p>What you add stays yours. By adding it, you let DocuMind store it, read it, and send parts of it to the services it needs to answer you, as the <Link href="/privacy">privacy page</Link> describes.</p>
              <p>Add only documents you have the right to use. Please don’t add other people’s private information without their permission.</p>
              <p>DocuMind isn’t storage: documents are deleted after 7 days, so keep your own copies.</p>
            </>
          ),
        },
        {
          id: 'whose',
          title: 'Whose it is',
          body: (
            <>
              <p>DocuMind, its code, design, words and pictures, was made by Chandan Singh, who keeps all rights to it. The source is public so you can read how it works, not so it can be reused.</p>
              <p>Please don’t copy it, host your own copy, or present any part of it as your own work without written permission.</p>
            </>
          ),
        },
        {
          id: 'fair',
          title: 'Fair use',
          body: (
            <>
              <p>DocuMind runs on free services with limits, so each visitor gets a fair share of questions and uploads a day. Please don’t:</p>
              <ul>
                <li>get round those limits, or run automated programs against it without asking;</li>
                <li>try to reach other people’s libraries, or break or overload it;</li>
                <li>use it for anything illegal, or to harm or deceive people.</li>
              </ul>
            </>
          ),
        },
        {
          id: 'as-is',
          title: 'As it is',
          body: (
            <>
              <p>DocuMind is offered without any promise that it will always work, be accurate, or keep running. It may change, pause or stop at any time. As far as the law allows, the person who runs it isn’t responsible for losses that come from using it.</p>
              <p>These terms may change as DocuMind does. The date at the top says when they last did.</p>
            </>
          ),
        },
        {
          id: 'ask',
          title: 'Questions',
          body: (
            <p>
              <ReportLink>Open an issue on GitHub</ReportLink>. Issues are public, so please leave private details out.
            </p>
          ),
        },
      ]}
    />
  )
}
