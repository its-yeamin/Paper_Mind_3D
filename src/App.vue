<template>
  <video-export-preview :show="previewing" @stop-previewing="setPreview" />
  <modal :modalProp="modalProp" @modal-set="setModal" />
  <viewport-cube
    :quaternion="quaternion"
    :cameraResetDisabled="cameraResetDisabled"
    :cameraZoomPercent="cameraZoomPercent"
    @camera-zoom="setCameraZoom"
  />
  <transorm-toolbar
    :top="transformToolbar.top"
    :left="transformToolbar.left"
    :location="transformToolbar.location"
    :display="transformToolbar.display"
    :selectedTool="tool"
  />
  <header v-show="!projectStartVisible" class="workspace-header">
    <button v-if="!viewOnly" class="projects-button" type="button" @click="showProjects">Projects</button>
    <a v-else class="projects-button" :href="baseUrl">Open editor</a>
    <div class="workspace-title">
      <strong>{{ projectTitle }}</strong>
      <span>{{ toolLabel }}</span>
    </div>
    <undo-redo v-show="!viewOnly" @selected-tool="setSelectedTool" ref="undoRedo" />
    <button class="header-button" type="button" :aria-pressed="editorPanel === 'view'"
      @click="toggleEditorPanel('view')">View</button>
    <div class="workspace-share"><Share @modal-set="setModal" @preview="setPreview" ref="share" /></div>
    <div v-if="!viewOnly" class="workspace-menu"><Menu @modal-set="setModal" @imported="openImportedProject" ref="dotdotdot" /></div>
  </header>
  <workspace-tools v-if="!projectStartVisible && !viewOnly" :active="editorPanel || workspaceTool"
    @choose="chooseWorkspaceTool" />
  <button v-if="!projectStartVisible && !viewOnly && activeGuideName" class="close-drawing-guide"
    type="button" @click="closeDrawingGuide">Close guide</button>
  <Input
    ref="drawingInput"
    @mouse-coordinates="setMouseCoordinates"
    :selectedTool="tool"
    :mirror="mirror"
    :stroke="stroke"
    :fill="fill"
    :toolEnabled="toolEnabled && !viewOnly"
    :stroke-plane-restore-enabled="strokePlaneRestoreEnabled"
    :guide-mode="guideMode"
    :smoothing="strokeSmoothing"
    :edit-mode="editMode"
    :edit-radius="editRadius"
    :edit-strength="editStrength"
    :finger-ink="fingerInk"
    :barrel-erase="barrelErase"
    :guide-review="guideReview"
    @guide-finished="finishGuideMode"
  />
  <aside v-show="!projectStartVisible && editorPanel" class="workspace-inspector" aria-label="Tool settings">
    <div class="inspector-heading">
      <h2>{{ panelTitle }}</h2>
      <button type="button" class="close-inspector" aria-label="Close tool settings"
        @click="toggleEditorPanel(editorPanel)">×</button>
    </div>
    <div class="inspector-content">
      <line-settings v-if="!viewOnly" v-show="editorPanel === 'brush'" ref="brushSettings"
        @stroke="setStroke" @fill="setFill" />
      <button v-if="editorPanel === 'brush'" type="button" :aria-pressed="editMode === 'sample'"
        @click="setEditMode(editMode === 'sample' ? '' : 'sample')">Sample brush</button>
      <drawing-guides v-if="!viewOnly" :open="editorPanel === 'surface'"
        :mode="guideMode" :smoothing="strokeSmoothing" :mirror="mirror"
        @mode="setGuideMode" @smoothing="strokeSmoothing = $event" @mirror="mirror = $event"
        @activate="useDrawingGuide" />
      <details v-show="editorPanel === 'surface'" class="surface-controls">
        <summary>Base canvas controls</summary>
        <Canvas
          ref="raycastCanvas"
          @selected-canvas-shape="setSelectedCanvasShape"
          @toggle-stroke-plane-restore="toggleStrokePlaneRestore"
          @set-tool-enabled="setToolEnabled"
          @set-camera-home="setCameraHome"
          :selectedShape="canvasShape"
          :selectedTool="tool"
          :stroke-plane-restore-enabled="strokePlaneRestoreEnabled"
          :mirror="mirror"
          :mouse="mouse"
        />
      </details>
      <camera-shots :open="editorPanel === 'shots'" :read-only="viewOnly" />
      <stroke-tools v-if="!viewOnly" :section="strokeSection"
        :mode="editMode" :radius="editRadius" :strength="editStrength" :stroke="stroke" :fill="fill"
        @mode="setEditMode" @radius="editRadius = $event" @strength="editStrength = $event" />
      <stage-tools v-if="!viewOnly && !projectStartVisible" :open="editorPanel === 'stage'" />
      <div v-if="editorPanel === 'view'" class="view-options">
        <button type="button" :aria-pressed="gridGuideVisible" @click="toggleGridGuide">Grid overlay</button>
        <button v-if="viewOnly" type="button" @click="editorPanel = 'shots'">Camera shots</button>
        <template v-else>
          <label><input v-model="fingerInk" type="checkbox" /> Draw with a finger</label>
          <label><input v-model="barrelErase" type="checkbox" /> Pen button erases</label>
          <p>{{ fingerInk ? "Drag with two fingers to orbit." : "Drag with one finger to orbit." }} Pinch to zoom.</p>
        </template>
      </div>
    </div>
  </aside>
  <project-start
    v-if="projectStartVisible"
    :recentProjects="recentProjects"
    :can-resume="projectLoaded"
    @new-project="startNewProject"
    @open-project="openProject"
    @resume="projectStartVisible = false"
    @imported="openImportedProject"
  />
