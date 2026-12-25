// Opens an app of raktui's in a canvas.
//
//     const app = await open(canvas, { wasm: 'centre.wasm', assets: 'assets', look: 'lumen', palette: 'blood', dark: false })
//     app.dress({ look: 'lumen', palette: 'teal', dark: true })
//
// An app of many places says by a link where it stands, if it has the exports `page_link` and `page_go`: `donors`. The showcase's says its
// look too, so it is given none: `button/play?look=lumen&palette=teal&mode=dark`.
//
//     const app = await open(canvas, { wasm: 'showcase.wasm', assets: 'assets', link, onlink: link => { location.hash = link } })
//     // onlink's second argument is false where the app only puts right a link it was given.
//     app.go('select/play')
//
// `canvas` stands in a positioned box as large as it. `assets` holds looks/<look>-<mode>.txt and fonts/, as web/build.py makes.
//
// `onground` is told the colour the app has at its corner, as `rgb(...)`, for the page around it.
//
// `keys` holds the letters whose Ctrl or Cmd is the app's and not the browser's, where the browser has a use for them: 'f' to find in the
// page, 'p' to print it.
//
// `work` is the address of a worker that does what the app wants done outside its window: see hands.js. `hands` has the page do it
// itself: a function that is given `answered({ no, answer })` and returns what `hands` in hands.js does.
//
//     app.tell('order', JSON.stringify(order))
//
// tells the app what nobody in it asked for, as when a server sends a change: its export `page_told` is given both.
//
// `where` says from which address a file is fetched, given its path: `path => names[path] ?? path`.

import { lacks, module as compiled } from './able.js'
import { files } from './files.js'
import { host } from './host.js'
import { formatTrap } from './trap.js'
import { placed, where as from } from './where.js'

const DENSITIES = ['compact', 'comfortable', 'spacious']
const encoder = new TextEncoder(), decoder = new TextDecoder()

