import * as THREE from 'three';
import { CONFIG } from './config.js';

// Original contact-based locomotion for GORU. All lengths are in metres.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const skin = 0.008;
const scratch = new THREE.Vector3();
const sample = new THREE.Vector3();
const hit = { normal: new THREE.Vector3(), depth: 0 };

function sphereBox(p, r, b, out) {
  const n = out.normal;
  n.set(p.x - clamp(p.x, b.min.x, b.max.x),
        p.y - clamp(p.y, b.min.y, b.max.y),
        p.z - clamp(p.z, b.min.z, b.max.z));
  const d2 = n.lengthSq();
  if (d2 > r*r) return false;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2);
    n.divideScalar(d); out.depth = r-d; return true;
  }
  const faces = [p.x-b.min.x,b.max.x-p.x,p.y-b.min.y,b.max.y-p.y,p.z-b.min.z,b.max.z-p.z];
  let k = 0;
  for (let i=1;i<6;i++) if (faces[i] < faces[k]) k=i;
  n.set(0,0,0); n.setComponent(Math.floor(k/2), k%2 ? 1 : -1);
  out.depth = r+faces[k]; return true;
}

// Sample a hand's path, rather than testing only its endpoint. This reduces
// missed contacts with thin surfaces at typical headset tracking speeds.
function firstContact(from, to, radius, boxes, result) {
  const steps = Math.min(40, Math.max(1, Math.ceil(from.distanceTo(to) / Math.max(radius*0.5, 0.015))));
  for (let i=1;i<=steps;i++) {
    sample.copy(from).lerp(to, i/steps);
    for (const b of boxes) {
      if (!sphereBox(sample, radius+skin, b, hit)) continue;
      // An outward-moving hand should release rather than stay stuck.
      scratch.subVectors(to, from);
      if (scratch.dot(hit.normal) > skin && hit.depth <= skin*2) continue;
      result.point.copy(sample).addScaledVector(hit.normal, hit.depth);
      result.normal.copy(hit.normal); result.box=b;
      return true;
    }
  }
  return false;
}

export class Locomotion {
  constructor(rig, camera, grips, colliders) {
    this.rig=rig; this.camera=camera; this.colliders=colliders;
    this.vel=new THREE.Vector3();
    this.hands=grips.map(grip=>({grip, prev:null, point:new THREE.Vector3(), target:new THREE.Vector3(), touching:false,
      contact:{point:new THREE.Vector3(),normal:new THREE.Vector3(),box:null}}));
    this.before=new THREE.Vector3(); this.correction=new THREE.Vector3();
    this.delta=new THREE.Vector3(); this.tangent=new THREE.Vector3(); this.head=new THREE.Vector3();
    this.trackedHead=new THREE.Vector3();
    this.floorOffset=0;
    this.calibrated=false;
    this.respawn();
  }
  respawn() {
    const m=CONFIG.movement;
    this.rig.position.set(m.spawnX,m.spawnY+this.floorOffset,m.spawnZ);
    this.vel.set(0,0,0);
    for (const h of this.hands) {h.prev=null;h.touching=false;}
  }
  // Calibrate once per XR session from the actual viewer pose, not the flat camera.
  // The virtual gorilla has a lower eye height than a standing human.
  beginXR(head) {
    this.trackedHead.copy(head);
    this.floorOffset=Math.min(0, Math.max(-0.95, 0.95-head.y));
    this.calibrated=true;
    this.respawn();
  }
  endXR() {
    this.floorOffset=0; this.calibrated=false; this.respawn();
  }
  supportFloor(oldY) {
    const p=this.rig.position,c=this.trackedHead;
    let top=-Infinity;
    const oldFoot=oldY-this.floorOffset, foot=p.y-this.floorOffset;
    for (const b of this.colliders) {
      if (p.x+c.x < b.min.x || p.x+c.x > b.max.x || p.z+c.z < b.min.z || p.z+c.z > b.max.z) continue;
      if (oldFoot >= b.max.y-skin && foot <= b.max.y && b.max.y>top) top=b.max.y;
    }
    if (top===-Infinity) return false;
    p.y=top+this.floorOffset; if (this.vel.y<0) this.vel.y=0; return true;
  }
  collideHead() {
    const m=CONFIG.movement;
    for (let i=0;i<2;i++) for (const b of this.colliders) {
      this.head.addVectors(this.rig.position,this.trackedHead);
      if (!sphereBox(this.head,m.headRadius,b,hit)) continue;
      this.rig.position.addScaledVector(hit.normal,Math.min(hit.depth,m.maxFramePush));
      const vn=this.vel.dot(hit.normal);
      if (vn<0) this.vel.addScaledVector(hit.normal,-vn);
    }
  }
  update(dt, head) {
    if (!this.calibrated || !head || !Number.isFinite(dt)||dt<=0) return;
    this.trackedHead.copy(head);
    dt=Math.min(dt,0.033);
    const m=CONFIG.movement,p=this.rig.position,v=this.vel;
    this.before.copy(p);
    v.y-=m.gravity*dt;
    v.multiplyScalar(Math.exp(-Math.max(0,m.airDrag)*dt));
    p.addScaledVector(v,dt);
    const grounded=this.supportFloor(this.before.y);
    this.correction.set(0,0,0);
    let contacts=0;
    for (const h of this.hands) {
      const cur=h.grip.position;
      if (!h.grip.visible) {h.prev=null;h.touching=false;continue;}
      h.target.addVectors(p,cur);
      if (!h.prev || h.prev.distanceTo(cur)>0.5) {
        h.prev=cur.clone(); h.point.copy(h.target); h.touching=false;continue;
      }
      h.prev.copy(cur);
      const contact=h.contact;
      h.touching=firstContact(h.point,h.target,m.handRadius,this.colliders,contact);
      if (!h.touching) continue;
      this.delta.subVectors(h.target,contact.point);
      const n=contact.normal;
      const inward=Math.min(0,this.delta.dot(n));
      this.tangent.copy(this.delta).addScaledVector(n,-this.delta.dot(n));
      // One contact pulls the player opposite hand travel. Two contacts are
      // averaged instead of doubling the movement impulse.
      this.correction.addScaledVector(n,-inward);
      this.correction.addScaledVector(this.tangent,-clamp(contact.box.friction,0,1)*clamp(m.pushStrength,0,1.2));
      contacts++;
    }
    if (contacts) {
      this.correction.divideScalar(contacts);
      this.correction.clampLength(0,Math.min(m.maxFramePush,m.maxSpeed*dt));
      p.add(this.correction);
    }
    this.collideHead();
    this.supportFloor(this.before.y);
    if (contacts) {
      this.delta.subVectors(p,this.before).divideScalar(dt).clampLength(0,m.maxSpeed);
      const response=1-Math.pow(1-clamp(m.velocitySmoothing,0.01,0.99),dt*72);
      v.lerp(this.delta,response);
    } else if (grounded) {
      const decay=Math.exp(-4*dt);v.x*=decay;v.z*=decay;
    }
    // Keep a collision-resolved hand position for the next swept test.
    for (const h of this.hands) if (h.prev) {
      h.point.addVectors(p,h.grip.position);
      for (const b of this.colliders) if (sphereBox(h.point,m.handRadius,b,hit)) {
        h.point.addScaledVector(hit.normal,hit.depth+skin);
      }
    }
    v.clampLength(0,m.maxSpeed);
    if (p.y-this.floorOffset<m.fallResetY) this.respawn();
  }
}
