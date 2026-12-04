<template>
  <div v-if="open" class="guide-panel">
      <div class="guide-actions" role="group" aria-label="Ready-made guides">
        <button type="button" @click="createPreset('plane')">Plane</button>
        <button type="button" @click="createPreset('cylinder')">Cylinder</button>
        <button type="button" @click="createPreset('sphere')">Sphere</button>
      </div>
      <div class="guide-actions">
        <button type="button" :aria-pressed="mode === 'sketch'" @click="choose('sketch')">Sketch</button>
        <button type="button" :aria-pressed="mode === 'bend'" :disabled="!state.activeId" @click="choose('bend')">Bend</button>
        <button type="button" :aria-pressed="mode === 'loft'" @click="choose('loft')">Loft</button>
      </div>
      <button v-if="mode === 'loft'" type="button" :disabled="state.loftCount < 2" @click="loft">
        Build loft ({{ state.loftCount }} selected)
      </button>
      <label v-if="mode === 'loft'" class="guide-slider">
        Loft smoothness
        <input v-model.number="smoothness" type="range" min="0" max="1" step="0.05" />
      </label>
      <label class="guide-slider">Base shapes
        <select value="" @change="setPrimitive($event)">
          <option value="">Choose a primitive</option>
          <option value="cone">Cone</option>
          <option value="pyramid">Pyramid</option>
          <option value="ring">Ring</option>
        </select>
      </label>
      <label class="guide-slider">Live mirror
        <select :value="mirror || ''" @change="$emit('mirror', $event.target.value || false)">
          <option value="">Off</option>
          <option value="x">X axis</option>
          <option value="y">Y axis</option>
          <option value="z">Z axis</option>
        </select>
      </label>
      <label class="guide-slider">
        Stroke smoothing
        <input :value="smoothing" type="range" min="0" max="0.9" step="0.05"
          @input="$emit('smoothing', Number($event.target.value))" />
      </label>
      <p v-if="mode || state.activeId" role="status">{{ message }}</p>
      <div v-if="state.guides.length" class="guide-library">
        <label>
          Active surface
          <select :value="state.activeId || ''" @change="activate($event.target.value)">
            <option value="">Default canvas</option>
            <option v-for="(guide, index) in state.guides" :key="guide.id" :value="guide.id">
              {{ index + 1 }}. {{ guide.name }}
            </option>
          </select>
        </label>
        <button type="button" :disabled="!state.activeId" @click="remove">Delete guide</button>
      </div>
      <details v-if="state.activeId" class="guide-transform">
        <summary>Adjust active guide</summary>
        <label class="guide-slider">Guide opacity
          <input type="range" min="0" max="0.85" step="0.05" :value="activeOpacity"
            @change="updateActiveGuide('opacity', Number($event.target.value))" />
        </label>
        <div class="guide-actions">
          <label>Axis <select v-model="axis"><option>x</option><option>y</option><option>z</option></select></label>
          <button type="button" @click="updateActiveGuide('move', -0.25, axis)">Move −</button>
          <button type="button" @click="updateActiveGuide('move', 0.25, axis)">Move +</button>
          <button type="button" @click="updateActiveGuide('rotate', Math.PI / 12, axis)">Rotate</button>
          <button type="button" @click="updateActiveGuide('scale', 0.9)">Shrink</button>
          <button type="button" @click="updateActiveGuide('scale', 1.1)">Grow</button>
        </div>
      </details>
  </div>
</template>

<script>
import { createPrimitiveGuide, deleteGuide, guideState, loftPickedStrokes, updateActiveGuide } from "./drawingGuides.js";
import { vm } from "../App.vue";

export default {
  props: { mode: String, smoothing: Number, open: Boolean, mirror: [Boolean, String] },
  emits: ["mode", "smoothing", "mirror", "activate"],
  data() {
    return { state: guideState(), smoothness: 0.5, axis: "x" };
  },
  computed: {
    activeOpacity() {
      return this.state.guides.find(guide => guide.id === this.state.activeId)?.opacity ?? 0.3;
    },
    message() {
      return {
        sketch: "Draw a profile, then lift the pen to create the guide.",
        bend: "Orbit to the side and draw a bend path.",
        loft: "Tap the strokes in the order you want to connect them.",
      }[this.mode] || "Draw on the guide, then orbit to see the stroke in 3D.";
    },
  },
  mounted() {
    window.addEventListener("paper-mind-guides", this.sync);
  },
  beforeUnmount() {
    window.removeEventListener("paper-mind-guides", this.sync);
  },
  methods: {
    updateActiveGuide,
    sync() {
      this.state = guideState();
    },
    createPreset(shape) {
      this.$emit("mode", "");
      createPrimitiveGuide(shape);
    },
    setPrimitive(event) {
      if (!event.target.value) return;
      this.$emit("mode", "");
      vm.$refs.raycastCanvas.setCanvasShape(event.target.value);
      event.target.value = "";
    },
    choose(mode) {
      const next = this.mode === mode ? "" : mode;
      this.$emit("mode", next);
    },
    activate(id) {
      this.$emit("mode", "");
      this.$emit("activate", id);
    },
    remove() {
      this.$emit("mode", "");
      deleteGuide(this.state.activeId);
    },
    loft() {
      if (loftPickedStrokes(this.smoothness)) {
        this.$emit("mode", "");
      }
    },
  },
};
</script>

<style scoped>
.guide-actions, .guide-library { display: flex; flex-wrap: wrap; gap: 6px; }
.guide-actions + .guide-actions { margin-top: 8px; }
.guide-slider { display: flex; justify-content: space-between; align-items: center; min-height: 44px; }
.guide-slider input { width: 44%; }
.guide-library { align-items: end; }
.guide-library label { display: grid; }
.guide-transform summary { cursor: pointer; min-height: 36px; line-height: 36px; }
</style>
