// The player's own skating: runs the simulation in fixed steps, records it and starts the next
// attempt by itself.

import { Recorder } from './replay/clip.js';
import { statsFor } from './shared/gear.js';
import { Skater } from './sim/skater.js';

const STEP = 1 / 120;
// After a long pause the game goes on from where it was instead of catching up.
const MAX_FRAME_TIME = 0.1;

export class Session {
  /**
   * `onEvent(type)` is called for sounds, `onResult(result)` each time it changes. `start` is the
   * place at the top where every attempt begins.
   */
  constructor(look, { onEvent, onResult, onClip }, start) {
    this.start = start;
    this.handlers = { onEvent, onResult, onClip };
    this.recorder = new Recorder();
    this.setLook(look);
  }

  setLook(look) {
    this.look = look;
    this.skater = new Skater({ stance: look.stance, stats: statsFor(look), start: this.start });
    this.restart();
  }

  restart() {
    this.skater.reset();
    this.recorder.start();
    this.unusedTime = 0;
    this.handledEvents = 0;
    this.toldResult = null;
  }

  update(dt, input) {
    this.unusedTime += Math.min(dt, MAX_FRAME_TIME);
    while (this.unusedTime >= STEP) {
      this.unusedTime -= STEP;
      this.skater.step(STEP, input);
      this.recorder.capture(this.skater);
      this.tellWhatHappened();
      if (this.skater.isFinished) {
        this.handlers.onClip(this.recorder.finish(this.skater, this.look));
        this.restart();
        return;
      }
    }
  }

  tellWhatHappened() {
    const { events, result } = this.skater;
    for (; this.handledEvents < events.length; this.handledEvents++) {
      this.handlers.onEvent(events[this.handledEvents].type);
    }
    // The result changes once more if there is an extra trick after the landing.
    if (result !== this.toldResult) {
      this.toldResult = result;
      this.handlers.onResult(result);
    }
  }

  get frame() {
    const { pose, speed, surface } = this.skater;
    return {
      joints: pose.joints,
      boardPosition: pose.boardPosition.toArray(),
      boardQuaternion: pose.boardQuaternion.toArray(),
      speed,
      surface,
    };
  }
}
