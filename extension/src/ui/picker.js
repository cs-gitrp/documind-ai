// A list to choose from, in DocuMind's own hand, drawn over a real <select> (which stays the one source of truth:
// fill it and read it as usual, then call the returned sync() when you change it from code).

const icon = (id) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'i')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  use.setAttribute('href', `#i-${id}`)
  svg.append(use)
  return svg
}
export { icon }

export function picker(select) {
  const box = select.parentElement
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'pick'
  button.setAttribute('aria-haspopup', 'listbox')
  button.setAttribute('aria-expanded', 'false')
  const label = document.createElement('span')
  button.append(label, icon('down'))
  select.tabIndex = -1
  select.setAttribute('aria-hidden', 'true')
  box.append(button)

  let menu = null
  let at = -1
  let typed = ''
  let typing = 0

  const options = () => [...select.options]
  const sync = () => {
    const now = select.selectedOptions[0]
    label.textContent = now?.textContent || ''
    button.setAttribute('aria-label', `${select.getAttribute('aria-label') || ''}: ${label.textContent}`)
    button.title = label.textContent
  }

  const move = (i) => {
    const items = [...menu.children]
    at = Math.max(0, Math.min(items.length - 1, i))
    items.forEach((el, k) => el.toggleAttribute('data-at', k === at))
    items[at]?.scrollIntoView({ block: 'nearest' })
    if (items[at]) menu.setAttribute('aria-activedescendant', items[at].id)
  }
  const close = (focus = true) => {
    if (!menu) return
    menu.remove()
    menu = null
    button.setAttribute('aria-expanded', 'false')
    document.removeEventListener('pointerdown', outside, true)
    if (focus) button.focus()
  }
  const outside = (e) => !box.contains(e.target) && close(false)
  const choose = (i) => {
    const o = options()[i]
    close()
    if (!o || o.value === select.value) return
    select.value = o.value
    sync()
    select.dispatchEvent(new Event('change'))
  }
  const open = () => {
    menu = document.createElement('div')
    menu.className = 'menu'
    menu.role = 'listbox'
    menu.tabIndex = 0
    menu.ariaLabel = select.getAttribute('aria-label')
    options().forEach((o, i) => {
      const el = document.createElement('div')
      el.className = 'option'
      el.role = 'option'
      el.id = `${select.id}-option-${i}`
      el.ariaSelected = String(o.selected)
      const text = document.createElement('span')
      text.textContent = o.textContent
      el.append(text)
      if (o.selected) el.append(icon('tick'))
      el.addEventListener('pointermove', () => at !== i && move(i))
      el.addEventListener('click', () => choose(i))
      menu.append(el)
    })
    menu.addEventListener('keydown', (e) => {
      const n = options().length
      const go = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: n - 1, PageDown: at + 6, PageUp: at - 6 }[e.key]
      if (go !== undefined) {
        e.preventDefault()
        move(go)
      } else if (e.key === 'Enter' || (e.key === ' ' && !typed)) {
        e.preventDefault()
        choose(at)
      } else if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault()
        e.stopPropagation()
        close()
      } else if (e.key.length === 1) {
        clearTimeout(typing)
        typing = setTimeout(() => (typed = ''), 700)
        typed += e.key.toLowerCase()
        const hit = options().findIndex((o) => o.textContent.toLowerCase().startsWith(typed))
        if (hit !== -1) move(hit)
      }
    })
    box.append(menu)
    button.setAttribute('aria-expanded', 'true')
    move(Math.max(0, select.selectedIndex))
    menu.focus()
    document.addEventListener('pointerdown', outside, true)
  }

  button.addEventListener('click', () => (menu ? close() : open()))
  button.addEventListener('keydown', (e) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !menu) {
      e.preventDefault()
      open()
    }
  })
  sync()
  return sync
}
