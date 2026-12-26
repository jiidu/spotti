// Flip tricks. `roll` is turns around the board's long axis (positive is a kickflip) and `shove`
// is turns around the vertical axis (positive is a backside shove-it).

export const FLIPS = {
  kickflip: { name: 'Kickflip', roll: 1, shove: 0, duration: 0.4, points: 250 },
  heelflip: { name: 'Heelflip', roll: -1, shove: 0, duration: 0.42, points: 270 },
  shoveIt: { name: 'Pop Shove-it', roll: 0, shove: 0.5, duration: 0.36, points: 180 },
  treFlip: { name: '360 Flip', roll: 1, shove: 1, duration: 0.56, points: 500 },
  varialKickflip: { name: 'Varial Kickflip', roll: 1, shove: 0.5, duration: 0.46, points: 350 },
  varialHeelflip: { name: 'Varial Heelflip', roll: -1, shove: -0.5, duration: 0.48, points: 370 },
  hardflip: { name: 'Hardflip', roll: 1, shove: -0.5, duration: 0.5, points: 420 },
  laserFlip: { name: 'Laser Flip', roll: -1, shove: -1, duration: 0.6, points: 600 },
};

/** Picks the flip for the flip keys that are held, or null when none is. */
export function selectFlip({ flipLeft, flipRight, flipUp, flipDown }) {
  if (flipLeft && flipDown) return 'varialKickflip';
  if (flipRight && flipDown) return 'varialHeelflip';
  if (flipLeft && flipUp) return 'hardflip';
  if (flipRight && flipUp) return 'laserFlip';
  if (flipLeft) return 'kickflip';
  if (flipRight) return 'heelflip';
  if (flipDown) return 'shoveIt';
  if (flipUp) return 'treFlip';
  return null;
}
