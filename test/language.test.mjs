/** A second language, made from nothing but its own lines: the kit is not the page language with another name. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const bs = compiler();
const FORM = join(ROOT, 'test/languages/form.lang');
const LEAD = join(ROOT, 'test/languages/lead.form');
const run = (...args) => spawnSync(bs, args, { encoding: 'utf8' });

test('a source of the language is a tree', () => {
  const [form] = JSON.parse(run('tree', FORM, LEAD).stdout);
  assert.equal(form.name, 'lead');
  assert.deepEqual(form.body.map(({ at: _at, ...node }) => node).slice(1), [
    { word: 'field', name: 'email', of: 'text', when: { is: 'value', value: true } },
    { word: 'field', name: 'phone', of: { maybe: 'text' } },
  ]);
});

test('a mistake in a source is placed, with the word that was meant', () => {
  const file = join(work('language'), 'lead.form');
  writeFileSync(file, readFileSync(LEAD, 'utf8').replace('field phone', 'feild phone'));
  const { status, stderr } = run('tree', FORM, file);
  assert.notEqual(status, 0);
  assert.match(stderr, /:4:3: `feild` is not a word here; did you mean field\?/);
});

test('its types say what a tree holds', () => {
  const { stdout } = run('types', FORM);
  assert.match(stdout, /export interface PartField \{\n {2}word: "field";[^}]*of: Type;\n {2}when\?: Expr;/);
});

test('languages of rules and routes, as someone might write their own', () => {
  const parsed = (words, file) => {
    const { stdout, stderr } = run('tree', join(ROOT, 'test/languages', words), join(ROOT, 'test/languages', file));
    assert.equal(stderr, '');
    return JSON.parse(stdout);
  };
  const rules = parsed('rules.lang', 'shipping.rules').at(-1);
  assert.deepEqual([rules.name, rules.pick, rules.body.length], ['carrier', 'first', 3]);
  const route = parsed('route.lang', 'orders.route').at(-1);
  assert.deepEqual(
    route.body.map((step) => step.word),
    ['from', 'retry', 'failed', 'filter', 'let', 'choose', 'split'],
  );
});
