// The skater's movement as a small state machine: ride -> air -> (grind -> air) -> ride, and bail
// from any of them. It knows nothing about drawing, keys or the network. Angles are radians and
// turn left when positive.

import { Vector3 } from 'three';
import { FLIPS, selectFlip } from './flips.js';
import {
  approach,
  clamp,
  ease,
  lerp,
  nearestHalfTurn,
  nearestQuarterTurn,
  QUARTER_TURN,
} from './math.js';
import { Pose } from './pose.js';
import { Ragdoll } from './ragdoll.js';
import {
  groundHeight,
  isAlongRail,
  isOnStairs,
  RAIL,
  RAIL_SLOPE,
  railHeight,
  SPOT,
  START_POSITION,
} from './spot.js';
import { nameTrick, scoreLine, scoreTrick } from './tricks.js';

export const NEUTRAL_STATS = { pop: 1, flip: 1, steer: 1, speed: 1, balance: 1, landing: 1 };

/** Every key the skater listens to, with none held. */
export const NO_INPUT = {
  push: false,
  brake: false,
  left: false,
  right: false,
  crouch: false,
  flipLeft: false,
  flipRight: false,
  flipUp: false,
  flipDown: false,
  grab: false,
};

export const GRAVITY = 9.81;

const PUSH_DURATION = 1;
// The part of a push where the foot is on the ground and gives speed.
const PUSH_KICK = { start: 0.3, end: 0.58 };
const PUSH_SPEED_GAIN = 3.3;
// At speed the skater cruises on the board until this share of the top speed is left. With less
// than about 95 % the speed no longer carries over the last step without an ollie.
const CRUISE_SPEED_SHARE = 0.97;
const MAX_SPEED = 6.6;
const ROLL_FRICTION = 0.22;
const BRAKE_DECELERATION = 5;

// Just short of straight across, so that the skater still knows which way is forward.
const POWERSLIDE_TURN = 1.4;
const POWERSLIDE_TURN_RATE = 9;
// Slower than this the wheels grip, and S only brakes.
const MIN_POWERSLIDE_SPEED = 1.2;
// Turned at least this much the wheels skid instead of rolling.
const SKID_TURN = 0.5;
const OUTRO_DECELERATION = 1.6;

const TURN_RATE = 1.3;
const MAX_HEADING = 0.55;
// Without steering the skater lines up with the spot again.
const HEADING_RETURN_RATE = 0.7;

const CHARGE_TIME = 0.45;
const POP_SPEED = { min: 2.6, max: 4.3 };
const GRIND_POP_SPEED = { min: 1.8, max: 3 };
// A lower drop than this is just an uneven surface, not leaving the ground.
const EDGE_DROP = 0.05;

const SPIN_RATE = 6.6;
const SPIN_ACCELERATION = 45;
const SPIN_SETTLE_RATE = 5;
const SPIN_LOOKAHEAD = 0.12;
const SLIDE_TURN_RATE = 10;
// While a flip has turned less than this, adding a key still changes it to a combined flip.
const FLIP_UPGRADE_PROGRESS = 0.2;
const FLIP_CATCH_PROGRESS = 0.8;

const LANDING_TOLERANCE = 0.65;
const CLEAN_LANDING_ANGLE = 0.2;
const SKETCHY_LANDING_ANGLE = 0.42;
// Wheels touching the last step still roll out to the landing.
const LAST_STEP_FORGIVENESS = 0.2;

const RAIL_CATCH_HEIGHT = { below: 0.16, above: 0.03 };
const RAIL_CATCH_WIDTH = 0.2;
// A board across the rail reaches it from further away, with its nose or tail.
const RAIL_CATCH_WIDTH_ACROSS = 0.42;
// Where the middle of the board is when it slides on the nose or the tail, and how far off the
// rail one has to be for that instead of a slide on the middle.
const TIP_SLIDE_OFFSET = 0.3;
const TIP_SLIDE_LIMIT = 0.17;
// Turned this much, the board is on its way across the rail.
const TURNING_ACROSS = 0.3;
// Time to start turning the board before the rail draws it in.
const RAIL_PULL_DELAY = 0.12;
const RAIL_HIT_WIDTH = 0.12;
const RAIL_PULL_RANGE = 0.7;
const RAIL_PULL_LEAD = 3;
const RAIL_PULL_SPEED = 2.4;
// Above the rail the skater also comes down on it sooner.
const RAIL_PULL_DOWN = 16;
// A shorter touch of the board is not yet a grab.
const MIN_GRAB_TIME = 0.15;
const RAIL_REGRIND_DELAY = 0.2;
const RAIL_FRICTION = 1.4;
const MIN_GRIND_SPEED = 1.5;

