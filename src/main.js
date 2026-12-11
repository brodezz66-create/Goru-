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
renderer.xr.setReferenceSpaceType('local-floor');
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

let last = null;
const trackedHead = new THREE.Vector3();
renderer.xr.addEventListener('sessionstart', () => { last = null; });
renderer.xr.addEventListener('sessionend', () => { last = null; loco.endXR(); });
renderer.setAnimationLoop((t, frame) => {
  if (renderer.xr.isPresenting && frame) {
    const space = renderer.xr.getReferenceSpace();
    const pose = space && frame.getViewerPose(space);
    if (pose) {
      const h = pose.transform.position;
      trackedHead.set(h.x, h.y, h.z);
      if (!loco.calibrated) loco.beginXR(trackedHead);
      else if (last !== null) loco.update((t-last)/1000, trackedHead);
      last = t;
    } else { last = null; }
  }
  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
