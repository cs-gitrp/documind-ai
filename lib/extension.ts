/** The browser extension: where people get it. One place, so a new version changes every button at once. */
export const EXTENSION_VERSION = '1.0.0'
export const EDGE_STORE = 'https://microsoftedge.microsoft.com/addons/detail/documind-ask-this-page/khninghpnnakalgdnogjjhclcgnpkinl'
const RELEASE = `https://github.com/cs-gitrp/documind-ai/releases/download/extension-v${EXTENSION_VERSION}`
/** Chrome, Brave and other Chromium browsers with a side panel (116 or newer): the same package the Edge store has. */
export const CHROMIUM_ZIP = `${RELEASE}/documind-chromium-${EXTENSION_VERSION}.zip`
/** Firefox 140 or newer: can be tried, but Firefox forgets it when it closes until it's listed with Mozilla. */
export const FIREFOX_ZIP = `${RELEASE}/documind-firefox-${EXTENSION_VERSION}.zip`
