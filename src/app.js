// Ties the parts together and decides what is on the screen: the menu, skating or a replay.

import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sound } from './audio/sound.js';
import { isTyping, SkateInput } from './input.js';
import { BotRoom } from './net/botRoom.js';
import { Connection } from './net/connection.js';
import { RemotePlayers } from './net/remotePlayers.js';
import { clipFromFile, clipToFile } from './replay/clip.js';
import { DIRECTOR, FREE_CAMERA, subjectOf } from './replay/player.js';
import { deleteClip, loadClips, saveClip } from './replay/storage.js';
import { VideoRecorder } from './replay/video.js';
import { sanitizeLook } from './shared/gear.js';
import { createResultMessage, createRoomCode, normalizeRoomCode } from './shared/protocol.js';
import { Session } from './session.js';
import { byId, downloadFile, element } from './ui/dom.js';
import { Hud } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { ReplayScreen } from './ui/replayScreen.js';
import { currentLanguage, formatPoints, setLanguage, text, translatePage } from './ui/texts.js';
import {
  applyView,
  CAMERAS,
  menuView,
  playView,
  showcaseBoard,
  showcaseView,
  SmoothView,
} from './view/cameras.js';
import { SkaterModel } from './view/skaterModel.js';
import { World } from './view/world.js';

const LOOK_KEY = 'spotti.look';
const LANGUAGE_KEY = 'spotti.language';
const BEST_KEY = 'spotti.best';
const ROOM_PARAMETER = 'spotti';
const MAX_RECENT_CLIPS = 12;
const MAX_IMPORT_BYTES = 5_000_000;
const NO_KEYS = {};

function loadLook() {
  try {
    return sanitizeLook(JSON.parse(localStorage.getItem(LOOK_KEY)));
  } catch {
    return sanitizeLook(null); // The stored look is broken, so start with the default one.
  }
}

export class App {
  constructor() {
    setLanguage(localStorage.getItem(LANGUAGE_KEY));
    translatePage(document);
    this.world = new World(byId('view'));
    this.sound = new Sound();
    this.input = new SkateInput();
    this.look = loadLook();
    this.best = Number(localStorage.getItem(BEST_KEY)) || 0;
    this.recentClips = [];
    this.savedClips = [];
    this.connection = null;
    // The spot shared with others: { code }, where bots have no code to invite with.
    this.room = null;
    this.video = null;

    this.skaterModel = new SkaterModel(this.look);
    this.replayModel = null;
    this.world.scene.add(this.skaterModel.object);
    this.remotePlayers = new RemotePlayers(this.world.scene);
    this.smoothView = new SmoothView();
    this.orbit = new OrbitControls(this.world.camera, this.world.renderer.domElement);
    this.orbit.enabled = false;

    this.session = new Session(this.look, {
      onEvent: (type) => this.sound.playEvent(type),
      onResult: (result) => this.handleResult(result),
      onClip: (clip) => this.handleClip(clip),
    });
    this.hud = new Hud();
    this.hud.setBest(this.best);
    this.menu = new Menu(this.look, {
      playAlone: () => this.playAlone(),
      playWithBots: () => this.playWithBots(),
      playOnline: (code) => this.playOnline(code),
      changeLook: (look) => this.changeLook(look),
      watch: (clip) => this.openReplay(clip),
      remove: (clip) => this.removeClip(clip),
      importFile: (file) => this.importFile(file),
      changeLanguage: (id) => this.changeLanguage(id),
    });
    this.replay = new ReplayScreen({
      close: () => this.closeReplay(),
      save: (clip) => this.saveReplay(clip),
      exportFile: (clip) => this.exportFile(clip),
      exportVideo: () => this.startVideo(),
      changeCamera: () => this.updateOrbit(),
    });

    this.showMuteState();
    byId('mute').addEventListener('click', () => this.toggleMute());
    byId('room-copy').addEventListener('click', () => this.copyInvitation());
    window.addEventListener('keydown', (event) => this.handleKey(event));
    window.addEventListener('pointerdown', () => this.sound.start());

    const invitedRoom = normalizeRoomCode(new URLSearchParams(location.search).get(ROOM_PARAMETER));
    if (invitedRoom) this.menu.setRoomInput(invitedRoom);
    this.setScreen('menu');
    this.refreshSavedClips();
  }

