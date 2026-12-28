// The bots by name, and what is always the same in the look of each. Everything that is not listed
// here, such as the board, is drawn anew for every visit.

const FAIR_SKIN = '#f6d3b8';
const DARK_SKIN = '#96603c';
const BLACK_HAIR = '#2b2320';
const BROWN_HAIR = '#5b3b26';
const BLOND_HAIR = '#e0c06a';
const WHITE = '#f4f1ea';
const GREY = '#7f8487';
const BLACK = '#23262b';
const BROWN = '#7a5638';
const RED = '#c23a2e';
const YELLOW = '#f2c521';
const VIOLET = '#7d4fa8';
const GREEN = '#5f8f5b';
const BLUE = '#3f6ea3';
const KHAKI = '#b5a279';

const BOB = {
  skin: FAIR_SKIN,
  hair: 'short',
  hairColor: BLACK_HAIR,
  hat: 'helmet',
  hatColor: WHITE,
  top: 'tshirt',
  topColor: WHITE,
  bottoms: 'shorts',
  bottomsColor: BROWN,
  shoesColor: GREY,
  socks: 'none',
  extra: 'pads',
};

const FIXED_LOOKS = {
  Tony: {
    ...BOB,
    hairColor: BLOND_HAIR,
    topColor: BLUE,
    bottoms: 'baggy',
    bottomsColor: KHAKI,
    shoesColor: WHITE,
  },
  Andy: {
    skin: FAIR_SKIN,
    hair: 'extraLong',
    hairColor: BROWN_HAIR,
    hat: 'visorHelmet',
    hatColor: BLACK,
    top: 'tshirt',
    topColor: WHITE,
    bottoms: 'shorts',
    bottomsColor: GREY,
    shoesColor: WHITE,
    socks: 'none',
    extra: 'none',
  },
  Rodney: {
    skin: FAIR_SKIN,
    hair: 'curly',
    hairColor: BROWN_HAIR,
    hat: 'none',
    top: 'tshirt',
    topColor: YELLOW,
    bottoms: 'baggy',
    bottomsColor: GREY,
    shoesColor: BROWN,
    socks: 'none',
    extra: 'none',
  },
  Mike: {
    skin: FAIR_SKIN,
    hair: 'none',
    hat: 'cap',
    hatColor: BLACK,
    top: 'sweatshirt',
    topColor: BLACK,
    bottoms: 'baggy',
    bottomsColor: BROWN,
    shoesColor: BLACK,
    socks: 'white',
    extra: 'none',
  },
  Kareem: {
    skin: DARK_SKIN,
    hair: 'dreadlocks',
    hairColor: BLACK_HAIR,
    hat: 'none',
    top: 'tshirt',
    topColor: VIOLET,
    bottoms: 'baggy',
    bottomsColor: GREEN,
    shoesColor: WHITE,
    socks: 'none',
    extra: 'necklace',
  },
  Bob: BOB,
  Bam: {
    skin: FAIR_SKIN,
    hair: 'medium',
    hairColor: BROWN_HAIR,
    hat: 'none',
    top: 'openShirt',
    topColor: BROWN,
    bottoms: 'slim',
    bottomsColor: GREY,
    shoesColor: BLACK,
    socks: 'none',
    extra: 'none',
  },
  Chad: {
    skin: FAIR_SKIN,
    hair: 'long',
    hairColor: BLOND_HAIR,
    hat: 'bandana',
    hatColor: RED,
    top: 'tank',
    topColor: RED,
    bottoms: 'extraBaggy',
    bottomsColor: BLUE,
    shoesColor: WHITE,
    socks: 'none',
    extra: 'backpack',
  },
};

export const BOT_NAMES = Object.keys(FIXED_LOOKS);

/** Dresses a bot: `look` with the fixed parts of the bot of that name put on top. */
export const dressBot = (look) => ({ ...look, ...FIXED_LOOKS[look.name] });
