// Keeps what the compiler says in `docs/` what it says today: `node docs/keep.mjs` writes it, and `test/docs.test.mjs` holds it to that.
// After a sample whose file is called `wrong.KIND.bs` stand the mistakes that `bs check` finds in it, and under "Every word" stands what
// `bs language KIND` prints.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../bs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DOCS = readdirSync(HERE).filter((f) => f.endsWith('.md'));
export const read = (doc) => readFileSync(join(HERE, doc), 'utf8');

/** The samples that say which file they are: its name, and what is in it. */
export const samples = (text) =>
  [...text.matchAll(/^```\n\/\/ ([\w.]+\.bs)\b[^\n]*\n([\s\S]*?)^```$/gm)].map(([, name, body]) => [name, body]);

/** What `bs check` finds, as `line:column: what`. */
const told = (name, body) => {
  const dir = mkdtempSync(join(tmpdir(), 'bs-docs-'));
  try {
    const file = join(dir, name);
    writeFileSync(file, body);
    const { stderr } = spawnSync(compiler(), ['check', file], { encoding: 'utf8' });
    return [...stderr.matchAll(/^.*?\.bs:(\d+:\d+: .*)$/gm)].map(([, x]) => x).join('\n');
  } finally {
    rmSync(dir, { recursive: true });
  }
};

/** `text` as it should be. */
export const kept = (doc, text) =>
  text
    .replaceAll(
      /^(```\n\/\/ (wrong\.\w+\.bs)\n([\s\S]*?)^```\n\n```\n)([\s\S]*?)(?=^```$)/gm,
      // The name of the file is a line of its own in the sample, so the lines are counted with it.
      (_, before, name, body) => `${before}${told(name, `// ${name}\n${body}`)}\n`,
    )
    .replace(/(^## Every word\n\n.*\n\n```\n)[\s\S]*?(?=^```$)/m, (_, before) => {
      const { stdout } = spawnSync(compiler(), ['language', doc.replace('.md', '')], { encoding: 'utf8' });
      return `${before}${stdout.trim()}\n`;
    });

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const doc of DOCS) writeFileSync(join(HERE, doc), kept(doc, read(doc)));