  start() {
    this.lastTime = performance.now();
    this.world.renderer.setAnimationLoop(() => this.update());
  }

  setScreen(screen) {
    this.screen = screen;
    this.isReplayWanted = false;
    document.body.dataset.screen = screen;
    this.menu.setVisible(screen === 'menu');
    this.hud.setVisible(screen === 'play');
    if (screen !== 'replay') this.replay.hide();
    this.smoothView.cut();
    this.input.release();
    this.sound.silence();
    // The clicked button would otherwise also react to Space.
    document.activeElement?.blur();
  }

  // --- Skating ----------------------------------------------------------------------------------

  openMenu() {
    this.leaveRoom();
    this.session.restart();
    this.menu.showClips(this.recentClips, this.savedClips);
    this.menu.setMessage('');
    this.setScreen('menu');
  }

  playAlone() {
    this.leaveRoom();
    this.startSkating();
  }

  playWithBots() {
    this.leaveRoom();
    this.connection = new BotRoom(this.createRoomHandlers());
    this.connection.open();
  }

  startSkating() {
    this.sound.start();
    this.session.restart();
    this.hud.hideResult();
    this.showRoom();
    this.setScreen('play');
  }

  restartAttempt() {
    this.isReplayWanted = false;
    this.session.restart();
    this.hud.hideResult();
    this.smoothView.cut();
  }

  handleResult(result) {
    this.hud.showResult(result);
    // A failed extra trick changes neither the points nor what the others were told.
    if (result.bonusReason) return;
    if (result.score > this.best) {
      this.best = result.score;
      localStorage.setItem(BEST_KEY, String(this.best));
      this.hud.setBest(this.best);
    }
    this.connection?.send(createResultMessage(result));
  }

  handleClip(clip) {
    this.recentClips = [clip, ...this.recentClips].slice(0, MAX_RECENT_CLIPS);
    this.smoothView.cut();
    if (this.isReplayWanted) this.openReplay(clip);
  }

  changeLook(look) {
    this.look = look;
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
    this.skaterModel.setLook(look);
    this.session.setLook(look);
  }

  changeLanguage(id) {
    setLanguage(id);
    localStorage.setItem(LANGUAGE_KEY, currentLanguage());
    translatePage(document);
    this.menu.showTexts();
    this.replay.showTexts();
    this.hud.setBest(this.best);
    this.showRoom();
    this.showMuteState();
  }

  // --- Online -----------------------------------------------------------------------------------

  playOnline(wantedCode) {
    const code = wantedCode === null ? createRoomCode() : normalizeRoomCode(wantedCode);
    if (!code) {
      this.menu.setMessage(text('connection.badRoom'));
      return;
    }
    this.sound.start();
    this.leaveRoom();
    this.menu.setMessage(text('connection.connecting'));
    this.connection = new Connection(code, this.look, this.createRoomHandlers());
  }

  /** What to do with each message, whether it comes from the server or from the bots. */
  createRoomHandlers() {
    return {
      welcome: ({ room, players }) => {
        this.room = { code: room };
        for (const player of players) this.remotePlayers.add(player);
        this.startSkating();
      },
      joined: (player) => {
        this.remotePlayers.add(player);
        this.hud.addFeed(text('hud.joined', { name: player.look.name }));
        this.showRoom();
      },
      left: ({ id }) => {
        this.hud.addFeed(text('hud.left', { name: this.remotePlayers.nameOf(id) }));
        this.remotePlayers.remove(id);
        this.showRoom();
      },
      look: (player) => {
        this.remotePlayers.changeLook(player);
        this.showRoom();
      },
      result: ({ id, landed, trick, score }) => {
        const name = element('b', {}, this.remotePlayers.nameOf(id));
        this.hud.addFeed(
          name,
          landed ? ` ${trick} · ${formatPoints(score)}` : ` ${text('hud.othersBail')}`,
        );
      },
      pose: (id, data) => this.remotePlayers.receivePose(id, data),
      error: ({ reason }) => this.handleRefusal(reason),
      closed: () => this.handleDisconnect(),
    };
  }

  handleRefusal(reason) {
    this.leaveRoom();
    this.menu.setMessage(text(`connection.${reason}`));
  }

