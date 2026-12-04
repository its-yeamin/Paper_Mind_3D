import * as THREE from "three";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { camera, renderer, scene, vm } from "../App.vue";
import { activeGuide } from "./drawingGuides.js";

const defaults = () => ({
  groups: [{ id: "default", name: "Sketch", visible: true }],
  activeGroup: "default",
  background: "#dddddd",
  fog: true,
  axes: false,
  lighting: 0.8,
  backgroundImage: "",
});
let settings = defaults();
let resource;
let reference;
let axes;
let texture;
let imageRevision = 0;
const uuid = THREE.MathUtils.generateUUID;

export function getStage() {
  return {
    ...settings,
    groups: settings.groups.map(group => ({ ...group })),
    resource: resource ? { ...resource.record } : undefined,
  };
}

export function currentGroup() {
  return settings.activeGroup;
}

export function drawingSurface(canvas) {
  return activeGuide() || (resource?.record.mode === "draw" && reference) || canvas;
}

export function updateStrokeVisibility() {
  const visibility = new Map(settings.groups.map(({ id, visible }) => [id, visible]));
  for (const object of scene.children) {
    if (object.geometry?.type !== "MeshLine") continue;
    object.visible = visibility.get(object.userData.group || "default") !== false && !object.userData.sweepShape?.hiddenGuide;
  }
}

export function styleStrokeMaterial(object) {
  const material = object.material;
  const style = object.userData.stroke?.material;
  if (style === "cutout") material.color.set(settings.background);
  if (style === "glow") material.blending = THREE.AdditiveBlending;
  if (style === "shaded" && !material.userData.inkShading) {
    material.userData.inkShading = true;
    material.fragmentShader = material.fragmentShader.replace("vec4 c = vColor;", `
      vec4 c = vColor;
      float edge = abs(vUV.y - 0.5) * 2.0;
      c.rgb *= mix(1.0, 0.46, edge);
    `);
    material.needsUpdate = true;
  }
}

function refresh(save = true) {
  updateStrokeVisibility();
  window.dispatchEvent(new Event("paper-mind-stage"));
  renderer.render(scene, camera);
  if (save) window.dispatchEvent(new Event("penzil-project-change"));
}

export function editGroup(action, id, value) {
  const group = settings.groups.find(candidate => candidate.id === id);
  if (action === "add") {
    const newId = uuid();
    settings.groups.push({ id: newId, name: String(value || "New group").slice(0, 60), visible: true });
    settings.activeGroup = newId;
  } else if (group && action === "merge") {
    if (id === "default" || id === value || !settings.groups.some(candidate => candidate.id === value)) return;
    for (const object of scene.children) {
      if (object.userData.group === id) object.userData.group = value;
    }
    settings.groups = settings.groups.filter(candidate => candidate.id !== id);
    if (settings.activeGroup === id) settings.activeGroup = value;
  } else if (group && action === "active") {
    settings.activeGroup = id;
    group.visible = true;
  } else if (group && action === "rename") {
    group.name = String(value || "Group").trim().slice(0, 60) || "Group";
  } else if (group && action === "visibility") {
    group.visible = Boolean(value);
  } else if (group && action === "isolate") {
    settings.groups.forEach(candidate => { candidate.visible = candidate.id === id; });
  } else if (action === "show") {
    settings.groups.forEach(candidate => { candidate.visible = true; });
  }
  refresh();
}

function applyEnvironment() {
  if (!axes) {
    axes = new THREE.AxesHelper(3);
    axes.layers.set(3);
    scene.add(axes);
  }
  axes.visible = settings.axes;
  const light = scene.children.find(object => object.isHemisphereLight);
  if (light) light.intensity = settings.lighting;
  const color = new THREE.Color(settings.background);
  scene.background = texture || color;
  scene.fog = settings.fog ? new THREE.Fog(color, 10, 25) : null;
  for (const object of scene.children) {
    if (object.geometry?.type === "MeshLine" && object.userData.stroke?.material === "cutout") {
      styleStrokeMaterial(object);
    }
  }
}

