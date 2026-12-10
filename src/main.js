import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { CONFIG, applyUrlOverrides } from './config.js';
import { buildWorld } from './world.js';
import { Locomotion } from './locomotion.js';

applyUrlOverrides();

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 100);
camera.position.set(0, 1.6, 0); // only used for the flat preview; VR overrides it with the headset pose

// The rig holds the head and both hands. Locomotion moves the rig; it is never rotated.
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

const handMat = new THREE.MeshStandardMaterial({ color: 0x2f2f33, roughness: 0.6 });
const grips = [0, 1].map(i => {
  const grip = renderer.xr.getControllerGrip(i);
  grip.add(new THREE.Mesh(new THREE.SphereGeometry(CONFIG.movement.handRadius, 16, 12), handMat));
  rig.add(grip);
  return grip;
});

const colliders = buildWorld(scene);
const loco = new Locomotion(rig, camera, grips, colliders);

let last = 0;
renderer.setAnimationLoop(t => {
  loco.update((t - last) / 1000);
  last = t;
  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