</template>

<script>
import * as THREE from "three";
//import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import CameraControls from "camera-controls";
CameraControls.install({ THREE: THREE });
import InfiniteGridHelper from "./components/InfiniteGridHelper.js";

import Input from "./components/Input.vue";
import WorkspaceTools from "./components/WorkspaceTools.vue";
import ViewportCube from "./components/ViewportCube.vue";
import UndoRedo from "./components/UndoRedo.vue";
import TransormToolbar from "./components/TransformToolbar.vue";
import { select } from "./components/select.js";
import LineSettings from "./components/LineSettings.vue";
import Menu from "./components/Menu.vue";
import Share from "./components/Share.vue";
import Canvas from "./components/Canvas.vue";
import { controls, canvas } from "./components/Canvas.vue";
import Modal from "./components/Modal.vue";
import VideoExportPreview from "./components/VideoExportPreview.vue";
import ProjectStart from "./components/ProjectStart.vue";
import DrawingGuides from "./components/DrawingGuides.vue";
import CameraShots from "./components/CameraShots.vue";
import { stopShots } from "./components/cameraShots.js";
import { loadGeometryKernel } from "./components/geometryKernel.js";
import StrokeTools from "./components/StrokeTools.vue";
import StageTools from "./components/StageTools.vue";
import { readViewLink } from "./components/viewLinks.js";
import { cancelStrokeEdit, clearSelection } from "./components/strokeEditing.js";
import { drawingSurface } from "./components/stage.js";
import { activeGuide, activateGuide, cancelGuideDraft, clearLoftSelection, GUIDE_LAYER } from "./components/drawingGuides.js";
import "./workspace.css";
import {
  createNewProject,
  listRecentProjects,
  openRecentProject,
  scheduleAutoSave,
  flushAutoSave,
  restoreProject,
} from "./components/projectStorage.js";

export let renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true, //this is the configuration that allows the renderer to redraw only the current line when we are drawing instead of the whole scene. If I remember correctly it could create some issues with the video rendering. Leaving a note in case it does. One potential workaround would be to have two separte renderers, one for the scene, one for the current line.
});
export let camera = new THREE.PerspectiveCamera(
  100,
  window.innerWidth / window.innerHeight,
  1,
  1000
);

//source for this is https://stackoverflow.com/questions/48758959/what-is-required-to-convert-threejs-perspective-camera-to-orthographic
// const aspect = window.innerWidth / window.innerHeight;
// const height_ortho = 6 * 2 * Math.atan( 100*(Math.PI/180) / 2 )
// const width_ortho  = height_ortho * aspect;

// let cameraOrtho = new THREE.OrthographicCamera(
//     width_ortho  / -2, width_ortho   /  2,
//     height_ortho /  2, height_ortho  / -2,
//     1, 1000 );

export let scene, drawingScene, cameraControls, vm, drawingprop;
export let cameraHomeTarget = new THREE.Vector3(0, 0, 0);

var main, clock, gridGuide;
var touchPointers = new Map();
const panelTitles = { erase: "Eraser", select: "Selection", shape: "Shapes", sculpt: "Liquify",
  surface: "Drawing surface", brush: "Brush", stage: "Scene", shots: "Camera shots", view: "View and input" };
const editingPanels = ["erase", "select", "shape", "sculpt"];

