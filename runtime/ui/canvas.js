// The page of a `.ui.bs` app on a canvas. Blood says what is where; this paints it, and passes on what is pressed and typed.
const canvas = document.querySelector('canvas');
const ink = canvas.getContext('2d');
const FACES = [[400], [500], [600], [700], [400, 'mono'], [300], [400, 'mono']].map(
  ([weight, mono]) => (size) => `${weight} ${size}px ${mono ? 'ui-monospace, Menlo, monospace' : 'Inter, system-ui, sans-serif'}`,
);
const ALIGN = ['left', 'center', 'right'];
const EACH = 28;
const [TICK, RESIZE, MOVE, DOWN, UP, SCROLL, KEY] = [1, 2, 3, 4, 5, 6, 7];
const KEYS = {
  Tab: 9, Enter: 13, Escape: 27, Backspace: 127, ArrowUp: 63232, ArrowDown: 63233, ArrowLeft: 63234, ArrowRight: 63235,
  Delete: 63272, Home: 63273, End: 63275, PageUp: 63276, PageDown: 63277,
};

const { instance } = await WebAssembly.instantiateStreaming(fetch('app.wasm'), {});
const app = instance.exports;
app.__wasm_call_ctors?.();

/** A piece of the app's memory that grows as it has to. */
const room = () => {
  let at = 0;
  let size = 0;
  return (bytes) => {
    if (bytes > size) {
      if (size) app.blood_free(at, size);
      size = bytes * 2;
      at = app.blood_alloc(size, 16) >>> 0;
    }
    return at;
  };
};
const boxes = room();
const letters = room();

/** The widths of the letters, in parts of the size: 32 to 126, and one for all others. */
const measured = () => {
  const wide = new Float32Array(FACES.length * 96);
  FACES.forEach((face, f) => {
    ink.font = face(100);
    for (let i = 0; i < 95; i++) wide[f * 96 + i] = ink.measureText(String.fromCharCode(32 + i)).width / 100;
    wide[f * 96 + 95] = ink.measureText('é').width / 100;
  });
  const at = app.blood_alloc(wide.byteLength, 16) >>> 0;
  new Float32Array(app.memory.buffer, at, wide.length).set(wide);
  return [at, wide.length];
};

let [width, height, dots] = [innerWidth, innerHeight, 1];
await document.fonts.ready;
const it = app.bs_open(width, height, ...measured());

/** All that a call has to say, asked for again when there was no room for it. */
const read = (call, into, Of) => {
  let n = 1024;
  for (;;) {
    const at = into(n * Of.BYTES_PER_ELEMENT);
    const said = call(it, at, n);
    if (said <= n) return new Of(app.memory.buffer, at, said);
    n = said;
  }
};

const light = (n) => 255 * (n <= 0.0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - 0.055);
/** Blood mixes its colors as light does, and with how much is seen of them already in them. */
const rgba = (d, i) => {
  const a = d[i + 3];
  return a ? `rgba(${light(d[i] / a)}, ${light(d[i + 1] / a)}, ${light(d[i + 2] / a)}, ${a})` : null;
};
const within = (d, i, r) => {
  ink.beginPath();
  ink.roundRect(d[i], d[i + 1], d[i + 2], d[i + 3], [d[r], d[r + 1], d[r + 2], d[r + 3]]);
};

const paint = () => {
  const d = read(app.bs_painting, boxes, Float32Array);
  const text = read(app.bs_said, letters, Uint8Array);
  const all = [];
  for (let i = 0; i < d.length; i += EACH) all.push(i);
  all.sort((a, b) => d[a + 1] - d[b + 1] || d[a] - d[b] || a - b);
  ink.setTransform(dots, 0, 0, dots, 0, 0);
  ink.clearRect(0, 0, width, height);
  for (const i of all) {
    ink.save();
    if (d[i + 6] || d[i + 7] || d[i + 8] || d[i + 9]) {
      within(d, i + 6, i + 10);
      ink.clip();
    }
    if (d[i] === 0) {
      const [fill, edge, line] = [rgba(d, i + 18), rgba(d, i + 22), d[i + 26]];
      if (fill) {
        within(d, i + 2, i + 14);
        ink.fillStyle = fill;
        ink.fill();
      }
      if (edge && line > 0) {
        const half = line / 2;
        ink.beginPath();
        ink.roundRect(d[i + 2] + half, d[i + 3] + half, d[i + 4] - line, d[i + 5] - line, [14, 15, 16, 17].map((r) => Math.max(0, d[i + r] - half)));
        ink.strokeStyle = edge;
        ink.lineWidth = line;
        ink.stroke();
      }
    } else words(d, i, text);
    ink.restore();
  }
};

const utf8 = new TextDecoder();
const words = (d, i, text) => {
  const [size, face, align, from, n] = d.subarray(i + 18, i + 23);
  const [x, y, w, h] = d.subarray(i + 2, i + 6);
  ink.font = (FACES[face] ?? FACES[0])(size);
  ink.textAlign = ALIGN[align];
  ink.textBaseline = 'middle';
  ink.fillStyle = `rgba(${d[i + 14]}, ${d[i + 15]}, ${d[i + 16]}, ${d[i + 17] / 255})`;
  ink.fillText(utf8.decode(text.subarray(from, from + n)), x + (align * w) / 2, y + h / 2 + size * 0.04);
};

let frame = 0;
let timer = 0;
/** Tells the app one thing, and paints what it is then. */
const tell = (kind, mods = 0, a = 0, b = 0) => {
  const next = app.bs_step(it, BigInt(Math.round(performance.now() * 1e6)), kind, mods, Math.round(a), Math.round(b));
  paint();
  cancelAnimationFrame(frame);
  clearTimeout(timer);
  if (next === 0) frame = requestAnimationFrame(() => tell(TICK));
  else if (next > 0) timer = setTimeout(() => tell(TICK), next);
};

const at = (kind) => (e) => tell(kind, 0, e.offsetX * 16, e.offsetY * 16);
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  at(DOWN)(e);
};
canvas.onpointerup = at(UP);
canvas.onpointermove = at(MOVE);
canvas.addEventListener('wheel', (e) => (e.preventDefault(), tell(SCROLL, 0, -e.deltaX * 16, -e.deltaY * 16)), { passive: false });
const typed = (text) => { for (const c of text) tell(KEY, 0, c.codePointAt(0)); };
canvas.onkeydown = (e) => {
  const held = e.ctrlKey || e.metaKey;
  if (held && e.key === 'v') return;
  const code = KEYS[e.key] ?? ([...e.key].length === 1 ? e.key.codePointAt(0) : 0);
  if (!code) return;
  e.preventDefault();
  tell(KEY, (held ? 1 : 0) | (e.shiftKey ? 2 : 0) | (e.altKey ? 4 : 0), code);
};
addEventListener('paste', (e) => typed(e.clipboardData.getData('text')));

const sized = () => {
  [width, height, dots] = [innerWidth, innerHeight, devicePixelRatio || 1];
  [canvas.width, canvas.height] = [width * dots, height * dots];
  tell(RESIZE, 0, width * 16, height * 16);
};
addEventListener('resize', sized);
sized();
canvas.focus();
