import * as THREE from "three";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import { camera, renderer, scene } from "../App.vue";
import { canvas, controls } from "./Canvas.vue";
import { GUIDE_LAYER } from "./drawingGuides.js";
import { convertMeshlineToGeometry, convertMeshlineFillToGeometry } from "./convertMeshlineToGeometry.js";

export function buildArtwork() {
  const group = new THREE.Group();
  for (const stroke of scene.children) {
    if (!stroke.visible || stroke.geometry?.type !== "MeshLine") continue;
    if (stroke.userData.stroke.show_stroke) {
      const mesh = convertMeshlineToGeometry(stroke, stroke.userData.stroke.material === "shaded" ? "standard" : "basic");
      if (mesh.geometry.attributes.position) group.add(mesh);
      else disposeArtwork(mesh);
    }
    if (stroke.userData.fill.show_fill && stroke.children[0]) group.add(convertMeshlineFillToGeometry(stroke));
  }
  return group;
}

export function disposeArtwork(group) {
  group.traverse(object => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
}

function download(blob, name) {
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportObj() {
  const group = buildArtwork();
  download(new Blob([new OBJExporter().parse(group)], { type: "text/plain" }), "paper-mind.obj");
  disposeArtwork(group);
}

export function exportImage(extension) {
  const mask = camera.layers.mask;
  const helpers = [canvas, controls, ...scene.children.filter(object => object.name === "gridGuide" || object.name === "groundGrid")];
  const visibility = helpers.map(object => object.visible);
  helpers.forEach(object => { object.visible = false; });
  camera.layers.disable(GUIDE_LAYER);
  try {
    renderer.render(scene, camera);
    renderer.domElement.toBlob(blob => download(blob, "paper-mind." + extension),
      extension === "jpg" ? "image/jpeg" : "image/png", 0.94);
  } finally {
    camera.layers.mask = mask;
    helpers.forEach((object, i) => { object.visible = visibility[i]; });
    renderer.render(scene, camera);
  }
}
