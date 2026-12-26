// The controls of the replay: timeline, speed, cameras and the edit.

import {
  addCut,
  addSlowZone,
  CAMERA_IDS,
  clearEdit,
  createDefaultEdit,
  PLAYBACK_RATES,
} from '../replay/edit.js';
import { DIRECTOR, FREE_CAMERA, ReplayPlayer } from '../replay/player.js';
import { canRecordVideo } from '../replay/video.js';
import { byId, element, fillButtonGroup } from './dom.js';
import { clipTitle, formatPoints, formatSeconds, speedLabel, text } from './texts.js';

const CAMERAS = [DIRECTOR, ...CAMERA_IDS, FREE_CAMERA];
const SPEEDS = [DIRECTOR, ...PLAYBACK_RATES];
const MARKED_EVENTS = ['pop', 'grind', 'land', 'bail'];

export class ReplayScreen {
  /** `actions`: close(), save(clip), exportFile(clip), exportVideo(), changeCamera(). */
  constructor(actions) {
    this.actions = actions;
    this.root = byId('replay');
    this.timeline = byId('timeline');
    this.player = null;
    this.isLocked = false;

    this.showTexts();
    this.timeline.addEventListener('input', () => {
      this.player.isPlaying = false;
      this.player.seek(Number(this.timeline.value));
    });
    this.connectButtons();
    byId('replay-video').hidden = !canRecordVideo();
  }

  /** Builds the buttons that have texts in them; call again when the language changes. */
  showTexts() {
    const cameras = CAMERAS.map((value) => ({ value, label: text(`cameras.${value}`) }));
    const speeds = SPEEDS.map((value) => ({ value, label: speedLabel(value) }));
    this.markCamera = fillButtonGroup(byId('cameras'), cameras, (id) => this.chooseCamera(id));
    this.markSpeed = fillButtonGroup(byId('speeds'), speeds, (speed) => this.chooseSpeed(speed));
  }

  connectButtons() {
    const handlers = {
      'replay-close': () => this.actions.close(),
      'replay-play': () => this.player.togglePlaying(),
      'replay-back': () => this.player.stepFrames(-1),
      'replay-forward': () => this.player.stepFrames(1),
      'replay-cut': () => this.addCut(),
      'replay-slow': () => this.addSlowZone(),
      'replay-clear': () => this.changeEdit(clearEdit()),
      'replay-default': () => this.changeEdit(createDefaultEdit(this.player.clip)),
      'replay-save': () => this.actions.save(this.player.clip),
      'replay-file': () => this.actions.exportFile(this.player.clip),
      'replay-video': () => this.actions.exportVideo(),
    };
    for (const [id, handler] of Object.entries(handlers))
      byId(id).addEventListener('click', handler);
  }

  open(clip) {
    this.player = new ReplayPlayer(clip);
    this.root.hidden = false;
    this.timeline.max = this.player.duration;
    byId('replay-title').textContent = clipTitle(clip);
    byId('replay-info').textContent = [clip.look.name, clip.landed && formatPoints(clip.score)]
      .filter(Boolean)
      .join(' · ');
    this.setMessage('');
    this.chooseCamera(DIRECTOR);
    this.chooseSpeed(DIRECTOR);
    this.drawMarkers();
  }

  hide() {
    this.root.hidden = true;
    this.player = null;
  }

  setMessage(message) {
    byId('replay-message').textContent = message;
  }

  /** While a video is recorded nothing may change what the picture shows. */
  setLocked(isLocked) {
    this.isLocked = isLocked;
    byId('replay-controls').inert = isLocked;
  }

  update() {
    const { player } = this;
    this.timeline.value = player.time;
    byId('replay-play').textContent = text(player.isPlaying ? 'replay.pause' : 'replay.play');
    byId('replay-time').textContent =
      `${formatSeconds(player.time)} / ${formatSeconds(player.duration)} · ${speedLabel(player.rate)}`;
    byId('replay-active-camera').textContent = text(`cameras.${player.activeCamera}`);
  }

  chooseCamera(id) {
    this.player.camera = id;
    this.markCamera(id);
    byId('replay-cut').disabled = id === DIRECTOR || id === FREE_CAMERA;
    this.actions.changeCamera();
  }

  chooseSpeed(speed) {
    this.player.speed = speed;
    this.markSpeed(speed);
    byId('replay-slow').disabled = speed === DIRECTOR || speed === 1;
  }

  // --- The edit ---------------------------------------------------------------------------------

  addCut() {
    const { clip, time, camera } = this.player;
    this.changeEdit(addCut(clip.edit, time, camera));
  }

  addSlowZone() {
    const { clip, time, speed, duration } = this.player;
    this.changeEdit(addSlowZone(clip.edit, time, speed, duration));
  }

  changeEdit(edit) {
    this.player.clip.edit = edit;
    this.setMessage(text('replay.edited'));
    this.drawMarkers();
  }

  drawMarkers() {
    const { clip, duration } = this.player;
    const percent = (time) => `${(time / duration) * 100}%`;
    const mark = (className, time, title, end) => {
      const marker = element('span', { className, title });
      marker.style.left = percent(time);
      if (end !== undefined) marker.style.width = percent(end - time);
      return marker;
    };
    const events = clip.events.filter(({ type }) => MARKED_EVENTS.includes(type));
    byId('markers').replaceChildren(
      ...clip.edit.slowZones.map(({ start, end, rate }) =>
        mark('slow', start, text('replay.slowZone', { speed: speedLabel(rate) }), end),
      ),
      ...clip.edit.cuts.map(({ time, camera }) => mark('cut', time, text(`cameras.${camera}`))),
      ...events.map(({ time, type }) => mark('event', time, text(`events.${type}`))),
    );
  }

  // --- Keys -------------------------------------------------------------------------------------

  handleKey(event) {
    if (this.isLocked) return;
    const cameraIndex = Number(event.key) - 1;
    const keys = {
      Space: () => this.player.togglePlaying(),
      ArrowLeft: () => this.player.stepFrames(-1),
      ArrowRight: () => this.player.stepFrames(1),
    };
    if (keys[event.code]) keys[event.code]();
    else if (CAMERAS[cameraIndex]) this.chooseCamera(CAMERAS[cameraIndex]);
    else return;
    // Otherwise Space would also press the focused button and arrows move the slider.
    event.preventDefault();
  }
}
