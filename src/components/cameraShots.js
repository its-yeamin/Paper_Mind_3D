import * as THREE from "three";
import { camera, cameraControls, renderer, scene } from "../App.vue";

let shots = [];
let frame = 0;
const vector = values => new THREE.Vector3().fromArray(values);
const validVector = values => Array.isArray(values) && values.length === 3 && values.every(Number.isFinite);

function changed() {
  window.dispatchEvent(new Event("paper-mind-shots"));
  window.dispatchEvent(new Event("penzil-project-change"));
}

export function getShots() {
  return shots;
}

export function restoreShots(records, replace) {
  if (replace) stopShots();
  const valid = records.filter(shot => validVector(shot?.position) && validVector(shot.target) &&
    Number.isFinite(shot.zoom) && shot.zoom >= 0.45 && shot.zoom <= 4000);
  shots = (replace ? valid : [...shots, ...valid]).slice(0, 100);
  changed();
}

export function captureShot() {
  if (shots.length >= 100) return;
  shots = [...shots, {
    position: camera.position.toArray(),
    target: cameraControls.getTarget(new THREE.Vector3()).toArray(),
    zoom: camera.zoom,
  }];
  changed();
}

export function removeShot(index) {
  stopShots();
  shots = shots.filter((_, current) => current !== index);
  changed();
}

export function moveShot(index, offset) {
  if (!shots[index] || !shots[index + offset]) return;
  stopShots();
  shots = [...shots];
  [shots[index], shots[index + offset]] = [shots[index + offset], shots[index]];
  changed();
}

function setView(position, target, zoom) {
  cameraControls.setLookAt(...position.toArray(), ...target.toArray(), false);
  cameraControls.zoomTo(zoom, false);
  cameraControls.update(0);
  renderer.render(scene, camera);
}

export function showShot(index) {
  stopShots();
  const shot = shots[index];
  if (shot) setView(vector(shot.position), vector(shot.target), shot.zoom);
}

export function stopShots() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

export function playShots(speed = 1, loop = false) {
  if (shots.length < 2) return;
  showShot(0);
  const sequence = loop ? [...shots, shots[0]] : shots.slice();
  const vectors = sequence.map(shot => {
    const target = vector(shot.target);
    const offset = vector(shot.position).sub(target);
    return { target, distance: offset.length(), direction: offset.normalize(), zoom: shot.zoom };
  });
  const duration = 1600 / speed;
  const started = performance.now();
  const tick = now => {
    const elapsed = Math.max(0, (now - started) / duration);
    const progress = loop ? elapsed % (vectors.length - 1) : Math.min(elapsed, vectors.length - 1);
    const index = Math.min(Math.floor(progress), vectors.length - 2);
    const t = THREE.MathUtils.smoothstep(progress - index, 0, 1);
    const from = vectors[index];
    const to = vectors[index + 1];
    const target = from.target.clone().lerp(to.target, t);
    const turn = new THREE.Quaternion().setFromUnitVectors(from.direction, to.direction);
    const direction = from.direction.clone().applyQuaternion(new THREE.Quaternion().slerp(turn, t));
    const position = target.clone().addScaledVector(direction, THREE.MathUtils.lerp(from.distance, to.distance, t));
    setView(position, target, THREE.MathUtils.lerp(from.zoom, to.zoom, t));
    frame = loop || progress < vectors.length - 1 ? requestAnimationFrame(tick) : 0;
  };
  frame = requestAnimationFrame(tick);
}
