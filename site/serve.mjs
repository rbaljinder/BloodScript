// Answers from the files that came with it, as Cloudflare Pages does from a folder. `FAR` has the address of each that was too large to come along,
// which Cloudflare then keeps. `MOVED` has where each address went that there is no more.
const TYPES = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json',
  txt: 'text/plain; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  wasm: 'application/wasm',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  ico: 'image/x-icon',
};
export function serve(FILES, TAGS, FAR = new Map(), MOVED = new Map()) {
  return async (request) => {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
    let path;
    try {
      path = decodeURIComponent(url.pathname).slice(1);
    } catch {
      path = '\0';
    }
    const to = (p) => new Response(null, { status: 308, headers: { location: p + url.search } });
    if (MOVED.has(url.pathname)) return new Response(null, { status: 301, headers: { location: MOVED.get(url.pathname) + url.search } });
    if (path.endsWith('index.html') && FILES.has(path)) return to('/' + path.slice(0, -10));
    if (path.endsWith('.html') && FILES.has(path)) return to('/' + path.slice(0, -5));
    if (FAR.has(path)) {
      // Safari plays nothing that it cannot ask a piece of.
      const range = request.headers.get('range');
      const there = await fetch(FAR.get(path).url, {
        method: request.method,
        headers: range ? { range } : {},
        cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 31536000, '300-599': 0 } },
      });
      if (!there.ok && there.status !== 416) return new Response(null, { status: 502, headers: { 'cache-control': 'no-store' } });
      // Asked for by the name of another one, the next or the last, it is not to be kept under that.
      const kept = url.searchParams.get('v') === FAR.get(path).tag ? 'public, max-age=86400' : 'no-store';
      const headers = new Headers({
        'content-type': TYPES[path.split('.').pop()],
        'accept-ranges': 'bytes',
        'cache-control': kept,
      });
      for (const h of ['content-range', 'content-length']) if (there.headers.has(h)) headers.set(h, there.headers.get(h));
      return new Response(there.body, { status: there.status, headers });
    }
    const name = [path === '' || path.endsWith('/') ? path + 'index.html' : path, path + '.html'].find((n) => FILES.has(n));
    if (!name && FILES.has(path + '/index.html')) return to('/' + path + '/');
    const found = name ?? '404.html';
    const headers = {
      'content-type': TYPES[found.split('.').pop()] ?? 'application/octet-stream',
      'cache-control': 'public, max-age=0, must-revalidate',
      etag: `W/"${TAGS[found]}"`,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
    };
    if (name && (request.headers.get('if-none-match') ?? '').includes(TAGS[found])) return new Response(null, { status: 304, headers });
    return new Response(request.method === 'HEAD' ? null : FILES.get(found), { status: name ? 200 : 404, headers });
  };
}
