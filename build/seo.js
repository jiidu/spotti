// Makes the built page readable without running the game: search engines and link previews get
// the texts, the description of the game and, when the address is known, where it lives.

import { en } from '../src/ui/languages/en.js';

const SOURCE_URL = 'https://github.com/jiidu/spotti';
// The same @id as on the author's own page, so search engines know it is the same person.
const AUTHOR_ID = 'https://jiidu.github.io/games/#author';
const AUTHOR = {
  '@type': 'Person',
  '@id': AUTHOR_ID,
  name: 'JP Hakoluoto',
  url: 'https://jiidu.github.io/workshop/',
  sameAs: ['https://github.com/jiidu'],
};
const LICENSE_URL = 'https://www.gnu.org/licenses/gpl-3.0.html';
const TITLE = 'Spotti – Free 3D Skateboarding Game by JP Hakoluoto';
const DESCRIPTION =
  'Free, open source 3D skateboarding game by JP Hakoluoto: flips, grinds and slides on a ' +
  'ten-stair handrail, slow motion replays and online sessions.';
const IMAGE = { file: 'social.jpg', width: '1200', height: '630' };
const IMAGE_ALT = 'A skater in baggy jeans doing a noseslide down a red handrail';

const escapeHtml = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

const findText = (path) => path.split('.').reduce((texts, key) => texts[key], en);

/** Writes the English texts into the elements that the game otherwise fills when it starts. */
export function fillTexts(html) {
  return html.replace(/(data-text="([^"]+)"[^>]*>)(\s*<\/)/g, (_, opening, path, closing) => {
    return opening + escapeHtml(findText(path)) + closing.trim();
  });
}

function createStructuredData(siteUrl, version) {
  const data = {
    '@context': 'https://schema.org',
    '@type': ['VideoGame', 'WebApplication'],
    name: 'Spotti',
    description: DESCRIPTION,
    genre: ['Skateboarding', 'Sports'],
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any',
    gamePlatform: 'Web browser',
    playMode: ['SinglePlayer', 'MultiPlayer'],
    inLanguage: ['en', 'fi'],
    softwareVersion: version,
    license: LICENSE_URL,
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    author: AUTHOR,
    sameAs: SOURCE_URL,
  };
  if (siteUrl) Object.assign(data, { url: siteUrl, image: siteUrl + IMAGE.file });
  // "<" would let a text end the script element.
  return JSON.stringify(data).replaceAll('<', '\\u003c');
}

function createTags(siteUrl, version) {
  const meta = (attributes) => ({ tag: 'meta', attrs: attributes, injectTo: 'head' });
  const property = (name, content) => meta({ property: `og:${name}`, content });
  const tags = [
    { tag: 'title', children: TITLE, injectTo: 'head' },
    meta({ name: 'description', content: DESCRIPTION }),
    meta({ name: 'robots', content: 'index, follow, max-image-preview:large' }),
    { tag: 'link', attrs: { rel: 'license', href: LICENSE_URL }, injectTo: 'head' },
    property('type', 'website'),
    property('site_name', 'Spotti'),
    property('title', TITLE),
    property('description', DESCRIPTION),
    property('locale', 'en_GB'),
    property('locale:alternate', 'fi_FI'),
    meta({ name: 'twitter:card', content: 'summary_large_image' }),
    {
      tag: 'script',
      attrs: { type: 'application/ld+json' },
      children: createStructuredData(siteUrl, version),
      injectTo: 'head',
    },
  ];
  if (!siteUrl) return tags;
  // These have to be full addresses. The canonical one also joins invitation links to one page.
  return [
    ...tags,
    { tag: 'link', attrs: { rel: 'canonical', href: siteUrl }, injectTo: 'head' },
    property('url', siteUrl),
    property('image', siteUrl + IMAGE.file),
    property('image:width', IMAGE.width),
    property('image:height', IMAGE.height),
    property('image:alt', IMAGE_ALT),
  ];
}

/** Returns the address with one slash at the end, or null when none is given. */
export function normalizeSiteUrl(value) {
  if (!value) return null;
  const { protocol, href } = new URL(value);
  if (protocol !== 'https:') throw new Error(`SITE_URL has to start with https://, got ${value}`);
  return href.replace(/\/*$/, '/');
}

const createSitemap = (siteUrl) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${escapeHtml(siteUrl)}</loc></url>
</urlset>
`;

export function seo({ siteUrl: givenUrl, version }) {
  const siteUrl = normalizeSiteUrl(givenUrl);
  return {
    name: 'spotti-seo',
    transformIndexHtml: (html) => ({ html: fillTexts(html), tags: createTags(siteUrl, version) }),
    generateBundle() {
      const emit = (fileName, source) => this.emitFile({ type: 'asset', fileName, source });
      const sitemapLine = siteUrl ? `Sitemap: ${siteUrl}sitemap.xml\n` : '';
      emit('robots.txt', `User-agent: *\nAllow: /\n${sitemapLine}`);
      if (siteUrl) emit('sitemap.xml', createSitemap(siteUrl));
    },
  };
}