const BALANCE_INSTABILITY = 9;
const BALANCE_CONTROL = 12;
const BALANCE_NOISE = 14;

// The time to start one more trick after the landing.
const OUTRO_DURATION = 2.5;
const BONUS_OUTRO_DURATION = 1.6;
const BAIL_DURATION = 2.8;
const FALL_DEPTH = 0.6;
const TIP_GRIND_PITCH = 0.3;
const TIP_SLIDE_PITCH = 0.1;

const RIDE_HEIGHT = { ground: 0.11, grind: 0.05, slide: 0.02 };

const newAir = (popped) => ({ popped, flips: [], spin: 0, grabTime: 0 });

export class Skater {
  constructor({
    stance = 'regular',
    stats = NEUTRAL_STATS,
    random = Math.random,
    start = START_POSITION,
  } = {}) {
    this.start = start;
    this.stanceSign = stance === 'goofy' ? -1 : 1;
    this.stats = stats;
    this.random = random;
    this.pose = new Pose();
    this.reset();
  }

  reset() {
    this.mode = 'ride';
    this.time = 0;
    this.position = new Vector3(this.start.x, SPOT.topHeight, this.start.z);
    this.velocity = new Vector3();
    this.speed = 0;
    this.heading = 0;

    // Half turns already landed, and the turning going on in the current air.
    this.bodyTurn = 0;
    this.boardTurn = 0;
    this.spin = 0;
    this.spinRate = 0;
    this.slideTurn = 0;
    this.slideOffset = 0;
    this.flip = null;
    this.isGrabbing = false;

    this.charge = 0;
    this.pushPhase = null;
    this.airTime = 0;
    this.balance = 0;
    this.balanceRate = 0;

    // Only for the pose.
    this.crouch = 0;
    this.pushStance = 0;
    this.skidStance = 0;
    this.grabReach = 0;
    this.lean = 0;
    this.pitch = 0;
    this.rideHeight = RIDE_HEIGHT.ground;

    this.trick = null;
    this.takeoffHeight = SPOT.topHeight;
    // 1 when the rail was on the skater's left at takeoff, otherwise -1.
    this.railSide = 1;
    this.line = [];
    this.events = [];
    this.result = null;
    this.isBonusUsed = false;
    this.timeLeft = Infinity;
    this.ragdoll = null;
    this.pose.update(this);
  }

  get isFinished() {
    return this.timeLeft <= 0;
  }

  get bodyYaw() {
    return this.heading + this.bodyTurn + this.spin + this.slideTurn;
  }

  get isSkidding() {
    return this.mode === 'ride' && Math.abs(this.slideTurn) > SKID_TURN;
  }

  /** What the board touches; drives sounds in the game and in replays. */
  get surface() {
    if (this.mode === 'ride') return this.isSkidding ? 'powerslide' : 'ground';
    if (this.mode === 'grind') return this.isSliding ? 'rail' : 'truck';
    return 'air';
  }

  step(dt, input) {
    this.time += dt;
    this.timeLeft -= dt;
    if (this.mode === 'ride') this.stepRide(dt, input);
    else if (this.mode === 'air') this.stepAir(dt, input);
    else if (this.mode === 'grind') this.stepGrind(dt, input);

    if (this.mode === 'bail') {
      this.ragdoll.step(dt);
      this.speed = this.ragdoll.speed;
    } else {
      this.stepPosture(dt, input);
      this.pose.update(this);
    }
  }

  emit(type) {
    this.events.push({ time: this.time, type });
  }

  // --- Riding -----------------------------------------------------------------------------------

