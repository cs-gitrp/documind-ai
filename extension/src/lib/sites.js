// The sites DocuMind's floating tile (page/bubble.js) can be switched on for. Each is a content script registered for
// exactly that site, with the browser's permission for it, asked for when the switch is turned on. DocuMind's own
// website comes with the extension, so it's on from the start.
import { CONFIG } from '../config.js'

// no ports: Firefox's match patterns don't allow them
const HOME = [...new Set(CONFIG.webs.map((w) => `${new URL(w).protocol}//${new URL(w).hostname}/*`))]

export const SITES = [
  { id: 'all', icon: 'globe', name: 'Every site', reg: 'documind-bubble-all', matches: ['https://*/*', 'http://*/*'] },
  { id: 'documind', icon: 'mark', name: 'DocuMind', reg: 'documind-bubble-home', matches: HOME },
  { id: 'youtube', icon: 'play', name: 'YouTube', reg: 'documind-bubble-youtube', matches: ['https://www.youtube.com/*', 'https://m.youtube.com/*'] },
  { id: 'docs', icon: 'doc', name: 'Google Docs', reg: 'documind-bubble-docs', matches: ['https://docs.google.com/*'] },
  { id: 'gmail', icon: 'mail', name: 'Gmail', reg: 'documind-bubble-gmail', matches: ['https://mail.google.com/*'] },
  { id: 'notion', icon: 'notion', name: 'Notion', reg: 'documind-bubble', matches: ['https://notion.so/*', 'https://*.notion.so/*', 'https://*.notion.com/*', 'https://*.notion.site/*'] },
  { id: 'slack', icon: 'hash', name: 'Slack', reg: 'documind-bubble-slack', matches: ['https://app.slack.com/*'] },
  { id: 'teams', icon: 'people', name: 'Microsoft Teams', reg: 'documind-bubble-teams', matches: ['https://teams.microsoft.com/*', 'https://teams.live.com/*', 'https://teams.cloud.microsoft/*'] },
  { id: 'atlassian', icon: 'triangle', name: 'Jira and Confluence', reg: 'documind-bubble-atlassian', matches: ['https://*.atlassian.net/*'] },
  { id: 'github', icon: 'github', name: 'GitHub', reg: 'documind-bubble-github', matches: ['https://github.com/*'] },
  { id: 'linear', icon: 'kanban', name: 'Linear', reg: 'documind-bubble-linear', matches: ['https://linear.app/*'] },
]

/** The ids of the sites it's on for now. */
export async function sitesOn() {
  const regs = new Set((await chrome.scripting.getRegisteredContentScripts().catch(() => [])).map((r) => r.id))
  return new Set(SITES.filter((s) => regs.has(s.reg)).map((s) => s.id))
}

/** Runs something in every open tab of a site, so a switch works at once, with nothing to reload. */
async function eachTab(site, what) {
  const tabs = await chrome.tabs.query({ url: site.matches }).catch(() => [])
  await Promise.all(tabs.map((t) => chrome.scripting.executeScript({ target: { tabId: t.id }, ...what }).catch(() => {})))
}

const TILE = { files: ['page/bubble.js'] }

async function turnOn(site) {
  if (!(await sitesOn()).has(site.id)) {
    await chrome.scripting.registerContentScripts([{ id: site.reg, matches: site.matches, js: TILE.files, runAt: 'document_idle' }])
  }
  await eachTab(site, TILE)
}

/** Off means off: the browser's permission goes back too, unless another switch is using it. */
async function letGo(site) {
  const on = await sitesOn()
  const used = new Set(SITES.filter((s) => on.has(s.id)).flatMap((s) => s.matches))
  const origins = site.matches.filter((m) => !used.has(m))
  if (origins.length) await chrome.permissions.remove({ origins }).catch(() => {})      // its own website is built in: refused
  // giving "every site" back can take other sites' along: their switches must not say on
  for (const s of SITES) {
    if (on.has(s.id) && !(await chrome.permissions.contains({ origins: s.matches }).catch(() => true))) {
      await chrome.scripting.unregisterContentScripts({ ids: [s.reg] }).catch(() => {})
    }
  }
}

/** Switches a site on or off. The browser's permission must already be there. */
export async function setSite(site, on) {
  if (on) {
    await turnOn(site)
  } else {
    if ((await sitesOn()).has(site.id)) await chrome.scripting.unregisterContentScripts({ ids: [site.reg] })
    const still = await sitesOn()
    if (!still.has('all')) {
      // off every open tab, except where another switch still has it on
      await eachTab(site, { func: () => document.getElementById('documind-bubble-host')?.remove() })
      for (const s of SITES) if (still.has(s.id)) await eachTab(s, TILE)
    }
    await letGo(site)
  }
  await chrome.storage.local.set({ bubbleOn: [...(await sitesOn())] })
}

/** After an install or an update: browsers drop registered scripts on every update, so they're put back. */
export async function restoreSites() {
  const { bubbleOn = ['documind'] } = await chrome.storage.local.get('bubbleOn')
  for (const site of SITES.filter((s) => bubbleOn.includes(s.id))) {
    if (await chrome.permissions.contains({ origins: site.matches }).catch(() => false)) await turnOn(site).catch(() => {})
  }
  await chrome.storage.local.set({ bubbleOn })
}
