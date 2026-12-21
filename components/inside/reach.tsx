'use client'

import { useState } from 'react'
import { ArrowRight, Check, Hand, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Knob, Plate } from './kit'

const TOOLS = ['list_documents', 'search_documents', 'get_passage', 'ask', 'verify_answer', 'extract_table', 'research', 'get_brief', 'get_actions']

/** 6.1 DocuMind as a server: any assistant that speaks MCP can search your library, and only read it. */
export function McpServer() {
  return (
    <Plate
      no="6.1"
      title="An MCP server of its own"
      caption="Claude, ChatGPT or any assistant that speaks the Model Context Protocol can connect to your library and use it as a tool. Every tool only reads. Sign-in is OAuth: the assistant never sees a password, and its access can be taken back."
      specs={[
        { label: 'Transport', value: 'Streamable HTTP at /mcp, and stdio', src: 'mcp_server/server.py' },
        { label: 'Tokens', value: '1-day access, rotating 90-day refresh, stored hashed', src: 'services/mcp_oauth.py' },
      ]}
    >
      <div className="mcp">
        <div className="mcp-client">
          <span className="label-mono">Your assistant</span>
          <span className="mcp-bubble">Find where my lease mentions notice.</span>
        </div>
        <div className="mcp-wire" aria-hidden="true">
          <span className="label-mono">MCP · OAuth</span>
        </div>
        <ul className="mcp-tools">
          {TOOLS.map((t, i) => (
            <li key={t} style={{ ['--i' as string]: i }} className={cn(t === 'search_documents' && 'is-call')}>
              <span className="label-mono">{t}</span>
            </li>
          ))}
        </ul>
      </div>
    </Plate>
  )
}

/** 6.2 Connectors: reading, importing and acting are three different permissions, and acting always asks. */
export function Rules() {
  const [asked, setAsked] = useState<'idle' | 'preview' | 'done'>('idle')
  return (
    <Plate
      no="6.2"
      title="Read, import, act"
      wide
      caption="A connected app can be read, imported from, or acted on, and each is its own switch. Acting is never automatic: the assistant can only prepare a preview, and it runs from your click. A document that says “create an issue” can’t make one: text planted in all five apps caused zero actions in the tests."
      specs={[
        { label: 'Sign-in', value: 'Notion, Linear, Jira: remote MCP, discovery + PKCE · GitHub, Calendar: OAuth', src: 'services/connectors/oauth.py' },
        { label: 'Stored', value: 'sign-ins encrypted (Fernet)', src: 'services/connectors/' },
        { label: 'Planted text', value: '0 actions across 5 apps', src: 'tests/test_connectors_poisoned.py' },
      ]}
    >
      <div className="rules">
        <table className="rules-table">
          <thead>
            <tr>
              <th />
              <th className="label-mono">Read</th>
              <th className="label-mono">Import</th>
              <th className="label-mono">Act</th>
            </tr>
          </thead>
          <tbody>
            {['Notion', 'Linear', 'GitHub', 'Google Calendar'].map((app) => (
              <tr key={app}>
                <td>{app}</td>
                <td>
                  <span className="rule is-on">Allowed</span>
                </td>
                <td>
                  <span className="rule is-on">Allowed</span>
                </td>
                <td>
                  <span className="rule is-ask">Ask first</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="act">
          <p className="label-mono">An action, start to end</p>
          <ol className="act-steps">
            <li className={cn(asked !== 'idle' && 'is-done')}>
              <Hand className="size-4" /> The assistant proposes: “Create issue: Renew lease by 30 June”
            </li>
            <li className={cn(asked === 'preview' && 'is-here', asked === 'done' && 'is-done')}>
              <ShieldCheck className="size-4" /> You see exactly what will be sent
            </li>
            <li className={cn(asked === 'done' && 'is-done')}>
              <Check className="size-4" /> It runs only from your press
            </li>
          </ol>
          {asked === 'idle' && (
            <Knob onClick={() => setAsked('preview')}>
              Propose an action <ArrowRight className="size-3.5" />
            </Knob>
          )}
          {asked === 'preview' && (
            <div className="act-preview">
              <p className="label-mono">Preview · Linear</p>
              <p>Create issue “Renew lease by 30 June” in Home</p>
              <span className="act-buttons">
                <Knob onClick={() => setAsked('done')}>Create it</Knob>
                <Knob onClick={() => setAsked('idle')}>Cancel</Knob>
              </span>
            </div>
          )}
          {asked === 'done' && (
            <p className="act-done">
              Created, because you pressed it. <button type="button" className="cutter-reset" onClick={() => setAsked('idle')}>Again</button>
            </p>
          )}
        </div>
      </div>
    </Plate>
  )
}