  stepRide(dt, input) {
    const isRollingOut = this.result !== null;
    this.stepPowerslide(dt, input);
    if (isRollingOut) {
      this.speed = approach(this.speed, 0, OUTRO_DECELERATION * dt);
      if (!this.isBonusUsed) this.stepCharge(dt, input);
    } else {
      this.stepPush(dt, input);
      this.stepCharge(dt, input);
    }
    // A pop has already left the ground with its own velocity.
    if (this.mode !== 'ride') return;
    this.steer(dt, input);
    this.velocity.set(Math.cos(this.heading) * this.speed, 0, -Math.sin(this.heading) * this.speed);
    this.position.addScaledVector(this.velocity, dt);

    if (this.hitsRail()) {
      this.bail('rail');
      return;
    }
    const ground = groundHeight(this.position.x, this.position.z);
    if (isRollingOut && ground !== null) {
      // A landing on the last step rolls down to the ground without starting a new trick.
      this.position.y = ground;
    } else if (ground === null || ground < this.position.y - EDGE_DROP) {
      this.leaveGround(false);
    }
  }

  /** The board turns across the way it is going, the wheels skid and the speed goes. */
  stepPowerslide(dt, input) {
    const wantsToSlide = input.brake && !input.crouch && this.speed > MIN_POWERSLIDE_SPEED;
    if (wantsToSlide) {
      const steering = Number(input.left) - Number(input.right);
      // The direction is chosen at the start; without a key the chest turns forward.
      const direction = Math.sign(this.slideTurn) || steering || this.stanceSign * this.facing;
      const target = direction * POWERSLIDE_TURN;
      this.slideTurn = approach(this.slideTurn, target, POWERSLIDE_TURN_RATE * dt);
      this.pushPhase = null;
    } else {
      this.slideTurn = approach(this.slideTurn, 0, POWERSLIDE_TURN_RATE * dt);
    }
    if (input.brake) this.speed = Math.max(0, this.speed - BRAKE_DECELERATION * dt);
  }

  /** 1 when the front foot leads, -1 when rolling the other way round after a half turn. */
  get facing() {
    return Math.cos(this.bodyTurn) >= 0 ? 1 : -1;
  }

  stepPush(dt, input) {
    const cruiseSpeed = MAX_SPEED * this.stats.speed * CRUISE_SPEED_SHARE;
    const wantsPush = input.push && !input.crouch && !input.brake && this.speed < cruiseSpeed;
    if (this.pushPhase === null && wantsPush) this.pushPhase = 0;
    if (input.crouch) this.pushPhase = null;

    if (this.pushPhase !== null) {
      this.pushPhase += dt / PUSH_DURATION;
      const isKicking = this.pushPhase > PUSH_KICK.start && this.pushPhase < PUSH_KICK.end;
      const kickDuration = (PUSH_KICK.end - PUSH_KICK.start) * PUSH_DURATION;
      if (isKicking) this.speed += (PUSH_SPEED_GAIN * this.stats.speed * dt) / kickDuration;
      if (this.pushPhase >= 1) this.pushPhase = null;
    }
    this.speed = clamp(this.speed - ROLL_FRICTION * dt, 0, MAX_SPEED * this.stats.speed);
  }

  stepCharge(dt, input) {
    if (input.crouch) {
      this.charge = Math.min(1, this.charge + dt / CHARGE_TIME);
    } else if (this.charge > 0) {
      if (this.result) this.startBonusTrick();
      this.pop(POP_SPEED);
    }
  }

  /** One more trick after the landing: the attempt now ends when that one does. */
  startBonusTrick() {
    this.isBonusUsed = true;
    this.timeLeft = Infinity;
  }

  steer(dt, input) {
    const steering = Number(input.left) - Number(input.right);
    if (steering === 0 || this.isSkidding) {
      this.heading = approach(this.heading, 0, HEADING_RETURN_RATE * dt);
      return;
    }
    // A standing board does not turn, so the turn grows with speed up to a brisk roll.
    const FULL_STEER_SPEED = 2;
    const grip = Math.min(1, this.speed / FULL_STEER_SPEED);
    const turned = this.heading + steering * TURN_RATE * this.stats.steer * grip * dt;
    this.heading = clamp(turned, -MAX_HEADING, MAX_HEADING);
  }

  pop(speedRange) {
    this.velocity.y = lerp(speedRange.min, speedRange.max, this.charge) * this.stats.pop;
    this.charge = 0;
    this.emit('pop');
    this.leaveGround(true);
  }