export function setEnvironment(key, value) {
  if (!(key in defaults()) || key === "groups" || key === "activeGroup") return;
  settings[key] = value;
  if (key === "backgroundImage") loadBackground();
  applyEnvironment();
  refresh();
}

function loadBackground() {
  const revision = ++imageRevision;
  texture?.dispose();
  texture = undefined;
  if (!settings.backgroundImage) return;
  new THREE.TextureLoader().load(settings.backgroundImage, loaded => {
    if (revision !== imageRevision) {
      loaded.dispose();
      return;
    }
    loaded.encoding = THREE.sRGBEncoding;
    texture = loaded;
    applyEnvironment();
    refresh(false);
  });
}

function clearReference() {
  if (!reference) return;
  scene.remove(reference);
  reference.traverse(object => {
    if (!object.isMesh) return;
    object.geometry.dispose();
    object.material.dispose();
  });
  reference = undefined;
}

export function loadReference(record, save = true) {
  const parsed = new OBJLoader().parse(record.source);
  const meshes = parsed.children.filter(object => object.isMesh);
  if (!meshes.length || meshes.reduce((count, mesh) => count + mesh.geometry.attributes.position.count, 0) > 400000) {
    for (const mesh of meshes) mesh.geometry.dispose();
    throw new Error("Choose an OBJ with polygon faces and at most 400,000 vertices.");
  }
  clearReference();
  const box = new THREE.Box3().setFromObject(parsed);
  const size = box.getSize(new THREE.Vector3()).length() || 1;
  parsed.scale.setScalar(5 / size);
  parsed.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-5 / size);
  meshes.forEach(mesh => {
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach(material => material.dispose());
    mesh.geometry.clearGroups();
    mesh.material = new THREE.MeshBasicMaterial({
      color: 0x82919c, side: THREE.DoubleSide, transparent: true, opacity: 0.45, depthWrite: false,
    });
    mesh.layers.set(3);
  });
  reference = parsed;
  resource = { record: { ...record, mode: record.mode || "draw" } };
  reference.visible = resource.record.mode !== "hidden";
  scene.add(reference);
  reference.updateMatrixWorld(true);
  vm?.syncGuideCanvas();
  refresh(save);
}

export function setReferenceMode(mode) {
  if (!resource) return;
  if (mode === "remove") {
    clearReference();
    resource = undefined;
  } else {
    resource.record.mode = mode;
    reference.visible = mode !== "hidden";
  }
  vm?.syncGuideCanvas();
  refresh();
}

export function restoreStage(data) {
  clearReference();
  resource = undefined;
  settings = defaults();
  if (data) {
    if (Array.isArray(data.groups) && data.groups.some(group => group?.id === "default")) {
      settings.groups = data.groups.filter(group => group && typeof group.id === "string")
        .map(group => ({ id: group.id, name: String(group.name), visible: group.visible !== false }));
    }
    if (settings.groups.some(group => group.id === data.activeGroup)) settings.activeGroup = data.activeGroup;
    if (/^#[0-9a-f]{6}$/i.test(data.background)) settings.background = data.background;
    if (typeof data.fog === "boolean") settings.fog = data.fog;
    settings.axes = Boolean(data.axes);
    if (Number.isFinite(data.lighting)) settings.lighting = THREE.MathUtils.clamp(data.lighting, 0, 2);
    if (typeof data.backgroundImage === "string" && data.backgroundImage.startsWith("data:image/")) {
      settings.backgroundImage = data.backgroundImage;
    }
    if (typeof data.resource?.source === "string" && data.resource.source.length < 8 * 1024 * 1024) {
      try { loadReference(data.resource, false); } catch { /* permit reopening the rest of the sketch */ }
    }
  }
  loadBackground();
  applyEnvironment();
  vm?.syncGuideCanvas();
  refresh(false);
}
