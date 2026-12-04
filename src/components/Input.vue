<template>
  <div
    @pointerdown="handleInput"
    @pointermove="handleInput"
    @pointerup="handleInput"
    @pointercancel="handleInput"
    @lostpointercapture="handleInput"
    @pointerleave="hidePenHover"
    @touchstart="handleInput"
    @touchmove="handleInput"
    @touchend="handleInput"
    @touchcancel="handleInput"
    @mousedown="handleInput"
    @mousemove="handleInput"
    @mouseup="handleInput"
    id="threed"
  >
    <canvas v-show="shapeStart" ref="shapePreview" class="shape-preview" aria-hidden="true"></canvas>
    <span v-if="displayTouches">
      <svg
        v-for="item in touches"
        :key="item.clientX"
        class="cursor"
        :style="{
          top: item.clientY - 52 / 2 + 'px',
          left: item.clientX - 52 / 2 + 'px',
        }"
        width="52"
        height="52"
        viewBox="0 0 52 52"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="26" cy="24" r="22" fill="url(#paint0_radial)" />
        <g filter="url(#filter0_d)">
          <circle
            cx="26"
            cy="24"
            r="22"
            stroke="white"
            stroke-opacity="0.38"
            stroke-width="0.5"
          />
        </g>
        <defs>
          <filter
            id="filter0_d"
            x="0.75"
            y="0.75"
            width="50.5"
            height="50.5"
            filterUnits="userSpaceOnUse"
            color-interpolation-filters="sRGB"
          >
            <feFlood flood-opacity="0" result="BackgroundImageFix" />
            <feColorMatrix
              in="SourceAlpha"
              type="matrix"
              values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"
            />
            <feOffset dy="2" />
            <feGaussianBlur stdDeviation="1.5" />
            <feColorMatrix
              type="matrix"
              values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.7 0"
            />
            <feBlend
              mode="normal"
              in2="BackgroundImageFix"
              result="effect1_dropShadow"
            />
            <feBlend
              mode="normal"
              in="SourceGraphic"
              in2="effect1_dropShadow"
              result="shape"
            />
          </filter>
          <radialGradient
            id="paint0_radial"
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(26 24) rotate(90) scale(22)"
          >
            <stop stop-color="white" stop-opacity="0" />
            <stop offset="1" stop-color="white" stop-opacity="0.42" />
          </radialGradient>
        </defs></svg
    ></span>
    <span
      v-if="penHover.active"
      class="pen-hover-indicator"
      :style="{
        transform:
          'translate(' +
          (penHover.x - 10) +
          'px, ' +
          (penHover.y - 10) +
          'px)',
      }"
    ></span>
  </div>
</template>

<script>
import { draw } from "./draw.js";
import { erase } from "./erase.js";
import { select } from "./select.js";

import * as THREE from "three";
import { canvas, controls } from "./Canvas.vue";
import { renderer, scene, camera, vm } from "../App.vue";
import {
  startGuideDraft, moveGuideDraft, finishGuideDraft, cancelGuideDraft, pickLoftStroke,
} from "./drawingGuides.js";
import { drawingSurface } from "./stage.js";
import { startStrokeEdit, moveStrokeEdit, finishStrokeEdit, cancelStrokeEdit } from "./strokeEditing.js";

const shapeModes = ["line", "ellipse", "arc"];

