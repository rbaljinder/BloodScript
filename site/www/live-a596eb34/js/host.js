// The browser as a window of the toolkit's: pkg/ui/host/abi.blood's WindowHost, which a native build links from C, as the
// functions a WebAssembly module imports. The first window is the canvas; any after it are drawn out of sight, for an app
// that reads their pictures back.

import { painter } from './draw.js'
import { letters } from './text.js'
import { print } from './print.js'
import { reader, theirs } from './reader.js'
import { touches } from './touch.js'

const decoder = new TextDecoder(), encoder = new TextEncoder()
const EV = { tick: 1, resize: 2, move: 3, down: 4, up: 5, scroll: 6, key: 7, text: 8, blur: 12, focus: 13, preedit: 15, commit: 16, action: 17, files: 20 }
const FILES = { over: 0, out: 1, dropped: 2, chosen: 3 }
const MOD = { primary: 1, shift: 2, alt: 4, control: 8, repeat: 16 }
const KEYS = {
  Tab: 9, Enter: 13, Escape: 27, ' ': 32, Backspace: 127, ArrowUp: 0xf700, ArrowDown: 0xf701, ArrowLeft: 0xf702, ArrowRight: 0xf703,
  Delete: 0xf728, Home: 0xf729, End: 0xf72b, PageUp: 0xf72c, PageDown: 0xf72d,
}
const F10 = 0xf70d
// The keyboards of `ui.Keys`, in its order: the browser's word for each, whether sentences are begun with a capital in it,
// and what its Enter says.
const BOARDS = [['text', 1], ['text'], ['email'], ['url'], ['tel'], ['numeric'], ['decimal'], ['search', 0, 'search'], ['text']]
const RIGHT = 1 << 16, MIDDLE = 2 << 16
// A press of a finger, and of one that has rested where it is: raktui/core/taken.blood reads them.
const FINGER = 1 << 18, RESTS = 1 << 19
const CURSORS = ['default', 'pointer', 'text', 'ew-resize', 'ns-resize']
// Triangles, a scale of its own, accessibility and input methods.
const CAPS = 1n | 128n | 8192n | 16384n
const HIDDEN = 256n, ONE_DOT = 8192n
const MAC = /Mac|iP(hone|ad|od)/.test(navigator.platform)

