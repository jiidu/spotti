import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { afterEach, test } from 'node:test';
import { BOARD_FIELDS, SKATER_FIELDS, STATS } from '../src/shared/gear.js';
import { clipTitle, currentLanguage, LANGUAGES, setLanguage, text } from '../src/ui/texts.js';

afterEach(() => setLanguage(null));

function pathsOf(texts, prefix = '') {
  return Object.entries(texts).flatMap(([key, value]) =>
    typeof value === 'string' ? [prefix + key] : pathsOf(value, `${prefix}${key}.`),
  );
}

test('English is the default, also for an unknown language', () => {
  assert.equal(currentLanguage(), 'en');
  setLanguage('fi');
  setLanguage('klingon');
  assert.equal(currentLanguage(), 'en');
});

test('every language has the same texts with the same values in them', () => {
  const [{ texts: english }, ...others] = LANGUAGES;
  const valuesIn = (path) => (text(path).match(/\{\w+\}|undefined/g) ?? []).length;
  for (const { id, texts } of others) {
    assert.deepEqual(pathsOf(texts).sort(), pathsOf(english).sort());
    for (const path of pathsOf(english)) {
      setLanguage('en');
      const expected = valuesIn(path);
      setLanguage(id);
      assert.equal(valuesIn(path), expected, `${path} in ${id}`);
    }
  }
});

test('all gear, stats and fixed texts of the page have a text', async () => {
  const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const marked = [...page.matchAll(/data-(?:text|label|placeholder)="([^"]+)"/g)];
  assert.ok(marked.length > 30);
  for (const [, path] of marked) text(path);
  for (const stat of STATS) text(`stats.${stat}`);
  for (const { key, options = [] } of [...SKATER_FIELDS, ...BOARD_FIELDS]) {
    text(`fields.${key}`);
    for (const { id } of options) text(`options.${key}.${id}`);
  }
});

test('a bail from a file with a strange reason still gets a title', () => {
  assert.equal(clipTitle({ landed: false, reason: 'aliens' }), 'Bail: Unknown reason');
  assert.equal(clipTitle({ landed: false, reason: null }), 'Bail: Unknown reason');
});
