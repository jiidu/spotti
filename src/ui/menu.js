// The start menu: starting to skate, the skater, the board and the replays.

import {
  BOARD_FIELDS,
  randomLook,
  sanitizeLook,
  SKATER_FIELDS,
  STAT_LABELS,
  statsFor,
} from '../shared/gear.js';
import { button, byId, element, fillButtonGroup } from './dom.js';
import { clipTitle, formatPoints } from './texts.js';

const TABS = [
  { value: 'play', label: 'Skeittaa' },
  { value: 'skater', label: 'Skeittari' },
  { value: 'board', label: 'Lauta' },
  { value: 'replays', label: 'Replayt' },
];
// The stat bars show this range of multipliers.
const STAT_RANGE = { min: 0.75, max: 1.35 };

export class Menu {
  /**
   * `actions`: playAlone(), playOnline(code or null), changeLook(look), watch(clip),
   * remove(clip), importFile(file).
   */
  constructor(look, actions) {
    this.actions = actions;
    this.look = look;
    this.root = byId('menu');
    this.markTab = fillButtonGroup(byId('tabs'), TABS, (tab) => this.openTab(tab));
    this.connectPlayTab();
    this.connectReplaysTab();
    byId('randomize').addEventListener('click', () => {
      this.setLook(randomLook(this.look.name));
    });
    this.showLook();
    this.openTab('play');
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
    byId('create-room').addEventListener('click', () => this.actions.playOnline(null));
    byId('join-form').addEventListener('submit', (event) => {
      event.preventDefault();
      this.actions.playOnline(byId('room-input').value);
    });
  }

  setRoomInput(code) {
    byId('room-input').value = code;
  }

  setMessage(text) {
    byId('menu-message').textContent = text;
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
    const choose = (value) => {
      this.setLook({ ...this.look, [field.key]: value });
      // Choosing rebuilds the buttons, so the keyboard focus is put back on the chosen one.
      this.root.querySelector(`[data-field="${field.key}"] [aria-pressed="true"]`)?.focus();
    };
    const options = element('div', { className: field.kind === 'color' ? 'swatches' : 'choices' });
    if (field.kind === 'color') {
      options.append(...field.colors.map((color) => this.createSwatch(field, color, choose)));
    } else {
      const entries = field.options.map(({ id, label }) => ({ value: id, label }));
      fillButtonGroup(options, entries, choose)(this.look[field.key]);
    }
    const group = element('div', { className: 'field' }, element('h3', {}, field.label), options);
    group.dataset.field = field.key;
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', field.label);
    return group;
  }

  createSwatch(field, color, choose) {
    const swatch = button('', () => choose(color), { title: color });
    swatch.style.background = color;
    swatch.setAttribute('aria-label', `${field.label} ${color}`);
    swatch.setAttribute('aria-pressed', this.look[field.key] === color);
    return swatch;
  }

  showStats() {
    const stats = statsFor(this.look);
    const rows = Object.entries(STAT_LABELS).map(([key, label]) => {
      const share = (stats[key] - STAT_RANGE.min) / (STAT_RANGE.max - STAT_RANGE.min);
      const bar = element('i');
      bar.style.width = `${Math.max(4, Math.min(100, share * 100))}%`;
      return element('li', {}, element('span', {}, label), element('b', {}, bar));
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
    this.fillClips(byId('recent-clips'), recent, false);
    this.fillClips(byId('saved-clips'), saved, true);
  }

  fillClips(list, clips, canDelete) {
    if (clips.length === 0) {
      const text = canDelete
        ? 'Ei tallennettuja replayta.'
        : 'Skeittaa ensin, niin yritykset tulevat tähän.';
      list.replaceChildren(element('li', { className: 'empty' }, text));
      return;
    }
    list.replaceChildren(...clips.map((clip) => this.createClipRow(clip, canDelete)));
  }

  createClipRow(clip, canDelete) {
    const time = new Date(clip.createdAt).toLocaleString('fi-FI', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    const points = clip.landed ? ` · ${formatPoints(clip.score)}` : '';
    const details = element('small', {}, `${clip.look.name} · ${time}${points}`);
    const watch = button('', () => this.actions.watch(clip), { className: 'clip' });
    watch.append(element('span', {}, clipTitle(clip)), details);
    const row = element('li', {}, watch);
    if (canDelete) row.append(button('Poista', () => this.actions.remove(clip)));
    return row;
  }
}
