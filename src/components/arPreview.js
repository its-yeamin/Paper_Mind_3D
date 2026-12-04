import * as THREE from "three";
import { buildArtwork, disposeArtwork } from "./artworkExport.js";

export async function previewInAR() {
  if (!navigator.xr) throw new Error("WebXR AR is unavailable on this device.");
  const model = buildArtwork();
  if (!model.children.length) throw new Error("Draw something before opening AR.");
  const panel = document.createElement("div");
  panel.className = "paper-mind-ar";
  const exit = document.createElement("button");
  exit.type = "button";
  exit.textContent = "Exit AR";
  const help = document.createElement("p");
  help.textContent = "Aim at a flat surface and tap to place your sketch.";
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0.25";
  slider.max = "3";
  slider.step = "0.05";
  slider.value = "1";
  slider.setAttribute("aria-label", "AR scale");
  panel.append(help, slider, exit);
  document.body.appendChild(panel);
  let session;
  let display;
  let hitSource;
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.05, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x5bddff }));
  const cleanup = () => {
    display?.setAnimationLoop(null);
    display?.dispose();
    disposeArtwork(model);
    disposeArtwork(marker);
    panel.remove();
  };
  try {
    session = await navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay"], domOverlay: { root: panel },
    });
    session.addEventListener("end", cleanup, { once: true });
    exit.addEventListener("click", () => session.end());
    panel.addEventListener("beforexrselect", event => event.preventDefault());
    display = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    display.xr.enabled = true;
    display.xr.setReferenceSpaceType("local");
    await display.xr.setSession(session);
    const viewerSpace = await session.requestReferenceSpace("viewer");
    hitSource = await session.requestHitTestSource({ space: viewerSpace });
    const arScene = new THREE.Scene();
    arScene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 1));
    const anchor = new THREE.Group();
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3()).length() || 1;
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -bounds.min.y, -center.z);
    anchor.add(model);
    anchor.scale.setScalar(0.5 / size);
    anchor.visible = false;
    marker.matrixAutoUpdate = false;
    marker.visible = false;
    arScene.add(anchor, marker);
    slider.addEventListener("input", () => anchor.scale.setScalar(Number(slider.value) * 0.5 / size));
    session.addEventListener("select", () => {
      if (!marker.visible) return;
      anchor.position.setFromMatrixPosition(marker.matrix);
      anchor.visible = true;
      help.textContent = "Tap a different surface to move the sketch.";
    });
    const arCamera = new THREE.PerspectiveCamera();
    display.setAnimationLoop((_, frame) => {
      if (!frame) return;
      const hit = frame.getHitTestResults(hitSource)[0];
      const pose = hit?.getPose(display.xr.getReferenceSpace());
      marker.visible = !!pose;
      if (pose) marker.matrix.fromArray(pose.transform.matrix);
      display.render(arScene, arCamera);
    });
  } catch (error) {
    if (session) await session.end().catch(cleanup);
    else cleanup();
    throw error;
  }
}
