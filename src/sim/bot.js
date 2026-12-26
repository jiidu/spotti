// A skater that skates by itself. It holds the same keys as a player would and is under the same
// physics, so it also fails like one: with less skill the timing is worse.

import { clamp } from './math.js';
import { NO_INPUT } from './skater.js';
import { RAIL } from './spot.js';

const FLIP_KEYS = [
  ['flipLeft'],
  ['flipRight'],
  ['flipDown'],
  ['flipUp'],
  ['flipLeft', 'flipDown'],
  ['flipRight', 'flipDown'],
  ['flipLeft', 'flipUp'],
  ['flipRight', 'flipUp'],
];
// The first ones of the list are the easy ones, which everybody knows.
const EASY_FLIPS = 3;

const WAIT_SECONDS = { min: 1, max: 7 };
const CROUCH_METRES = 3.5;
const POP_X = { stairs: -0.9, rail: -3 };
// The board is drawn to the rail from this close, and further away it is safely passed.
const RAIL_SIDES = { onTop: 0, beside: 0.4 };
const MIN_STAIRS_Z = 1;
const TURN_SECONDS = { slide: 0.22, half: 0.42, full: 0.86 };
const FLIP_TAP = { start: 0.02, duration: 0.12 };
const GRAB = { start: 0.12, minFallSpeed: -4 };

// How far the timing of a skater without any skill can be off.
const WORST_POP_METRES = 1.1;
const WORST_TURN_SECONDS = 0.3;
// A skater without any skill makes a real mistake this often.
const WORST_MISTAKE_RATE = 0.75;
const STAIRS_MISTAKES = ['lateFlip', 'overturn'];
const RAIL_MISTAKES = ['wobble', 'wobble', 'overturn'];
// Falling this fast it is too late to flip the board any more.
const LATE_FLIP_FALL_SPEED = -5.5;

const STEERING_GAIN = 0.5;
const MAX_STEERING_ANGLE = 0.35;
const STEERING_TOLERANCE = 0.04;
// How far ahead a skater feels where the balance is going, and what it leaves uncorrected.
const BALANCE_LOOKAHEAD = 0.25;
const BALANCE_TOLERANCE = { best: 0.08, worst: 0.75 };

const EXIT_CROUCH_METRES = 1.5;
const EXIT_POP_METRES = 0.25;
// The time left after the landing when the extra trick is loaded and popped.
const BONUS_CROUCH = { from: 2.2, to: 1.75 };

const hold = (keys) => Object.fromEntries(keys.map((key) => [key, true]));

export class Bot {
  /** `skill` goes from 0 to 1. `lane` is the z where the skater goes when not on the rail. */
  constructor({ skill, lane, random = Math.random }) {
    this.skill = skill;
    this.lane = lane;
    this.random = random;
    this.planAttempt();
  }

  /** Decides what to try next. Until start() is called the skater only stands and waits. */
  planAttempt() {
    const { min, max } = WAIT_SECONDS;
    this.waitSeconds = min + this.random() * (max - min);
    this.hasStarted = false;
    this.plan = this.chance(0.6) ? this.planRail() : this.planStairs();
    this.plan.mistake = this.planMistake();
    this.plan.bonus = this.pick([null, 'ollie', 'flip', 'flip', 'powerslide']);
    this.plan.bonusFlip = this.pickFlip();
  }

  isReady(skater) {
    return !this.hasStarted && skater.time >= this.waitSeconds;
  }

  start() {
    this.hasStarted = true;
  }