  // --- In the air -------------------------------------------------------------------------------

  leaveGround(popped) {
    const isFromRail = this.mode === 'grind';
    if (isFromRail) {
      this.trick.exit = newAir(popped);
    } else {
      this.trick = { entry: newAir(popped), grind: null, exit: null, clearedStairs: false };
      this.takeoffHeight = this.position.y;
      this.railSide = this.position.z >= RAIL.z ? 1 : -1;
      if (popped) {
        this.velocity.x = Math.cos(this.heading) * this.speed;
        this.velocity.z = -Math.sin(this.heading) * this.speed;
      }
    }
    this.mode = 'air';
    this.pushPhase = null;
    this.charge = 0;
    this.airTime = 0;
  }

  get currentAir() {
    return this.trick.exit ?? this.trick.entry;
  }

  stepAir(dt, input) {
    this.airTime += dt;
    this.stepSpin(dt, input);
    this.stepFlip(dt, input);
    this.stepGrab(dt, input);
    // After a slide the board turns back in line by itself.
    this.slideTurn = approach(this.slideTurn, 0, SLIDE_TURN_RATE * dt);
    this.pullTowardsRail(dt);

    this.velocity.y -= GRAVITY * dt;
    this.position.addScaledVector(this.velocity, dt);

    if (this.canCatchRail()) {
      this.startGrind(input);
      return;
    }
    if (this.hitsRail()) {
      this.bail('rail');
      return;
    }
    this.checkLanding();
  }

  stepSpin(dt, input) {
    const turning = Number(input.left) - Number(input.right);
    if (turning !== 0) {
      this.spinRate = approach(this.spinRate, turning * SPIN_RATE, SPIN_ACCELERATION * dt);
      this.spin += this.spinRate * dt;
      return;
    }
    const heading = this.spin + this.spinRate * SPIN_LOOKAHEAD;
    // On the way to the rail the board may also stay across it, ready for a slide.
    const target = this.isComingToRail() ? nearestQuarterTurn(heading) : nearestHalfTurn(heading);
    this.spin = approach(this.spin, target, SPIN_SETTLE_RATE * dt);
    this.spinRate = ease(this.spinRate, 0, SPIN_SETTLE_RATE, dt);
  }

  stepFlip(dt, input) {
    const selected = selectFlip(input);
    if (this.flip === null) {
      if (selected && !this.isGrabbing) this.flip = { id: selected, progress: 0 };
      return;
    }
    if (selected && this.flip.progress < FLIP_UPGRADE_PROGRESS) this.flip.id = selected;

    this.flip.progress += (dt * this.stats.flip) / FLIPS[this.flip.id].duration;
    if (this.flip.progress >= 1) this.catchFlip();
  }

  catchFlip() {
    this.currentAir.flips.push(this.flip.id);
    // The board looks the same after every half turn, so the shove-it stays as board turn.
    this.boardTurn += FLIPS[this.flip.id].shove * 2 * Math.PI * this.stanceSign;
    this.flip = null;
    this.emit('catch');
  }

  /** A hand can hold the board only when it is not flipping. */
  stepGrab(dt, input) {
    this.isGrabbing = input.grab && this.flip === null;
    if (this.isGrabbing) this.currentAir.grabTime += dt;
  }

  /** Close enough to the rail, on the way in, to be drawn to it. */
  isComingToRail() {
    const { x, y, z } = this.position;
    const isAlong = x > RAIL.start.x - RAIL_PULL_LEAD && x < RAIL.end.x;
    const lowestHeight = railHeight(Math.max(x, RAIL.start.x)) - RAIL_CATCH_HEIGHT.below - 0.4;
    const isInReach = Math.abs(z - RAIL.z) <= RAIL_PULL_RANGE && y >= lowestHeight;
    return this.trick.grind === null && isAlong && isInReach;
  }

  pullTowardsRail(dt) {
    if (!this.isComingToRail() || this.airTime < RAIL_PULL_DELAY) return;
    const { x, y, z } = this.position;
    const isTurning = Math.abs(Math.sin(this.spin)) > TURNING_ACROSS;
    const offset = RAIL.z + (isTurning ? this.nearestSlideOffset() : 0) - z;
    const PULL_TIME = 0.15;
    const PULL_RATE = 14;
    const wanted = clamp(offset / PULL_TIME, -RAIL_PULL_SPEED, RAIL_PULL_SPEED);
    this.velocity.z = ease(this.velocity.z, wanted, PULL_RATE, dt);

    const isOverRail = isAlongRail(x) && Math.abs(z - RAIL.z) < this.railCatchWidth;
    if (isOverRail && y > railHeight(x)) this.velocity.y -= RAIL_PULL_DOWN * dt;
  }

