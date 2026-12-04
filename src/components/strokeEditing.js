import * as THREE from "three";
import { camera, renderer, scene, vm } from "../App.vue";
import { undoManager, undoRedoComponent } from "./UndoRedo.vue";
import { GUIDE_LAYER } from "./drawingGuides.js";
import { brushWeights } from "./geometryKernel.js";
import { currentGroup, updateStrokeVisibility } from "./stage.js";

const selection = new Set();
let gesture;
let overlays = [];
let transform;
const editor = () => vm.$refs.raycastCanvas;
const strokes = () => vm?.$refs.raycastCanvas?.getStrokeObjects() || [];
const getObject = id => scene.getObjectByProperty("uuid", id);
const selected = () => strokes().filter(object => object.visible && selection.has(object.uuid));
const ndc = (x, y) => new THREE.Vector2(x / window.innerWidth * 2 - 1, 1 - y / window.innerHeight * 2);

export function selectionCount() {
  return selected().length;
}

function showSelection() {
  for (const overlay of overlays) {
    scene.remove(overlay);
    overlay.geometry.dispose();
    overlay.material.dispose();
  }
  overlays = selected().map(stroke => {
    stroke.updateWorldMatrix(true, false);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(stroke.geometry.points), 3));
    const overlay = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x00b4f0, depthTest: false }));
    overlay.matrixAutoUpdate = false;
    overlay.matrix.copy(stroke.matrixWorld);
    overlay.userData.source = stroke.uuid;
    overlay.layers.set(GUIDE_LAYER);
    overlay.renderOrder = 30;
    scene.add(overlay);
    return overlay;
  });
  window.dispatchEvent(new Event("paper-mind-selection"));
  renderer.render(scene, camera);
}

export function clearSelection() {
  selection.clear();
  cancelStrokeEdit();
  finishJoystick(false);
  showSelection();
}

export function selectVisibleStrokes() {
  selection.clear();
  strokes().filter(object => object.visible).forEach(object => selection.add(object.uuid));
  showSelection();
}

function pick(x, y) {
  const ray = new THREE.Raycaster();
  ray.params.Line.threshold = 0.07;
  ray.setFromCamera(ndc(x, y), camera);
  ray.layers.set(1);
  return ray.intersectObjects(strokes().filter(object => object.visible))[0]?.object;
}

function snapshot(stroke) {
  return editor().snapshotStrokeObject(stroke);
}

function replace(ids, states) {
  for (const id of ids) {
    const object = getObject(id);
    if (object) editor().removeStrokeObject(object);
  }
  for (const state of states) editor().restoreStrokeSnapshot(state);
  updateStrokeVisibility();
  showSelection();
  window.dispatchEvent(new Event("penzil-project-change"));
}

function commit(before, after, applied = false) {
  const ids = new Set([...before, ...after].map(state => state.uuid));
  if (!applied) replace(ids, after);
  else {
    showSelection();
    window.dispatchEvent(new Event("penzil-project-change"));
  }
  undoManager.add({ undo: () => replace(ids, before), redo: () => replace(ids, after) });
  undoRedoComponent.updateUi();
}

function screenPoints(stroke, source = stroke.geometry.points) {
  stroke.updateWorldMatrix(true, false);
  const result = new Float32Array(source.length);
  const point = new THREE.Vector3();
  for (let i = 0; i < source.length; i += 3) {
    point.fromArray(source, i).applyMatrix4(stroke.matrixWorld).project(camera);
    result[i] = (point.x + 1) * window.innerWidth / 2;
    result[i + 1] = (1 - point.y) * window.innerHeight / 2;
    result[i + 2] = point.z;
  }
  return result;
}

function setPoints(stroke, points) {
  stroke.geometry.setPoints(points, editor().getStrokeWidthCallback(stroke, points.length / 3));
  stroke.geometry.computeBoundingSphere();
  stroke.geometry.computeBoundingBox();
  editor().refreshStrokeFill(stroke, points);
}

export function startStrokeEdit(mode, x, y, radius, strength) {
  const objects = mode === "lasso" || mode === "select" || mode === "sample" ? []
    : (selected().length ? selected() : strokes().filter(object => object.visible));
  const editable = objects.filter(object => !object.userData.sweepShape);
  gesture = { mode, x, y, radius, strength, path: [[x, y]], before: new Map(), objects: editable };
  if (mode === "partial") moveStrokeEdit(x, y);
}

