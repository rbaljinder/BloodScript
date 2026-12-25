// Text the way pkg/ui/linux/text_linux.c sets it, with the browser's own shaping and rasteriser in place of HarfBuzz and
// FreeType: the same font files, measured and drawn at the same size in pixels, on the same baselines. The unit here is a
// strip, a line of one run, where it is a glyph there; the browser puts the letters in it on quarter pixels, as they do.

import { where } from './where.js'

const decoder = new TextDecoder()

// A text runs the way its first letter with a direction does, as in parts_linux.h. What is drawn from right to left begins with the
// mark that says so, which takes no room.
const TURNED = /[\p{sc=Hebr}\p{sc=Arab}\p{sc=Syrc}\p{sc=Thaa}\p{sc=Nkoo}]/u, BACK = '\u200f'
const way = text => TURNED.test(text) && (text[0] === BACK || TURNED.test(text.match(/\p{L}/u)?.[0] ?? '')) ? BACK : ''
const ATLAS = 2048
// The toolkit's own faces, which raktui names only where a look names none.
const OWN = ['400', '500', '600', '700', '400', '300', '400']
const MONO = 'ui-monospace, "DejaVu Sans Mono", monospace', SANS = 'system-ui, sans-serif'
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4))

const CLIP_INDEX = 64, BANDED = 8, TRIM_CAP = 4, ON_LIGHT = 16, ON_DARK = 32, RUN_OVERLAY = 128, NO_CLIP = 0xffffffff

// A font with every letter `track` thousandths of an em further from the next.
function spaced(file, track) {
  if (!track) return file
  const d = new DataView(file), at = {}
  for (let i = 0; i < d.getUint16(4); i++) {
    const o = 12 + i * 16
    at[String.fromCharCode(...new Uint8Array(file, o, 4))] = { sum: o + 4, from: d.getUint32(o + 8), size: d.getUint32(o + 12) }
  }
  const add = Math.round(track * d.getUint16(at.head.from + 18) / 1000), { sum, from, size } = at.hmtx
  for (let i = 0; i < d.getUint16(at.hhea.from + 34); i++) {
    const wide = d.getUint16(from + i * 4)
    if (wide) d.setUint16(from + i * 4, Math.max(0, wide + add))
  }
  let all = 0
  for (let i = 0; i < size; i += 4) all = all + d.getUint32(from + i) >>> 0
  d.setUint32(sum, all)
  return file
}

