/** Builds what the browser is given of a view that remembers: `node live.mjs`, into `public/`. */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const dir = join(HERE, 'gen/wasm');
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
execFileSync(join(ROOT, '.build/bs'), ['gen'], { cwd: HERE, stdio: 'inherit' });
copyFileSync(join(HERE, 'gen/shop.page.blood'), join(dir, 'shop.page.blood'));
copyFileSync(join(ROOT, 'runtime/page/page.blood'), join(dir, 'bs_page.blood'));
copyFileSync(join(ROOT, 'runtime/text/text.blood'), join(dir, 'bs_text.blood'));
writeFileSync(
  join(dir, 'door.blood'),
  `namespace door

/// What comes back is the length of the answer, or minus one more than where the JSON is wrong.
@export("bs_live")
pub fn bs_live(which: u32, said: [u8], mut out: [u8]) -> i64 {
    let made = try { shop.page.live(which, said)? } catch { std.json.Bad { at, .. } => return -1 - at.to_i64() }
    let _ = std.slice.copy_bytes(mut out, made.view_of())
    made.len().to_i64()
}
`,
);
writeFileSync(
  join(dir, 'package.blood'),
  'Package {\n    name: "live"\n    src: "."\n    entry: "door"\n    ffi: Ffi { symbols: ["bs_*"] }\n}\n',
);
const flags = ['--opt', 'z', '--lto', 'full', ...process.argv.slice(2)];
execFileSync('blood', ['build', 'door', ...flags, '--cdylib', '--target', 'wasm32-unknown-unknown', '-o', join(HERE, 'public/shop.wasm')], {
  cwd: dir,
  stdio: ['ignore', 'ignore', 'inherit'],
  env: { BLOOD_CC: 'clang-20', BLOOD_WASM_LD: 'wasm-ld-20', ...process.env },
});
console.log(`public/shop.wasm: ${statSync(join(HERE, 'public/shop.wasm')).size} bytes`);