export async function open(canvas, { wasm, assets, look, palette, dark = false, density = 'comfortable', embedded = false, keys = '', link = null, work = null, hands: own = null, where = null, onlook = () => {}, onground = null, onlink = () => {}, onfail = e => { throw e } }) {
  const lack = lacks()
  if (lack) throw Error(lack)
  if (where) placed(where)
  // Whether the link says what the app wears.
  const dressed = link !== null && look === undefined
  let page = 0n, place = link, went = true, frame = 0, timer = 0, spoken = '', dead = false, e = null, fonts = false, ready
  const shown = new Promise(done => { ready = done })
  const times = []
  const wake = why => {
    if (why === 'fonts') fonts = true
    if (!frame && !dead && page) frame = requestAnimationFrame(turn)
  }
  const disk = files(assets, () => wake('fonts'))
  if (dressed) {
    look = link.match(/look=([\w-]+)/)?.[1] ?? look ?? 'workshop'
    // One made on the spot has no file: it is worked out from this one.
    if (look === 'mine') look = 'lumen'
    dark = /mode=dark/.test(link)
  }
  // What is to be told the app: never while it runs, nor kept until a page that is out of sight is looked at again.
  const news = []
  let inside = false
  const hear = (...one) => { news.push(one); if (document.hidden && !inside) deliver(); wake() }
  const answered = ({ no, answer }) => hear('page_answer', [no], [answer])
  const hands = own ? own(answered) : work && (await import('./hands.js')).hands(work, answered)
  const view = host(canvas, { wake, embedded, keys, hands, disk, quit: () => { dead = true } })

  const [{ module, instance }, first] = await Promise.all([
    compiled(wasm).then(async module => ({ module, instance: await WebAssembly.instantiate(module, view.imports(module)) })),
    disk.look(look, dark),
    dressed ? disk.cells() : null,
  ])
  e = instance.exports
  hands?.ready?.({ module, assets: new URL(`${assets}/`, location).href })
  view.memory = e.memory
  e.__wasm_call_ctors?.()

  // Calls an export with byte strings lent to it for as long as it runs.
  function call(name, before, strings, after = []) {
    const lent = strings.map(s => (typeof s === 'string' ? encoder.encode(s) : s)).map(b => {
      const at = b.length ? e.blood_alloc(b.length, 16) >>> 0 : 0
      if (b.length && !at) throw Error('Out of memory')
      return [at, b.length, b]
    })
    for (const [at, , b] of lent) if (at) new Uint8Array(e.memory.buffer, at, b.length).set(b)
    try {
      return e[name](...before, ...lent.flatMap(([at, n]) => [at, n]), ...after)
    } catch (error) {
      dead = true
      throw formatTrap(e, error)
    } finally {
      if (!dead) for (const [at, n] of lent) if (at) e.blood_free(at, n)
    }
  }

  function deliver() {
    while (news.length && page && !dead) { const [name, before, strings] = news.shift(); call(name, [page, ...before], strings) }
  }

  // The few words an export has to say.
  const said = (name, ...before) => {
    const at = e.blood_alloc(1024, 16) >>> 0
    const n = e[name](page, ...before, at, 1024)
    const words = n ? decoder.decode(new Uint8Array(e.memory.buffer, at, n)) : ''
    e.blood_free(at, 1024)
    return words
  }

  function turn() {
    cancelAnimationFrame(frame)
    frame = 0
    if (dead) return
    clearTimeout(timer)
    const t0 = performance.now()
    inside = true
    try {
      if (fonts) { fonts = false; call('page_refont', [page], []) }
      deliver()
      view.tick()
      let due = call('page_turn', [page], [])
      if (reveal && [...view.size].join() !== reveal) {
        reveal = null
        e.page_reveal?.(page)
        due = 0
      }
      view.mirror()
      if (!dressed) {
        const want = said('page_asks')
        if (want) {
          const [look, palette, mode] = want.split(' ')
          dress({ look, palette, dark: mode === 'dark' })
        }
      }
      if (link !== null && e.page_link) {
        const now = said('page_link')
        if (now !== place) onlink(place = now, !went)
        went = false
      }
      // For assistive technology, and for the letters Chinese and Japanese share but draw apart.
      const tongue = e.page_tongue ? said('page_tongue') : ''
      if (tongue !== spoken) canvas.parentElement.lang = spoken = tongue
      const more = view.moving() || view.queued || news.length || due === 0
      // What the browser shows beside the app, round a notch or under its own bars, goes on in the app's colour.
      if (onground && !more && view.stats.frames !== coloured) {
        coloured = view.stats.frames
        view.corner(now => { if (!dead && now !== ground) onground(ground = now) })
      }
      if (more) wake()
      else if (due > 0) timer = setTimeout(wake, Math.min(due, 1e9))
    } catch (error) {
      dead = true
      onfail(error)
      return
    } finally { inside = false }
    times.push(performance.now() - t0)
    if (times.length > 600) times.shift()
    if (view.stats.frames) ready()
  }

  let coloured = 0, ground = ''
  let worn = { look, palette, dark, density }, last = 0
  // Puts on another look, palette or mode; the page keeps the window it has until the look's tables have come.
  async function dress(want) {
    worn = { ...worn, ...want }
    const mine = ++last, { look, palette, dark, density } = worn, found = await disk.look(look, dark)
    if (mine !== last || dead) return
    call('page_dress', [page, dark ? 1 : 0, DENSITIES.indexOf(density)], [look, palette, found])
    onlook({ ...worn })
    wake()
  }

  // A phone's keyboard lies over the page. An app that is all of it gives way, and shows what is typed in.
  let reveal = null
  const seen = window.visualViewport, stage = canvas.parentElement
  function fit() {
    if (seen.scale !== 1) return
    const lost = innerHeight - seen.height
    const height = lost > 80 ? `${seen.height}px` : ''
    if (stage.style.height === height) return
    if (height && view.typing) reveal = [...view.size].join()
    stage.style.height = height
    stage.style.top = height ? `${seen.offsetTop}px` : ''
    scrollTo(0, 0)
  }
  if (!embedded) seen?.addEventListener('resize', fit)

  const finger = (x, y) => {
    if (dead || !e.page_finger) return null
    const [nx, ny, ...is] = said('page_finger', x, y).split(' ')
    if (!ny) return null
    return { x: +nx, y: +ny, grab: is.find(w => /across|down|any/.test(w)), taken: is.includes('taken'), menus: is.includes('menus'), plain: is.includes('plain') }
  }
  const flick = (x, y, dx, dy) => {
    if (dead || !e.page_flick) return false
    const moved = !!e.page_flick(page, x, y, dx, dy)
    if (moved) wake()
    return moved
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  // Tells the app of `what`, and what is `said` of it: words or bytes.
  function tell(what, said = '') {
    if (!e.page_told) throw Error(`${wasm} has no page_told to be told with`)
    hear('page_told', [], [what, said])
  }

  // Shows the place `to` names.
  function go(to) {
    if (dead || to === place || !e.page_go) return
    place = to
    went = true
    call('page_go', [page], [to])
    wake()
  }

  page = dressed ? call('page_open', [dark ? 1 : 0, still ? 1 : 0], [assets, look, link])
    : call('page_open', [...view.size, dark ? 1 : 0, DENSITIES.indexOf(density), still ? 1 : 0], [assets, look, palette, first])
  if (!page) throw Error(`${wasm} does not open`)
  if (!dressed && link && e.page_go) call('page_go', [page], [link])
  view.listen(stage, { finger, flick, turn })
  wake()
  shown.then(async () => {
    disk.shown()
    if (dressed) return
    const r = await fetch(from(`${assets}/emoji.rgba`))
    if (!r.ok || dead) return
    call('page_emoji', [page], [new Uint8Array(await r.arrayBuffer())])
    wake()
  }).catch(console.warn)
  return {
    dress, go, shown, tell, view, times,
    get worn() { return { ...worn } },
    // Whether anything moves still, by itself or by a finger.
    get busy() { return !!frame || view.touched },
    get memory() { return e.memory.buffer.byteLength },
    close() { dead = true; seen?.removeEventListener('resize', fit); hands?.end?.(); cancelAnimationFrame(frame); clearTimeout(timer) },
  }
}
