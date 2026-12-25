// Fingers on the canvas. A tap presses, a drag scrolls and glides on, a finger held still takes hold of what can be carried
// or opens the menu the right button would, or else takes the word it is on, and more words as it goes on. A slider or a line to
// resize by is dragged at once, the way it goes.

// How far a finger wanders while it still taps, how long until a button shows that it is under one, and until it is held.
const SLOP = 8, SHOW = 90, HOLD = 450
// How a scroll slows down once let go, and when it stands.
const GLIDE = 400, REST = 0.03

// `press(kind, x, y, how)` is one of 'move', 'down', 'up', by the 'right' button or of a finger that 'rests';
// `under(x, y)` says what is there; `flick(x, y, dx, dy)` scrolls that, and is false at its end, when `past(dx, dy)` may have it; `turn()` has
// the app answer now; `tapped()` comes after a tap, still within its event, the only time a browser lets a page bring up the keyboard.
// `on(kind, then, how)` listens over the canvas, and `left(e)` is whether a press there is the browser's own.
export function touches(canvas, on, left, { press, drop, under, flick, past, turn, tapped }) {
  let g = null, glide = 0
  const at = e => { const box = canvas.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top] }
  const leave = () => press('move', -1, -1)
  const down = how => {
    if (g.pressed) return
    g.pressed = true
    // What changes as the pointer comes over it has changed before it is pressed, as under a mouse.
    press('move', g.on.x, g.on.y)
    turn()
    press('down', g.on.x, g.on.y, how)
  }
  const still = () => { clearTimeout(g.show); clearTimeout(g.hold) }
  const menu = () => {
    if (g.pressed) drop()
    press('move', g.on.x, g.on.y)
    press('down', g.on.x, g.on.y, 'right')
    press('up', g.on.x, g.on.y, 'right')
    turn()
    leave()
  }

  function held() {
    down('rests')
    turn()
    if (under(g.x, g.y).taken) g.does = 'hold'
    else if (g.on.menus) {
      g.does = 'over'
      menu()
    } else return
    navigator.vibrate?.(8)
  }

  function begin(e) {
    const caught = !!glide
    cancelAnimationFrame(glide)
    glide = 0
    // A second finger is the browser's to zoom with.
    if (g) return cancel()
    const [x, y] = at(e), on = under(x, y)
    g = { id: e.pointerId, x, y, was: [x, y], on, does: 'wait', caught, track: [[e.timeStamp, x, y]] }
    // It pinches or scrolls the page still, where those are the browser's, and says so by a pointercancel.
    try { canvas.setPointerCapture(e.pointerId) } catch {}
    if (caught) return
    if (on.grab === 'any') {
      g.does = 'drag'
      down()
      return
    }
    if (on.plain) g.show = setTimeout(() => down(), SHOW)
    // Moves that wait behind a slow frame come before this: a finger that is off already does not hold.
    const mine = g
    g.hold = setTimeout(() => requestAnimationFrame(() => { if (g === mine && g.does === 'wait') held() }), HOLD)
  }

  function move(e) {
    if (e.pointerId !== g?.id) return
    const [x, y] = at(e), far = [x - g.x, y - g.y]
    g.track.push([e.timeStamp, x, y])
    if (g.does === 'wait') {
      if (Math.hypot(...far) < SLOP) return
      still()
      const aside = Math.abs(far[0]) > Math.abs(far[1])
      if (g.on.grab === (aside ? 'across' : 'down')) {
        g.does = 'drag'
        down()
      } else {
        if (g.pressed) { drop(); leave() }
        g.does = 'scroll'
        // A drag that is clearly the one way stays so.
        g.ways = Math.min(...far.map(Math.abs)) * 2 > Math.max(...far.map(Math.abs)) ? [1, 1] : aside ? [1, 0] : [0, 1]
        // All but what it took to tell: behind a slow frame one move may be the whole of the drag.
        const told = SLOP / Math.hypot(...far)
        g.was = [g.x + far[0] * told, g.y + far[1] * told]
      }
    }
    if (g.does === 'drag' || g.does === 'hold') press('move', g.on.x + far[0], g.on.y + far[1])
    if (g.does === 'scroll') {
      const by = [(g.was[0] - x) * g.ways[0], (g.was[1] - y) * g.ways[1]]
      g.was = [x, y]
      if ((by[0] || by[1]) && !flick(g.x, g.y, ...by)) past(...by)
    }
  }

  function end(e) {
    if (e.pointerId !== g?.id) return
    still()
    const { does, caught, on, x, y } = g, [ex, ey] = at(e)
    if (does === 'wait' && !caught) {
      down()
      turn()
      press('up', on.x, on.y)
      turn()
      leave()
      tapped()
    } else if (does === 'hold' && on.menus && Math.hypot(ex - x, ey - y) < SLOP) {
      menu()
    } else if (does === 'drag' || does === 'hold') {
      press('up', on.x + ex - x, on.y + ey - y)
      turn()
      leave()
      tapped()
    } else if (does === 'scroll') {
      const from = g.track.find(([t]) => e.timeStamp - t < 100), over = from && Math.max(e.timeStamp - from[0], 16)
      if (from) fly(x, y, [(from[1] - ex) / over * g.ways[0], (from[2] - ey) / over * g.ways[1]])
    }
    g = null
  }

  function fly(x, y, speed) {
    let last = performance.now()
    const on = now => {
      const dt = Math.min(Math.max(now - last, 0), 64)
      last = now
      const by = speed.map(v => v * dt)
      speed = speed.map(v => v * Math.exp(-dt / GLIDE))
      glide = 0
      if (Math.hypot(...speed) < REST) return
      if (dt && !flick(x, y, ...by) && !past(...by)) return
      glide = requestAnimationFrame(on)
    }
    if (Math.hypot(...speed) > 0.1) glide = requestAnimationFrame(on)
  }

  function cancel() {
    if (!g) return
    still()
    if (g.pressed && g.does !== 'over') drop()
    leave()
    g = null
  }

  const finger = then => e => { if (e.pointerType === 'touch') then(e) }
  on('pointerdown', finger(begin))
  on('pointermove', finger(move))
  on('pointerup', finger(end))
  on('pointercancel', finger(cancel))
  // Nothing after a touch is a mouse's: no hover, no click, no focus taken from the field.
  on('touchend', e => { if (e.cancelable) e.preventDefault() }, { passive: false })
  on('contextmenu', e => { if (!left(e)) e.preventDefault() })
  return { get busy() { return !!g || !!glide }, cancel }
}
