// A spot shared with bots. It stands in for the connection to the server and tells the same
// things with the same messages, so that skating with bots looks just like skating online.

import { FRAME_LENGTH, packFrame } from '../shared/frame.js';
import { randomLook } from '../shared/gear.js';
import { createResultMessage, POSES_PER_SECOND } from '../shared/protocol.js';
import { Session } from '../session.js';
import { Bot } from '../sim/bot.js';

const TICK_SECONDS = 1 / POSES_PER_SECOND;
// How often a bot looks at what is going on and changes the keys it holds.
const REACTION_SECONDS = 1 / 60;
// Browsers slow the timers of a hidden page down. The bots then stand still instead of catching up.
const MAX_TICK_SECONDS = 0.2;

const NAMES = [
  'Vilma',
  'Teppo',
  'Rolle',
  'Kide',
  'Juno',
  'Tuisku',
  'Otso',
  'Loimu',
  'pixel',
  'nollie_nelli',
  'Räkä',
  'Sisko',
  'kaide99',
  'Moppe',
];

// Where each bot waits for its turn. The player's own place is at x -14, z 0.9.
const PLACES = [
  { x: -13.4, z: -0.9 },
  { x: -12.9, z: 2.4 },
  { x: -14.2, z: -2.3 },
  { x: -13.6, z: 3.4 },
  { x: -12.8, z: -3.3 },
];
const BOTS_AT_START = 3;
const MIN_BOTS = 2;

const SKILL = { min: 0.25, max: 0.95 };
// Skaters take turns: the next one goes this long after the previous one at the earliest.
const TURN_GAP_SECONDS = 1.6;
const VISITOR_SECONDS = { min: 18, max: 50 };

export class BotRoom {
  /** `handlers` are the same as those of Connection. */
  constructor(handlers, random = Math.random) {
    this.handlers = handlers;
    this.random = random;
    this.bots = new Map();
    this.lastId = 0;
    this.time = 0;
    this.nextTurnTime = 0;
    this.nextVisitTime = this.randomBetween(VISITOR_SECONDS);
  }

  open() {
    const players = Array.from({ length: BOTS_AT_START }, () => this.createBot());
    this.handlers.welcome({ room: null, players: players.map(({ id, look }) => ({ id, look })) });
    this.lastTick = performance.now();
    this.timer = setInterval(() => this.tick(), TICK_SECONDS * 1000);
  }

  close() {
    clearInterval(this.timer);
  }

  /** The bots do not listen to what the player does. */
  send() {}

  sendPose() {}

  tick() {
    const now = performance.now();
    this.update(Math.min(MAX_TICK_SECONDS, (now - this.lastTick) / 1000));
    this.lastTick = now;
  }

  /** Lets time pass and tells where every bot is after it. */
  update(seconds) {
    const steps = Math.round(seconds / REACTION_SECONDS);
    for (let step = 0; step < steps; step++) {
      this.time += REACTION_SECONDS;
      for (const bot of this.bots.values()) this.moveBot(bot);
    }
    for (const { id, session } of this.bots.values()) {
      const frame = new Int16Array(FRAME_LENGTH);
      packFrame(session.skater, frame);
      this.handlers.pose(id, frame);
    }
    if (this.time >= this.nextVisitTime) this.changeVisitors();
  }

  moveBot({ brain, session }) {
    if (this.time >= this.nextTurnTime && brain.isReady(session.skater)) {
      brain.start();
      this.nextTurnTime = this.time + TURN_GAP_SECONDS;
    }
    session.update(REACTION_SECONDS, brain.keys(session.skater));
  }

  changeVisitors() {
    this.nextVisitTime = this.time + this.randomBetween(VISITOR_SECONDS);
    const isFull = this.bots.size === PLACES.length;
    const isLeaving = isFull || (this.bots.size > MIN_BOTS && this.random() < 0.5);
    if (!isLeaving) {
      const { id, look } = this.createBot();
      this.handlers.joined({ id, look });
      return;
    }
    const id = this.pick([...this.bots.keys()]);
    this.bots.delete(id);
    this.handlers.left({ id });
  }

  createBot() {
    const present = [...this.bots.values()];
    const id = ++this.lastId;
    const name = this.pick(NAMES.filter((name) => present.every(({ look }) => look.name !== name)));
    const place = PLACES.find((candidate) => present.every((bot) => bot.place !== candidate));
    const look = randomLook(name, this.random);
    const brain = new Bot({
      skill: this.randomBetween(SKILL),
      lane: place.z,
      random: this.random,
    });
    const handlers = {
      onEvent: () => {},
      onResult: (result) => this.tellResult(id, result),
      onClip: () => brain.planAttempt(),
    };
    const bot = { id, look, place, brain, session: new Session(look, handlers, place) };
    this.bots.set(id, bot);
    return bot;
  }

  tellResult(id, result) {
    // As online, a failed extra trick is not told.
    if (!result.bonusReason) this.handlers.result({ id, ...createResultMessage(result) });
  }

  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }

  randomBetween({ min, max }) {
    return min + this.random() * (max - min);
  }
}