// `embedded` is for an app that shares its page: the wheel is the page's until the app has the keyboard, and Escape, then
// Tab, moves on out of it.
export function host(canvas, { wake, quit = () => {}, embedded = false, keys = '', hands = null, disk = null }) {
  const paint = painter(canvas)
  let memory = null, dpr = 1, cssW = 0, cssH = 0, queue = [], again = false, pictures = 1, lately = 0
  let clipboard = '', storing = null, preedit = '', commits = [], ime = null, pressed = [0, 0], field = null, tree = null, opened = 1, brought = [], over = '', welcome = false
  const stats = { frames: 0, quads: 0, runs: 0, strips: 0, strokes: 0, tris: 0, images: 0 }, unmet = new Set()
  const text = letters((...strip) => paint.strip(...strip), () => wake('fonts'))
  // `ui` is the window's own scale, `dots` the screen's pixels to a point of it.
  const main = { id: 1, ui: 1, w: 0, h: 0, get dots() { return dpr }, voice: text.voice() }, windows = new Map([[1, main]])
  const of = handle => windows.get(Number(handle)) ?? main
  const scale = win => win.dots * win.ui
  const pixels = win => (win === main ? [canvas.width, canvas.height] : [Math.round(win.w * scale(win)), Math.round(win.h * scale(win))])
  const now = () => BigInt(Math.round(performance.now() * 1e6))
  const bytes = (at, n) => new Uint8Array(memory.buffer, at >>> 0, n >>> 0)
  const said = (at, n) => decoder.decode(bytes(at, n))
  const words = (at, n) => (n ? new Uint32Array(memory.buffer, at >>> 0, n >>> 0) : new Uint32Array(0))
  const push = (kind, mods = 0, a = 0, b = 0) => { queue.push([kind, mods, a | 0, b | 0, now()]); wake() }
  // Hands the app the reader's files once they can be read.
  async function bring(how, list, at = [0, 0]) {
    const given = await disk?.give([...list]).catch(e => { console.warn(e) })
    if (!given?.length) return push(EV.files, FILES.out)
    brought.push(given.map(one => `${one.size} ${one.path}\0`).join(''))
    push(EV.files, how, ...at)
  }
  const sixteenths = v => Math.max(-0x7fffffff, Math.min(0x7fffffff, Math.round(v * 16)))
  const milli = pt => Math.min(65535, Math.max(1, Math.round(pt * 64)))
  const resized = () => push(EV.resize, 0, sixteenths(cssW / main.ui), sixteenths(cssH / main.ui))

  function poll(into, cap) {
    const n = Math.min(queue.length, cap), d = new DataView(memory.buffer, into >>> 0, n * 24)
    for (let i = 0; i < n; i++) {
      const [kind, mods, a, b, t] = queue[i]
      d.setUint32(i * 24, kind, true)
      d.setUint32(i * 24 + 4, mods, true)
      d.setInt32(i * 24 + 8, a, true)
      d.setInt32(i * 24 + 12, b, true)
      d.setBigUint64(i * 24 + 16, t, true)
    }
    queue.splice(0, n)
    return BigInt(n)
  }

  function put(what, at, cap) {
    let b = encoder.encode(what)
    if (b.length > cap) b = encoder.encode(decoder.decode(b.subarray(0, cap)).replace(/\uFFFD+$/, ''))
    bytes(at, b.length).set(b)
    return BigInt(b.length)
  }

  // What the toolkit asks for and a browser has. Everything else answers 0, as any host does that lacks a thing.
  const does = {
    // The last is RaktUI's own, for what is printed on the keys.
    capabilities: () => MAC ? CAPS | 1n << 62n : CAPS,
    now_ns: now,
    open(w, h, _, n, kind) {
      if (!(kind & HIDDEN)) { resized(); return 1n }
      const id = ++opened
      windows.set(id, { id, ui: 1, w: Number(w), h: Number(h), dots: kind & ONE_DOT ? 1 : 2, voice: text.voice() })
      return BigInt(id)
    },
    close(handle) {
      const win = of(handle)
      if (win === main) quit()
      else { win.voice.close(); paint.release(win.id); windows.delete(win.id) }
      return 0n
    },
    adopt: at => at,
    set_visible: () => 1n,
    set_title(handle, at, n) { if (of(handle) === main) document.title = said(at, n); return 1n },
    set_theme: () => 1n,
    set_min_size: () => 1n,
    set_logical_size(handle, w, h) { const win = of(handle); if (win !== main) { win.w = Number(w); win.h = Number(h) } },
    set_cursor(handle, kind) {
      if (of(handle) !== main) return 1n
      canvas.style.cursor = CURSORS[kind] ?? 'default'
      if (tree) tree.style.cursor = canvas.style.cursor
      return 1n
    },
    set_overlay_hits: () => 1n,
    post_event(_, kind, mods, a, b) { push(Number(kind), Number(mods), Number(a), Number(b)); return 1n },
    poll: (_, wait, at, cap) => poll(at, cap),
    poll_live: (_, wait, at, cap) => poll(at, cap),
    wait() {},
    ui_scale: handle => of(handle).ui,
    window_display(_, at, cap) {
      if (cap < 1) return 0n
      const d = new DataView(memory.buffer, at >>> 0, 64)
      const { width, height, availWidth, availHeight } = screen
      ;[0, 0, width, height, 0, 0, availWidth, availHeight, 0, 0, 0, 0, 0, 0, dpr].forEach((v, i) => d.setFloat32(i * 4, v, true))
      d.setUint32(60, 0, true)
      return 1n
    },
    // With nowhere to put them, how many pixels there are.
    read_pixels(handle, at, n) {
      const win = of(handle), [w, h] = pixels(win)
      if (n >>> 0) {
        const got = paint.read(win.id, bytes(at, n))
        if (!got) return 0n
        const words = new Uint32Array(memory.buffer, at >>> 0, got.w * got.h)
        for (let i = 0; i < words.length; i++) { const v = words[i]; words[i] = v & 0xff00ff00 | v >>> 16 & 255 | (v & 255) << 16 }
      }
      return BigInt(w) << 32n | BigInt(h)
    },
    set_ui_scale(handle, milli) {
      const win = of(handle), next = Math.min(1600, Math.max(750, Number(milli))) / 1000
      if (Math.abs(next - win.ui) < 0.0005) return 1n
      win.ui = next
      if (win === main) { text.forget(); resized() }
      return 1n
    },
    font(handle, slot, at, n) { of(handle).voice.face(Number(slot), said(at, n)); return 1n },
    measure_text(handle, at, n, size, face) { const win = of(handle); return win.voice.width(Number(face), milli(size), said(at, n), scale(win)) },
    font_metrics(handle, size, face, at, cap) {
      const win = of(handle), m = cap < 4 ? null : win.voice.heights(Number(face), milli(size), scale(win))
      if (!m) return 0n
      new Float32Array(memory.buffer, at >>> 0, 4).set(m)
      return 4n
    },
    image(_, id, at, n, w, h) {
      const size = Number(w * h) * 4
      if (!size || (n >>> 0) < size) return 0n
      const key = Number(id) || ++pictures
      pictures = Math.max(pictures, key)
      // Bloodpanel's stage says only which part of its window is meant, which never has to leave the graphics card.
      const [, x, y] = decoder.decode(bytes(at, Math.min(size, 40)).slice()).match(/^rakt:window (\d+) (\d+) /) ?? []
      if (y) return paint.part(key, lately, +x, +y, Number(w), Number(h)) ? BigInt(key) : BigInt(id)
      paint.picture(key, bytes(at, size), Number(w), Number(h))
      return BigInt(key)
    },
    image_release(_, id) { paint.drop(Number(id)); return 1n },
    present_frame(handle, quads, nq, tris, nt, icons, ni, runs, nr, letters, nl, strokes, nst, images, nim, clips, nc, flags) {
      const win = of(handle), dots = scale(win)
      if (flags & 1n) again = true
      // Nothing is shown in letters that are still to come.
      if (win.voice.waiting) return 1n
      const own = nc ? new Float32Array(memory.buffer, clips >>> 0, nc * 8) : new Float32Array(0)
      const set = win.voice.set(memory.buffer, runs >>> 0, nr, letters >>> 0, own, dots)
      paint.frame(win.id, ...pixels(win), { quads: words(quads, nq * 20), tris: words(tris, nt * 16), images: words(images, nim * 16), strokes: words(strokes, nst * 16), clips: set.clips, own: nc, text: set }, dots)
      if (win !== main) lately = win.id
      if (win === main) Object.assign(stats, { frames: stats.frames + 1, quads: nq, runs: nr, strips: set.words.length / 11, strokes: nst, tris: nt, images: nim })
      return 1n
    },
    clipboard_read(_, at, cap) {
      const b = encoder.encode(clipboard)
      if (b.length <= cap) bytes(at, b.length).set(b)
      return BigInt(b.length)
    },
    clipboard_write(_, at, n) {
      clipboard = said(at, n)
      // The browser takes a moment to have it; what is pasted before then is this.
      const mine = storing = navigator.clipboard?.writeText(clipboard).catch(() => {}).finally(() => { if (storing === mine) storing = null })
      return 1n
    },
    // The dialog opens only within a press: a browser wants to see that the reader asked for it.
    choose_files(_, at, n, many) {
      if (!disk) return 0n
      const ask = Object.assign(document.createElement('input'), { type: 'file', multiple: !!(many & 1n) })
      ask.accept = said(at, n).split('\n').filter(Boolean).map(e => `.${e}`).join()
      ask.addEventListener('change', () => bring(FILES.chosen, ask.files))
      ask.click()
      return 1n
    },
    files_take(_, at, cap) {
      const b = encoder.encode(brought[0] ?? '')
      if (b.length <= cap >>> 0) { bytes(at, b.length).set(b); if (b.length) brought.shift() }
      return BigInt(b.length)
    },
    files_welcome(_, yes) { welcome = !!yes; return 1n },
    save_file(_, name, n, at, len) {
      if (said(name, n).endsWith('.print.html')) return print(said(at, len), text.cut) ? 1n : 0n
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([bytes(at, len).slice()]))
      link.download = said(name, n)
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 60000)
      return 1n
    },
    open_address(_, at, n) { globalThis.open(said(at, n), '_blank', 'noopener'); return 1n },
    set_ime_cursor(handle, at, n) {
      const d = new DataView(memory.buffer, at >>> 0, 32), win = of(handle), f = o => d.getFloat32(o, true) * win.ui
      win.ime = n && d.getUint32(24, true) ? Object.assign([f(0), f(4), f(8), f(12)], { from: d.getUint32(16, true), board: d.getUint32(28, true) }) : null
      // Where a hidden window's text is nobody here knows, but it was pressed on.
      const hidden = [...windows.values()].find(w => w !== main && w.ime)
      ime = main.ime ?? (hidden ? Object.assign([...pressed, 0, hidden.ime[3]], { board: hidden.ime.board }) : null)
      if (field) aim()
      return 1n
    },
    ime_preedit: (_, at, cap) => put(preedit, at, cap),
    ime_commit: (_, at, cap) => put(commits.shift() ?? '', at, cap),
    a11y_update(handle, nodes, n, gone, ng, at, len, focus, moved) {
      if (of(handle) !== main) return 1n
      tree?.(n ? new DataView(memory.buffer, nodes >>> 0, n * 64) : null, n, ng ? Array.from(new BigUint64Array(memory.buffer, gone >>> 0, ng)) : [], (o, l) => said((at >>> 0) + o, l), moved ? BigInt.asUintN(64, focus) : null, main.ui)
      return 1n
    },
    a11y_announce(_, at, n, polite) { tree?.say(said(at, n), !!polite); return 1n },
  }

  // The toolkit's colours are half floats, which WebAssembly has no instructions for.
  const f32 = new Float32Array(1), made = new Uint32Array(f32.buffer)
  const HALF = new Float32Array(65536).map((_, i) => {
    const e = i >> 10 & 31, m = i & 1023
    return (i >> 15 ? -1 : 1) * (e === 31 ? (m ? NaN : Infinity) : e ? 2 ** (e - 25) * (m + 1024) : m * 2 ** -24)
  })
  const whole = {
    __extendhfsf2: h => HALF[h & 0xffff],
    __truncsfhf2(v) {
      f32[0] = v
      const b = made[0], sign = b >>> 16 & 0x8000, x = b & 0x7fffffff
      if (x >= 0x7f800000) return sign | (x > 0x7f800000 ? 0x7e00 : 0x7c00)
      if (x >= 0x477ff000) return sign | 0x7c00
      const shift = x >= 0x38800000 ? 13 : 126 - (x >>> 23)
      if (shift > 24) return sign
      const from = x >= 0x38800000 ? x - 0x38000000 : x & 0x7fffff | 0x800000
      // To the nearest, and to the even one from half way.
      const out = from >>> shift, rest = from & (1 << shift) - 1, mid = 1 << shift - 1
      return sign | out + (rest > mid || (rest === mid && out & 1) ? 1 : 0)
    },
  }

  // What an app asks of its page rather than of its window.
  const page = {
    page_day() { const d = new Date(); return BigInt(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) },
    page_file_size: (at, n) => BigInt(disk?.size(said(at, n)) ?? -1),
    page_file_read(at, n, into, cap) { const b = disk.read(said(at, n)); if (b && b.length <= cap >>> 0) bytes(into, b.length).set(b) },
    page_work_begin(no, at, n) { hands?.begin(BigInt.asUintN(64, no), bytes(at, n).slice()) },
    page_work_stop(no) { hands?.stop(BigInt.asUintN(64, no)) },
  }

  const imports = module => {
    const env = {}
    for (const { module: from, name } of WebAssembly.Module.imports(module)) {
      env[from] ??= {}
      env[from][name] = whole[name] ?? page[name] ?? does[name.replace(/^blood_ui_/, '')] ?? (() => { unmet.add(name); return 0n })
    }
    return env
  }

  // Off a Mac either key is the primary one, for a page may be reached from a Mac's keyboard.
  const mods = e => (e.ctrlKey ? (MAC ? MOD.control : MOD.primary) : 0) | (e.metaKey ? MOD.primary : 0)
    | (e.shiftKey ? MOD.shift : 0) | (e.altKey ? MOD.alt : 0)

  function size() {
    const box = canvas.getBoundingClientRect(), next = devicePixelRatio || 1
    const w = Math.round(box.width * next), h = Math.round(box.height * next)
    if (!w || !h || (w === canvas.width && h === canvas.height && next === dpr)) return
    if (next !== dpr) text.forget()
    dpr = next
    cssW = w / dpr
    cssH = h / dpr
    canvas.width = w
    canvas.height = h
    resized()
  }

  const point = e => {
    const box = canvas.getBoundingClientRect()
    return [sixteenths((e.clientX - box.left) / main.ui), sixteenths((e.clientY - box.top) / main.ui)]
  }

  // The hidden field the browser types into: where input methods, paste and a phone's keyboard end up.
  let phone = false, kept = ''
  function aim() {
    const [x, y, , h] = ime ?? [0, 0, 0, 0]
    field.style.left = `${x}px`
    field.style.top = `${y}px`
    field.style.height = `${Math.max(h, 1)}px`
    const [mode, capital, enter] = ime ? BOARDS[ime.board] ?? BOARDS[0] : ['none']
    field.inputMode = mode
    field.setAttribute('autocapitalize', capital ? 'sentences' : 'off') // WebKit has the property on phones only
    field.enterKeyHint = enter ?? ''
  }

  // A phone's keyboard goes by what stands before the caret: for its capitals, and to have something to delete. Where that is
  // not known a word stands in for it.
  function mirror(anew = false) {
    if (!field || !phone) return
    const all = ime ? tree?.value() : ''
    if (all == null && field.value && !anew) return
    const want = all == null ? 'a ' : all.slice(0, ime?.from ?? 0)
    if (want === field.value) { kept = want; return }
    field.value = kept = want
    field.setSelectionRange(want.length, want.length)
  }

  // Brings up the keyboard for what a finger has just tapped, or puts it away. The field keeps the focus either way, for a
  // keyboard on a cable.
  let quiet = false, fingers = null
  function type() {
    aim()
    mirror(true)
    const shut = window.visualViewport && visualViewport.scale === 1 && innerHeight - visualViewport.height < 80
    if (document.activeElement === field && (ime?.board ?? -1) === field.board && !(ime && shut)) return
    field.board = ime?.board ?? -1
    quiet = true
    field.blur()
    field.focus({ preventScroll: !embedded })
    quiet = false
  }

  function listen(into, app = {}) {
    field = document.createElement('textarea')
    field.setAttribute('aria-label', document.title || 'App')
    field.setAttribute('autocapitalize', 'off')
    field.setAttribute('autocomplete', 'off')
    field.setAttribute('autocorrect', 'off')
    field.spellcheck = false
    field.style.cssText = 'position:absolute;width:1px;margin:0;padding:0;border:0;outline:0;resize:none;opacity:0;pointer-events:none;overflow:hidden;white-space:pre;font-size:16px'
    into.append(field)
    aim()
    tree = reader(into, field, (id, what) => push(EV.action, what, Number(id & 0xffffffffn), Number(id >> 32n)))
    let composing = false, held = null, leaving = false
    const place = (x, y) => [sixteenths(x / main.ui), sixteenths(y / main.ui)]
    const board = () => canvas.style.touchAction = tree.style.touchAction = embedded && document.activeElement !== field ? 'pan-y pinch-zoom' : 'pinch-zoom'
    // The links of the hidden tree lie over the canvas, and what happens on them happens on it.
    const link = e => e.target?.closest?.('a[data-id]'), ours = e => e.target === canvas || (into.contains(e.target) && !!link(e))
    const on = (kind, then, how) => into.addEventListener(kind, e => { if (ours(e)) then(e) }, how)
    // A press on a link that the browser is to answer: for another tab, or the menu of links where the app has none of its own.
    const left = e => link(e) && (theirs(e) || (e.button === 2 && !app.finger?.(...inside(e).map(at => at / main.ui))?.menus))
    const inside = e => { const box = canvas.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top] }
    fingers = touches(canvas, on, left, {
      press(kind, x, y, how) {
        if (kind === 'down') pressed = [x, y]
        push(EV[kind], how === 'right' ? RIGHT : FINGER | (how === 'rests' ? RESTS : 0), ...place(x, y))
      },
      drop: () => push(EV.blur),
      under(x, y) {
        phone = true
        const f = app.finger?.(x / main.ui, y / main.ui) ?? { x: x / main.ui, y: y / main.ui, plain: true }
        return { ...f, x: f.x * main.ui, y: f.y * main.ui }
      },
      flick: (x, y, dx, dy) => app.flick?.(x / main.ui, y / main.ui, dx / main.ui, dy / main.ui) ?? false,
      past(dx, dy) {
        if (!embedded) return false
        const was = [scrollX, scrollY]
        scrollBy(dx, dy)
        return was[0] !== scrollX || was[1] !== scrollY
      },
      turn: () => app.turn?.(),
      tapped: type,
    })
    on('mousedown', e => { if (!left(e)) e.preventDefault() })
    on('pointerdown', e => {
      if (e.pointerType === 'touch' || e.button > 2 || left(e)) return
      e.preventDefault()
      phone = false
      field.focus({ preventScroll: true })
      // Finding in the page takes the caret out of a field that keeps the focus, and Safari then has nowhere to put an ñ.
      if (!composing) field.setSelectionRange(field.value.length, field.value.length)
      pressed = inside(e)
      push(EV.move, mods(e), ...point(e))
      if (held !== null) return
      held = e.pointerId
      canvas.setPointerCapture(e.pointerId)
      push(EV.down, mods(e) | [0, MIDDLE, RIGHT][e.button], ...point(e))
    })
    on('pointermove', e => {
      if (e.pointerType === 'touch') return
      // One place a frame is enough: the last.
      if (queue.at(-1)?.[0] === EV.move) queue.pop()
      push(EV.move, mods(e), ...point(e))
    })
    on('pointerup', e => {
      if (e.pointerId !== held) return
      held = null
      push(EV.up, mods(e) | [0, MIDDLE, RIGHT][e.button], ...point(e))
    })
    on('pointercancel', e => { if (e.pointerId === held) { held = null; push(EV.blur) } })
    into.addEventListener('pointerout', e => {
      if (ours(e) && !(e.relatedTarget && ours({ target: e.relatedTarget })) && held === null && e.pointerType !== 'touch') push(EV.move, 0, -16, -16)
    })
    on('wheel', e => {
      if (e.ctrlKey || (embedded && document.activeElement !== field)) return
      e.preventDefault()
      const by = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? cssH : 1
      const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY]
      push(EV.scroll, mods(e), sixteenths(-dx * by / main.ui), sixteenths(-dy * by / main.ui))
    }, { passive: false })
    const struck = e => {
      if (e.isComposing || composing) return
      // Both ask for a menu; F10 alone is the browser's.
      const asks = e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)
      const m = mods(e) | (e.repeat ? MOD.repeat : 0) | (asks ? MOD.shift : 0), chord = m & (MOD.primary | MOD.control), code = asks ? F10 : KEYS[e.key]
      if (code) {
        if (e.key === 'Tab' && (chord || leaving)) return
        // Back and forward. On a Mac these keys walk words, and it has others.
        if (!MAC && e.altKey && !chord && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return
        if (e.key !== 'Shift') leaving = embedded && e.key === 'Escape'
        e.preventDefault()
        // A typed space is text; the toolkit takes the key for it.
        push(EV.key, m, code)
      } else if ([...e.key].length !== 1) {
        return
      } else if (chord) {
        const key = e.key.toLowerCase()
        // Paste comes as an event of its own, with the text. Reload, new tab and the like stay the browser's.
        // So do finding in the page and printing it, unless the app has said that they are its own.
        if ((key === 'v' && m & MOD.primary) || 'rtnwl0+-='.includes(key) || (m & MOD.primary && 'fp'.includes(key) && !keys.includes(key))) return
        if (!(key === 'i' && e.shiftKey)) e.preventDefault()
        push(EV.key, m, key.codePointAt(0))
      } else {
        e.preventDefault()
        push(EV.text, m, 0, e.key.codePointAt(0))
      }
    }
    field.addEventListener('keydown', struck)
    // A page of the app's own hears its keys before the first click.
    if (!embedded) document.addEventListener('keydown', e => {
      if (e.target !== document.body) return
      field.focus({ preventScroll: true })
      struck(e)
    })
    // Files dragged over the page. They are the app's from the first moment: a browser would open them in its place.
    const carries = e => e.dataTransfer?.types.includes('Files')
    addEventListener('dragover', e => {
      if (!carries(e)) return
      e.preventDefault()
      const at = ours(e) ? point(e) : [-16, -16]
      if (at.join() !== over) push(EV.files, FILES.over, ...at)
      over = at.join()
      e.dataTransfer.dropEffect = welcome ? 'copy' : 'none'
    })
    addEventListener('dragleave', e => {
      if (!carries(e) || e.relatedTarget) return
      over = ''
      welcome = false
      push(EV.files, FILES.out)
    })
    addEventListener('drop', e => {
      if (!carries(e)) return
      e.preventDefault()
      over = ''
      welcome = false
      bring(FILES.dropped, e.dataTransfer.files, ours(e) ? point(e) : [-16, -16])
    })
    field.addEventListener('paste', e => {
      e.preventDefault()
      if (!storing) clipboard = e.clipboardData.getData('text/plain')
      if (clipboard) push(EV.key, MOD.primary, 'v'.codePointAt(0))
    })
    const commit = (t, composed) => { if (t) { commits.push(t); push(EV.commit, composed ? 1 : 0) } }
    field.addEventListener('compositionstart', () => { composing = !phone })
    field.addEventListener('compositionupdate', e => {
      if (phone) return
      preedit = e.data
      const n = encoder.encode(preedit).length
      push(EV.preedit, preedit ? 1 : 0, n, n)
    })
    field.addEventListener('compositionend', e => {
      if (phone) return
      composing = false
      preedit = ''
      push(EV.preedit)
      commit(e.data, true)
      field.value = ''
    })
    // A phone's keyboard sends no keys, only what they made: often a whole word anew.
    field.addEventListener('input', e => {
      if (phone) {
        const was = [...kept], is = [...field.value]
        let same = 0
        while (same < was.length && was[same] === is[same]) same++
        kept = field.value
        for (let i = same; i < was.length; i++) push(EV.key, 0, KEYS.Backspace)
        for (const [i, line] of is.slice(same).join('').split('\n').entries()) {
          if (i) push(EV.key, 0, KEYS.Enter)
          commit(line, false)
        }
        return
      }
      if (composing || e.isComposing) return
      if (e.inputType === 'deleteContentBackward') push(EV.key, 0, KEYS.Backspace)
      else if (e.inputType === 'insertLineBreak') push(EV.key, 0, KEYS.Enter)
      else commit(field.value, false)
      field.value = ''
    })
    field.addEventListener('focus', () => { board(); if (!quiet) push(EV.focus) })
    field.addEventListener('blur', () => { board(); if (!quiet) { fingers.cancel(); push(EV.blur) } })
    board()
    new ResizeObserver(size).observe(canvas)
    addEventListener('resize', size)
    canvas.addEventListener('webglcontextlost', e => e.preventDefault())
    canvas.addEventListener('webglcontextrestored', () => { paint.restore(); text.forget(); wake('fonts') })
  }

  size()
  return {
    imports, listen, stats, push, text, mirror,
    get typing() { return !!ime },
    get touched() { return !!fingers?.busy },
    corner: done => paint.corner(done),
    set memory(m) { memory = m },
    get size() { return [cssW, cssH] },
    get unmet() { return [...unmet] },
    get queued() { return queue.length },
    // Whether the last frame asked for another, and the clock for what moves by itself in it.
    moving() { const was = again; again = false; return was },
    tick() { queue.push([EV.tick, 0, 0, 0, now()]) },
  }
}
