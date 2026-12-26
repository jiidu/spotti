// The other skaters on the spot. Their poses arrive unevenly, so they are drawn slightly in the
// past, where there is always a pose on both sides of the moment.

import { createFrame, unpackBetween } from '../shared/frame.js';
import { SkaterModel } from '../view/skaterModel.js';

const DELAY_MS = 150;
const MAX_BUFFERED_POSES = 30;
// A longer move between two poses is a return to the top, not skating.
const TELEPORT_METRES = 2.5;

export class RemotePlayers {
  constructor(scene) {
    this.scene = scene;
    this.players = new Map();
  }

  add({ id, look }) {
    const model = new SkaterModel(look);
    model.setNameTag(look.name);
    // Hidden until the first pose tells where the player is.
    model.object.visible = false;
    this.scene.add(model.object);
    this.players.set(id, { look, model, poses: [], frame: createFrame() });
  }

  remove(id) {
    const player = this.players.get(id);
    if (!player) return;
    player.model.clear();
    this.scene.remove(player.model.object);
    this.players.delete(id);
  }

  clear() {
    for (const id of [...this.players.keys()]) this.remove(id);
  }

  changeLook({ id, look }) {
    const player = this.players.get(id);
    if (!player) return;
    player.look = look;
    player.model.setLook(look);
    player.model.setNameTag(look.name);
  }

  nameOf(id) {
    return this.players.get(id)?.look.name ?? '';
  }

  get names() {
    return [...this.players.values()].map(({ look }) => look.name);
  }

  receivePose(id, data) {
    const player = this.players.get(id);
    if (!player) return;
    player.poses.push({ time: performance.now(), data });
    if (player.poses.length > MAX_BUFFERED_POSES) player.poses.shift();
  }

  update(now, isVisible) {
    const time = now - DELAY_MS;
    for (const { model, poses, frame } of this.players.values()) {
      model.object.visible = isVisible && poses.length > 0;
      if (!model.object.visible) continue;
      while (poses.length > 2 && poses[1].time <= time) poses.shift();
      blendPoses(poses, time, frame);
      model.applyFrame(frame);
    }
  }
}

function blendPoses(poses, time, frame) {
  const from = poses[0];
  const to = poses[1] ?? from;
  const span = to.time - from.time || 1;
  const amount = Math.max(0, Math.min(1, (time - from.time) / span));

  const start = unpackBetween(from.data, 0, 0, 0, frame).boardPosition[0];
  const end = unpackBetween(to.data, 0, 0, 0, frame).boardPosition[0];
  const isTeleport = Math.abs(end - start) > TELEPORT_METRES;
  if (isTeleport) {
    const shown = amount < 1 ? from : to;
    unpackBetween(shown.data, 0, 0, 0, frame);
    return;
  }
  const joined = new Int16Array(from.data.length * 2);
  joined.set(from.data);
  joined.set(to.data, from.data.length);
  unpackBetween(joined, 0, from.data.length, amount, frame);
}