export function moveStrokeEdit(x, y) {
  if (!gesture) return;
  const g = gesture;
  const last = g.path[g.path.length - 1];
  if (x !== last[0] || y !== last[1]) g.path.push([x, y]);
  if (!["push", "pinch", "comb"].includes(g.mode)) return;
  const deltaX = x - g.x;
  const deltaY = y - g.y;
  if (deltaX === 0 && deltaY === 0) return;
  const inverse = new THREE.Matrix4();
  const point = new THREE.Vector3();
  for (const stroke of g.objects) {
    const points = new Float32Array(stroke.geometry.points);
    const clip = screenPoints(stroke, points);
    const weights = brushWeights(clip, x, y, g.radius);
    if (!weights.some(weight => weight > 0)) continue;
    if (!g.before.has(stroke.uuid)) g.before.set(stroke.uuid, snapshot(stroke));
    inverse.copy(stroke.matrixWorld).invert();
    for (let i = 0; i < weights.length; i++) {
      if (!weights[i]) continue;
      const offset = i * 3;
      const amount = weights[i] * g.strength;
      let nextX = clip[offset] + deltaX * amount;
      let nextY = clip[offset + 1] + deltaY * amount;
      if (g.mode === "pinch") {
        nextX = THREE.MathUtils.lerp(clip[offset], x, amount * 0.3);
        nextY = THREE.MathUtils.lerp(clip[offset + 1], y, amount * 0.3);
      } else if (g.mode === "comb") {
        const left = Math.max(0, i - 2) * 3;
        const right = Math.min(weights.length - 1, i + 2) * 3;
        nextX = THREE.MathUtils.lerp(clip[offset], (clip[left] + clip[right]) / 2, amount);
        nextY = THREE.MathUtils.lerp(clip[offset + 1], (clip[left + 1] + clip[right + 1]) / 2, amount);
      }
      const screen = ndc(nextX, nextY);
      point.set(screen.x, screen.y, clip[offset + 2]).unproject(camera).applyMatrix4(inverse);
      point.toArray(points, offset);
    }
    setPoints(stroke, points);
  }
  g.x = x;
  g.y = y;
  renderer.render(scene, camera);
}

function inside(x, y, path) {
  let contains = false;
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const [xi, yi] = path[i];
    const [xj, yj] = path[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) contains = !contains;
  }
  return contains;
}

function matchesLasso(stroke, path) {
  const points = screenPoints(stroke);
  for (let i = 0; i < points.length; i += 3) {
    if (inside(points[i], points[i + 1], path)) return true;
  }
  return false;
}

function distanceToSegmentSquared(x, y, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const t = length ? THREE.MathUtils.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / length, 0, 1) : 0;
  return (x - a[0] - t * dx) ** 2 + (y - a[1] - t * dy) ** 2;
}

function eraseSegment(g) {
  const before = [];
  const after = [];
  for (const stroke of g.objects) {
    const clip = screenPoints(stroke);
    const source = stroke.geometry.points;
    const runs = [];
    let points = [];
    let force = [];
    let removed = false;
    const keep = () => {
      if (points.length >= 6) runs.push({ points, force });
      points = [];
      force = [];
    };
    for (let i = 0; i < clip.length; i += 3) {
      const previous = Math.max(0, i - 3);
      const subdivisions = i ? Math.min(256, Math.max(1, Math.ceil(
        Math.hypot(clip[i] - clip[previous], clip[i + 1] - clip[previous + 1]) / Math.max(2, g.radius / 2)
      ))) : 1;
      for (let part = 1; part <= subdivisions; part++) {
        const t = part / subdivisions;
        const x = THREE.MathUtils.lerp(clip[previous], clip[i], t);
        const y = THREE.MathUtils.lerp(clip[previous + 1], clip[i + 1], t);
        const hit = g.path.some((end, index) =>
          distanceToSegmentSquared(x, y, g.path[Math.max(0, index - 1)], end) <= g.radius ** 2);
        if (hit && clip[i + 2] >= -1 && clip[i + 2] <= 1) {
          keep();
          removed = true;
        } else {
          for (let axis = 0; axis < 3; axis++) {
            points.push(THREE.MathUtils.lerp(source[previous + axis], source[i + axis], t));
          }
          const pressure = stroke.userData.stroke.force || [];
          force.push(THREE.MathUtils.lerp(pressure[previous / 3] || 0, pressure[i / 3] || 0, t));
        }
      }
    }
    keep();
    if (!removed) continue;
    const state = snapshot(stroke);
    before.push(state);
    runs.forEach((run, i) => after.push({
      ...state, uuid: i ? THREE.MathUtils.generateUUID() : state.uuid,
      stroke: { ...state.stroke, force: run.force },
      fill: { ...state.fill, show_fill: false },
      vertices: new Float32Array(run.points),
    }));
  }
  if (before.length) commit(before, after);
}

export function finishStrokeEdit(x, y) {
  if (!gesture) return;
  moveStrokeEdit(x, y);
  const g = gesture;
  gesture = undefined;
  if (g.mode === "partial") {
    eraseSegment(g);
  } else if (g.mode === "select") {
    const stroke = pick(x, y);
    if (!stroke) selection.clear();
    else if (selection.has(stroke.uuid)) selection.delete(stroke.uuid);
    else selection.add(stroke.uuid);
    showSelection();
  } else if (g.mode === "lasso") {
    selection.clear();
    strokes().filter(stroke => stroke.visible && matchesLasso(stroke, g.path))
      .forEach(stroke => selection.add(stroke.uuid));
    showSelection();
  } else if (g.mode === "sample") {
    const stroke = pick(x, y);
    if (stroke) vm.$refs.brushSettings.applyBrush(stroke.userData.stroke, stroke.userData.fill);
  } else if (g.before.size) {
    commit(Array.from(g.before.values()), g.objects.filter(stroke => g.before.has(stroke.uuid)).map(snapshot), true);
  }
}