  /** The board slides on its middle or, when it comes down beside the rail, on one end. */
  nearestSlideOffset() {
    const offset = this.position.z - RAIL.z;
    return Math.abs(offset) < TIP_SLIDE_LIMIT ? 0 : Math.sign(offset) * TIP_SLIDE_OFFSET;
  }

  get railCatchWidth() {
    const isAcross = Math.abs(Math.sin(this.spin + this.slideTurn)) > Math.SQRT1_2;
    return isAcross ? RAIL_CATCH_WIDTH_ACROSS : RAIL_CATCH_WIDTH;
  }

  hitsRail() {
    const { x, y, z } = this.position;
    const isInLine = isAlongRail(x) && Math.abs(z - RAIL.z) < RAIL_HIT_WIDTH;
    return isInLine && y < railHeight(x) - RAIL_CATCH_HEIGHT.below;
  }

  checkLanding() {
    const { x, y, z } = this.position;
    const ground = groundHeight(x, z);
    if (ground === null) {
      const floor = x <= 0 ? SPOT.topHeight : 0;
      if (y < floor - FALL_DEPTH) this.bail('void');
      return;
    }
    if (y > ground || this.velocity.y > 0) return;

    this.position.y = ground;
    const isPastStairs = !isOnStairs(x + LAST_STEP_FORGIVENESS);
    if (isOnStairs(x) && !isPastStairs) {
      this.bail('stairs');
      return;
    }
    this.land();
  }

  land() {
    const turned = this.spin + this.slideTurn;
    const offAngle = Math.abs(turned - nearestHalfTurn(turned));
    const flipProgress = this.flip?.progress ?? 1;
    if (flipProgress < FLIP_CATCH_PROGRESS) {
      this.bail('flip');
      return;
    }
    if (offAngle > LANDING_TOLERANCE * this.stats.landing) {
      this.bail('angle');
      return;
    }
    if (this.flip) this.catchFlip();

    this.position.y = groundHeight(this.position.x, this.position.z);
    this.currentAir.spin = nearestHalfTurn(turned);
    this.trick.clearedStairs = this.takeoffHeight > 0 && this.position.y <= SPOT.stepRise;
    const quality = this.isGrabbing ? 'sketchy' : this.rateLanding(offAngle, flipProgress);
    this.isGrabbing = false;
    this.finishTrick(quality);

    this.settleTurns();
    this.speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.heading = Math.atan2(-this.velocity.z, this.velocity.x);
    this.velocity.y = 0;
    this.mode = 'ride';
    this.emit('land');
    const LANDING_CROUCH = 0.8;
    this.crouch = Math.max(this.crouch, LANDING_CROUCH);

    const isAtBottom = this.position.x > 0;
    const outro = this.isBonusUsed ? BONUS_OUTRO_DURATION : OUTRO_DURATION;
    if (isAtBottom) this.finish({ landed: true, reason: null }, outro);
  }

  rateLanding(offAngle, flipProgress) {
    if (flipProgress < 1 || offAngle > SKETCHY_LANDING_ANGLE) return 'sketchy';
    return offAngle < CLEAN_LANDING_ANGLE ? 'clean' : 'ok';
  }

  settleTurns() {
    const turn = nearestHalfTurn(this.spin + this.slideTurn);
    this.bodyTurn += turn;
    this.boardTurn += turn;
    this.spin = 0;
    this.spinRate = 0;
    this.slideTurn = 0;
  }

  // --- On the rail ------------------------------------------------------------------------------

  canCatchRail() {
    const { x, y, z } = this.position;
    if (!isAlongRail(x) || Math.abs(z - RAIL.z) > this.railCatchWidth) return false;
    if (this.trick.grind && this.airTime < RAIL_REGRIND_DELAY) return false;
    const height = y - railHeight(x);
    const isFalling = this.velocity.y < this.velocity.x * RAIL_SLOPE;
    return isFalling && height < RAIL_CATCH_HEIGHT.above && height > -RAIL_CATCH_HEIGHT.below;
  }

