import * as THREE from 'three';
import { CONFIG } from './config.js';

// Original hand-driven locomotion. The rig (head + hands) is never rotated, so there is
// no forced camera rotation. Hands are spheres; when one touches a surface, the body moves
// opposite to the hand's motion (push off / pull along), and that motion becomes momentum.

const _n = new THREE.Vector3(), _hw = new THREE.Vector3(), _move = new THREE.Vector3();
const _t = new THREE.Vector3(), _drive = new THREE.Vector3(), _bounce = new THREE.Vector3();
const _target = new THREE.Vector3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Sphere vs axis-aligned box. Fills hit.normal / hit.depth.
function sphereVsBox(p, r, b, hit) {
  _n.set(p.x - clamp(p.x, b.min.x, b.max.x), p.y - clamp(p.y, b.min.y, b.max.y), p.z - clamp(p.z, b.min.z, b.max.z));
  const d2 = _n.lengthSq();
  if (d2 > r * r) return false;
  if (d2 > 1e-10) { const d = Math.sqrt(d2); hit.normal.copy(_n).divideScalar(d); hit.depth = r - d; return true; }
  const f = [[p.x - b.min.x, -1, 0, 0], [b.max.x - p.x, 1, 0, 0], [p.y - b.min.y, 0, -1, 0],
             [b.max.y - p.y, 0, 1, 0], [p.z - b.min.z, 0, 0, -1], [b.max.z - p.z, 0, 0, 1]];
  let best = f[0];
  for (const e of f) if (e[0] < best[0]) best = e;
  hit.normal.set(best[1], best[2], best[3]); hit.depth = best[0] + r; return true;
}

export class Locomotion {
  constructor(rig, camera, grips, colliders) {
    this.rig = rig; this.camera = camera; this.colliders = colliders;
    this.vel = new THREE.Vector3();
    this.hit = { normal: new THREE.Vector3(), depth: 0 };
    this.hands = grips.map(grip => ({ grip, prev: null, touching: false }));
    this.respawn();
  }

  respawn() {
    const M = CONFIG.movement;
    this.rig.position.set(M.spawnX, M.spawnY, M.spawnZ);
    this.vel.set(0, 0, 0);
    this.hands.forEach(h => (h.prev = null));
  }

  collideHead() {
    const M = CONFIG.movement;
    for (const b of this.colliders) {
      _hw.addVectors(this.rig.position, this.camera.position);
      if (!sphereVsBox(_hw, M.headRadius, b, this.hit)) continue;
      const n = this.hit.normal;
      this.rig.position.addScaledVector(n, Math.min(this.hit.depth, M.maxFramePush));
      const vn = this.vel.dot(n);
      if (vn < 0) this.vel.addScaledVector(n, -vn);
    }
  }

  update(dt) {
    const M = CONFIG.movement, rig = this.rig, vel = this.vel;
    dt = Math.min(dt, 0.033);
    if (dt <= 0) return;

    vel.y -= M.gravity * dt;
    vel.multiplyScalar(Math.max(0, 1 - M.airDrag * dt));
    rig.position.addScaledVector(vel, dt);
    this.collideHead();

    const drive = _drive.set(0, 0, 0), bounce = _bounce.set(0, 0, 0);
    let touched = 0;
    for (const h of this.hands) {
      const cur = h.grip.position; // local to rig
      h.touching = false;
      if (!h.grip.visible) { h.prev = null; continue; } // controller not tracked
      if (!h.prev) { h.prev = cur.clone(); continue; }
      _move.subVectors(cur, h.prev);
      h.prev.copy(cur);
      const glitch = _move.length() > 0.5; // tracking jump: never turn it into motion

      for (const b of this.colliders) {
        _hw.addVectors(rig.position, cur);
        if (!sphereVsBox(_hw, M.handRadius, b, this.hit)) continue;
        const n = this.hit.normal;
        h.touching = true; touched++;
        rig.position.addScaledVector(n, Math.min(this.hit.depth, M.maxFramePush)); // hand never sinks in
        if (glitch) continue;
        const into = Math.max(0, -_move.dot(n));
        // hand sliding along the surface pulls the body the other way (wall climbing)
        _t.copy(_move).addScaledVector(n, -_move.dot(n)).multiplyScalar(-b.friction * M.pushStrength);
        rig.position.add(_t);
        drive.addScaledVector(n, into * M.pushStrength).add(_t);
        if (b.bounce > 0) bounce.addScaledVector(n, (b.bounce * into) / dt);
        const vn = vel.dot(n);
        if (vn < 0) vel.addScaledVector(n, -vn);
      }
    }

    if (touched) {
      _target.copy(drive).divideScalar(dt);
      if (_target.length() > M.maxSpeed) _target.setLength(M.maxSpeed);
      vel.lerp(_target, M.velocitySmoothing);
      vel.add(bounce);
    }
    if (vel.length() > M.maxSpeed) vel.setLength(M.maxSpeed);
    if (rig.position.y < M.fallResetY) this.respawn();
  }
}
