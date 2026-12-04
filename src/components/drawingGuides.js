import * as THREE from "three";
import { camera, cameraControls, renderer, scene } from "../App.vue";
import { undoManager, undoRedoComponent } from "./UndoRedo.vue";
import { resampleInWasm } from "./geometryKernel.js";

export const GUIDE_LAYER = 3;
const MAX_SAMPLES = 128;
const guides = new Map();
let activeId = null;
let draft;
let loftSelection = [];

export function activeGuide() {
  return guides.get(activeId)?.mesh;
}

export function guideState() {
  return {
    activeId,
    loftCount: loftSelection.length,
    guides: Array.from(guides.values(), ({ id, name, rows, opacity }) => ({ id, name, rows, opacity })),
  };
}

function refresh() {
  window.dispatchEvent(new Event("paper-mind-guides"));
  renderer.render(scene, camera);
}

export function activateGuide(id) {
  activeId = guides.has(id) ? id : null;
  for (const guide of guides.values()) {
    guide.mesh.visible = guide.id === activeId;
  }
  refresh();
}

function makeMesh(rows, opacity) {
  const width = rows[0].length;
  const indices = [];
  for (let row = 1; row < rows.length; row++) {
    for (let column = 1; column < width; column++) {
      const end = row * width + column;
      indices.push(end - width - 1, end - width, end, end - width - 1, end, end - 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(rows.flat(2), 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0x356eaa,
    side: THREE.DoubleSide,
    opacity,
    transparent: true,
    depthWrite: false,
  }));
  mesh.layers.set(GUIDE_LAYER);
  const gridPoints = [];
  const rowStep = Math.max(1, Math.ceil((rows.length - 1) / 8));
  const columnStep = Math.max(1, Math.ceil((width - 1) / 12));
  for (let row = 0; row < rows.length; row++) {
    for (let column = 0; column < width; column++) {
      if (column > 0 && (row % rowStep === 0 || row === rows.length - 1)) {
        gridPoints.push(...rows[row][column - 1], ...rows[row][column]);
      }
      if (row > 0 && (column % columnStep === 0 || column === width - 1)) {
        gridPoints.push(...rows[row - 1][column], ...rows[row][column]);
      }
    }
  }
  const grid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({
    color: 0x254967, transparent: true, opacity: opacity * 0.75, depthWrite: false,
  }));
  grid.geometry.setAttribute("position", new THREE.Float32BufferAttribute(gridPoints, 3));
  grid.layers.set(GUIDE_LAYER);
  mesh.add(grid);
  return mesh;
}

function removeMesh(id) {
  const mesh = guides.get(id)?.mesh;
  if (!mesh) return;
  scene.remove(mesh);
  mesh.traverse(object => {
    object.geometry.dispose();
    object.material.dispose();
  });
  guides.delete(id);
}

function setGuide(record) {
  removeMesh(record.id);
  const opacity = Number.isFinite(record.opacity) ? THREE.MathUtils.clamp(record.opacity, 0, 0.85) : 0.3;
  const mesh = makeMesh(record.rows, opacity);
  mesh.name = record.name;
  scene.add(mesh);
  guides.set(record.id, { ...record, opacity, mesh });
}

function editGuide(before, after) {
  const id = (after || before).id;
  const previousActive = activeId;
  const nextActive = after ? id : activeId === id ? null : activeId;
  const apply = (record, active) => {
    if (record) setGuide(record);
    else removeMesh(id);
    activateGuide(active);
    window.dispatchEvent(new Event("penzil-project-change"));
  };
  apply(after, nextActive);
  undoManager.add({
    undo: () => apply(before, previousActive),
    redo: () => apply(after, nextActive),
  });
  undoRedoComponent.updateUi();
}

export function deleteGuide(id) {
  const guide = guides.get(id);
  if (guide) editGuide(guide, null);
}

export function updateActiveGuide(property, value, axis) {
  const guide = guides.get(activeId);
  if (!guide) return;
  if (property === "opacity") {
    editGuide(guide, { ...guide, opacity: value });
    return;
  }
  const vector = new THREE.Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0);
  const points = guide.rows.flat().map(point => new THREE.Vector3().fromArray(point));
  const center = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
  const rows = guide.rows.map(row => row.map(coordinates => {
    const point = new THREE.Vector3().fromArray(coordinates);
    if (property === "move") point.addScaledVector(vector, value);
    if (property === "rotate") point.sub(center).applyAxisAngle(vector, value).add(center);
    if (property === "scale") point.sub(center).multiplyScalar(value).add(center);
    return point.toArray();
  }));
  editGuide(guide, { ...guide, rows });
}

