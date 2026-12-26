// What the browser and the server agree on. Poses travel as binary messages: the browser sends
// one packed frame, and the server passes it on with the sender's id in front of it.

export const SOCKET_PATH = '/ws';
export const MAX_PLAYERS_PER_ROOM = 8;
export const POSES_PER_SECOND = 20;
export const ID_BYTES = 2;
export const MAX_TRICK_NAME_LENGTH = 120;

/** What the others are told about an attempt. */
export function createResultMessage({ landed, tricks, score }) {
  return { type: 'result', landed, trick: tricks.join(' + '), score };
}

const ROOM_CODE = /^[A-Z0-9]{3,12}$/;
// Without letters and digits that are easy to mix up when read aloud.
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GENERATED_ROOM_LENGTH = 5;

/** Returns the room code in its one true form, or null if it is not a room code. */
export function normalizeRoomCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return ROOM_CODE.test(code) ? code : null;
}

export function createRoomCode(random = Math.random) {
  const pick = () => ROOM_ALPHABET[Math.floor(random() * ROOM_ALPHABET.length)];
  return Array.from({ length: GENERATED_ROOM_LENGTH }, pick).join('');
}