  chance(probability) {
    return this.random() < probability;
  }

  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }

  pickFlip() {
    const isEasy = this.chance(1 - this.skill);
    return hold(this.pick(isEasy ? FLIP_KEYS.slice(0, EASY_FLIPS) : FLIP_KEYS));
  }

  planMistake() {
    if (!this.chance(WORST_MISTAKE_RATE * (1 - this.skill))) return null;
    return this.pick(this.plan.isRail ? RAIL_MISTAKES : STAIRS_MISTAKES);
  }

  /** Off by up to `worst` in either direction, mostly by less. */
  timingError(worst) {
    return (this.random() + this.random() - 1) * worst * (1 - this.skill);
  }

  planStairs() {
    const turnSeconds = this.pick([0, 0, TURN_SECONDS.half, TURN_SECONDS.full]);
    return {
      isRail: false,
      z: Math.sign(this.lane) * Math.max(MIN_STAIRS_Z, Math.abs(this.lane)),
      popX: POP_X.stairs + this.timingError(WORST_POP_METRES),
      flip: this.chance(0.65) ? this.pickFlip() : null,
      ...this.planTurn(turnSeconds),
      grab: this.chance(0.35),
      tipKey: null,
      exitFlip: null,
      hasExit: false,
    };
  }

  planRail() {
    const isSlide = this.chance(0.6);
    const distance = isSlide && this.chance(0.5) ? RAIL_SIDES.beside : RAIL_SIDES.onTop;
    return {
      isRail: true,
      z: RAIL.z + Math.sign(this.lane) * distance,
      popX: POP_X.rail + this.timingError(WORST_POP_METRES),
      flip: this.chance(0.35 * this.skill) ? this.pickFlip() : null,
      ...this.planTurn(isSlide ? TURN_SECONDS.slide : 0),
      grab: false,
      tipKey: isSlide ? null : this.pick([null, 'push', 'brake']),
      hasExit: this.chance(0.5 * this.skill),
      exitFlip: this.chance(0.6) ? this.pickFlip() : null,
    };
  }

  planTurn(seconds) {
    if (seconds === 0) return { turnKey: null, turnSeconds: 0 };
    const turnSeconds = seconds + this.timingError(WORST_TURN_SECONDS);
    return { turnKey: this.pick(['left', 'right']), turnSeconds };
  }

  /** The keys held at this moment. */
  keys(skater) {
    return this.hasStarted ? { ...NO_INPUT, ...this.chooseKeys(skater) } : NO_INPUT;
  }

  chooseKeys(skater) {
    if (skater.mode === 'grind') return this.grindKeys(skater);
    if (skater.mode === 'air') return this.airKeys(skater);
    return skater.result ? this.rollOutKeys(skater) : this.rideKeys(skater);
  }

  rideKeys(skater) {
    const { popX } = this.plan;
    const { x } = skater.position;
    const steering = this.steeringKeys(skater);
    const isCrouching = x >= popX - CROUCH_METRES && x < popX;
    return { crouch: isCrouching, push: !isCrouching, ...steering };
  }

  /** Aims at the planned line across the runway; a positive heading turns towards smaller z. */
  steeringKeys(skater) {
    const offset = skater.position.z - this.plan.z;
    const wanted = clamp(offset * STEERING_GAIN, -MAX_STEERING_ANGLE, MAX_STEERING_ANGLE);
    const error = wanted - skater.heading;
    return { left: error > STEERING_TOLERANCE, right: error < -STEERING_TOLERANCE };
  }

  airKeys(skater) {
    const { airTime, velocity, result, trick } = skater;
    if (result)
      return this.plan.bonus === 'flip' ? this.flipKeys(airTime, this.plan.bonusFlip) : {};
    if (trick.exit) return this.plan.hasExit ? this.flipKeys(airTime, this.plan.exitFlip) : {};
    const { flip, turnKey, turnSeconds, grab, tipKey, mistake } = this.plan;
    if (mistake === 'overturn') return { [turnKey ?? 'left']: true };
    if (mistake === 'lateFlip') return { flipLeft: velocity.y < LATE_FLIP_FALL_SPEED };
    return {
      ...this.flipKeys(airTime, flip),
      ...(turnKey && { [turnKey]: airTime < turnSeconds }),
      ...(tipKey && { [tipKey]: true }),
      grab: grab && airTime > GRAB.start && velocity.y > GRAB.minFallSpeed,
    };
  }

  flipKeys(time, flip) {
    const isTapped = time > FLIP_TAP.start && time < FLIP_TAP.start + FLIP_TAP.duration;
    return isTapped && flip ? flip : {};
  }

  grindKeys(skater) {
    const { best, worst } = BALANCE_TOLERANCE;
    const tolerance = worst + (best - worst) * this.skill;
    const coming = skater.balance + skater.balanceRate * BALANCE_LOOKAHEAD;
    if (this.plan.mistake === 'wobble') return { left: coming < 0, right: coming >= 0 };
    const metresLeft = RAIL.end.x - skater.position.x;
    const isLoadingExit = metresLeft < EXIT_CROUCH_METRES && metresLeft > EXIT_POP_METRES;
    return {
      left: coming > tolerance,
      right: coming < -tolerance,
      crouch: this.plan.hasExit && isLoadingExit,
    };
  }

  rollOutKeys(skater) {
    const { bonus } = this.plan;
    if (bonus === 'powerslide') return { brake: true };
    const isLoading = skater.timeLeft < BONUS_CROUCH.from && skater.timeLeft > BONUS_CROUCH.to;
    return { crouch: bonus !== null && !skater.isBonusUsed && isLoading };
  }
}
