import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CONFIG } from './config.js';

// Stage 1 test arena: a movement proving ground, NOT the final facility.
// Every visible box is also a collider (axis-aligned), so what you see is what you hit.
export function buildWorld(scene) {
  const colliders = [];
  const mats = {};
  scene.background = new THREE.Color(0x15181b);
  scene.fog = new THREE.Fog(0x15181b, 14, 50);
  scene.add(new THREE.HemisphereLight(0xbfd0e0, 0x2a2622, 0.9));
  const sun = new THREE.DirectionalLight(0xffeedd, 1.0);
  sun.position.set(5, 12, 4);
  scene.add(sun);

  function box(surface, x, y, z, w, h, d) { // centre position + size
    const s = CONFIG.surfaces[surface];
    mats[surface] ||= new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.85 });
    const r = Math.min(0.06, w / 3, h / 3, d / 3);
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mats[surface]);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    colliders.push({
      min: new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2),
      max: new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2),
      friction: s.friction, bounce: s.bounce,
    });
  }

  box('concrete', 0, -0.5, 0, 40, 1, 40);            // floor (top at y=0)
  box('concrete', 0, 4, -20.5, 41, 8, 1);            // outer walls
  box('concrete', 0, 4, 20.5, 41, 8, 1);
  box('concrete', -20.5, 4, 0, 1, 8, 41);
  box('concrete', 20.5, 4, 0, 1, 8, 41);
  box('metal', 0, 3.5, -10, 8, 7, 0.6);              // climb wall
  box('metal', 0, 6.75, -13, 8, 0.5, 6);             // catwalk on top of the wall
  box('rubber', -6, 0.25, -3, 4, 0.5, 4);            // bouncy pad
  box('ice', 6, 0.5, -3, 4, 1, 4);                   // slippery platform
  box('concrete', 0, 1, 6, 1, 2, 1);                 // pillar
  box('concrete', -12, 2.5, 8, 4, 0.5, 4);           // floating platform
  return colliders;
}
