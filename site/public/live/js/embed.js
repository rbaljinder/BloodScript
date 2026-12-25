// An app in the middle of another page. A picture of it stands there until its first frame is ready, and stays where the
// browser cannot draw it.
//
//     <figure id="app"><img src="centre.png" alt="..."></figure>
//     const app = await embed(document.querySelector('#app'), { wasm, assets, look, palette, dark })

import { lacks } from './able.js'

// Resolves to the app once it shows, or to null where the picture stays.
export async function embed(figure, options) {
  await near(figure)
  await new Promise(done => (window.requestIdleCallback ?? setTimeout)(done, { timeout: 2000 }))
  if (lacks()) return null
  if (getComputedStyle(figure).position === 'static') figure.style.position = 'relative'
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;opacity:0'
  figure.append(canvas)
  let app = null
  const back = error => {
    console.warn(error)
    app?.close()
    for (const e of [...figure.children]) if (e.tagName !== 'IMG' && e.tagName !== 'PICTURE') e.remove()
    for (const e of figure.children) e.style.visibility = ''
  }
  try {
    const { open } = await import('./page.js')
    app = await open(canvas, { embedded: true, onfail: back, ...options })
    await app.shown
  } catch (error) {
    back(error)
    return null
  }
  // The app says itself what the picture's words did.
  for (const e of figure.children) if (e.tagName === 'IMG' || e.tagName === 'PICTURE') e.style.visibility = 'hidden'
  canvas.style.opacity = 1
  return app
}

function near(element) {
  return new Promise(done => {
    const seen = new IntersectionObserver(all => { if (all.some(e => e.isIntersecting)) { seen.disconnect(); done() } }, { rootMargin: '300px' })
    seen.observe(element)
  })
}
