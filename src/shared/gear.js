// Everything the player can choose. The menu, the 3D models and the server all read this table.
// The names shown to the player are in src/ui/languages. `stats` are multipliers on the neutral skater; a part that is not listed changes nothing.

const SKIN_COLORS = ['#f6d3b8', '#e5b08a', '#c68a5f', '#96603c', '#5f3b26'];
const HAIR_COLORS = ['#2b2320', '#5b3b26', '#a8682f', '#e0c06a', '#c9c6c0', '#4f86a6'];
const CLOTH_COLORS = [
  '#f4f1ea',
  '#b9bcbb',
  '#4a4f55',
  '#23262b',
  '#c8452f',
  '#e39a2d',
  '#5f8f5b',
  '#3f6ea3',
  '#7a5a8c',
  '#8a6a4b',
];
const PART_COLORS = ['#f4f1ea', '#c9ccce', '#2b2d31', '#e2532f', '#f0b429', '#4b9b72', '#3a78c2'];

const option = (id, stats = {}) => ({ id, stats });

const choice = (key, options) => ({ key, kind: 'choice', options });
const color = (key, colors) => ({ key, kind: 'color', colors });

export const SKATER_FIELDS = [
  choice('stance', [option('regular'), option('goofy')]),
  color('skin', SKIN_COLORS),
  choice('hair', [
    option('short'),
    option('medium'),
    option('long'),
    option('extraLong'),
    option('curly'),
    option('dreadlocks'),
    option('mohawk'),
    option('none'),
  ]),
  color('hairColor', HAIR_COLORS),
  choice('hat', [
    option('none'),
    option('beanie'),
    option('cap'),
    option('bandana'),
    option('helmet'),
    option('visorHelmet'),
  ]),
  color('hatColor', CLOTH_COLORS),
  choice('top', [
    option('tshirt'),
    option('sweatshirt'),
    option('hoodie'),
    option('openShirt'),
    option('tank'),
  ]),
  color('topColor', CLOTH_COLORS),
  choice('bottoms', [option('extraBaggy'), option('baggy'), option('slim'), option('shorts')]),
  color('bottomsColor', CLOTH_COLORS),
  color('shoesColor', CLOTH_COLORS),
  choice('socks', [option('none'), option('white'), option('black')]),
  choice('extra', [option('none'), option('necklace'), option('backpack'), option('pads')]),
];

export const BOARD_FIELDS = [
  choice('deck', [
    option('street'),
    option('slim', { flip: 1.12, landing: 0.88 }),
    option('wide', { flip: 0.93, landing: 1.15 }),
    option('oldschool', { flip: 0.86, landing: 1.28, pop: 0.95 }),
  ]),
  choice('graphic', [
    option('sun'),
    option('stripes'),
    option('checker'),
    option('eye'),
    option('bolt'),
    option('blank'),
  ]),
  color('deckColor', PART_COLORS),
  color('graphicColor', PART_COLORS),
  color('gripColor', ['#26282b', '#6d7276', '#8c3b34', '#3d5a78']),
  choice('trucks', [
    option('mid'),
    option('low', { flip: 1.06, pop: 0.97, balance: 1.08, steer: 0.92 }),
    option('high', { pop: 1.05, steer: 1.15, balance: 0.92 }),
    option('heavy', { balance: 1.3, pop: 0.95, flip: 0.96 }),
  ]),
  color('trucksColor', PART_COLORS),
  choice('wheels', [
    option('53'),
    option('50', { flip: 1.05, speed: 0.94 }),
    option('56', { speed: 1.06, flip: 0.97 }),
    option('60', { speed: 1.12, pop: 0.94, landing: 1.1 }),
  ]),
  color('wheelsColor', PART_COLORS),
];

export const STATS = ['pop', 'flip', 'speed', 'steer', 'balance', 'landing'];

const ALL_FIELDS = [...SKATER_FIELDS, ...BOARD_FIELDS];
const HEX_COLOR = /^#[0-9a-f]{6}$/;
export const MAX_NAME_LENGTH = 16;

export const DEFAULT_LOOK = {
  name: 'Skater',
  stance: 'regular',
  skin: '#e5b08a',
  hair: 'short',
  hairColor: '#5b3b26',
  hat: 'beanie',
  hatColor: '#c8452f',
  top: 'hoodie',
  topColor: '#f4f1ea',
  bottoms: 'baggy',
  bottomsColor: '#3f6ea3',
  shoesColor: '#23262b',
  socks: 'none',
  extra: 'none',
  deck: 'street',
  graphic: 'sun',
  deckColor: '#f0b429',
  graphicColor: '#e2532f',
  gripColor: '#26282b',
  trucks: 'mid',
  trucksColor: '#c9ccce',
  wheels: '53',
  wheelsColor: '#f4f1ea',
};

/** Removes control characters and extra spaces, and limits the length. */
export function cleanText(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

/** Makes a valid look out of anything: storage, files and the network cannot be trusted. */
export function sanitizeLook(value) {
  const source = value && typeof value === 'object' ? value : {};
  const look = { name: cleanText(source.name, MAX_NAME_LENGTH) || DEFAULT_LOOK.name };
  for (const field of ALL_FIELDS) {
    const wanted = source[field.key];
    const isValid =
      field.kind === 'color'
        ? HEX_COLOR.test(wanted)
        : field.options.some((candidate) => candidate.id === wanted);
    look[field.key] = isValid ? wanted : DEFAULT_LOOK[field.key];
  }
  return look;
}

export function randomLook(name, random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const look = { name };
  for (const field of ALL_FIELDS) {
    look[field.key] = field.kind === 'color' ? pick(field.colors) : pick(field.options).id;
  }
  return look;
}

/** Multiplies the stats of all chosen parts together. */
export function statsFor(look) {
  const stats = Object.fromEntries(STATS.map((key) => [key, 1]));
  for (const field of ALL_FIELDS) {
    const chosen = field.options?.find((candidate) => candidate.id === look[field.key]);
    for (const [key, multiplier] of Object.entries(chosen?.stats ?? {})) stats[key] *= multiplier;
  }
  return stats;
}
