// Everything the player can choose. The menu, the 3D models and the server all read this table.
// `stats` are multipliers on the neutral skater; a part that is not listed changes nothing.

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

const option = (id, label, stats = {}) => ({ id, label, stats });

const choice = (key, label, options) => ({ key, label, kind: 'choice', options });
const color = (key, label, colors) => ({ key, label, kind: 'color', colors });

export const SKATER_FIELDS = [
  choice('stance', 'Asento', [option('regular', 'Regular'), option('goofy', 'Goofy')]),
  color('skin', 'Iho', SKIN_COLORS),
  choice('hair', 'Hiukset', [
    option('short', 'Lyhyet'),
    option('long', 'Pitkät'),
    option('mohawk', 'Irokeesi'),
    option('none', 'Kalju'),
  ]),
  color('hairColor', 'Hiusten väri', HAIR_COLORS),
  choice('hat', 'Päähine', [
    option('none', 'Ei mitään'),
    option('beanie', 'Pipo'),
    option('cap', 'Lippis'),
    option('helmet', 'Kypärä'),
  ]),
  color('hatColor', 'Päähineen väri', CLOTH_COLORS),
  choice('top', 'Yläosa', [
    option('tshirt', 'T-paita'),
    option('hoodie', 'Huppari'),
    option('tank', 'Hihaton'),
  ]),
  color('topColor', 'Yläosan väri', CLOTH_COLORS),
  choice('bottoms', 'Housut', [
    option('baggy', 'Löysät'),
    option('slim', 'Kapeat'),
    option('shorts', 'Shortsit'),
  ]),
  color('bottomsColor', 'Housujen väri', CLOTH_COLORS),
  color('shoesColor', 'Kengät', CLOTH_COLORS),
];

export const BOARD_FIELDS = [
  choice('deck', 'Dekki', [
    option('street', '8.0" Street'),
    option('slim', '7.75" Tekninen', { flip: 1.12, landing: 0.88 }),
    option('wide', '8.5" Leveä', { flip: 0.93, landing: 1.15 }),
    option('oldschool', '9.5" Old school', { flip: 0.86, landing: 1.28, pop: 0.95 }),
  ]),
  choice('graphic', 'Kuva', [
    option('sun', 'Aurinko'),
    option('stripes', 'Raidat'),
    option('checker', 'Ruudut'),
    option('eye', 'Silmä'),
    option('bolt', 'Salama'),
    option('blank', 'Tyhjä'),
  ]),
  color('deckColor', 'Dekin väri', PART_COLORS),
  color('graphicColor', 'Kuvan väri', PART_COLORS),
  color('gripColor', 'Griptape', ['#26282b', '#6d7276', '#8c3b34', '#3d5a78']),
  choice('trucks', 'Trukit', [
    option('mid', 'Mid'),
    option('low', 'Low', { flip: 1.06, pop: 0.97, balance: 1.08, steer: 0.92 }),
    option('high', 'High', { pop: 1.05, steer: 1.15, balance: 0.92 }),
    option('heavy', 'Raskaat', { balance: 1.3, pop: 0.95, flip: 0.96 }),
  ]),
  color('trucksColor', 'Trukkien väri', PART_COLORS),
  choice('wheels', 'Renkaat', [
    option('53', '53 mm 99A'),
    option('50', '50 mm 101A', { flip: 1.05, speed: 0.94 }),
    option('56', '56 mm 97A', { speed: 1.06, flip: 0.97 }),
    option('60', '60 mm 78A', { speed: 1.12, pop: 0.94, landing: 1.1 }),
  ]),
  color('wheelsColor', 'Renkaiden väri', PART_COLORS),
];

export const STAT_LABELS = {
  pop: 'Poppi',
  flip: 'Flippinopeus',
  speed: 'Vauhti',
  steer: 'Kääntyvyys',
  balance: 'Tasapaino',
  landing: 'Alastulo',
};

const ALL_FIELDS = [...SKATER_FIELDS, ...BOARD_FIELDS];
const HEX_COLOR = /^#[0-9a-f]{6}$/;
export const MAX_NAME_LENGTH = 16;

export const DEFAULT_LOOK = {
  name: 'Skeittari',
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
  const stats = Object.fromEntries(Object.keys(STAT_LABELS).map((key) => [key, 1]));
  for (const field of ALL_FIELDS) {
    const chosen = field.options?.find((candidate) => candidate.id === look[field.key]);
    for (const [key, multiplier] of Object.entries(chosen?.stats ?? {})) stats[key] *= multiplier;
  }
  return stats;
}
