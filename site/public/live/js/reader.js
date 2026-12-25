// What a screen reader finds in place of the pixels: an element for each thing the toolkit describes, kept in step with its
// updates. Pressing one presses the control it stands for.

const ROLES = ['group', 'grid', 'group', 'list', 'listitem', 'heading', null, 'button', 'textbox', 'switch', 'dialog', 'group']
const LABEL = 6, SWITCH = 9, BUTTON = 7, DIALOG = 10, FIELD = 8
const CHECKED = 1, EXPANDED = 2, SELECTED = 4, DISABLED = 8, SELECTABLE = 16, READ_ONLY = 32

let trees = 0

// `into` is laid over the canvas, `field` has the keyboard, and `act(id, what)` sends 1 to press or 2 to focus.
export function reader(into, field, act) {
  const root = document.createElement('div'), live = document.createElement('div'), nodes = new Map(), name = `rakt-${++trees}-`
  root.style.cssText = 'position:absolute;inset:0;overflow:hidden;opacity:0;pointer-events:none'
  live.setAttribute('aria-live', 'polite')
  live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)'
  into.append(root, live)
  root.addEventListener('click', e => { const at = e.target.closest('[data-id]'); if (at) act(BigInt(at.dataset.id), 1) })

  const set = (e, attribute, value) => { if (value === null) e.removeAttribute(attribute); else if (e.getAttribute(attribute) !== value) e.setAttribute(attribute, value) }

  function update(d, n, gone, text, focus, scale) {
    for (const id of gone) { nodes.get(id)?.remove(); nodes.delete(id) }
    const told = []
    for (let i = 0; i < n; i++) {
      const o = i * 64, u = at => d.getUint32(o + at, true), f = at => d.getFloat32(o + at, true) * scale
      const id = d.getBigUint64(o, true), role = d.getUint8(o + 56), flags = d.getUint8(o + 57)
      const label = text(u(32), u(36)), value = text(u(40), u(44))
      let e = nodes.get(id)
      if (!e) {
        nodes.set(id, e = document.createElement('div'))
        e.id = name + id
        e.dataset.id = id
        e.style.position = 'absolute'
      }
      set(e, 'role', ROLES[role] ?? null)
      if (role === LABEL) { if (e.firstChild?.nodeType !== 3 || e.firstChild.data !== label) e.textContent = label }
      // What a control is described with comes as its value; only a field has a value besides.
      else set(e, 'aria-label', label || (role !== FIELD && value) || null)
      if (role === FIELD && !e.children.length && e.textContent !== value) e.textContent = value
      set(e, 'aria-description', role !== FIELD && label && value ? value : null)
      set(e, 'aria-checked', role === SWITCH ? String(!!(flags & CHECKED)) : null)
      set(e, 'aria-pressed', role === BUTTON && flags & CHECKED ? 'true' : null)
      set(e, 'aria-expanded', flags & EXPANDED ? 'true' : null)
      set(e, 'aria-selected', flags & SELECTABLE ? String(!!(flags & SELECTED)) : null)
      set(e, 'aria-disabled', flags & DISABLED ? 'true' : null)
      set(e, 'aria-readonly', role === FIELD && flags & READ_ONLY ? 'true' : null)
      set(e, 'aria-modal', role === DIALOG ? 'true' : null)
      set(e, 'aria-posinset', u(52) ? String(u(48)) : null)
      set(e, 'aria-setsize', u(52) ? String(u(52)) : null)
      Object.assign(e.style, { left: `${f(16)}px`, top: `${f(20)}px`, width: `${f(24)}px`, height: `${f(28)}px` })
      told.push([e, d.getBigUint64(o + 8, true)])
    }
    // Parents may come after their children in one update.
    for (const [e, parent] of told) { const to = nodes.get(parent) ?? root; if (e.parentNode !== to) to.append(e) }
    if (focus !== null) set(field, 'aria-activedescendant', nodes.has(focus) ? name + focus : null)
  }
  update.say = (what, polite) => { live.setAttribute('aria-live', polite ? 'polite' : 'assertive'); live.textContent = what }
  // What stands in the text field that has the keyboard, where it is one of the tree's.
  update.value = () => {
    const e = document.getElementById(field.getAttribute('aria-activedescendant'))
    return e?.getAttribute('role') === 'textbox' ? e.textContent : null
  }
  return update
}
