// The browser's end of an online session.

import { packFrame, FRAME_LENGTH } from '../shared/frame.js';
import { ID_BYTES, POSES_PER_SECOND, SOCKET_PATH } from '../shared/protocol.js';

/** The server that served the page, unless the build was given another one (VITE_SERVER_URL). */
function socketUrl() {
  const configured = import.meta.env.VITE_SERVER_URL;
  if (configured) return configured;
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${location.host}${SOCKET_PATH}`;
}

export class Connection {
  /**
   * `handlers` has a function for each message type of the server (welcome, joined, left, look,
   * result, error), and pose(id, data) and closed(). An error or a close ends the connection.
   */
  constructor(room, look, handlers) {
    this.handlers = handlers;
    this.lastPoseTime = 0;
    this.socket = new WebSocket(socketUrl());
    this.socket.binaryType = 'arraybuffer';
    this.socket.onopen = () => this.send({ type: 'join', room, look });
    this.socket.onmessage = ({ data }) => this.receive(data);
    this.socket.onclose = () => handlers.closed();
  }

  receive(data) {
    if (data instanceof ArrayBuffer) {
      const id = new DataView(data).getUint16(0, true);
      this.handlers.pose(id, new Int16Array(data, ID_BYTES, FRAME_LENGTH));
      return;
    }
    const message = JSON.parse(data);
    this.handlers[message.type]?.(message);
  }

  send(message) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  /** Call on every drawn frame; it sends only as often as the protocol says. */
  sendPose(skater, now) {
    const isDue = now - this.lastPoseTime >= 1000 / POSES_PER_SECOND;
    if (!isDue || this.socket.readyState !== WebSocket.OPEN) return;
    this.lastPoseTime = now;
    const frame = new Int16Array(FRAME_LENGTH);
    packFrame(skater, frame);
    this.socket.send(frame);
  }

  /** Leaves without calling the handlers any more. */
  close() {
    this.socket.onmessage = null;
    this.socket.onclose = null;
    this.socket.close();
  }
}
