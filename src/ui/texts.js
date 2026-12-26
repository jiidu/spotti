// The game's texts in the chosen language. Trick names are the same in every language.

import { en } from './languages/en.js';
import { fi } from './languages/fi.js';

export const LANGUAGES = [
  { id: 'en', name: 'English', locale: 'en-GB', texts: en },
  { id: 'fi', name: 'Suomi', locale: 'fi-FI', texts: fi },
];

let current = LANGUAGES[0];

/** Chooses a language; an unknown one means the default, English. */
export function setLanguage(id) {
  current = LANGUAGES.find((language) => language.id === id) ?? LANGUAGES[0];
}

export const currentLanguage = () => current.id;

/** Finds a text by its path, such as "menu.join", and fills in values such as {name}. */
export function text(path, values = {}) {
  const found = path.split('.').reduce((texts, key) => texts?.[key], current.texts);
  if (typeof found !== 'string') throw new Error(`No text for "${path}" in ${current.id}`);
  return found.replace(/\{(\w+)\}/g, (_, name) => values[name]);
}

/** Fills in the fixed texts of the page, which are marked with data-text attributes. */
export function translatePage(root) {
  root.documentElement.lang = current.id;
  for (const node of root.querySelectorAll('[data-text]')) {
    node.textContent = text(node.dataset.text);
  }
  for (const node of root.querySelectorAll('[data-label]')) {
    node.setAttribute('aria-label', text(node.dataset.label));
  }
  for (const node of root.querySelectorAll('[data-placeholder]')) {
    node.placeholder = text(node.dataset.placeholder);
  }
}

export const bailReason = (reason) =>
  text(reason in current.texts.bail ? `bail.${reason}` : 'bail.unknown');

export const clipTitle = (clip) =>
  clip.landed ? clip.title : text('replay.bailTitle', { reason: bailReason(clip.reason) });

export const formatPoints = (points) =>
  text('hud.points', { points: points.toLocaleString(current.locale) });

export const formatDate = (time) =>
  new Date(time).toLocaleString(current.locale, { dateStyle: 'short', timeStyle: 'short' });

export const formatSeconds = (seconds) => {
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return `${seconds.toLocaleString(current.locale, digits)} s`;
};

export const speedLabel = (speed) =>
  speed === 'director' ? text('cameras.director') : `${speed.toLocaleString(current.locale)}×`;