export function restoreGuides(records, replace) {
  cancelGuideDraft();
  loftSelection = [];
  if (replace) Array.from(guides.keys()).forEach(removeMesh);
  for (const record of records) {
    const rows = record?.rows;
    const width = rows?.[0]?.length;
    if (!Array.isArray(rows) || rows.length < 2 || rows.length > MAX_SAMPLES ||
        !width || width < 2 || width > MAX_SAMPLES ||
        !rows.every(row => Array.isArray(row) && row.length === width &&
          row.every(point => Array.isArray(point) && point.length === 3 && point.every(Number.isFinite)))) {
      continue;
    }
    const id = typeof record.id === "string" && !guides.has(record.id)
      ? record.id : THREE.MathUtils.generateUUID();
    setGuide({ id, name: String(record.name || "Drawing guide"), rows, opacity: record.opacity });
  }
  activateGuide(replace ? null : activeId);
}

function resample(points, count) {
  const accelerated = resampleInWasm(points, count);
  if (accelerated) return accelerated;
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    distances.push(distances[i - 1] + points[i - 1].distanceTo(points[i]));
  }
  if (distances[distances.length - 1] < 0.0001) return [];
  let segment = 1;
  return Array.from({ length: count }, (_, i) => {
    const distance = distances[distances.length - 1] * i / (count - 1);
    while (segment < distances.length - 1 && distances[segment] < distance) segment++;
    const start = distances[segment - 1];
    const span = distances[segment] - start;
    return points[segment - 1].clone().lerp(points[segment], span ? (distance - start) / span : 0);
  });
}

function createGuide(name, rows) {
  editGuide(null, { id: THREE.MathUtils.generateUUID(), name, rows });
}

export function createPrimitiveGuide(shape) {
  const center = cameraControls.getTarget(new THREE.Vector3());
  if (shape === "plane") {
    // Face the viewport so the sheet is immediately drawable.
    const orientation = camera.getWorldQuaternion(new THREE.Quaternion());
    const rows = Array.from({ length: 9 }, (_, row) =>
      Array.from({ length: 13 }, (_, column) => new THREE.Vector3(
        (column / 12 - 0.5) * 5, (row / 8 - 0.5) * 5, 0
      ).applyQuaternion(orientation).add(center).toArray()));
    createGuide("Plane", rows);
  } else if (shape === "cylinder" || shape === "sphere") {
    const sphere = shape === "sphere";
    const count = sphere ? 24 : 8;
    const rows = Array.from({ length: count + 1 }, (_, row) => {
      const t = row / count;
      const height = sphere ? Math.cos(Math.PI * t) * 2.5 : (0.5 - t) * 5;
      const radius = sphere ? Math.sin(Math.PI * t) * 2.5 : 2.5;
      return Array.from({ length: 65 }, (_, column) => {
        const angle = column % 64 / 64 * Math.PI * 2;
        return [center.x + Math.cos(angle) * radius, center.y + height, center.z + Math.sin(angle) * radius];
      });
    });
    createGuide(sphere ? "Sphere" : "Cylinder", rows);
  }
}

export function loftGuides(strokes, smoothness) {
  const profiles = [];
  for (const stroke of strokes) {
    const source = stroke.geometry?.points;
    if (stroke.geometry?.type !== "MeshLine" || source.length < 6) continue;
    const points = [];
    stroke.updateWorldMatrix(true, false);
    for (let i = 0; i < source.length; i += 3) {
      points.push(new THREE.Vector3().fromArray(source, i).applyMatrix4(stroke.matrixWorld));
    }
    const profile = resample(points, 48);
    if (!profile.length) continue;
    const previous = profiles[profiles.length - 1];
    if (previous) {
      const last = profile.length - 1;
      const forward = previous[0].distanceToSquared(profile[0]) + previous[last].distanceToSquared(profile[last]);
      const reverse = previous[0].distanceToSquared(profile[last]) + previous[last].distanceToSquared(profile[0]);
      if (reverse < forward) profile.reverse();
    }
    profiles.push(profile);
    if (profiles.length === 16) break;
  }
  if (profiles.length < 2) return false;
  const rails = profiles[0].map((_, column) => new THREE.CatmullRomCurve3(
    profiles.map(profile => profile[column]), false, "catmullrom", smoothness
  ));
  const rows = [];
  const steps = smoothness > 0 ? 6 : 1;
  for (let i = 0; i <= (profiles.length - 1) * steps; i++) {
    const t = i / ((profiles.length - 1) * steps);
    rows.push(rails.map(rail => rail.getPoint(t).toArray()));
  }
  createGuide("Loft", rows);
  return true;
}

