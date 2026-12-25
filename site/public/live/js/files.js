// The files an app reads, as web/build.py packs them: a look's tables are one file, a line `=<area>` before each, and so are
// the lists of the gallery's cells. What the app asks for and is not here is fetched, and `came` called once it is.

import { where } from './where.js'

const decoder = new TextDecoder(), encoder = new TextEncoder()

// How much of the reader's own files is kept at once.
const MOST = 256 << 20

export function files(assets, came) {
  const here = new Map(), packs = new Map()
  const theirs = []
  let held = [], given = 0

  const bytes = async at => {
    const r = await fetch(where(at))
    if (!r.ok) throw Error(`${at}: ${r.status}`)
    return new Uint8Array(await r.arrayBuffer())
  }

  // Fetches the pack at `at`, once, and puts each part of it where the app looks for it.
  function pack(at, folder) {
    if (!packs.has(at)) {
      packs.set(at, bytes(at).then(whole => {
        for (const part of ('\n' + decoder.decode(whole)).split('\n=').slice(1)) {
          const end = part.indexOf('\n')
          here.set(`${folder}/${part.slice(0, end)}.txt`, encoder.encode(part.slice(end + 1)))
        }
        return whole
      }))
      packs.get(at).catch(() => packs.delete(at))
    }
    return packs.get(at)
  }

  const look = (name, dark) => pack(`${assets}/looks/${name}-${dark ? 'dark' : 'light'}.txt`, `${assets}/themes/${name}-${dark ? 'dark' : 'light'}`)
  const cells = () => pack(`${assets}/cells.txt`, `${assets}/cells`)

  function wanted(path) {
    const [, kind, name] = path.slice(assets.length).match(/^\/(themes|roots|cells)\/([^/]+)/) ?? []
    if (kind === 'cells') return
    if (kind === 'themes') {
      const at = `${assets}/looks/${name}.txt`
      if (!packs.has(at)) look(name.replace(/-\w+$/, ''), name.endsWith('-dark')).then(came, console.warn)
    } else if (kind === 'roots') {
      const at = `${assets}/looks/roots-${name}.txt`
      if (!packs.has(at)) pack(at, `${assets}/roots/${name}`).then(came, console.warn)
    } else if (!packs.has(path)) {
      packs.set(path, null)
      const get = () => bytes(path).then(b => { here.set(path, b); came() }, console.warn)
      // Pictures wait until there is something to see.
      if (held) held.push(get); else get()
    }
  }

  return {
    look, cells,
    shown() { for (const get of held ?? []) get(); held = null },
    size(path) {
      const b = here.get(path)
      if (!b) wanted(path)
      return b ? b.length : -1
    },
    read: path => here.get(path),
    // Keeps the reader's own files where the app can read them, and says under which names. The oldest go once there is too much.
    async give(list) {
      const out = []
      for (const file of list) {
        const path = `/files/${++given}/${file.name}`
        here.set(path, new Uint8Array(await file.arrayBuffer()))
        out.push({ path, size: file.size })
      }
      theirs.push(...out)
      let all = theirs.reduce((n, one) => n + one.size, 0)
      while (all > MOST && theirs.length > out.length) {
        const old = theirs.shift()
        all -= old.size
        here.delete(old.path)
      }
      return out
    },
  }
}