export default {
  name: "App",
  components: {
    Input,
    LineSettings,
    WorkspaceTools,
    TransormToolbar,
    ViewportCube,
    UndoRedo,
    Menu,
    Share,
    Canvas,
    Modal,
    VideoExportPreview,
    ProjectStart,
    DrawingGuides,
    CameraShots,
    StrokeTools,
    StageTools,
  },
  data() {
    return {
      tool: "draw",
      toolEnabled: true,
      canvasShape: "plane",
      multitouch: "canvas",
      stroke: {}, //filled by the component on mount
      fill: {}, //filled by the component on mount
      mirror: false,
      quaternion: undefined,
      cameraResetDisabled: false,
      cameraZoomPercent: 100,
      selected: undefined,
      transformToolbar: { top: 0, left: 0, location: "above", display: false },
      canvasTransformEnabled: true,
      modalProp: { show: false, mode: "about" },
      previewing: false,
      mouse: {},
      gridGuideVisible: false,
      projectStartVisible: true,
      recentProjects: [],
      strokePlaneRestoreEnabled: false,
      guideMode: "",
      activeGuideName: "",
      guideReview: false,
      strokeSmoothing: 0,
      editorPanel: "",
      workspaceTool: "ink",
      projectTitle: "Paper Mind 3D",
      projectLoaded: false,
      fingerInk: localStorage.getItem("paper-mind-finger-ink") !== "false",
      barrelErase: localStorage.getItem("paper-mind-barrel-erase") !== "false",
      viewOnly: false,
      baseUrl: process.env.BASE_URL,
      editMode: "",
      editRadius: 28,
      editStrength: 0.45,
      touchGesture: {
        active: false,
        x: 0,
        y: 0,
        distance: 0,
      },
    };
  },
  emits: ["modal-set", "selected-canvas-shape"],
  computed: {
    panelTitle() { return panelTitles[this.editorPanel]; },
    strokeSection() { return editingPanels.includes(this.editorPanel) ? this.editorPanel : ""; },
    toolLabel() {
      if (this.viewOnly) return "3D preview";
      if (this.guideMode) return { sketch: "Sketch surface", bend: "Bend surface", loft: "Choose loft curves" }[this.guideMode];
      if (this.editMode) return { line: "Line", arc: "Arc", ellipse: "Ellipse", select: "Select",
        lasso: "Lasso", push: "Push", pinch: "Pinch", comb: "Comb", partial: "Partial erase", sample: "Sample brush" }[this.editMode];
      if (this.tool === "erase") return "Erase";
      if (this.activeGuideName) return "Ink on " + this.activeGuideName;
      return this.guideReview ? "Guide closed · choose Ink to resume" : "Ink";
    },
  },
  watch: {
    fingerInk(value) { localStorage.setItem("paper-mind-finger-ink", String(value)); },
    barrelErase(value) { localStorage.setItem("paper-mind-barrel-erase", String(value)); },
  },
  methods: {
    init: function () {
      loadGeometryKernel();
      CameraControls.install({ THREE: THREE });
      main = document.getElementById("threed");
      main.addEventListener("pointerdown", stopShots);
      window.addEventListener("keydown", this.handleWorkspaceKey);

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0); // the default
      renderer.setSize(window.innerWidth, window.innerHeight);
      main.appendChild(renderer.domElement);
      renderer.domElement.id = "threeJsCanvas";

      scene = new THREE.Scene();
      //Set the background based on the css variable;
      var bgCol = 0xdddddd;
      scene.background = new THREE.Color(bgCol);
      scene.fog = new THREE.Fog(bgCol, 10, 25);

      drawingScene = new THREE.Scene(); //this scene is only used for rendering lines as they are being drawn. Lines are then moved to the main scene.

      const grid = new InfiniteGridHelper(1, 10, new THREE.Color(0x0000ff), 40);
      grid.name = "groundGrid";
      scene.add(grid);
      this.addGridGuide();

      camera.layers.enable(0); // enabled by default
      camera.layers.enable(1);
      camera.layers.enable(GUIDE_LAYER);
      camera.zoom = 3;
      camera.position.set(5, 5, 10);

      clock = new THREE.Clock();

      cameraControls = new CameraControls(camera, renderer.domElement);
      cameraControls.dampingFactor = 20;
      cameraControls.draggingDampingFactor = 200;
      cameraControls.mouseButtons.left = CameraControls.ACTION.NONE;
      cameraControls.mouseButtons.wheel = CameraControls.ACTION.ROTATE;
      document.addEventListener("keydown", (event) => {
        if (event.code === "Space") {
          cameraControls.mouseButtons.left = CameraControls.ACTION.TRUCK;
          this.toolEnabled = false;
        }
      });
      document.addEventListener("keyup", (event) => {
        if (event.code === "Space") {
          cameraControls.mouseButtons.left = CameraControls.ACTION.NONE;
          this.toolEnabled = true;
        }
      });
      document.addEventListener("keydown", (event) => {
        if (event.code === "AltLeft") {
          cameraControls.mouseButtons.left = CameraControls.ACTION.ROTATE;
          this.toolEnabled = false;
        }
      });
      document.addEventListener("keyup", (event) => {
        if (event.code === "AltLeft") {
          cameraControls.mouseButtons.left = CameraControls.ACTION.NONE;
          this.toolEnabled = true;
        }
      });
      cameraControls.mouseButtons.middle = CameraControls.ACTION.DOLLY;
      cameraControls.mouseButtons.right = CameraControls.ACTION.ZOOM;
      cameraControls.touches.one = CameraControls.ACTION.NONE;
      cameraControls.touches.two = CameraControls.ACTION.TOUCH_ZOOM_ROTATE;
      cameraControls.touches.three = CameraControls.ACTION.TOUCH_DOLLY_TRUCK;
      cameraControls.maxZoom = 4000;
      cameraControls.minZoom = 0.45;
      cameraControls.enabled = true;
      main.addEventListener("touchstart", this.handleCanvasTouchStart, {
        capture: true,
        passive: false,
      });
      main.addEventListener("touchmove", this.handleCanvasTouchMove, {
        capture: true,
        passive: false,
      });
      main.addEventListener("touchend", this.handleCanvasTouchEnd, {
        capture: true,
        passive: false,
      });
      main.addEventListener("touchcancel", this.handleCanvasTouchEnd, {
        capture: true,
        passive: false,
      });
      main.addEventListener("pointerdown", this.handleCanvasPointerDown, {
        capture: true,
        passive: false,
      });
      main.addEventListener("pointermove", this.handleCanvasPointerMove, {
        capture: true,
        passive: false,
      });
      main.addEventListener("pointerup", this.handleCanvasPointerEnd, {
        capture: true,
        passive: false,
      });
      main.addEventListener("pointercancel", this.handleCanvasPointerEnd, {
        capture: true,
        passive: false,
      });
      window.addEventListener("blur", this.resetCanvasPointerGesture);
      document.addEventListener("visibilitychange", this.handleVisibilityChange);

      this.quaternion = [
        camera.quaternion.x,
        camera.quaternion.y,
        camera.quaternion.z,
        camera.quaternion.w,
      ];

      cameraControls.addEventListener("update", () => {
        this.quaternion = [
          camera.quaternion.x,
          camera.quaternion.y,
          camera.quaternion.z,
          camera.quaternion.w,
        ];
        this.cameraZoomPercent = Math.round((camera.zoom / 3) * 100);

        let target = new THREE.Vector3();
        target = cameraControls.getTarget(target);
        targetSphere.position.set(target.x, target.y, target.z);

        //hide the contextual transformControls while we adjust the camera is something is selected
        if (select.s && select.s.controls != undefined) {
          this.transformToolbar.display = false;
        }
        if (select.s && select.s.controls != undefined) {
          if (this.tool == "select") {
            select.s.helper.update();
          }
        }
      });

      cameraControls.addEventListener("sleep", () => {
        //reposition the drawingPlane
        // drawingPlane.updatePosition();

        //reposition the contextual transformControls after we adjusted the camera is something is selected
        if (select.s && select.s.controls != undefined) {
          if (this.tool == "select") {
            select.s.helper.update();
            let position = select.s.calculateTransfromToolbarPosition();
            this.transformToolbar.left = position.x;
            this.transformToolbar.top = position.y;
            this.transformToolbar.location = position.location;
            this.transformToolbar.display = true;
          }
        }

        //set if the camera is resettable after we adjusted the camera
        let target = new THREE.Vector3();
        target = cameraControls.getTarget(target);
        var x = target.x;
        var y = target.y;
        var z = target.z;

        if (
          camera.position.distanceTo(
            new THREE.Vector3(
              cameraHomeTarget.x,
              cameraHomeTarget.y,
              cameraHomeTarget.z + 10
            )
          ) > 0.01 ||
          Math.abs(x - cameraHomeTarget.x) > 0.01 ||
          Math.abs(y - cameraHomeTarget.y) > 0.01 ||
          Math.abs(z - cameraHomeTarget.z) > 0.01 ||
          camera.zoom != 3
        ) {
          this.cameraResetDisabled = false;
        } else {
          this.cameraResetDisabled = true;
          // cameraOrtho.position.copy(camera.position)
          // cameraOrtho.zoom = camera.zoom*10;
          // renderer.render(scene, cameraOrtho);
        }
      });

      var geometry = new THREE.SphereBufferGeometry(0.025, 32, 32);
      var material = new THREE.MeshBasicMaterial({ color: 0xffc75f });
      var targetSphere = new THREE.Mesh(geometry, material);
      scene.add(targetSphere);

      const light = new THREE.HemisphereLight(0xffffff, 0x222222, 0.8); //0x080820
      light.position.set(0, 50, 150);
      scene.add(light);

      this.$.refs.raycastCanvas.setUp();
      this.$.refs.raycastCanvas.resetTransformation();
      window.addEventListener("paper-mind-guides", this.syncGuideCanvas);
      this.loadProjectStart();

      window.addEventListener("resize", this.onWindowResize);
      window.addEventListener("orientationchange", this.onWindowResize);
      window.addEventListener("penzil-project-change", () => {
        if (!this.viewOnly) scheduleAutoSave();
      });
      window.addEventListener("penzil-home-restore", this.restoreProjectHome);
      this.onWindowResize();

      renderer.render(scene, camera);
    },
    onWindowResize: function () {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.left = (900 * camera.aspect) / -2;
      camera.right = (900 * camera.aspect) / 2;
      camera.top = 900 / 2;
      camera.bottom = -900 / 2;

      camera.updateProjectionMatrix();

      renderer.setSize(window.innerWidth, window.innerHeight);

      renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
      renderer.render(scene, camera);
    },
    getTwoFingerGesture: function (event) {
      const first = event.touches[0];
      const second = event.touches[1];
      const x = (first.clientX + second.clientX) / 2;
      const y = (first.clientY + second.clientY) / 2;
      const dx = second.clientX - first.clientX;
      const dy = second.clientY - first.clientY;

      return {
        x,
        y,
        distance: Math.sqrt(dx * dx + dy * dy),
      };
    },
    getPointerGesture: function () {
      const points = Array.from(touchPointers.values()).slice(0, 2);
      const first = points[0];
      const second = points[1];
      const x = (first.x + second.x) / 2;
      const y = (first.y + second.y) / 2;
      const dx = second.x - first.x;
      const dy = second.y - first.y;

      return {
        x,
        y,
        distance: Math.sqrt(dx * dx + dy * dy),
      };
    },
    applyCameraGesture: function (gesture) {
      const deltaX = gesture.x - this.touchGesture.x;
      const deltaY = gesture.y - this.touchGesture.y;
      const distanceDelta = gesture.distance - this.touchGesture.distance;
      const rotateScale = (Math.PI * 2) / Math.max(window.innerWidth, 1);
      const zoomScale = 0.012;

      cameraControls.rotate(-deltaX * rotateScale, -deltaY * rotateScale, false);
      cameraControls.zoom(distanceDelta * zoomScale, false);

      this.touchGesture = {
        active: true,
        x: gesture.x,
        y: gesture.y,
        distance: gesture.distance,
      };
      this.quaternion = [
        camera.quaternion.x,
        camera.quaternion.y,
        camera.quaternion.z,
        camera.quaternion.w,
      ];
      this.cameraZoomPercent = Math.round((camera.zoom / 3) * 100);
      renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
      renderer.render(scene, camera);
    },
    handleCanvasTouchStart: function (event) {
      if (event.touches.length !== 2 || !cameraControls?.enabled) return;
      if (this.$refs.drawingInput.hasActivePen() || window.PointerEvent) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      this.$refs.drawingInput.cancelForGesture();

      const gesture = this.getTwoFingerGesture(event);
      this.touchGesture = {
        active: true,
        x: gesture.x,
        y: gesture.y,
        distance: gesture.distance,
      };
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    handleCanvasTouchMove: function (event) {
      if (event.touches.length >= 2 && window.PointerEvent) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!this.touchGesture.active || event.touches.length !== 2) return;

      const gesture = this.getTwoFingerGesture(event);
      this.applyCameraGesture(gesture);
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    handleCanvasTouchEnd: function (event) {
      if (window.PointerEvent) return;
      if (!this.touchGesture.active) return;

      this.touchGesture.active = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    handleCanvasPointerDown: function (event) {
      if (event.pointerType !== "touch" || !cameraControls?.enabled) return;
      if (this.$refs.drawingInput.hasActivePen()) return;

      touchPointers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });

      if (touchPointers.size < 2 && this.fingerInk) return;
      this.$refs.drawingInput.cancelForGesture();

      const gesture = touchPointers.size >= 2 ? this.getPointerGesture()
        : { x: event.clientX, y: event.clientY, distance: 0 };
      this.touchGesture = {
        active: true,
        x: gesture.x,
        y: gesture.y,
        distance: gesture.distance,
      };
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    handleCanvasPointerMove: function (event) {
      if (event.pointerType !== "touch" || !touchPointers.has(event.pointerId)) {
        return;
      }

      touchPointers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });

      if (this.$refs.drawingInput.hasActivePen()) {
        this.touchGesture.active = false;
        return;
      }
      if (touchPointers.size < 2 && this.fingerInk) return;

      const gesture = touchPointers.size >= 2 ? this.getPointerGesture()
        : { x: event.clientX, y: event.clientY, distance: 0 };
      if (this.touchGesture.active) {
        this.applyCameraGesture(gesture);
      } else {
        this.touchGesture = {
          active: true,
          x: gesture.x,
          y: gesture.y,
          distance: gesture.distance,
        };
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    handleCanvasPointerEnd: function (event) {
      if (event.pointerType !== "touch") return;

      const wasCameraGesture = this.touchGesture.active && (touchPointers.size >= 2 || !this.fingerInk);
      touchPointers.delete(event.pointerId);

      if (touchPointers.size < 2) {
        this.touchGesture.active = false;
      }

      if (wasCameraGesture) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    resetCanvasPointerGesture: function () {
      touchPointers.clear();
      this.touchGesture.active = false;
      this.$refs.drawingInput?.resetPenInput();
    },
    handleVisibilityChange: function () {
      if (document.hidden) {
        this.resetCanvasPointerGesture();
      }
    },
    async loadProjectStart() {
      if (location.hash.startsWith("#view=")) {
        try {
          const project = await readViewLink();
          restoreProject(project);
          this.viewOnly = true;
          this.projectTitle = "Shared sketch";
          this.projectStartVisible = false;
          document.getElementById("app").classList.add("viewer-only");
          canvas.visible = false;
          controls.visible = false;
          renderer.render(scene, camera);
          return;
        } catch {
          this.setGuideMode("");
        }
      }
      listRecentProjects().then((projects) => {
        this.recentProjects = projects;
        this.projectStartVisible = true;
      });
    },
    async showProjects() {
      await flushAutoSave();
      this.editorPanel = "";
      this.setEditMode("");
      this.setGuideMode("");
      clearSelection();
      this.loadProjectStart();
    },
    openImportedProject(name) {
      this.projectTitle = name;
      this.projectLoaded = true;
      this.chooseWorkspaceTool("ink");
      this.projectStartVisible = false;
    },
    startNewProject: function ({ name, fileHandle }) {
      createNewProject(name, fileHandle).then(() => {
        this.projectTitle = name;
        this.projectLoaded = true;
        this.chooseWorkspaceTool("ink");
        this.projectStartVisible = false;
      });
    },
    openProject: function (id) {
      openRecentProject(id).then((opened) => {
        if (opened) {
          this.projectTitle = this.recentProjects.find(project => project.id === id)?.name || "Sketch";
          this.projectLoaded = true;
          this.chooseWorkspaceTool("ink");
          this.projectStartVisible = false;
        }
      });
    },
    addGridGuide: function () {
      gridGuide = new THREE.Group();
      gridGuide.name = "gridGuide";

      const divisions = 20;
      const step = 1;
      const halfSize = (divisions * step) / 2;
      const pointsPerAxis = divisions + 1;
      const positions = [];
      const indices = [];
      const minorMaterial = new THREE.LineBasicMaterial({
        color: 0x5677ff,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });

      const pointIndex = function (x, y, z) {
        return x + y * pointsPerAxis + z * pointsPerAxis * pointsPerAxis;
      };

      for (let z = 0; z < pointsPerAxis; z++) {
        for (let y = 0; y < pointsPerAxis; y++) {
          for (let x = 0; x < pointsPerAxis; x++) {
            positions.push(
              x * step - halfSize,
              y * step - halfSize,
              z * step - halfSize
            );
          }
        }
      }

      for (let z = 0; z < pointsPerAxis; z++) {
        for (let y = 0; y < pointsPerAxis; y++) {
          for (let x = 0; x < pointsPerAxis; x++) {
            const index = pointIndex(x, y, z);

            if (x + 1 < pointsPerAxis) {
              indices.push(index, pointIndex(x + 1, y, z));
            }
            if (y + 1 < pointsPerAxis) {
              indices.push(index, pointIndex(x, y + 1, z));
            }
            if (z + 1 < pointsPerAxis) {
              indices.push(index, pointIndex(x, y, z + 1));
            }
          }
        }
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(positions, 3)
      );
      geometry.setIndex(indices);

      gridGuide.add(new THREE.LineSegments(geometry, minorMaterial));
      gridGuide.visible = this.gridGuideVisible;
      scene.add(gridGuide);
    },
    toggleGridGuide: function () {
      this.gridGuideVisible = !this.gridGuideVisible;

      if (gridGuide) {
        gridGuide.visible = this.gridGuideVisible;
      }

      renderer.render(scene, camera);
    },
    animate: function () {
      const delta = clock.getDelta();
      let hasCameraControlsUpdated = cameraControls.update(delta);

      requestAnimationFrame(this.animate);

      if (hasCameraControlsUpdated) {
        renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
        renderer.render(scene, camera);
      }
    },
    setSelectedTool(val) {
      this.chooseWorkspaceTool(val === "erase" ? "erase" : val === "select" ? "select" : "ink");
    },
    chooseWorkspaceTool(tool) {
      if (["brush", "stage", "shots"].includes(tool)) {
        this.toggleEditorPanel(tool);
        return;
      }
      const current = this.workspaceTool === tool;
      if (tool === "ink" || tool === "shape") this.guideReview = false;
      if (current && this.editorPanel === tool) {
        this.toggleEditorPanel(tool);
        return;
      }
      if (!current || tool === "ink") {
        this.setGuideMode("");
        this.setEditMode({ select: "select", shape: "line", sculpt: "push" }[tool] || "");
      }
      this.workspaceTool = tool;
      this.tool = tool === "erase" ? "erase" : "draw";
      if (this.editorPanel === "shots") stopShots();
      this.editorPanel = tool === "ink" ? "" : tool;
      this.syncGuideCanvas();
    },
    handleWorkspaceKey(event) {
      if (this.projectStartVisible || event.target?.matches?.("input, textarea, select, [contenteditable]")) return;
      if (event.key === "Escape" && this.editorPanel) {
        this.toggleEditorPanel(this.editorPanel);
      } else if (!this.viewOnly && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) this.$refs.undoRedo.redo();
        else this.$refs.undoRedo.undo();
      } else if (!this.viewOnly && !event.altKey && !event.ctrlKey && !event.metaKey) {
        const tool = { d: "ink", e: "erase", v: "select" }[event.key.toLowerCase()];
        if (tool && (this.workspaceTool !== tool || this.guideReview)) this.chooseWorkspaceTool(tool);
      }
    },
    setGuideMode(mode) {
      cancelGuideDraft();
      if (mode !== "loft") clearLoftSelection();
      if (mode) {
        this.tool = "draw";
        this.setEditMode("");
      }
      this.guideMode = mode;
    },
    finishGuideMode() {
      this.setGuideMode("");
      this.syncGuideCanvas();
    },
    useDrawingGuide(id) {
      this.guideReview = false;
      activateGuide(id);
    },
    closeDrawingGuide() {
      this.setGuideMode("");
      if (this.workspaceTool === "shape") this.setEditMode("");
      this.guideReview = true;
      activateGuide(null);
    },
    setEditMode(mode) {
      cancelStrokeEdit();
      if (mode === "sample") this.setGuideMode("");
      this.editMode = mode;
    },
    toggleEditorPanel(panel) {
      const next = this.editorPanel === panel ? "" : panel;
      if (next !== "shots") stopShots();
      if (next !== "brush" && this.editMode === "sample") this.setEditMode("");
      this.editorPanel = next;
      this.syncGuideCanvas();
    },
    syncGuideCanvas() {
      const editor = this.$refs.raycastCanvas;
      const guide = activeGuide();
      this.activeGuideName = guide?.name || "";
      if (guide) this.guideReview = false;
      const usesCanvas = !this.viewOnly && !this.guideReview && drawingSurface(canvas) === canvas;
      canvas.visible = usesCanvas && this.tool !== "erase" && editor.visible;
      controls.visible = usesCanvas && this.editorPanel === "surface" && this.tool === "draw" &&
        editor.visible && editor.transformationEnabled;
      renderer.render(scene, camera);
    },
    setToolEnabled: function (val) {
      this.toolEnabled = val;
    },
    toggleStrokePlaneRestore: function () {
      this.strokePlaneRestoreEnabled = !this.strokePlaneRestoreEnabled;
    },
    setMouseCoordinates: function (val) {
      this.mouse = val;
    },
    setSelectedCanvasShape: function (val) {
      this.canvasShape = val;
      this.guideReview = false;
      if (activeGuide()) activateGuide(null);
      else if (canvas && this.$refs.raycastCanvas) this.syncGuideCanvas();
    },
    setSelectedTool_internal: function (val) {
      //this is a version without undo so that it can be called by the setCenter tool
      this.tool = val;
    },
    setSelectedMultitouch: function (val) {
      this.multitouch = val;

      if (val === "camera") {
        cameraControls.enabled = true;
      } else {
        cameraControls.enabled = false;
      }
    },
    setCameraZoom: function (percent) {
      let nextZoom = THREE.MathUtils.clamp((percent / 100) * 3, 0.45, 4000);
      this.cameraZoomPercent = Math.round((nextZoom / 3) * 100);
      cameraControls.zoomTo(nextZoom, true);
    },
    setCameraHome: function ({ center, resetView = false }) {
      let currentTarget = new THREE.Vector3();
      cameraControls.getTarget(currentTarget);
      let offset = resetView
        ? new THREE.Vector3(0, 0, 10)
        : camera.position.clone().sub(currentTarget);
      let nextPosition = center.clone().add(offset);

      cameraHomeTarget.copy(center);
      if (gridGuide) {
        gridGuide.position.copy(center);
      }
      cameraControls.dampingFactor = 0.5;
      cameraControls.enabled = false;
      cameraControls.setLookAt(
        nextPosition.x,
        nextPosition.y,
        nextPosition.z,
        center.x,
        center.y,
        center.z,
        true
      );

      if (resetView) {
        cameraControls.zoomTo(3, true);
        this.cameraZoomPercent = 100;
      }

      cameraControls.enabled = true;
      this.cameraResetDisabled = false;
      setTimeout(() => {
        cameraControls.dampingFactor = 20;
      }, 100);
    },
    restoreProjectHome: function (event) {
      this.setCameraHome(event.detail);
    },
    setSelectedObject: function (val) {
      this.selected = val;
    },
    setTransformToolbarPosition: function (val) {
      this.transformToolbar.top = val.top;
      this.transformToolbar.left = val.left;
      this.transformToolbar.location = val.location;
    },
    setTransformToolbarDisplay: function (val) {
      this.transformToolbar.display = val;
    },
    setStroke: function (val) {
      this.stroke = val;
    },
    setFill: function (val) {
      this.fill = val;
    },
    setModal: function (val) {
      this.modalProp = val;
    },
    setPreview: function (val) {
      this.previewing = val;
    },
  },
  mounted() {
    vm = this;
    this.init();
    this.animate();
    this.cameraResetDisabled = false; //this is an override, I'm not quite sure what sets it to true on mount
  },
  beforeUnmount() { window.removeEventListener("keydown", this.handleWorkspaceKey); },
};
</script>