  handleDisconnect() {
    const wasInRoom = this.room !== null;
    this.leaveRoom();
    if (wasInRoom) this.hud.addFeed(text('connection.lost'));
    else this.menu.setMessage(text('connection.closed'));
  }

  leaveRoom() {
    this.connection?.close();
    this.connection = null;
    this.room = null;
    this.remotePlayers.clear();
    this.showRoom();
  }

  showRoom() {
    this.hud.setRoom(this.room, this.remotePlayers.names);
  }

  async copyInvitation() {
    const link = new URL(location.href);
    link.search = new URLSearchParams({ [ROOM_PARAMETER]: this.room.code }).toString();
    try {
      await navigator.clipboard.writeText(link.href);
      this.hud.addFeed(text('hud.invitationCopied'));
    } catch {
      this.hud.addFeed(text('hud.invitation', { link: link.href })); // No permission, so show it instead.
    }
    document.activeElement?.blur();
  }

  // --- Replays ----------------------------------------------------------------------------------

  /** Right after a trick the attempt is still being recorded, so its replay opens at the end. */
  openLatestReplay() {
    if (this.session.skater.result) this.isReplayWanted = true;
    else if (this.recentClips.length > 0) this.openReplay(this.recentClips[0]);
  }

  openReplay(clip) {
    this.screenBeforeReplay = this.screen;
    this.replayModel = new SkaterModel(clip.look);
    this.world.scene.add(this.replayModel.object);
    this.replay.open(clip);
    this.setScreen('replay');
  }

  closeReplay() {
    this.cancelVideo();
    this.world.scene.remove(this.replayModel.object);
    this.replayModel.clear();
    this.replayModel = null;
    this.orbit.enabled = false;
    if (this.screenBeforeReplay === 'play') {
      this.restartAttempt();
      this.setScreen('play');
      return;
    }
    this.menu.showClips(this.recentClips, this.savedClips);
    this.setScreen('menu');
  }

  async refreshSavedClips() {
    try {
      this.savedClips = await loadClips();
    } catch (error) {
      console.error('Saved replays could not be read', error);
      this.menu.setMessage(text('replay.readFailed'));
    }
    this.menu.showClips(this.recentClips, this.savedClips);
  }

  async saveReplay(clip) {
    try {
      await saveClip(clip);
      this.replay.setMessage(text('replay.saved'));
    } catch (error) {
      console.error('The replay could not be saved', error);
      this.replay.setMessage(text('replay.saveFailed'));
    }
    await this.refreshSavedClips();
  }

  async removeClip(clip) {
    if (!window.confirm(text('menu.confirmDelete'))) return;
    await deleteClip(clip.id);
    await this.refreshSavedClips();
  }

  exportFile(clip) {
    downloadFile(new Blob([clipToFile(clip)], { type: 'application/json' }), 'spotti-replay.json');
  }

  async importFile(file) {
    try {
      if (file.size > MAX_IMPORT_BYTES) throw new Error('The file is too large');
      this.openReplay(clipFromFile(await file.text()));
    } catch (error) {
      console.warn('Import failed', error);
      this.menu.setMessage(text('replay.badFile'));
    }
  }

  startVideo() {
    this.sound.start();
    this.replay.chooseCamera(DIRECTOR);
    this.replay.chooseSpeed(DIRECTOR);
    this.replay.player.seek(0);
    this.replay.player.isPlaying = true;
    this.replay.setLocked(true);
    this.replay.setMessage(text('replay.recording'));
    this.video = new VideoRecorder(this.world.renderer.domElement, this.sound.createTrack());
  }

  async finishVideo() {
    const { video } = this;
    this.video = null;
    const blob = await video.stop();
    downloadFile(blob, `spotti.${video.extension}`);
    this.replay.setLocked(false);
    this.replay.setMessage(text('replay.videoDone'));
  }

  cancelVideo() {
    this.video?.stop();
    this.video = null;
    this.replay.setLocked(false);
  }

  updateOrbit() {
    this.orbit.enabled = this.replay.player.camera === FREE_CAMERA;
    if (this.orbit.enabled) this.orbit.target.copy(this.replay.player.subject());
  }

  // --- Keys and buttons -------------------------------------------------------------------------

