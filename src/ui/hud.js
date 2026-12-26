// What is on the screen while skating.

import { byId, element } from './dom.js';
import { bailReason, formatPoints, text } from './texts.js';

const RESULT_MS = 3200;
const FEED_MS = 6000;
const MAX_FEED_ROWS = 5;

export class Hud {
  constructor() {
    this.root = byId('hud');
    this.charge = byId('charge');
    this.balance = byId('balance');
    this.result = byId('result');
    this.feed = byId('feed');
  }

  setVisible(isVisible) {
    this.root.hidden = !isVisible;
  }

  /** Shows the crouch charge on the ground and the balance on the rail. */
  update(skater) {
    this.charge.hidden = skater.charge === 0;
    this.charge.firstElementChild.style.transform = `scaleX(${skater.charge})`;
    this.balance.hidden = skater.mode !== 'grind';
    this.balance.firstElementChild.style.left = `${50 + skater.balance * 50}%`;
    this.root.dataset.mode = skater.mode;
  }

  showResult(result) {
    const { landed, tricks, score, quality, reason, bonusReason } = result;
    const title = landed ? tricks.join(' + ') : text('hud.bailed');
    const detail = landed
      ? `${text(`quality.${quality}`)} · ${formatPoints(score)}`
      : bailReason(reason);
    const bonus = bonusReason ? ` · ${text('hud.bonus', { reason: bailReason(bonusReason) })}` : '';
    this.result.replaceChildren(element('strong', {}, title), element('span', {}, detail + bonus));
    this.result.dataset.landed = landed;
    this.result.hidden = false;
    clearTimeout(this.resultTimer);
    this.resultTimer = setTimeout(() => this.hideResult(), RESULT_MS);
  }

  hideResult() {
    this.result.hidden = true;
  }

  setBest(best) {
    byId('best').textContent = formatPoints(best);
  }

  /** `room` is null when alone. Without a code there is nothing to invite others with. */
  setRoom(room, names) {
    byId('room').hidden = room === null;
    byId('room-code').textContent = room?.code ?? text('hud.withBots');
    byId('room-copy').hidden = !room?.code;
    byId('room-players').textContent = names.length > 0 ? names.join(', ') : text('hud.nobodyElse');
  }

  addFeed(...content) {
    const row = element('li', {}, ...content);
    this.feed.append(row);
    if (this.feed.children.length > MAX_FEED_ROWS) this.feed.firstElementChild.remove();
    setTimeout(() => row.remove(), FEED_MS);
  }
}
