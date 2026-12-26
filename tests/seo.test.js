import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fillTexts, normalizeSiteUrl, seo } from '../build/seo.js';

function build(siteUrl) {
  const plugin = seo({ siteUrl, version: '1.2.3' });
  const files = {};
  plugin.generateBundle.call({ emitFile: ({ fileName, source }) => (files[fileName] = source) });
  const { tags } = plugin.transformIndexHtml('');
  return { files, tags };
}
const structuredData = (tags) => JSON.parse(tags.find(({ tag }) => tag === 'script').children);
const canonical = (tags) => tags.find(({ attrs }) => attrs?.rel === 'canonical')?.attrs.href;

test('every fixed text of the page is in the built page', async () => {
  const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const filled = fillTexts(page);
  assert.ok(filled.includes('A free, open source skateboarding game in your browser.'));
  assert.doesNotMatch(filled, /data-text="[^"]+"[^>]*>\s*</);
});

test('with an address the page tells where it lives', () => {
  const { files, tags } = build('https://example.org');
  assert.equal(canonical(tags), 'https://example.org/');
  assert.equal(structuredData(tags).image, 'https://example.org/social.jpg');
  assert.match(files['sitemap.xml'], /<loc>https:\/\/example\.org\/<\/loc>/);
  assert.match(files['robots.txt'], /Sitemap: https:\/\/example\.org\/sitemap\.xml/);
});

test('without an address nothing false is claimed', () => {
  const { files, tags } = build(undefined);
  assert.equal(canonical(tags), undefined);
  assert.equal(structuredData(tags).url, undefined);
  assert.equal(files['sitemap.xml'], undefined);
  assert.doesNotMatch(files['robots.txt'], /Sitemap/);
});

test('titles and descriptions fit in search results', () => {
  const { tags } = build(undefined);
  const title = tags.find(({ tag }) => tag === 'title').children;
  const description = tags.find(({ attrs }) => attrs?.name === 'description').attrs.content;
  assert.match(title, /JP Hakoluoto/);
  assert.match(description, /JP Hakoluoto/);
  assert.ok(title.length <= 60, `title has ${title.length} characters`);
  assert.ok(description.length <= 160, `description has ${description.length} characters`);
});

test('a broken address stops the build', () => {
  assert.throws(() => normalizeSiteUrl('example.org'));
  assert.throws(() => normalizeSiteUrl('http://example.org'));
});
