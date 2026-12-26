// Pages an app wants printed: raktui/core/pages.blood hands them over as one page of its own, a drawing each. Here they are put into this
// page, seen only on paper, where the fonts already are; opening another window for them would be stopped as a pop-up.

let sheet = null, held = null

function clear() {
  if (!held) return
  held.remove()
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet)
  held = null
}

// False while a font the pages are written in is still on its way: they were measured without it, and are to be drawn again.
export function print(whole, cut) {
  const page = new DOMParser().parseFromString(whole, 'text/html'), families = new Map()
  for (const at of page.querySelectorAll('g[font-family]')) {
    const name = at.getAttribute('font-family')
    if (!families.has(name)) families.set(name, cut(name))
    const f = families.get(name)
    if (f?.waits) return false
    if (f) { at.setAttribute('font-family', f.family); at.setAttribute('font-weight', f.weight) }
  }
  clear()
  held = document.createElement('div')
  held.className = 'raktui-paper'
  held.setAttribute('aria-hidden', 'true')
  held.append(...page.querySelectorAll('body > svg'))
  sheet = new CSSStyleSheet()
  sheet.replaceSync(`.raktui-paper{display:none}
@media print{${page.querySelector('style').textContent}
html,body{height:auto!important;min-height:0!important;overflow:visible!important;position:static!important;background:none!important}
body>*{display:none!important}
body>.raktui-paper{display:block!important}}`)
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  document.body.append(held)
  const title = document.title
  setTimeout(() => {
    // The PDF is called what the page is.
    document.title = page.title
    // A phone goes on at once, with the dialog still open: the pages stay until the app is used again.
    for (const on of ['pointerdown', 'keydown']) addEventListener(on, clear, { once: true, capture: true })
    globalThis.print()
    document.title = title
  })
  return true
}
