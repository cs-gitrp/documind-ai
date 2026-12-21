import '@/components/inside/inside.css'
import { Contents, Cover } from '@/components/inside/cover'
import { Claim } from '@/components/inside/claim'
import { Why } from '@/components/inside/why'
import { Chapter } from '@/components/inside/kit'
import { Journey } from '@/components/inside/journey'
import { Ocr, Onnx, Passages, Sandbox } from '@/components/inside/reading'
import { Fusion, Ladder, Split } from '@/components/inside/finding'
import { Agent, Router } from '@/components/inside/thinking'
import { McpServer, Rules } from '@/components/inside/reach'
import { Guard } from '@/components/inside/guard'
import { Deploy, Queue, Threads } from '@/components/inside/scale'
import { Measured, Trained, Unproven } from '@/components/inside/trained'
import { Thumbs } from '@/components/inside/thumbs'

/** Inside: DocuMind as a workshop manual. The argument first, then every part taken apart, each figure working. */
export default function InsidePage() {
  return (
    <div className="manual">
      <Cover />
      <Thumbs />
      <div className="manual-body">
        <Claim />
        <Why />
        <Contents />

        <Chapter id="journey" n={1} title={'One question, *end to end*'} lede="Six stations between a question and a checked answer. Scroll, and the figure follows the question through each one.">
          <Journey />
        </Chapter>

        <Chapter id="reading" n={2} title={'Reading a *document*'} lede="Before anything can be found it has to be read: safely, in the right order, cut to the right size, and turned into numbers a search can compare.">
          <div className="plates">
            <Sandbox />
            <Ocr />
            <Passages />
            <Onnx />
          </div>
        </Chapter>

        <Chapter id="finding" n={3} title={'Finding the *line*'} lede="Search is the part that decides whether an answer can be right at all. Every stage here was kept because a measurement said so, and one was switched off for the same reason.">
          <div className="plates">
            <Ladder />
            <Split />
            <Fusion />
          </div>
        </Chapter>

        <Chapter id="thinking" n={4} title={'When one search *isn’t enough*'} lede="Some questions have several parts. For those, and only those, a small graph plans, searches, grades its own evidence and checks what it wrote.">
          <div className="plates">
            <Agent />
          </div>
        </Chapter>

        <Chapter id="models" n={5} title={'Talking to the *models*'} lede="Free language models run out and fail. DocuMind never names one directly: it asks a router for a role, and the router decides who answers.">
          <div className="plates">
            <Router />
          </div>
        </Chapter>

        <Chapter id="reach" n={6} title={'Reaching *other apps*'} lede="DocuMind is a server for your assistants and a client of your apps. Reading is easy to allow; acting is never automatic.">
          <div className="plates">
            <McpServer />
            <Rules />
          </div>
        </Chapter>

        <Chapter id="guard" n={7} title={'Standing *guard*'} lede="A document can try to give the model orders. Four layers stand between what a file says and what DocuMind does, and each was measured against attacks it never saw.">
          <div className="plates">
            <Guard />
          </div>
        </Chapter>

        <Chapter id="scale" n={8} title={'Built to *scale*'} lede="It runs free on one container today, and as a load-balanced fleet when it has to. The same code, and the failures it was built to survive.">
          <div className="plates">
            <Queue />
            <Deploy />
            <Threads />
          </div>
        </Chapter>

        <Chapter id="trained" n={9} title={'Models *trained* for it'} lede="Where a general model was slow, costly or unsure, a small one was trained for the single job, and kept only if it beat what it replaced.">
          <Trained />
        </Chapter>

        <Chapter id="measured" n={10} title={'Measured, *every day*'} lede="Everything above is a claim until it’s measured again. So it is, on a clock, and a change that makes it worse can’t ship.">
          <div className="plates">
            <Measured />
            <Unproven />
          </div>
        </Chapter>
      </div>
    </div>
  )
}
