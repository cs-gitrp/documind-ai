// Opens the DocuMind panel from the toolbar button (or Alt+Shift+D): Chrome/Edge side panel, Firefox sidebar.
// Clicking the button is also what grants activeTab, so the panel may then read that tab when asked to.

if (globalThis.chrome?.sidePanel?.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})
} else if (globalThis.browser?.sidebarAction) {
  chrome.action.onClicked.addListener(() => browser.sidebarAction.toggle())
}

chrome.runtime.onInstalled.addListener(async () => {
  // Each browser starts with its own anonymous library; pairing (Settings in the panel) joins the web app's.
  const { clientId } = await chrome.storage.local.get('clientId')
  if (!clientId) await chrome.storage.local.set({ clientId: crypto.randomUUID(), paired: false })
})
