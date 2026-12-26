// The start menu: starting to skate, the skater, the board and the replays.

import {
  BOARD_FIELDS,
  randomLook,
  sanitizeLook,
  SKATER_FIELDS,
  STATS,
  statsFor,
} from '../shared/gear.js';
import { button, byId, element, fillButtonGroup } from './dom.js';
import { clipTitle, currentLanguage, formatDate, formatPoints, LANGUAGES, text } from './texts.js';

const TABS = ['play', 'skater', 'board', 'replays'];
// The stat bars show this range of multipliers.
const STAT_RANGE = { min: 0.75, max: 1.35 };

export class Menu {
  /**
   * `actions`: playAlone(), playWithBots(), playOnline(code or null), changeLook(look), watch(clip),
   * remove(clip), importFile(file), changeLanguage(id).
   */
  constructor(look, actions) {
    this.actions = actions;
    this.look = look;
    this.root = byId('menu');
    this.tab = 'play';
    this.clips = { recent: [], saved: [] };
    this.connectLanguages();
    byId('version').textContent = import.meta.env.VITE_VERSION;
    this.connectPlayTab();
    this.connectReplaysTab();
    byId('randomize').addEventListener('click', () => {
      this.setLook(randomLook(this.look.name));
    });
    this.showTexts();
  }

  /** Builds everything that has texts in it; call again when the language changes. */
  showTexts() {
    const tabs = TABS.map((value) => ({ value, label: text(`tabs.${value}`) }));
    this.markTab = fillButtonGroup(byId('tabs'), tabs, (tab) => this.openTab(tab));
    this.openTab(this.tab);
    this.showLook();
    this.showClips(this.clips.recent, this.clips.saved);
    this.setMessage('');
  }

  connectLanguages() {
    const select = byId('language');
    // Each language is listed by its own name, so it can be found from any other one.
    select.append(...LANGUAGES.map(({ id, name }) => element('option', { value: id }, name)));
    select.value = currentLanguage();
    select.addEventListener('change', () => this.actions.changeLanguage(select.value));
  }

  setVisible(isVisible) {
    this.root.hidden = !isVisible;
  }

  openTab(tab) {
    this.tab = tab;
    this.markTab(tab);
    for (const page of this.root.querySelectorAll('[data-page]')) {
      page.hidden = page.dataset.page !== tab;
    }
  }

  connectPlayTab() {
    const nameInput = byId('name');
    nameInput.value = this.look.name;
    nameInput.addEventListener('change', () => {
      this.setLook({ ...this.look, name: nameInput.value });
      nameInput.value = this.look.name;
    });
    byId('play-alone').addEventListener('click', () => this.actions.playAlone());
    byId('play-bots').addEventListener('click', () => this.actions.playWithBots());
    byId('create-room').addEventListener('click', () => this.actions.playOnline(null));
    byId('join-form').addEventListener('submit', (event) => {
      event.preventDefault();
      this.actions.playOnline(byId('room-input').value);
    });
  }

  setRoomInput(code) {
    byId('room-input').value = code;
  }

  setMessage(message) {
    byId('menu-message').textContent = message;
  }

  // --- Skater and board -------------------------------------------------------------------------

  setLook(look) {
    this.look = sanitizeLook(look);
    this.showLook();
    this.actions.changeLook(this.look);
  }

  showLook() {
    this.fillFields(byId('skater-fields'), SKATER_FIELDS);
    this.fillFields(byId('board-fields'), BOARD_FIELDS);
    this.showStats();
  }

  fillFields(container, fields) {
    container.replaceChildren(...fields.map((field) => this.createField(field)));
  }

  createField(field) {
    const label = text(`fields.${field.key}`);
    const choose = (value) => {
      this.setLook({ ...this.look, [field.key]: value });
      // Choosing rebuilds the buttons, so the keyboard focus is put back on the chosen one.
      this.root.querySelector(`[data-field="${field.key}"] [aria-pressed="true"]`)?.focus();
    };
    const options = element('div', { className: field.kind === 'color' ? 'swatches' : 'choices' });
    if (field.kind === 'color') {
      options.append(...field.colors.map((color) => this.createSwatch(field, color, choose)));
    } else {
      const entries = field.options.map(({ id }) => ({
        value: id,
        label: text(`options.${field.key}.${id}`),
      }));
      fillButtonGroup(options, entries, choose)(this.look[field.key]);
    }
    const group = element('div', { className: 'field' }, element('h3', {}, label), options);
    group.dataset.field = field.key;
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    return group;
  }

  createSwatch(field, color, choose) {
    const swatch = button('', () => choose(color), { title: color });
    swatch.style.background = color;
    swatch.setAttribute('aria-label', `${text(`fields.${field.key}`)} ${color}`);
    swatch.setAttribute('aria-pressed', this.look[field.key] === color);
    return swatch;
  }

  showStats() {
    const stats = statsFor(this.look);
    const rows = STATS.map((key) => {
      const share = (stats[key] - STAT_RANGE.min) / (STAT_RANGE.max - STAT_RANGE.min);
      const bar = element('i');
      bar.style.width = `${Math.max(4, Math.min(100, share * 100))}%`;
      return element('li', {}, element('span', {}, text(`stats.${key}`)), element('b', {}, bar));
    });
    byId('stats').replaceChildren(...rows);
  }

  // --- Replays ----------------------------------------------------------------------------------

  connectReplaysTab() {
    const input = byId('import-file');
    byId('import').addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      const [file] = input.files;
      input.value = '';
      if (file) this.actions.importFile(file);
    });
  }

  showClips(recent, saved) {
    this.clips = { recent, saved };
    this.fillClips(byId('recent-clips'), recent, false);
    this.fillClips(byId('saved-clips'), saved, true);
  }

  fillClips(list, clips, canDelete) {
    if (clips.length === 0) {
      const hint = text(canDelete ? 'menu.noSavedClips' : 'menu.noRecentClips');
      list.replaceChildren(element('li', { className: 'empty' }, hint));
      return;
    }
    list.replaceChildren(...clips.map((clip) => this.createClipRow(clip, canDelete)));
  }

  createClipRow(clip, canDelete) {
    const points = clip.landed ? ` · ${formatPoints(clip.score)}` : '';
    const details = element(
      'small',
      {},
      `${clip.look.name} · ${formatDate(clip.createdAt)}${points}`,
    );
    const watch = button('', () => this.actions.watch(clip), { className: 'clip' });
    watch.append(element('span', {}, clipTitle(clip)), details);
    const row = element('li', {}, watch);
    if (canDelete) row.append(button(text('menu.deleteClip'), () => this.actions.remove(clip)));
    return row;
  }
}