  handleKey(event) {
    if (isTyping(event) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyM' && !event.repeat) this.toggleMute();
    if (this.screen === 'play') this.handlePlayKey(event);
    else if (this.screen === 'replay') this.handleReplayKey(event);
  }

  handlePlayKey(event) {
    if (event.code === 'Escape') this.openMenu();
    else if (event.code === 'KeyR') this.restartAttempt();
    else if (event.code === 'KeyV') this.openLatestReplay();
    else if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
  }

  handleReplayKey(event) {
    if (event.code !== 'Escape') {
      this.replay.handleKey(event);
      return;
    }
    if (this.video) {
      this.cancelVideo();
      this.replay.setMessage(text('replay.videoCancelled'));
    } else this.closeReplay();
  }

  toggleMute() {
    this.sound.setMuted(!this.sound.isMuted);
    this.showMuteState();
    byId('mute').blur();
  }

  showMuteState() {
    byId('mute').textContent = text(this.sound.isMuted ? 'hud.soundOff' : 'hud.soundOn');
  }

  // --- Every frame ------------------------------------------------------------------------------

  update() {
    const now = performance.now();
    const dt = (now - this.lastTime) / 1000;
    this.lastTime = now;

    const isReplay = this.screen === 'replay';
    this.skaterModel.object.visible = !isReplay;
    this.remotePlayers.update(now, this.screen === 'play');
    const focus = isReplay ? this.updateReplay(dt) : this.updateLive(dt, now);
    this.world.render(focus);
  }

  updateLive(dt, now) {
    const isPlaying = this.screen === 'play';
    if (isPlaying) {
      this.session.update(dt, this.input.read());
      this.hud.update(this.session.skater);
      this.connection?.sendPose(this.session.skater, now);
    }
    const { frame } = this.session;
    if (isPlaying) this.sound.update(frame);
    this.skaterModel.applyFrame(frame);

    const subject = subjectOf(frame);
    const target = isPlaying ? playView(subject) : this.updateMenuScene(frame, subject, now / 1000);
    applyView(this.world.camera, this.smoothView.follow(target, dt));
    this.shiftView({ coveredLeft: isPlaying ? 0 : byId('menu').offsetWidth });
    return subject;
  }

  /** Shows what the open tab is about and returns the camera view for it. */
  updateMenuScene(frame, subject, time) {
    if (this.menu.tab !== 'board') {
      return menuView(subject, time, this.session.skater.stanceSign);
    }
    this.skaterModel.applyFrame(showcaseBoard(frame, subject, time));
    return showcaseView(subject);
  }

  /** Moves the picture away from under a panel, given how much the panel covers in pixels. */
  shiftView({ coveredLeft = 0, coveredBottom = 0 }) {
    const { camera } = this.world;
    const { innerWidth: width, innerHeight: height } = window;
    // On a small screen the panel covers nearly everything, and there is nowhere to move to.
    const hasRoom = coveredLeft < width * 0.6 && coveredBottom < height * 0.6;
    if (hasRoom && (coveredLeft > 0 || coveredBottom > 0)) {
      camera.setViewOffset(width, height, -coveredLeft / 2, coveredBottom / 2, width, height);
    } else {
      camera.clearViewOffset();
    }
  }

  updateReplay(dt) {
    const { player } = this.replay;
    const { camera } = this.world;
    player.advance(dt);
    const frame = player.currentFrame();
    this.replayModel.applyFrame(frame);
    this.updateReplaySound(player, frame);

    const subject = player.subject();
    // A video shows the whole canvas without the panel, so there the skater stays in the middle.
    this.shiftView({ coveredBottom: this.video ? 0 : byId('replay-panel').offsetHeight });
    if (player.activeCamera === FREE_CAMERA) this.orbitAround(subject);
    else applyView(camera, CAMERAS[player.activeCamera](subject));

    this.replay.update();
    if (this.video && !player.isPlaying) this.finishVideo();
    return subject;
  }

  updateReplaySound(player, frame) {
    if (!player.isPlaying) {
      this.sound.silence();
      return;
    }
    this.sound.update(frame, player.rate);
    for (const { type } of player.passedEvents) this.sound.playEvent(type, player.rate);
  }

  /** The free camera keeps its angle and distance while the skater moves. */
  orbitAround(subject) {
    const movement = subject.clone().sub(this.orbit.target);
    this.world.camera.position.add(movement);
    this.orbit.target.copy(subject);
    this.orbit.update();
  }
}