export default {
  name: "Input",
  data() {
    return {
      mouse: {
        down: false,
        tx: undefined, //x coord for threejs
        ty: undefined, //y coord for threejs
        cx: undefined, //x coord for canvas
        cy: undefined, //y coord for canvas
        force: 0,
        touchLengthHistory: [0, 0],
        multiTouched: false,
        eventCancelled: false,
      },
      displayTouches: false,
      touches: [],
      movingCanvas: false,
      lastPenEventAt: 0,
      activePenId: null,
      penErasing: false,
      shapeStart: null,
      penHover: {
        active: false,
        x: 0,
        y: 0,
      },
    };
  },
  props: {
    selectedTool: String,
    toolEnabled: Boolean,
    strokePlaneRestoreEnabled: Boolean,
    guideMode: String,
    smoothing: Number,
    editMode: String,
    editRadius: Number,
    editStrength: Number,
    fingerInk: Boolean,
    barrelErase: Boolean,
    guideReview: Boolean,
    mirror: [Boolean, String],
    stroke: [Object],
    fill: [Object],
  },
  emits: ["mouse-coordinates", "guide-finished"],
  methods: {
    hasActivePen() {
      return this.activePenId !== null;
    },
    hidePenHover(event) {
      if (event.pointerType === "pen" && !this.hasActivePen()) this.penHover.active = false;
    },
    resetPenInput() {
      if (this.hasActivePen() && !this.penErasing) this.cancelForGesture();
      if (this.penErasing) erase.onEnd();
      this.activePenId = null;
      this.penErasing = false;
      this.penHover.active = false;
    },
    cancelForGesture() {
      this.shapeStart = null;
      cancelGuideDraft();
      cancelStrokeEdit();
      if (!this.mouse.down) return;
      if (this.selectedTool === "draw" && !this.movingCanvas && !this.guideMode && !this.editMode) draw.onCancel();
      if (this.selectedTool === "select" && !this.guideMode) select.onCancel();
      this.mouse.down = false;
      this.mouse.eventCancelled = true;
      vm.syncGuideCanvas();
    },
    drawShape() {
      const end = new THREE.Vector2(this.mouse.tx, this.mouse.ty);
      const start = this.shapeStart;
      if (!start || start.distanceToSquared(end) < 0.00001) return;
      const mode = this.editMode;
      const ellipse = mode !== "line";
      const center = start.clone().add(end).multiplyScalar(0.5);
      const radius = end.clone().sub(start).multiplyScalar(0.5);
      if (ellipse && (Math.abs(radius.x) < 0.002 || Math.abs(radius.y) < 0.002)) return;
      draw.onStart(0, 0, 0, 0, true, this.mirror, this.stroke, this.fill);
      const steps = ellipse ? 64 : 24;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const angle = t * (mode === "arc" ? Math.PI : Math.PI * 2);
        const point = ellipse
          ? new THREE.Vector2(center.x + radius.x * Math.cos(angle), center.y + radius.y * Math.sin(angle))
          : start.clone().lerp(end, t);
        draw.onMove(point.x, point.y, 0, this.mouse.force, true, true);
      }
      draw.renderPreview();
      draw.onEnd(this.mirror);
    },
    previewShape() {
      if (!this.shapeStart) return;
      const surface = this.$refs.shapePreview;
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (surface.width !== width || surface.height !== height) {
        surface.width = width;
        surface.height = height;
      }
      const context = surface.getContext("2d");
      context.clearRect(0, 0, width, height);
      const x = (this.shapeStart.x + 1) * width / 2;
      const y = (1 - this.shapeStart.y) * height / 2;
      const endX = this.mouse.cx;
      const endY = this.mouse.cy;
      context.beginPath();
      if (this.editMode === "line") {
        context.moveTo(x, y);
        context.lineTo(endX, endY);
      } else {
        const rx = Math.abs(endX - x) / 2;
        const ry = Math.abs(endY - y) / 2;
        if (rx === 0 || ry === 0) return;
        const start = this.editMode === "arc" && endY > y ? Math.PI : 0;
        context.ellipse((x + endX) / 2, (y + endY) / 2, rx, ry, 0,
          start, start + (this.editMode === "arc" ? Math.PI : Math.PI * 2));
      }
      context.strokeStyle = "#00796b";
      context.lineWidth = 2;
      context.setLineDash([5, 4]);
      context.stroke();
    },
    isPenPointer: function (event) {
      return event.pointerType === "pen" && event.isPrimary !== false;
    },
    isPenContact: function (event) {
      if (!this.isPenPointer(event)) return false;

      return event.pressure > 0 || (event.buttons & 33) !== 0 ||
        (event.type === "pointerdown" && (event.button === 0 || event.button === 5));
    },
    isPrimaryInputStart: function (event) {
      if (event.pointerType) {
        return this.isPenContact(event);
      }

      return (
        event.button == 0 ||
        event.touches?.length == 1 ||
        event.touches?.force > 0
      );
    },
    isPrimaryInputMove: function (event) {
      if (event.pointerType) {
        return this.isPenContact(event) && this.mouse.down;
      }

      return event.button == 0 || event.touches?.length == 1;
    },
    recentlyHandledPen: function () {
      return Date.now() - this.lastPenEventAt < 900;
    },
    updatePenHover: function (event) {
      this.penHover.active = event.pointerType === "pen";
      this.penHover.x = event.clientX;
      this.penHover.y = event.clientY;
    },
    setPointerCapture: function (event) {
      if (event.pointerId === undefined || !event.currentTarget) return;

      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch (error) {
        return;
      }
    },
    releasePointerCapture: function (event) {
      if (event.pointerId === undefined || !event.currentTarget) return;

      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch (error) {
        return;
      }
    },
    isCanvasAtSavedTransform: function (canvasData) {
      if (!canvasData) return false;

      let position = new THREE.Vector3();
      let quaternion = new THREE.Quaternion();
      let scale = new THREE.Vector3();
      canvas.getWorldPosition(position);
      canvas.getWorldQuaternion(quaternion);
      canvas.getWorldScale(scale);

      let savedPosition = new THREE.Vector3(
        canvasData.position.x,
        canvasData.position.y,
        canvasData.position.z
      );
      let savedQuaternion = new THREE.Quaternion(
        canvasData.quaternion.x ?? canvasData.quaternion._x,
        canvasData.quaternion.y ?? canvasData.quaternion._y,
        canvasData.quaternion.z ?? canvasData.quaternion._z,
        canvasData.quaternion.w ?? canvasData.quaternion._w
      );
      let savedScale = new THREE.Vector3(
        canvasData.scale.x,
        canvasData.scale.y,
        canvasData.scale.z
      );

      return (
        position.distanceTo(savedPosition) < 0.01 &&
        Math.abs(quaternion.dot(savedQuaternion)) > 0.9999 &&
        scale.distanceTo(savedScale) < 0.01
      );
    },
    isTransformHandleHit: function (raycaster) {
      if (controls.enabled !== true || controls.visible !== true) return false;

      let picker = controls._gizmo?.picker?.[controls.mode];
      if (!picker) return false;

      return raycaster.intersectObjects(picker.children, true).length > 0;
    },
    updateMouseCoordinates: function (event) {
      if (event.pointerType === "pen") {
        this.mouse.tx = (event.clientX / window.innerWidth) * 2 - 1;
        this.mouse.ty = -(event.clientY / window.innerHeight) * 2 + 1;
        this.mouse.cx = event.clientX;
        this.mouse.cy = event.clientY;
        this.mouse.force =
          event.pressure !== undefined && event.pressure > 0
            ? event.pressure
            : 0;
      } else if (event.touches) {
        this.mouse.tx =
          (event.changedTouches[0].pageX / window.innerWidth) * 2 - 1;
        this.mouse.ty =
          -(event.changedTouches[0].pageY / window.innerHeight) * 2 + 1;
        this.mouse.cx = event.changedTouches[0].pageX;
        this.mouse.cy = event.changedTouches[0].pageY;

        this.mouse.touchLengthHistory.push(event.touches.length);
        this.mouse.touchLengthHistory.shift();

        if (event.touches[0] && event.touches[0]["force"] !== undefined) {
          this.mouse.force = event.touches[0]["force"];
        } else {
          this.mouse.force = 0;
        }
      } else {
        if (event.button == 0) {
          this.mouse.tx = (event.clientX / window.innerWidth) * 2 - 1;
          this.mouse.ty = -(event.clientY / window.innerHeight) * 2 + 1;
          this.mouse.cx = event.clientX;
          this.mouse.cy = event.clientY;
        }
      }
    },
    onStart: function (event) {
      if (
        (!event.pointerType && event.button && event.button != 0) ||
        this.toolEnabled === false
      ) {
        return;
      }

      this.touches = [];
      //this is just to display the touches event
      if (event.touches?.length > 0 && this.displayTouches == true) {
        for (let i = 0; i < event.touches.length; i++) {
          this.touches.push(event.touches[i]);
        }
      }

      if (this.isPrimaryInputStart(event)) {
        this.mouse.down = true;
        this.mouse.eventCancelled = false;
        this.mouse.multiTouched = false;
        this.movingCanvas = false;
        if (this.editMode) {
          if (shapeModes.includes(this.editMode)) this.shapeStart = new THREE.Vector2(this.mouse.tx, this.mouse.ty);
          else startStrokeEdit(this.editMode, this.mouse.cx, this.mouse.cy, this.editRadius, this.editStrength);
          return;
        }
        if (this.guideMode) {
          if (this.guideMode !== "loft") startGuideDraft(this.guideMode, this.mouse.tx, this.mouse.ty);
          return;
        }
        let raycaster;
        switch (this.selectedTool) {
          case "draw":
            if (this.guideReview) return;
            raycaster = new THREE.Raycaster();
            raycaster.setFromCamera(
              new THREE.Vector2(this.mouse.tx, this.mouse.ty),
              camera
            );
            if (drawingSurface(canvas) !== canvas) {
              draw.onStart(this.mouse.tx, this.mouse.ty, 0, this.mouse.force, true, this.mirror, this.stroke, this.fill, this.smoothing);
              draw.onMove(this.mouse.tx, this.mouse.ty, 0, this.mouse.force, true);
            } else if (this.isTransformHandleHit(raycaster)) {
              this.movingCanvas = true;
              return;
            } else {
              raycaster.layers.set(1);
              raycaster.params.Line.threshold = 0.05;
              let imageIntersection = raycaster
                .intersectObjects(scene.children, true)
                .find(
                  (intersection) =>
                    intersection.object.userData.kind === "imagePlane"
                );

              if (imageIntersection) {
                vm.$refs.raycastCanvas.selectImage(imageIntersection.object);

                if (
                  this.isCanvasAtSavedTransform(
                    imageIntersection.object.userData.canvas
                  )
                ) {
                  raycaster.layers.set(0);
                } else {
                  let canvasData = imageIntersection.object.userData.canvas;
                  vm.$refs.raycastCanvas.setShapeAndMatrix(
                    canvasData.shape,
                    canvasData.position,
                    canvasData.quaternion,
                    canvasData.scale
                  );
                  this.mouse.down = false;
                  this.mouse.eventCancelled = true;
                  return;
                }
              }

              if (this.strokePlaneRestoreEnabled) {
                let strokeIntersection = raycaster
                  .intersectObjects(scene.children, true)
                  .find(
                    (intersection) =>
                      intersection.object.userData.canvas &&
                      intersection.object.userData.kind !== "imagePlane"
                  );

                if (
                  strokeIntersection &&
                  !this.isCanvasAtSavedTransform(
                    strokeIntersection.object.userData.canvas
                  )
                ) {
                  let canvasData = strokeIntersection.object.userData.canvas;
                  vm.$refs.raycastCanvas.setShapeAndMatrix(
                    canvasData.shape,
                    canvasData.position,
                    canvasData.quaternion,
                    canvasData.scale
                  );
                  this.mouse.down = false;
                  this.mouse.eventCancelled = true;
                  return;
                }
              }

              raycaster.layers.set(0);
              if (
                controls.enabled === true &&
                raycaster.intersectObjects([canvas])[0] !== undefined
              ) {
                controls.visible = false;
                renderer.render(scene, camera);
              }

              draw.onStart(
                this.mouse.tx,
                this.mouse.ty,
                0,
                this.mouse.force,
                true,
                this.mirror,
                this.stroke,
                this.fill,
                this.smoothing
              );
            }
            break;
          case "erase":
            erase.onStart(this.mouse.cx, this.mouse.cy);
            break;
          case "select":
            select.onStart(
              this.mouse.tx,
              this.mouse.ty,
              this.mouse.cx,
              this.mouse.cy
            );
            break;
          default:
            break;
        }
      } else {
        //this means that we are escalating from a single touch to a multitouch and then we should cancel whatever input we started
        this.mouse.multiTouched = true;
        if (
          this.mouse.touchLengthHistory[0] === 1 &&
          this.mouse.touchLengthHistory[1] === 2
        ) {
          this.mouse.eventCancelled = true;
          switch (this.selectedTool) {
            case "draw":
              draw.onCancel();
              break;
            case "erase":
              erase.onCancel();
              break;
            case "select":
              select.onCancel();
              break;
            default:
              break;
          }
        }
      }
    },
    onMove: function (event, deferPreview = false) {
      if (
        (!event.pointerType && event.button && event.button != 0) ||
        this.toolEnabled === false
      )
        return;

      this.touches = [];
      if (event.touches?.length > 0 && this.displayTouches == true) {
        for (let i = 0; i < event.touches.length; i++) {
          this.touches.push(event.touches[i]);
        }
      }

      if (this.mouse.down) {
        if (this.isPrimaryInputMove(event)) {
          if (this.editMode) {
            if (shapeModes.includes(this.editMode)) this.previewShape();
            else moveStrokeEdit(this.mouse.cx, this.mouse.cy);
            return;
          }
          if (this.guideMode) {
            moveGuideDraft(this.mouse.tx, this.mouse.ty);
            return;
          }
          switch (this.selectedTool) {
            case "draw":
              if (this.movingCanvas === false) {
                draw.onMove(
                  this.mouse.tx,
                  this.mouse.ty,
                  0,
                  this.mouse.force,
                  true,
                  deferPreview
                );
              } else {
                return;
              }
              break;
            case "erase":
              erase.onMove(this.mouse.cx, this.mouse.cy);
              break;
            case "select":
              select.onMove(this.mouse.cx, this.mouse.cy);
              break;
            default:
              break;
          }
        } else {
          //cameraControls handle the multitouch
          //this is the way to handl multi-touch events in a way that allows for multitouch fires and not misfires
          //https://stackoverflow.com/questions/45108732/drawing-on-html5-canvas-with-support-for-multitouch-pinch-pan-and-zoom
        }
      }
    },
    onEnd: function (event) {
      if (this.toolEnabled === false) {
        this.mouse.down = false;
        this.mouse.multiTouched = false;
        this.mouse.eventCancelled = false;
        this.movingCanvas = false;
        this.touches = [];
        return;
      }
      this.touches = [];

      if (!event.pointerType && event.button && event.button != 0) return;
      if (!this.mouse.down && !this.mouse.multiTouched && !this.mouse.eventCancelled) return;

      if (this.editMode) {
        if (this.mouse.down && !this.mouse.multiTouched && !this.mouse.eventCancelled) {
          if (shapeModes.includes(this.editMode)) this.drawShape();
          else finishStrokeEdit(this.mouse.cx, this.mouse.cy);
        } else {
          cancelStrokeEdit();
        }
        this.shapeStart = null;
        this.mouse.down = false;
        this.mouse.multiTouched = false;
        this.mouse.eventCancelled = false;
        return;
      }
      if (this.guideMode) {
        if (!this.mouse.multiTouched && !this.mouse.eventCancelled && this.mouse.down) {
          if (this.guideMode === "loft") {
            pickLoftStroke(this.mouse.tx, this.mouse.ty);
          } else {
            moveGuideDraft(this.mouse.tx, this.mouse.ty);
            if (finishGuideDraft()) this.$emit("guide-finished");
          }
        } else {
          cancelGuideDraft();
        }
        this.mouse.down = false;
        this.mouse.multiTouched = false;
        this.mouse.eventCancelled = false;
        return;
      }

      if (this.mouse.multiTouched || this.mouse.eventCancelled) {
        vm.syncGuideCanvas();
        this.mouse.down = false;
        this.mouse.multiTouched = false;
        this.mouse.eventCancelled = false;
        this.movingCanvas = false;
        this.mouse.distance = 0;
        return;
      } else {
        switch (this.selectedTool) {
          case "draw":
            if (this.movingCanvas === true) {
              this.movingCanvas = false;
            } else {
              draw.finishGuidePoint(this.mouse.tx, this.mouse.ty);
              draw.onEnd(this.mirror);
              vm.syncGuideCanvas();
            }
            break;
          case "erase":
            erase.onEnd();
            break;
          case "select":
            select.onEnd(this.mouse.tx, this.mouse.ty);
            break;
          default:
            break;
        }
      }
      this.mouse.down = false;
      this.mouse.distance = 0;
    },
    handleInput: function (event) {
      if (event.touches && (!this.fingerInk || this.hasActivePen())) return;
      if (!event.pointerType && !event.touches && this.recentlyHandledPen()) {
        event.preventDefault();
        return;
      }

      if (event.pointerType) {
        if (!this.isPenPointer(event)) {
          return;
        }

        if (event.type === "pointerdown" || this.hasActivePen()) this.lastPenEventAt = Date.now();
        this.updateMouseCoordinates(event);
        if (event.type !== "lostpointercapture") this.updatePenHover(event);

        switch (event.type) {
          case "pointerdown":
            if (!this.isPenContact(event)) break;
            this.activePenId = event.pointerId;
            this.setPointerCapture(event);
            this.penErasing = this.toolEnabled && (event.button === 5 || (event.buttons & 32) !== 0 ||
              (this.barrelErase && (event.buttons & 2) !== 0));
            if (this.penErasing) erase.onStart(this.mouse.cx, this.mouse.cy);
            else this.onStart(event);
            break;
          case "pointermove": {
            if (event.pointerId !== this.activePenId) break;
            if (this.penErasing) {
              if (this.isPenContact(event)) erase.onMove(this.mouse.cx, this.mouse.cy);
              else this.resetPenInput();
              break;
            }
            if (this.mouse.down && !this.isPenContact(event)) {
              this.onEnd(event);
              break;
            }
            const samples = event.getCoalescedEvents?.();
            if (samples?.length && this.selectedTool === "draw" && !this.editMode && !this.guideMode) {
              for (const sample of samples) {
                this.updateMouseCoordinates(sample);
                this.onMove(sample, true);
              }
              draw.renderPreview();
              this.updateMouseCoordinates(event);
            } else {
              this.onMove(event);
            }
            break;
          }
          case "pointerup":
            if (event.pointerId !== this.activePenId) break;
            if (this.toolEnabled === false) {
              this.$emit("mouse-coordinates", {
                x: this.mouse.tx,
                y: this.mouse.ty,
              });
            }
            if (this.penErasing) erase.onEnd();
            else this.onEnd(event);
            this.activePenId = null;
            this.penErasing = false;
            this.releasePointerCapture(event);
            break;
          case "pointercancel":
          case "lostpointercapture":
            if (event.pointerId !== this.activePenId) break;
            this.resetPenInput();
            this.releasePointerCapture(event);
            break;
          default:
          //nothing;
        }

        event.preventDefault();
        return;
      }

      this.updateMouseCoordinates(event);

      switch (event.type) {
        case "touchstart":
          this.onStart(event);
          break;
        case "touchmove":
          this.onMove(event);
          break;
        case "touchend":
          if (this.toolEnabled === false) {
            this.$emit("mouse-coordinates", {
              x: this.mouse.tx,
              y: this.mouse.ty,
            });
          }
          this.onEnd(event);
          break;
        case "touchcancel":
          this.cancelForGesture();
          break;
        case "mousedown":
          this.onStart(event);
          break;
        case "mousemove":
          this.onMove(event);
          break;
        case "mouseup":
          if (this.toolEnabled === false) {
            this.$emit("mouse-coordinates", {
              x: this.mouse.tx,
              y: this.mouse.ty,
            });
          }
          this.onEnd(event);
          break;
        default:
        //nothing;
      }
    },
  },
  watch: {},
  mounted() {
    if (window.location.hash) {
      var hash = window.location.hash.substring(1); //Puts hash in variable, and removes the # character
      if (hash === "displayTouches") {
        this.displayTouches = true;
      }
    }
  },
};
</script>

<style>
#container {
  height: 100%;
  width: 100%;
}

.cursor {
  position: absolute;
  z-index: 6;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
  touch-action: none;
}

#twod {
  position: absolute;
  z-index: 1;
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;
}

#threed {
  width: 100%;
  height: 100%;
  touch-action: none;
}

.pen-hover-indicator {
  width: 20px;
  height: 20px;
  position: absolute;
  top: 0;
  left: 0;
  z-index: 7;
  pointer-events: none;
  border: 2px solid rgba(28, 28, 30, 0.72);
  border-radius: 50%;
  background-color: rgba(255, 232, 179, 0.32);
  box-shadow: 0 0 0 4px rgba(255, 232, 179, 0.16);
}
.shape-preview { position: absolute; inset: 0; z-index: 1; pointer-events: none; }
</style>