export function clearLoftSelection() {
  if (!loftSelection.length) return;
  loftSelection = [];
  refresh();
}

export function pickLoftStroke(x, y) {
  const raycaster = new THREE.Raycaster();
  raycaster.params.Line.threshold = 0.07;
  raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  raycaster.layers.set(1);
  const strokes = scene.children.filter(object => object.visible && object.geometry?.type === "MeshLine");
  const stroke = raycaster.intersectObjects(strokes)[0]?.object;
  if (!stroke) return;
  if (loftSelection.includes(stroke)) {
    loftSelection = loftSelection.filter(value => value !== stroke);
  } else if (loftSelection.length < 16) {
    loftSelection.push(stroke);
  }
  refresh();
}

export function loftPickedStrokes(smoothness) {
  if (!loftGuides(loftSelection.filter(stroke => stroke.parent === scene), smoothness)) return false;
  clearLoftSelection();
  return true;
}

export function startGuideDraft(mode, x, y) {
  cancelGuideDraft();
  const guide = guides.get(activeId);
  if (mode === "bend" && !guide) return;
  const origin = guide && mode === "bend"
    ? new THREE.Vector3().fromArray(guide.rows[0][Math.floor(guide.rows[0].length / 2)])
    : cameraControls.getTarget(new THREE.Vector3());
  const direction = camera.getWorldDirection(new THREE.Vector3());
  const preview = new THREE.Line(new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xe36f16, depthTest: false }));
  preview.layers.set(GUIDE_LAYER);
  preview.renderOrder = 20;
  scene.add(preview);
  draft = { mode, guide, direction, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(direction, origin), points: [], preview };
  moveGuideDraft(x, y);
}

export function moveGuideDraft(x, y) {
  if (!draft) return;
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const point = raycaster.ray.intersectPlane(draft.plane, new THREE.Vector3());
  const points = draft.points;
  if (!point || (points.length && points[points.length - 1].distanceToSquared(point) < 0.000025)) return;
  points.push(point);
  if (points.length > MAX_SAMPLES * 2) draft.points = resample(points, MAX_SAMPLES);
  draft.preview.geometry.dispose();
  draft.preview.geometry = new THREE.BufferGeometry().setFromPoints(draft.points);
  renderer.render(scene, camera);
}

export function cancelGuideDraft() {
  if (!draft) return;
  scene.remove(draft.preview);
  draft.preview.geometry.dispose();
  draft.preview.material.dispose();
  draft = undefined;
  renderer.render(scene, camera);
}

export function finishGuideDraft() {
  if (!draft) return false;
  const { mode, guide, direction, points } = draft;
  cancelGuideDraft();
  if (points.length < 2) return false;
  if (mode === "bend") {
    const count = Math.max(guide.rows.length, 32);
    const path = resample(points, count);
    if (!path.length) return false;
    const centerColumn = Math.floor(guide.rows[0].length / 2);
    const centers = guide.rows.map(row => new THREE.Vector3().fromArray(row[centerColumn]));
    const tangent = (points, index) => points[Math.min(index + 1, points.length - 1)].clone()
      .sub(points[Math.max(0, index - 1)]).normalize();
    const rotation = new THREE.Quaternion();
    const turn = new THREE.Quaternion();
    const sourceDirection = tangent(centers, 0);
    const rows = path.map((point, index) => {
      if (index === 0) rotation.setFromUnitVectors(sourceDirection, tangent(path, 0));
      else rotation.premultiply(turn.setFromUnitVectors(tangent(path, index - 1), tangent(path, index)));
      const sourceIndex = index * (guide.rows.length - 1) / (count - 1);
      const start = guide.rows[Math.floor(sourceIndex)];
      const end = guide.rows[Math.ceil(sourceIndex)];
      const section = start.map((value, column) => new THREE.Vector3().fromArray(value)
        .lerp(new THREE.Vector3().fromArray(end[column]), sourceIndex % 1));
      const center = section[centerColumn].clone();
      const next = point.clone().sub(path[0]).add(centers[0]);
      return section.map(value => value.sub(center).applyQuaternion(rotation).add(next).toArray());
    });
    editGuide(guide, { ...guide, rows });
  } else {
    const profile = resample(points, Math.min(points.length, MAX_SAMPLES));
    if (!profile.length) return false;
    const depth = THREE.MathUtils.clamp(new THREE.Box3().setFromPoints(profile).getSize(new THREE.Vector3()).length(), 0.35, 10);
    createGuide("Sketched guide", [-depth / 2, depth / 2].map(distance =>
      profile.map(value => value.clone().addScaledVector(direction, distance).toArray())));
  }
  return true;
}