// `strip(x, y, w, h, bytes, W, H)` puts coverage into the atlas; `arrived()` is called when a font asked for has come.
// Every window has a voice of its own, the faces in its slots; the fonts, and the letters drawn with them, are shared.
export function letters(strip, arrived) {
  const shapes = new Map(), files = new Map(), voices = new Set(), widths = new Map(), lines = new Map(), strips = new Map()
  let index = null, at = { x: 1, y: 1, h: 0 }, full = false, failed = []
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  pen.canvas.width = 512
  pen.canvas.height = 64

  const fetched = (path, as) => fetch(where(path)).then(r => { if (!r.ok) throw Error(`${path}: ${r.status}`); return r[as]() })
  const came = () => { for (const v of voices) v.sizes.clear(); arrived() }

  // One font's letters: the file most text is made of, and another with the rest, fetched once a letter in it is wanted.
  // `far` is what else its family has, one file for all its cuts, and `track` how far apart, in thousandths, this one sets them.
  function shape(folder, all, name, more, far, track) {
    let s = shapes.get(name)
    if (s) return s
    const family = `rakt-${shapes.size}`
    // Every weight is asked of it: it is drawn as it is, and a letter it lacks comes from the browser's own font in that weight.
    const load = async (file, letters, apart = 0) => {
      const face = new FontFace(family, spaced(await fetched(folder + file, 'arrayBuffer'), apart), { weight: '1 1000', ...letters && { unicodeRange: letters } })
      document.fonts.add(await face.load())
    }
    // What is to come once a letter of it is wanted.
    const parts = []
    if (more >= 0) parts.push([among(all.more[more]), name.replace('.', '-more.'), all.more[more], 0])
    if (far >= 0) parts.push([among(all.more[all.far[far][1]]), 'more/' + all.far[far][0], all.more[all.far[far][1]], track])
    shapes.set(name, s = {
      family, late: 0,
      first: load(name, more < 0 ? '' : all.core),
      wants(text) {
        for (let i = parts.length; i-- > 0;) {
          if (!parts[i][0].test(text)) continue
          const [[, ...part]] = parts.splice(i, 1)
          s.late++
          load(...part).catch(error => failed.push(String(error))).finally(() => { s.late--; widths.clear(); lines.clear(); forget(); came() })
        }
      },
    })
    return s
  }

  // The font at `path`, fetched the first time something is measured with it.
  function font(path, slot) {
    if (path === undefined) return { family: slot === 4 || slot === 6 ? MONO : SANS, weight: OWN[slot] ?? '400' }
    let f = files.get(path)
    if (f) return f
    files.set(path, f = { family: SANS, weight: '400', absent: true })
    const cut = path.lastIndexOf('/') + 1, folder = path.slice(0, cut), name = path.slice(cut).replace(/\.ttf$/, '')
    index ??= fetched(folder + 'index.json', 'json')
    f.weight = +name.split('_')[1] || '400'
    index.then(all => {
      if (!all.fonts[name]) throw Error(`There is no font ${name}`)
      const [file, more, asc, desc, line, above, below, cap, installed, far] = all.fonts[name]
      // The line a cut is named for, in thousandths: the file's own is whole units, rounded up. Of our cuts whose line is left
      // to the font only Liberation Sans had a gap.
      f.heights = { asc, desc, line, told: +(name.split('_')[4] ?? 0) / 1000, gap: name.startsWith('sys-helvetica_') ? 0.0327 : 0, above, below, cap, installed }
      f.shape = shape(folder, all, file, more, far ?? -1, +(name.split('_')[3] ?? 0))
      return f.shape.first
    }).then(() => { f.family = `"${f.shape.family}", ${SANS}` }).catch(error => failed.push(String(error))).finally(() => { f.absent = false; came() })
    return f
  }

  // A face at a size in 64ths of a point: its font string and its lines, in pixels.
  function sized(voice, slot, size, scale) {
    const px = Math.max(6, Math.round(Math.max(6, size / 64) * scale * 32) / 32)
    const key = slot + '/' + px
    let s = voice.sizes.get(key)
    if (s) return s
    const f = font(voice.faces[slot], slot)
    s = { font: `${f.weight} ${px}px ${f.family}`, px, absent: f.absent, shape: f.shape }
    let h = f.heights
    if (!h) {
      use(s)
      const m = pen.measureText('H')
      const asc = m.fontBoundingBoxAscent / px, desc = m.fontBoundingBoxDescent / px
      h = { asc, desc, line: asc + desc, above: asc, below: desc, cap: m.actualBoundingBoxAscent / px }
    }
    s.asc = h.asc * px
    s.desc = h.desc * px
    s.line = h.line * px
    s.cap = Math.round(h.cap * px * 64) / 64
    s.above = Math.round(h.above * px)
    s.below = Math.round(h.below * px)
    if (h.installed && s.below < h.below * px && s.above >= 1) { s.below++; s.above-- }
    // As text_linux.c has it: cut off to a sixty-fourth of a pixel, or whole pixels where it is left to the font.
    if (h.told) {
      s.line = Math.floor(h.told * px * 64 + 0.01) / 64
      s.desc = s.line - s.asc
    } else if (h.told === 0) {
      s.asc = s.above
      s.desc = s.below
      s.line = s.above + s.below + Math.round(h.gap * px)
    }
    voice.sizes.set(key, s)
    return s
  }

  function use(s) {
    if (pen.font === s.set && s.set) return
    pen.font = s.font
    pen.textRendering = 'geometricPrecision'
    s.set = pen.font
  }

  function width(s, text) {
    if (!text) return 0
    s.shape?.wants(text)
    const key = s.font + text
    let w = widths.get(key)
    if (w === undefined) {
      use(s)
      w = pen.measureText(text).width
      if (!s.absent) {
        if (widths.size > 20000) widths.clear()
        widths.set(key, w)
      }
    }
    return w
  }

  // As many letters of `text` as are `room` wide.
  function fit(s, text, room) {
    const all = Array.from(text)
    let lo = 0, hi = all.length
    while (lo < hi) {
      const mid = lo + hi + 1 >> 1
      if (width(s, all.slice(0, mid).join('')) <= room) lo = mid; else hi = mid - 1
    }
    return all.slice(0, lo).join('')
  }

  // A run in lines no wider than `room`: broken at spaces, which hang past the edge, and inside a word that is too long.
  function wrap(s, text, room) {
    const key = s.font + room + '|' + text
    let out = lines.get(key)
    if (out) return out
    out = []
    const most = room + 0.02
    for (const paragraph of text.split('\n')) {
      const turned = way(paragraph)
      let from = 0
      do {
        let end = paragraph.length, next = end
        if (width(s, paragraph.slice(from)) > most) {
          let to = from
          for (;;) {
            const space = paragraph.indexOf(' ', to + 1), stop = space < 0 ? paragraph.length : space
            if (width(s, paragraph.slice(from, stop)) > most) break
            to = stop
            if (space < 0) break
          }
          if (to > from) { end = to; next = to + 1 }
          else end = next = from + Math.max(fit(s, paragraph.slice(from), most).length, 1)
        }
        out.push(turned + paragraph.slice(from, end))
        from = next
      } while (from < paragraph.length)
    }
    if (!s.absent) {
      if (lines.size > 4000) lines.clear()
      lines.set(key, out)
    }
    return out
  }

  // Where in the atlas `text` stands, drawn `part` sixteenths of a pixel right of the grid; null where it draws nothing.
  function drawn(s, text, part) {
    const key = part + s.font + text
    let c = strips.get(key)
    if (c !== undefined) return c
    use(s)
    const face = () => { pen.textAlign = 'left'; pen.direction = text[0] === BACK ? 'rtl' : 'ltr' }
    face()
    const m = pen.measureText(text)
    const left = Math.max(0, Math.ceil(m.actualBoundingBoxLeft)) + 2, up = Math.ceil(m.actualBoundingBoxAscent) + 2
    const w = Math.min(left + Math.ceil(m.actualBoundingBoxRight) + 3, ATLAS - 2), h = up + Math.ceil(m.actualBoundingBoxDescent) + 2
    if (!text.trim() || !(w > left) || !(h > 0) || h > 512) { strips.set(key, null); return null }
    if (at.x + w + 1 > ATLAS) at = { x: 1, y: at.y + at.h + 1, h: 0 }
    if (at.y + h + 1 > ATLAS) { full = true; return null }
    if (pen.canvas.width < w || pen.canvas.height < h) {
      pen.canvas.width = Math.max(pen.canvas.width, w)
      pen.canvas.height = Math.max(pen.canvas.height, h)
      pen.font = s.font
      pen.textRendering = 'geometricPrecision'
      face()
    }
    pen.clearRect(0, 0, w, h)
    pen.fillStyle = INK
    pen.fillText(text, left + part / 16, up)
    const rgba = pen.getImageData(0, 0, w, h).data, bytes = new Uint8Array(w * h)
    for (let i = 0; i < bytes.length; i++) bytes[i] = rgba[i * 4 + 3]
    strip(at.x, at.y, w, h, bytes, ATLAS, ATLAS)
    c = { x: at.x, y: at.y, w, h, left, up }
    at.x += w + 1
    at.h = Math.max(at.h, h)
    if (!s.absent) strips.set(key, c)
    return c
  }

  function forget() { strips.clear(); at = { x: 1, y: 1, h: 0 }; full = false }

  // The strips of a frame's runs, and the clips they are drawn in after the frame's own.
  function set(voice, memory, runs, count, text, own, scale) {
    const d = new DataView(memory, runs, count * 64), clips = Array.from(own), out = new Map(), ownCount = own.length / 8
    for (let i = 0; i < count; i++) {
      const o = i * 64, f = at => d.getFloat32(o + at, true)
      const size = d.getUint16(o + 40, true), slot = d.getUint8(o + 42), align = d.getUint8(o + 43), alpha = d.getUint8(o + 47)
      const x = f(0), y = f(4), w = f(8), h = f(12), bytes = d.getUint32(o + 36, true)
      if (!size || !bytes || !(w > 1) || !(h > 1) || !alpha) continue
      const shiftX = f(48) || 0, shiftY = f(52) || 0, loose = Math.min(Math.max(f(56) || 0, 0), 1), fade = f(60)
      const indexed = align & CLIP_INDEX, banded = indexed && align & BANDED
      const band = banded ? d.getUint32(o + 20, true) & 255 : 0

      // Cut to the run's box, and to its clip where it has one.
      let held = null, radii = [0, 0, 0, 0]
      if (indexed) {
        const ix = d.getUint32(o + 16, true)
        if (!(banded && ix === NO_CLIP)) {
          if (ix >= ownCount) continue
          held = own.subarray(ix * 8, ix * 8 + 4)
          radii = own.subarray(ix * 8 + 4, ix * 8 + 8)
        }
      } else held = [f(16), f(20), f(24), f(28)]
      if (held && !held[0] && !held[1] && !held[2] && !held[3]) held = null
      let x0 = x + shiftX, y0 = y + shiftY, x1 = x0 + w, y1 = y0 + h
      if (held) {
        x0 = Math.max(x0, held[0]); y0 = Math.max(y0, held[1])
        x1 = Math.min(x1, held[0] + held[2]); y1 = Math.min(y1, held[1] + held[3])
      }
      if (!(x1 - x0 > 0.5) || !(y1 - y0 > 0.5)) continue
      let clip = clips.length / 8
      if (fade > 0 && held) {
        clip |= (Math.round(Math.min(255, fade) * 64) & 0x3fff) << 16
        y0 = held[1]; y1 = held[1] + held[3]
      }
      clips.push(x0, y0, x1 - x0, y1 - y0, ...(held ? corners(held, radii, x0, y0, x1, y1) : [0, 0, 0, 0]))
      clip = (clip | ((align & ON_LIGHT ? 1 : 0) | (align & ON_DARK ? 2 : 0)) << 30) >>> 0

      const s = sized(voice, slot, size, scale), said = decoder.decode(new Uint8Array(memory, text + d.getUint32(o + 32, true), bytes))
      const a = alpha / 255, ink = [LINEAR[d.getUint8(o + 44)] * a, LINEAR[d.getUint8(o + 45)] * a, LINEAR[d.getUint8(o + 46)] * a, a]
      const key = (align & RUN_OVERLAY ? 256 : 0) + band
      let list = out.get(key)
      if (!list) out.set(key, list = [])
      const line = (words, left, base) => {
        const px = Math.floor(left), part = Math.floor((left - px) * 16), c = drawn(s, words, part), row = Math.round(base)
        if (!c) return
        list.push(px - c.left + shiftX * scale + loose * (left - px - part / 16), row - c.up + shiftY * scale + loose * (base - row), c.w, c.h, c.x, c.y, ...ink, clip)
      }
      const lead = tall => Math.floor((tall - s.above - s.below) * 0.5 + 0.002)
      if (!(align & TRIM_CAP) && h > size / 64 * 2.2) {
        let base = y * scale + lead(s.line) + s.above
        for (const words of wrap(s, said, w * scale)) {
          if (base + s.desc > (y + h) * scale + 0.5) break
          const side = align & 3, own = side ? width(s, words.trimEnd()) : 0
          line(words, x * scale + (side && own < w * scale ? (w * scale - own) * (side === 1 ? 0.5 : 1) : 0), base)
          base += s.line
        }
        continue
      }
      let words = said, tw = width(s, said)
      if (tw > (w + 1) * scale && w > 20) {
        words = fit(s, said, w * scale - width(s, '\u2026')) + '\u2026'
        tw = width(s, words)
      }
      let left = x * scale
      const side = align & 3
      if (side && tw < w * scale) left += (w * scale - tw) * (side === 1 ? 0.5 : 1)
      line(way(said) + words, left, align & TRIM_CAP && s.cap > 0 ? y * scale + (h * scale + s.cap) * 0.5 : y * scale + lead(h * scale) + s.above)
    }
    const spans = new Map(), words = []
    let first = 0
    for (const [key, list] of out) {
      spans.set(key, [first, list.length / 11])
      first += list.length / 11
      words.push(list)
    }
    const packed = new Float32Array(first * 11), whole = new Uint32Array(packed.buffer)
    let to = 0
    for (const list of words) for (let i = 0; i < list.length; i++, to++) if (i % 11 === 10) whole[to] = list[i]; else packed[to] = list[i]
    return { words: whole, spans, clips: new Float32Array(clips) }
  }

  // Pixels are the browser's to round, so what is measured is what is drawn.
  function voice() {
    const v = {
      faces: [], sizes: new Map(),
      face(slot, path) { if (v.faces[slot] !== path) { v.faces[slot] = path; v.sizes.clear() } },
      width: (slot, size, text, scale) => width(sized(v, slot, size, scale), text) / scale,
      heights(slot, size, scale) {
        const s = sized(v, slot, size, scale)
        return s.absent ? null : [s.asc / scale, Math.max(s.desc, 0) / scale, Math.max(s.line - s.asc - s.desc, 0) / scale, s.cap / scale]
      },
      set(...frame) {
        if (full) forget()
        const out = set(v, ...frame)
        if (!full) return out
        // The atlas ran out in the middle: once more into an empty one.
        forget()
        return set(v, ...frame)
      },
      // Whether a font it has measured with is still to come.
      get waiting() { return v.faces.some(path => { const f = files.get(path); return f?.absent || f?.shape?.late }) },
      close() { voices.delete(v) },
    }
    voices.add(v)
    return v
  }

  return {
    voice, forget,
    get failed() { return failed },
    // What a page calls the cut in the file `name`.
    cut(name) {
      for (const [path, f] of files) if (path.endsWith(`/${name}.ttf`)) return { family: f.family, weight: f.weight, waits: !!(f.absent || f.shape?.late) }
    },
    get fonts() { return shapes.size },
  }
}

// Finds one of the letters in a `unicode-range`.
const among = range => new RegExp(`[${range.split(',').map(r => r.slice(2).split('-').map(c => `\\u{${c}}`).join('-')).join('')}]`, 'u')

// Coverage the pen's colour must not alter: browsers thicken dark letters and thin light ones.
const INK = '#fff'

// The corners a clip keeps when it is cut to a smaller box: ui_clip_intersect_aabb.
function corners(held, radii, x0, y0, x1, y1) {
  const left = Math.max(x0 - held[0], 0), top = Math.max(y0 - held[1], 0)
  const right = Math.max(held[0] + held[2] - x1, 0), bottom = Math.max(held[1] + held[3] - y1, 0)
  const keep = (r, dx, dy) => (!(r > 0.01) || dx >= r || dy >= r || (r - dx) ** 2 + (r - dy) ** 2 <= r * r ? 0 : r - Math.max(dx, dy))
  return [keep(radii[0], left, top), keep(radii[1], right, top), keep(radii[2], right, bottom), keep(radii[3], left, bottom)]
}