  startGrind(input) {
    if ((this.flip?.progress ?? 1) < FLIP_CATCH_PROGRESS) {
      this.bail('flip');
      return;
    }
    if (this.flip) this.catchFlip();

    // A second grind in the same go is its own trick, entered with the previous exit.
    if (this.trick.grind) {
      const entry = this.trick.exit;
      this.trick.exit = null;
      this.finishTrick('ok');
      this.trick = { entry, grind: null, exit: null, clearedStairs: false };
    }

    const approachSpeed = this.velocity.z;
    const type = this.chooseGrind(input);
    // Was the rail in front of the chest or behind the back on the way in?
    const side = this.railSide * this.stanceSign > 0 ? 'BS' : 'FS';
    this.trick.grind = { type, side, metres: 0 };

    const ENTRY_WOBBLE = 0.04;
    const ENTRY_TIP_RATE = 2.2;
    this.balance = clamp(approachSpeed * ENTRY_WOBBLE, -0.2, 0.2);
    this.balanceRate = (this.random() - 0.5) * ENTRY_TIP_RATE;
    this.speed = Math.max(MIN_GRIND_SPEED, this.velocity.x);
    this.velocity.set(this.speed, 0, 0);
    this.charge = 0;
    this.mode = 'grind';
    this.isGrabbing = false;
    this.emit('grind');
    if (!this.isSliding) this.emit('clank');
  }

  chooseGrind(input) {
    // Snap to the nearest quarter turn. An odd one leaves the board across the rail.
    const quarterTurns = Math.round((this.spin + this.slideTurn) / QUARTER_TURN);
    const slide = quarterTurns % 2;
    this.slideOffset = slide === 0 ? 0 : this.nearestSlideOffset();
    this.trick.entry.spin = (quarterTurns - slide) * QUARTER_TURN;
    this.settleGrindTurn(slide * QUARTER_TURN);
    if (slide === 0) {
      if (input.push) return 'nosegrind';
      return input.brake ? 'fiveO' : 'fiftyFifty';
    }
    if (this.slideOffset !== 0) {
      const noseSide = -Math.sin(quarterTurns * QUARTER_TURN);
      return noseSide * this.slideOffset < 0 ? 'noseslide' : 'tailslide';
    }
    // Turning towards the rail takes the nose over it, turning away takes the tail.
    return slide === this.railSide ? 'boardslide' : 'lipslide';
  }

  settleGrindTurn(slideTurn) {
    this.bodyTurn += this.trick.entry.spin;
    this.boardTurn += this.trick.entry.spin;
    this.spin = 0;
    this.spinRate = 0;
    this.slideTurn = slideTurn;
  }

  get isSliding() {
    return this.mode === 'grind' && this.slideTurn !== 0;
  }

  stepGrind(dt, input) {
    const slopeLength = Math.hypot(1, RAIL_SLOPE);
    const slopeAcceleration = (GRAVITY * -RAIL_SLOPE) / slopeLength - RAIL_FRICTION;
    this.speed = Math.max(MIN_GRIND_SPEED, this.speed + slopeAcceleration * dt);
    this.position.x += (this.speed / slopeLength) * dt;
    this.position.y = railHeight(this.position.x);
    this.position.z = ease(this.position.z, RAIL.z + this.slideOffset, 20, dt);
    this.velocity.set(this.speed / slopeLength, (this.speed * RAIL_SLOPE) / slopeLength, 0);
    this.trick.grind.metres += this.speed * dt;
    this.heading = ease(this.heading, 0, 12, dt);

    this.stepBalance(dt, input);
    if (Math.abs(this.balance) >= 1) {
      this.bail('balance');
      return;
    }
    if (input.crouch) {
      this.charge = Math.min(1, this.charge + dt / CHARGE_TIME);
    } else if (this.charge > 0) {
      this.pop(GRIND_POP_SPEED);
      return;
    }
    if (this.position.x >= RAIL.end.x) this.leaveGround(false);
  }