export function cancelStrokeEdit() {
  if (!gesture) return;
  for (const [id, state] of gesture.before) {
    const stroke = getObject(id);
    if (stroke) setPoints(stroke, state.vertices);
  }
  gesture = undefined;
  renderer.render(scene, camera);
}

export function editSelected(action, axis, distance, space, style) {
  const before = selected().filter(stroke => !stroke.userData.sweepShape).map(snapshot);
  if (!before.length) return;
  const center = before.reduce((point, state) => point.add(state.position), new THREE.Vector3())
    .multiplyScalar(1 / before.length);
  const direction = new THREE.Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0);
  if (space === "view") direction.applyQuaternion(camera.quaternion);
  const copying = ["duplicate", "mirror", "stamp"].includes(action);
  const rotation = new THREE.Quaternion().setFromAxisAngle(direction, distance);
  const after = before.map(state => {
    const next = {
      ...state, position: state.position.clone(), quaternion: state.quaternion.clone(), scale: state.scale.clone(),
      uuid: copying ? THREE.MathUtils.generateUUID() : state.uuid,
    };
    if (action === "move" || action === "stamp") next.position.addScaledVector(direction, distance);
    if (action === "rotate") {
      next.position.sub(center).applyQuaternion(rotation).add(center);
      next.quaternion.premultiply(rotation);
    }
    if (action === "scale") {
      next.position.sub(center).multiplyScalar(distance).add(center);
      next.scale.multiplyScalar(distance);
    }
    if (action === "mirror") {
      const reflect = new THREE.Matrix4().makeScale(axis === "x" ? -1 : 1, axis === "y" ? -1 : 1, axis === "z" ? -1 : 1);
      reflect.multiply(new THREE.Matrix4().compose(next.position, next.quaternion, next.scale))
        .decompose(next.position, next.quaternion, next.scale);
    }
    if (action === "restyle") next.stroke = { ...style.stroke, force: state.stroke.force };
    if (action === "restyle") next.fill = { ...style.fill };
    if (action === "group") next.group = currentGroup();
    next.matrix = new THREE.Matrix4().compose(next.position, next.quaternion, next.scale);
    return next;
  });
  if (copying) {
    selection.clear();
    after.forEach(state => selection.add(state.uuid));
  }
  commit(copying ? [] : before, after);
}

export function startJoystick(event, property, space, axis) {
  const objects = selected().filter(object => !object.userData.sweepShape);
  if (!objects.length) return;
  const states = objects.map(snapshot);
  const center = states.reduce((sum, state) => sum.add(state.position), new THREE.Vector3())
    .multiplyScalar(1 / states.length);
  transform = { property, space, axis, x: event.clientX, y: event.clientY, objects, states, center, moved: false };
}

export function moveJoystick(event) {
  if (!transform) return;
  const { property, space, axis, x, y, objects, states, center } = transform;
  const dx = event.clientX - x;
  const dy = event.clientY - y;
  if (dx === 0 && dy === 0 && !transform.moved) return;
  transform.moved = true;
  const view = space === "view";
  const direction = view
    ? new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion)
    : new THREE.Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0);
  const offset = new THREE.Vector3();
  if (view) {
    const projected = center.clone().project(camera);
    offset.copy(projected).add(new THREE.Vector3(2 * dx / window.innerWidth, -2 * dy / window.innerHeight, 0))
      .unproject(camera).sub(center);
  } else {
    offset.copy(direction).multiplyScalar((dx - dy) / 75);
  }
  const rotation = new THREE.Quaternion().setFromAxisAngle(direction, (dx - dy) / 70);
  const scale = THREE.MathUtils.clamp(Math.exp((dx - dy) / 125), 0.1, 10);
  objects.forEach((object, i) => {
    const state = states[i];
    object.position.copy(state.position);
    object.quaternion.copy(state.quaternion);
    object.scale.copy(state.scale);
    if (property === "move") object.position.add(offset);
    if (property === "rotate") {
      object.position.sub(center).applyQuaternion(rotation).add(center);
      object.quaternion.premultiply(rotation);
    }
    if (property === "scale") {
      object.position.sub(center).multiplyScalar(scale).add(center);
      object.scale.multiplyScalar(scale);
    }
    object.updateMatrixWorld(true);
  });
  for (const overlay of overlays) {
    const stroke = getObject(overlay.userData.source);
    if (stroke) {
      overlay.matrix.copy(stroke.matrixWorld);
      overlay.matrixWorldNeedsUpdate = true;
    }
  }
  renderer.render(scene, camera);
}

export function finishJoystick(apply) {
  if (!transform) return;
  const { objects, states, moved } = transform;
  transform = undefined;
  if (!moved) return;
  if (apply) {
    commit(states, objects.map(snapshot), true);
  } else {
    objects.forEach((object, i) => {
      object.position.copy(states[i].position);
      object.quaternion.copy(states[i].quaternion);
      object.scale.copy(states[i].scale);
      object.updateMatrixWorld(true);
    });
    showSelection();
  }
}
