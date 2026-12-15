// The DocuMind bubble: a small button on the sites you switch on in the extension's Settings (Notion first).
// Clicking it opens the DocuMind panel beside the page, ready to add the page and answer about it.
// It reads nothing by itself: the page is only read when the panel adds it, after your click.
;(() => {
  if (window.top !== window || document.getElementById('documind-bubble-host')) return
  const KEY = `documind-bubble-hidden:${location.hostname}`
  try {
    if (sessionStorage.getItem(KEY)) return
  } catch {
    /* storage blocked: show the bubble anyway */
  }

  const host = document.createElement('div')
  host.id = 'documind-bubble-host'
  host.style.cssText = 'position:fixed;right:20px;bottom:76px;z-index:2147483646;'
  const root = host.attachShadow({ mode: 'closed' })
  root.innerHTML = `
    <style>
      :host { all: initial; }
      .wrap { position: relative; font: 500 13px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; }
      button.bub {
        width: 44px; height: 44px; border-radius: 50%; border: 1px solid rgba(0,0,0,.08); cursor: pointer;
        background: #1c1b19; display: grid; place-items: center; padding: 0;
        box-shadow: 0 6px 18px rgba(0,0,0,.22), 0 1px 2px rgba(0,0,0,.2);
        transition: transform .18s cubic-bezier(.16,1,.3,1), box-shadow .18s;
      }
      button.bub:hover { transform: translateY(-2px) scale(1.04); box-shadow: 0 10px 24px rgba(0,0,0,.28); }
      button.bub:focus-visible { outline: 2px solid #e2552b; outline-offset: 3px; }
      .ring { position: absolute; inset: -5px; border-radius: 50%; border: 1.5px solid rgba(226,85,43,.55);
        animation: pulse 3s cubic-bezier(.16,1,.3,1) infinite; pointer-events: none; }
      @keyframes pulse { 0% { transform: scale(.9); opacity: .9 } 100% { transform: scale(1.5); opacity: 0 } }
      @media (prefers-reduced-motion: reduce) { .ring { animation: none; opacity: 0 } button.bub { transition: none } }
      .tip { position: absolute; right: 54px; top: 50%; transform: translateY(-50%) translateX(6px); white-space: nowrap;
        background: #1c1b19; color: #f1ede6; padding: 7px 10px; border-radius: 8px; opacity: 0; pointer-events: none;
        transition: opacity .15s, transform .15s; box-shadow: 0 6px 18px rgba(0,0,0,.22); }
      .wrap:hover .tip, button.bub:focus-visible + .tip { opacity: 1; transform: translateY(-50%) translateX(0); }
      .x { position: absolute; top: -6px; right: -6px; width: 18px; height: 18px; border-radius: 50%; border: 0;
        background: #fff; color: #444; font-size: 12px; line-height: 18px; cursor: pointer; display: none;
        box-shadow: 0 1px 3px rgba(0,0,0,.3); padding: 0; }
      .wrap:hover .x { display: block; }
      .note { position: absolute; right: 0; bottom: 54px; width: 230px; background: #fff; color: #222; padding: 10px 12px;
        border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,.2); display: none; }
    </style>
    <div class="wrap">
      <span class="ring"></span>
      <button class="bub" aria-label="Ask DocuMind about this page">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="3" width="16" height="18" rx="3" fill="#faf8f4"/>
          <rect x="7" y="7" width="10" height="1.8" rx=".9" fill="#1c1b19"/>
          <rect x="7" y="11" width="10" height="2.4" rx="1" fill="#e2552b"/>
          <rect x="7" y="15.5" width="7" height="1.8" rx=".9" fill="#1c1b19"/>
        </svg>
      </button>
      <span class="tip">Ask DocuMind about this page</span>
      <button class="x" aria-label="Hide on this site until the tab is closed" title="Hide here">×</button>
      <div class="note" role="status"></div>
    </div>`

  const note = root.querySelector('.note')
  const say = (text) => {
    note.textContent = text
    note.style.display = 'block'
    setTimeout(() => (note.style.display = 'none'), 6000)
  }

  root.querySelector('button.bub').addEventListener('click', async () => {
    try {
      const res = await chrome.runtime.sendMessage({ type: 'documind:open-panel', url: location.href, title: document.title })
      if (!res?.ok) say('Click the DocuMind button in your browser’s toolbar to open the panel.')
    } catch {
      say('DocuMind was updated. Reload this page to use the bubble again.')
    }
  })
  root.querySelector('.x').addEventListener('click', () => {
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* ignore */
    }
    host.remove()
  })
  document.documentElement.appendChild(host)
})()
