// Opens the DocuMind panel from the toolbar button (or Alt+Shift+D): Chrome/Edge side panel, Firefox sidebar.
// Clicking the button is also what grants activeTab, so the panel may then read that tab when asked to.

import { features } from './lib/api.js'
import { restoreSites } from './lib/sites.js'

if (globalThis.chrome?.sidePanel?.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})
} else if (globalThis.browser?.sidebarAction) {
  chrome.action.onClicked.addListener(() => browser.sidebarAction.toggle())
}

// The library id is in this storage: scripts on web pages (the tile) must not be able to read it.
chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })?.catch?.(() => {})

// Can the server fact-check? Asked once in a while, for the tile's quick actions.
let canCheck = { at: 0, on: false }
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== 'documind:can-check') return
  if (Date.now() - canCheck.at < 10 * 60_000) return reply(canCheck.on)
  features().then((f) => {
    canCheck = { at: Date.now(), on: !!f?.check }
    reply(canCheck.on)
  }, () => reply(false))
  return true
})

// Where the tile was left, as two shares of the window.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== 'documind:tile-at') return
  const share = (n) => typeof n === 'number' && n >= 0 && n <= 1
  if (msg.at) {
    if (share(msg.at.x) && share(msg.at.y)) chrome.storage.local.set({ bubbleAt: { x: msg.at.x, y: msg.at.y } })
    return
  }
  chrome.storage.local.get('bubbleAt').then(({ bubbleAt }) => reply(bubbleAt || null), () => reply(null))
  return true
})

chrome.runtime.onInstalled.addListener(async () => {
  // Each browser starts with its own anonymous library; pairing (Settings in the panel) joins the web app's.
  const { clientId } = await chrome.storage.local.get('clientId')
  if (!clientId) await chrome.storage.local.set({ clientId: crypto.randomUUID(), paired: false })
  await restoreSites()
})

// The tile (page/bubble.js) asks to open the panel for its tab. Opening must happen straight away, while the browser
// still counts the click; the panel then adds the page and does what was asked (it reads openedFrom).
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'documind:open-panel' || !sender.tab?.id) return
  const tabId = sender.tab.id
  // kept even if the panel can't be opened from here (Firefox): it's done when the panel opens, or now if it's open
  chrome.storage.session?.set({ openedFrom: { tabId, url: msg.url, then: typeof msg.then === 'string' ? msg.then : null, at: Date.now() } }).catch(() => {})
  const done = (ok) => reply({ ok })
  try {
    if (chrome.sidePanel?.open) {
      chrome.sidePanel.open({ tabId }).then(() => done(true), () => done(false))
      return true
    }
    if (globalThis.browser?.sidebarAction?.open) {
      browser.sidebarAction.open().then(() => done(true), () => browser.sidebarAction.isOpen({}).then(done, () => done(false)))
      return true
    }
  } catch {
    /* fall through */
  }
  done(false)
})