<style>
:root {
  --bg-color: rgb(60, 57, 60);
  --accent-color: rgb(255, 176, 0);
  --accent-color-selected: rgb(228, 156, 0);
  --ui-bg-color: rgb(30, 30, 30);
  --line-color-lightest: rgb(255, 242, 213);
  --line-color-light: rgb(255, 231, 178);
  --line-color-medium: rgb(255, 220, 142);
  --line-color-dark: rgb(255, 209, 107);
}

body,
html,
#app {
  width: 100%;
  height: 100%;
  overflow: hidden;
  margin: 0;
  padding: 0;
  border: 0;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
  touch-action: manipulation;
  font-weight: 900;
  color: #1c1c1e;
}

button {
  font-weight: 900;
  color: #1c1c1e;
}

#app {
  font-family: Avenir, Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  height: 100%;
  width: 100%;
}

input[type="radio"] {
  opacity: 0;
  position: fixed;
  width: 0;
}

input[type="radio"]:checked + label {
  background-color: #ffe8b3;
}

input[type="radio"]:not(:checked) + label {
  background-color: #ffffff;
}

.disabled {
  pointer-events: none;
  touch-action: none;
  opacity: 0.6;
}

.hidden {
  display: none;
}

a {
  color: #ffb000;
  text-decoration: none;
}

a:hover {
  color: #ff8400;
}

.paper-mind-ar { position: fixed; z-index: 1002; left: 12px; right: 12px; bottom: 12px; padding: 12px; border-radius: 8px; background: #fff; color: #242424; }
.paper-mind-ar button { min-height: 44px; margin-left: 12px; }

@media (min-width: 320px) and (max-width: 480px) {
  .soapbar {
    display: none;
  }
}
</style>
