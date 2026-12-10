// GORU configuration. Edit values here, or override movement values from the URL,
// e.g. https://you.github.io/goru/?gravity=7&maxSpeed=10
export const CONFIG = {
  movement: {
    gravity: 9.0,            // m/s^2
    handRadius: 0.07,        // hand collider size (m)
    headRadius: 0.18,        // head collider size (m)
    pushStrength: 1.0,       // how much hand motion becomes body motion
    velocitySmoothing: 0.5,  // 0..1, higher = snappier launches
    maxSpeed: 9.0,           // hard speed cap (m/s), prevents random launches
    maxFramePush: 0.35,      // max push-out per frame (m), prevents teleporting
    airDrag: 0.15,           // per second
    fallResetY: -15,         // respawn if you fall below this
    spawnX: 0, spawnY: 0, spawnZ: 3,
  },
  // friction: how much hand sliding moves you. bounce: launch on impact.
  surfaces: {
    concrete: { color: 0x8a8d90, friction: 0.9, bounce: 0.0 },
    metal:    { color: 0x4d5660, friction: 0.7, bounce: 0.0 },
    rubber:   { color: 0xd9822b, friction: 1.0, bounce: 0.9 },
    ice:      { color: 0x9fd3e6, friction: 0.1, bounce: 0.0 },
  },
};

export function applyUrlOverrides() {
  for (const [k, v] of new URLSearchParams(location.search)) {
    if (typeof CONFIG.movement[k] === 'number' && v !== '' && !isNaN(+v)) CONFIG.movement[k] = +v;
  }
}
