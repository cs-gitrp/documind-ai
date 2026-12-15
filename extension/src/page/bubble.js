// The DocuMind tile: floats on the sites you switch on in the extension's Settings. Press it to open the DocuMind panel
// beside the page; point at it and quick actions come out on a cord. Drag it (or throw it) anywhere, and it stays there.
// It reads nothing by itself: the page is only read when the panel does it, after your click.
;(() => {
  if (window.top !== window || document.getElementById('documind-bubble-host')) return
  const KEY = `documind-bubble-hidden:${location.hostname}`
  try {
    if (sessionStorage.getItem(KEY)) return
  } catch {
    /* storage blocked: show the tile anyway */
  }

  const W = 64
  const H = 46
  const EDGE = 10              // it stays this far inside the window
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  // what it offers; the panel (panel.js, fromBubble) knows what each one means
  const ACTIONS = [
    { id: 'points', text: 'Give me the main points' },
    { id: 'simple', text: 'Explain it simply' },
    { id: 'check', text: 'Fact-check this page' },
  ]
  const ON_SELECTION = [
    { id: 'explain', text: 'Explain what I selected' },
    { id: 'check', text: 'Fact-check what I selected' },
    { id: 'points', text: 'Give me the main points' },
  ]
  const ON_VIDEO = [
    { id: 'points', text: 'Give me the main points' },
    { id: 'simple', text: 'Explain it simply' },
    { id: 'remember', text: 'What should I remember?' },
  ]
  const ON_DOCUMIND = [
    { id: 'what', text: 'What can DocuMind do?' },
    { id: 'how', text: 'How does this page work?' },
  ]
  /** What it offers here, now (a site like YouTube changes page without loading). */
  const offers = () => {
    if (document.querySelector('meta[name="application-name"]')?.content === 'DocuMind' && !location.pathname.startsWith('/share/')) return ON_DOCUMIND
    if (/(^|\.)youtube\.com$/.test(location.hostname)) return location.pathname === '/watch' ? ON_VIDEO : []
    const list = picked() ? ON_SELECTION : ACTIONS
    return checkOn ? list : list.filter((a) => a.id !== 'check')
  }
  let checkOn = false                     // only once the server says it can (background.js)
  const picked = () => String(getSelection?.() || '').trim().split(/\s+/).length >= 5

  const host = document.createElement('div')
  host.id = 'documind-bubble-host'
  host.style.cssText = `all:initial;position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:2147483646;`
  const root = host.attachShadow({ mode: 'closed' })
  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; }
      button { font: inherit; margin: 0; padding: 0; border: 0; background: none; color: inherit; cursor: pointer; text-align: left; }
      .wrap { position: absolute; inset: 0; font: 500 13.5px/1.25 system-ui, -apple-system, "Segoe UI", sans-serif; letter-spacing: -.006em; user-select: none; -webkit-user-select: none; }

      .tile { position: absolute; inset: 0; display: flex; align-items: center; border-radius: 16px; background: #1d1b18; color: #f2eee7; touch-action: none; cursor: grab;
        box-shadow: 0 0 0 1px rgba(255,255,255,.14), 0 1px 2px rgba(0,0,0,.25), 0 10px 26px -6px rgba(0,0,0,.45); transition: box-shadow .2s, scale .3s cubic-bezier(.16,1,.3,1); animation: bob 5.5s ease-in-out infinite alternate; }
      .wrap.open .tile, .wrap.held .tile { animation-play-state: paused; box-shadow: 0 0 0 1px rgba(255,255,255,.18), 0 16px 34px -6px rgba(0,0,0,.52); }
      .wrap.held .tile { cursor: grabbing; scale: 1.06; }
      .tile:focus-visible { outline: 2px solid #e2552b; outline-offset: 3px; }
      @keyframes bob { from { translate: 0 -1.5px; } to { translate: 0 2px; } }
      .logo { width: 26px; height: 26px; margin-left: 11px; flex: none; }
      .stroke { transform-box: fill-box; transform-origin: 0 50%; }
      .wrap.open .stroke { animation: mark .7s cubic-bezier(.16,1,.3,1); }
      @keyframes mark { from { transform: scaleX(0); } }
      .dots { display: grid; grid-template-columns: repeat(2, 3px); gap: 3px; margin-left: 9px; opacity: .42; transition: opacity .2s; }
      .wrap:hover .dots { opacity: .85; }
      .dots i { width: 3px; height: 3px; border-radius: 50%; background: currentColor; }

      .x { position: absolute; z-index: 2; top: -7px; right: -7px; width: 20px; height: 20px; border-radius: 50%; background: #f2eee7; color: #1d1b18; font-size: 14px; line-height: 20px; text-align: center; opacity: 0; scale: .6; pointer-events: none;
        box-shadow: 0 1px 4px rgba(0,0,0,.35); transition: opacity .15s, scale .25s cubic-bezier(.16,1,.3,1); }
      .wrap.open .x { opacity: 1; scale: 1; pointer-events: auto; }
      .wrap.down .x { top: auto; bottom: -7px; }

      /* the quick actions: paper tags strung on a cord */
      .string { position: absolute; right: 0; bottom: 100%; display: flex; flex-direction: column; align-items: flex-end; gap: 9px; padding-bottom: 17px; visibility: hidden; pointer-events: none; transition: visibility 0s .22s; }
      .wrap.down .string { bottom: auto; top: 100%; flex-direction: column-reverse; padding: 17px 0 0; }
      .wrap.left .string { right: auto; left: 0; align-items: flex-start; }
      .wrap.open .string { visibility: visible; pointer-events: auto; transition-delay: 0s; }
      .cord { position: absolute; z-index: 0; right: 22px; top: 20px; bottom: 0; width: 4px; border-radius: 4px; background: linear-gradient(90deg, rgba(255,255,255,.28), transparent 45%) #d9532a; box-shadow: 1px 2px 4px rgba(0,0,0,.25); transform: scaleY(0); transform-origin: 50% 100%; transition: transform .22s cubic-bezier(.5,0,.8,.4); }
      .wrap.down .cord { top: 0; bottom: 20px; transform-origin: 50% 0; }
      .wrap.left .cord { right: auto; left: 22px; }
      .wrap.open .cord { transform: none; transition: transform .42s cubic-bezier(.16,1,.3,1); }
      .wrap.bare .string { display: none; }
      .act { position: relative; z-index: 1; display: flex; align-items: center; min-height: 40px; padding: 8px 44px 8px 16px; border-radius: 13px; background: #faf7f0; color: #24211c; white-space: nowrap; opacity: 0; transform-origin: calc(100% - 24px) 50%; transform: translateY(14px) rotate(5deg) scale(.94);
        box-shadow: 0 0 0 .5px rgba(0,0,0,.14), 0 1px 2px rgba(0,0,0,.1), 0 10px 24px -8px rgba(0,0,0,.34); transition: opacity .14s, transform .2s, box-shadow .2s; }
      .wrap.left .act { padding: 8px 16px 8px 44px; transform-origin: 24px 50%; transform: translateY(14px) rotate(-5deg) scale(.94); }
      .wrap.down .act { transform: translateY(-14px) rotate(-4deg) scale(.94); }
      .wrap.open .act { opacity: 1; transform: none; transition: opacity .2s, transform .62s linear(0, .42 14%, .92 30%, 1.05 42%, 1.01 60%, .995 78%, 1), box-shadow .2s; transition-delay: calc(var(--n) * 45ms); }
      .act::before { content: ''; position: absolute; right: 17px; top: 50%; width: 14px; height: 14px; margin-top: -7px; border-radius: 50%; border: 3px solid #d9532a; background: #24211c; }
      .wrap.left .act::before { right: auto; left: 17px; }
      .act span { background: linear-gradient(#ffe066, #ffe066) 0 88% / 0% .5em no-repeat; transition: background-size .5s cubic-bezier(.16,1,.3,1); }
      .act:hover span, .act:focus-visible span { background-size: 100% .5em; }
      .wrap.open .act:hover, .wrap.open .act:focus-visible { transform: rotate(-1.6deg); transition-delay: 0s; box-shadow: 0 0 0 .5px rgba(0,0,0,.14), 0 16px 32px -8px rgba(0,0,0,.42); }
      .wrap.left.open .act:hover { transform: rotate(1.6deg); }
      .act:focus-visible { outline: 2px solid #e2552b; outline-offset: 2px; }

      .note { position: absolute; z-index: 3; right: 0; bottom: calc(100% + 14px); width: 236px; padding: 12px 14px 12px 18px; border-radius: 4px; background: #faf7f0; color: #26231e; font-weight: 400; line-height: 1.45; display: none;
        box-shadow: 0 0 0 .5px rgba(0,0,0,.14), 0 16px 34px -10px rgba(0,0,0,.4); border-left: 4px solid #f2d64b; }
      .wrap.down .note { bottom: auto; top: calc(100% + 14px); }
      .wrap.left .note { right: auto; left: 0; }
      @media (prefers-reduced-motion: reduce) { .tile, .wrap.open .stroke { animation: none; } .tile, .act, .wrap.open .act, .cord, .x { transition: none; transform: none; } }
      @media print { .wrap { display: none; } }
    </style>
    <div class="wrap">
      <div class="string" role="group" aria-label="Quick actions"><span class="cord"></span></div>
      <button class="tile" aria-label="Open DocuMind beside this page">
        <svg class="logo" viewBox="3.500 3.500 21 21" aria-hidden="true">
          <rect x="7" y="7.500" width="11" height="2" rx="1" fill="#f2eee7" opacity=".55"/>
          <g class="stroke"><rect x="6" y="12.600" width="16" height="4.200" rx="1.400" fill="#e2552b"/><rect x="7" y="13.600" width="13" height="2" rx="1" fill="#faf7f0"/></g>
          <rect x="7" y="19.500" width="8" height="2" rx="1" fill="#f2eee7" opacity=".55"/>
        </svg>
        <span class="dots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>
      </button>
      <button class="x" aria-label="Hide on this site until the tab is closed" title="Hide on this site">×</button>
      <div class="note" role="status"></div>
    </div>`

  const wrap = root.querySelector('.wrap')
  const tile = root.querySelector('.tile')
  const string = root.querySelector('.string')
  const note = root.querySelector('.note')

  const say = (text) => {
    note.textContent = text
    note.style.display = 'block'
    setTimeout(() => (note.style.display = 'none'), 6000)
  }

  const openPanel = async (then) => {
    close()
    try {
      const res = await chrome.runtime.sendMessage({ type: 'documind:open-panel', url: location.href, title: document.title, then })
      if (!res?.ok) say('Click the DocuMind button in your browser’s toolbar to open the panel.')
    } catch {
      say('DocuMind was updated. Reload this page to use it again.')
    }
  }

  // ── The quick actions ──

  let closing = 0
  const open = () => {
    clearTimeout(closing)
    if (held || wrap.classList.contains('open')) return
    const list = offers()
    string.querySelectorAll('.act').forEach((b) => b.remove())
    list.forEach((a, i) => {
      const b = document.createElement('button')
      b.className = 'act'
      const words = document.createElement('span')
      words.textContent = a.text
      b.append(words)
      b.style.setProperty('--n', list.length - 1 - i)      // nearest the tile first
      b.addEventListener('mousedown', (e) => e.preventDefault())   // keeps what's selected on the page
      b.addEventListener('click', () => openPanel(a.id))
      string.append(b)
    })
    void string.offsetWidth
    wrap.classList.add('open')
    wrap.classList.toggle('bare', !list.length)
  }
  const close = () => {
    clearTimeout(closing)
    wrap.classList.remove('open')
  }
  let opening = 0
  // on any movement, not only on arriving: after a drag the pointer is already here
  wrap.addEventListener('pointermove', (e) => {
    clearTimeout(closing)
    if (e.pointerType === 'touch' || opening || held || gliding || wrap.classList.contains('open')) return
    opening = setTimeout(() => {
      opening = 0
      open()
    }, 130)
  })
  wrap.addEventListener('pointerleave', () => {
    clearTimeout(opening)
    opening = 0
    closing = setTimeout(close, 320)
  })
  wrap.addEventListener('focusin', (e) => e.target.matches(':focus-visible') && open())
  wrap.addEventListener('focusout', (e) => !wrap.contains(e.relatedTarget) && (closing = setTimeout(close, 200)))
  wrap.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    close()
  })

  // ── Where it is: anywhere in the window, remembered as a share of it so it fits every window ──

  let x = 0
  let y = 0
  let vx = 0
  let vy = 0
  let at = { x: 1, y: 0.88 }
  let gliding = false
  const room = () => ({ w: Math.max(1, document.documentElement.clientWidth - W - EDGE * 2), h: Math.max(1, innerHeight - H - EDGE * 2) })
  const keepIn = () => {
    const { w, h } = room()
    x = Math.max(EDGE, Math.min(EDGE + w, x))
    y = Math.max(EDGE, Math.min(EDGE + h, y))
  }
  const show = (lean = 0) => {
    host.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${lean.toFixed(2)}deg)`
    // the actions come out towards the middle of the window
    const { w, h } = room()
    wrap.classList.toggle('left', x - EDGE < w / 2)
    wrap.classList.toggle('down', y - EDGE < h / 3)
  }
  const place = () => {
    const { w, h } = room()
    x = EDGE + at.x * w
    y = EDGE + at.y * h
    show()
  }
  const tell = async (msg) => chrome.runtime.sendMessage({ type: 'documind:tile-at', ...msg })      // storage isn't for pages
  const remember = () => {
    const { w, h } = room()
    at = { x: (x - EDGE) / w, y: (y - EDGE) / h }
    tell({ at }).catch(() => {})
  }
  place()
  chrome.runtime.sendMessage({ type: 'documind:can-check' }).then((on) => (checkOn = !!on), () => {})
  tell({}).then((b) => {
    const share = (n) => typeof n === 'number' && n >= 0 && n <= 1
    if (b && share(b.x) && share(b.y)) {
      at = b
      place()
    }
  }, () => {})
  addEventListener('resize', place)

  /** Let go while moving, it glides on and bounces off the sides. */
  const glide = () => {
    if (calm) vx = vy = 0
    if (gliding) return
    gliding = true
    let last = performance.now()
    const frame = (now) => {
      const dt = Math.min(0.032, (now - last) / 1000)
      last = now
      if (held) return (gliding = false)
      x += vx * dt
      y += vy * dt
      const { w, h } = room()
      if (x < EDGE || x > EDGE + w) vx *= -0.45
      if (y < EDGE || y > EDGE + h) vy *= -0.45
      keepIn()
      const slow = Math.exp(-4.2 * dt)
      vx *= slow
      vy *= slow
      show(Math.max(-9, Math.min(9, vx * 0.011)))
      if (Math.hypot(vx, vy) < 9) {
        gliding = false
        show()
        remember()
        return
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }

  // ── Dragging it, pressing it ──

  let held = null
  let dragged = false
  tile.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.preventDefault()                            // keeps what's selected on the page
    dragged = false
    held = { dx: e.clientX - x, dy: e.clientY - y, px: e.clientX, py: e.clientY, t: e.timeStamp, moving: false }
    tile.setPointerCapture(e.pointerId)
  })
  tile.addEventListener('pointermove', (e) => {
    if (!held) return
    if (!held.moving) {
      if (Math.hypot(e.clientX - held.px, e.clientY - held.py) < 5) return
      held.moving = dragged = true
      vx = vy = 0
      wrap.classList.add('held')
      clearTimeout(opening)
      opening = 0
      close()
    }
    const dt = Math.max(0.004, (e.timeStamp - held.t) / 1000)
    const fresh = 1 - Math.exp(-dt / 0.035)       // the last few hundredths of a second are what count as a throw
    vx += ((e.clientX - held.px) / dt - vx) * fresh
    vy += ((e.clientY - held.py) / dt - vy) * fresh
    Object.assign(held, { px: e.clientX, py: e.clientY, t: e.timeStamp })
    x = e.clientX - held.dx
    y = e.clientY - held.dy
    keepIn()
    show(calm ? 0 : Math.max(-9, Math.min(9, vx * 0.011)))
  })
  const release = (e) => {
    if (!held) return
    const { moving, t } = held
    held = null
    wrap.classList.remove('held')
    if (!moving) return
    if (e.timeStamp - t > 90) vx = vy = 0         // it was held still before it was let go
    vx = Math.max(-2200, Math.min(2200, vx))
    vy = Math.max(-2200, Math.min(2200, vy))
    remember()
    glide()
  }
  tile.addEventListener('pointerup', release)
  tile.addEventListener('pointercancel', release)
  tile.addEventListener('click', () => {
    if (dragged) dragged = false
    else openPanel()
  })

  root.querySelector('.x').addEventListener('click', () => {
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* ignore */
    }
    close()
    if (calm) return host.remove()
    host.style.transition = 'transform 560ms cubic-bezier(.5,0,.8,.4), opacity 480ms'
    host.style.transform = `translate(${x}px, ${innerHeight + 90}px) rotate(24deg)`
    host.style.opacity = '0'
    setTimeout(() => host.remove(), 600)
  })
  document.documentElement.appendChild(host)
})()