  /** The balance is an upside-down pendulum: it tips further by itself unless corrected. */
  stepBalance(dt, input) {
    const correction = Number(input.right) - Number(input.left);
    const acceleration =
      (this.balance * BALANCE_INSTABILITY) / this.stats.balance +
      correction * BALANCE_CONTROL +
      (this.random() - 0.5) * BALANCE_NOISE;
    this.balanceRate += acceleration * dt;
    this.balance += this.balanceRate * dt;
  }

  // --- Endings ----------------------------------------------------------------------------------

  finishTrick(quality) {
    for (const air of [this.trick.entry, this.trick.exit]) {
      if (air && air.grabTime < MIN_GRAB_TIME) air.grabTime = 0;
    }
    this.line.push({
      name: nameTrick(this.trick, this.stanceSign),
      points: scoreTrick(this.trick, quality),
      quality,
    });
  }

  bail(reason) {
    this.mode = 'bail';
    this.emit('bail');
    this.ragdoll = new Ragdoll(this.pose, this.velocity, this.random);
    if (this.result === null) {
      this.finish({ landed: false, reason }, BAIL_DURATION);
      return;
    }
    // What was already landed stays landed, whatever happens after it.
    this.timeLeft = BAIL_DURATION;
    this.result = { ...this.result, bonusReason: reason };
  }

  finish({ landed, reason }, duration) {
    const tricks = this.line.map((trick) => trick.name);
    this.result = {
      landed,
      reason,
      tricks,
      quality: this.line.at(-1)?.quality ?? null,
      score: landed ? scoreLine(this.line) : 0,
      // Why the extra trick after the landing failed, if it did.
      bonusReason: null,
    };
    this.timeLeft = duration;
  }

  // --- Posture: values that only the pose uses --------------------------------------------------

  stepPosture(dt, input) {
    const steering = this.mode === 'ride' ? Number(input.right) - Number(input.left) : 0;
    const leanTarget = this.mode === 'grind' ? this.balance : steering * 0.3 * (this.speed > 0.5);
    this.lean = ease(this.lean, leanTarget, 10, dt);
    this.crouch = ease(this.crouch, this.crouchTarget(), 11, dt);
    // Slow enough that the body stays turned forward from one push to the next.
    this.pushStance = ease(this.pushStance, Number(this.pushPhase !== null), 6, dt);
    this.skidStance = ease(this.skidStance, Number(this.isSkidding), 10, dt);
    this.grabReach = ease(this.grabReach, Number(this.isGrabbing), 13, dt);
    this.pitch = ease(this.pitch, this.pitchTarget(), 22, dt);
    this.rideHeight = ease(this.rideHeight, this.rideHeightTarget(), 25, dt);
  }

  crouchTarget() {
    const ROLLING_CROUCH = 0.22;
    if (this.mode === 'grind') return 0.5 + this.charge * 0.3;
    if (this.isSkidding) return 0.55;
    if (this.mode === 'ride')
      return Math.max(this.charge, this.speed > 0.5 ? ROLLING_CROUCH : 0.05);
    const POP_EXTENSION_TIME = 0.1;
    if (this.isGrabbing) return 1;
    if (this.airTime < POP_EXTENSION_TIME) return 0;
    const isReachingForGround = this.velocity.y < -2.5;
    return isReachingForGround ? 0.3 : 0.85;
  }

  /** Positive lifts the end of the board that points in the skating direction. */
  pitchTarget() {
    if (this.mode === 'grind') {
      const { type } = this.trick.grind;
      const tipPitches = {
        fiveO: TIP_GRIND_PITCH,
        nosegrind: -TIP_GRIND_PITCH,
        tailslide: TIP_SLIDE_PITCH,
        noseslide: -TIP_SLIDE_PITCH,
      };
      if (tipPitches[type]) return tipPitches[type];
      return Math.atan(RAIL_SLOPE) * (this.isSliding ? 0 : 1);
    }
    const POP_PITCH_TIME = 0.13;
    const isPopping =
      this.mode === 'air' && this.currentAir.popped && this.airTime < POP_PITCH_TIME;
    return isPopping ? 0.75 : 0;
  }

  rideHeightTarget() {
    if (this.mode !== 'grind') return RIDE_HEIGHT.ground;
    return this.isSliding ? RIDE_HEIGHT.slide : RIDE_HEIGHT.grind;
  }
}
