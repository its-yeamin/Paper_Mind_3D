<template>
  <div class="editor-tools">
    <button type="button" class="editor-toggle" :aria-expanded="open" @click="$emit('toggle')">Edit</button>
    <section v-if="open" class="editor-panel" aria-label="Stroke tools">
      <div class="editor-actions">
        <button v-for="tool in tools" :key="tool.id" type="button" :aria-pressed="mode === tool.id"
          @click="$emit('mode', mode === tool.id ? '' : tool.id)">{{ tool.label }}</button>
      </div>
      <label class="editor-field">Brush radius
        <input :value="radius" type="range" min="5" max="140" @input="$emit('radius', Number($event.target.value))" />
      </label>
      <label class="editor-field">Liquify strength
        <input :value="strength" type="range" min="0.05" max="1" step="0.05" @input="$emit('strength', Number($event.target.value))" />
      </label>
      <div class="editor-actions">
        <button type="button" @click="selectVisibleStrokes">Select visible</button>
        <button type="button" :disabled="!count" @click="clearSelection">Clear selection</button>
        <span>{{ count }} selected</span>
      </div>
      <fieldset :disabled="!count">
        <legend>Transform selection</legend>
        <div class="editor-actions">
          <label>Space
            <select v-model="space"><option value="world">World</option><option value="view">View</option></select>
          </label>
          <label>Axis
            <select v-model="axis"><option>x</option><option>y</option><option>z</option></select>
          </label>
        </div>
        <div class="editor-actions">
          <label>Joystick
            <select v-model="joystickMode"><option value="move">Move</option><option value="rotate">Rotate</option><option value="scale">Scale</option></select>
          </label>
          <button type="button" class="joystick-pad" @pointerdown="grabJoystick"
            @pointermove="moveJoystick" @pointerup="finishJoystick(true)"
            @pointercancel="finishJoystick(false)" @lostpointercapture="finishJoystick(false)">Drag to transform</button>
        </div>
        <div class="editor-actions">
          <button type="button" @click="edit('move', -0.25)">Move −</button>
          <button type="button" @click="edit('move', 0.25)">Move +</button>
          <button type="button" @click="edit('rotate', -Math.PI / 12)">Rotate −</button>
          <button type="button" @click="edit('rotate', Math.PI / 12)">Rotate +</button>
          <button type="button" @click="edit('scale', 0.9)">Shrink</button>
          <button type="button" @click="edit('scale', 1.1)">Grow</button>
          <button type="button" @click="edit('duplicate', 0)">Duplicate</button>
          <button type="button" @click="edit('mirror', 0)">Mirror copy</button>
          <button type="button" @click="edit('stamp', 0.5)">Stamp offset</button>
          <button type="button" @click="edit('restyle', 0)">Apply brush</button>
          <button type="button" @click="edit('group', 0)">Move to active group</button>
        </div>
      </fieldset>
    </section>
  </div>
</template>

<script>
import {
  clearSelection, editSelected, selectionCount, selectVisibleStrokes,
  startJoystick, moveJoystick, finishJoystick,
} from "./strokeEditing.js";

const tools = [
  { id: "line", label: "Line" }, { id: "ellipse", label: "Ellipse" }, { id: "arc", label: "Arc" },
  { id: "select", label: "Select" }, { id: "lasso", label: "Lasso" },
  { id: "sample", label: "Sample brush" }, { id: "partial", label: "Partial erase" },
  { id: "push", label: "Push" }, { id: "pinch", label: "Pinch" }, { id: "comb", label: "Comb" },
];

export default {
  props: { open: Boolean, mode: String, radius: Number, strength: Number, stroke: Object, fill: Object },
  emits: ["toggle", "mode", "radius", "strength"],
  data() {
    return { tools, count: selectionCount(), space: "world", axis: "x", joystickMode: "move" };
  },
  mounted() {
    window.addEventListener("paper-mind-selection", this.sync);
    window.addEventListener("paper-mind-stage", this.sync);
  },
  beforeUnmount() {
    window.removeEventListener("paper-mind-selection", this.sync);
    window.removeEventListener("paper-mind-stage", this.sync);
  },
  methods: {
    selectVisibleStrokes, clearSelection, moveJoystick, finishJoystick,
    grabJoystick(event) {
      if (!event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      startJoystick(event, this.joystickMode, this.space, this.axis);
    },
    sync() { this.count = selectionCount(); },
    edit(action, amount) {
      editSelected(action, this.axis, amount, this.space, { stroke: this.stroke, fill: this.fill });
    },
  },
};
</script>

<style>
.editor-tools { position: absolute; z-index: 8; right: 154px; bottom: 76px; color: #242424; }
.editor-tools button, .editor-panel select, .editor-panel input:not([type="checkbox"]) {
  min-height: 44px; padding: 0 8px; border: 1px solid #ccc; border-radius: 6px; background: #fff; color: inherit; font: inherit;
}
.editor-panel button[aria-pressed="true"] { background: #ffe8b3; }
.editor-panel button:disabled { opacity: 0.45; }
.editor-panel {
  position: absolute; right: -142px; bottom: 52px; width: min(320px, calc(100vw - 24px));
  max-height: calc(100dvh - 146px); overflow: auto; padding: 10px;
  background: #fff; border-radius: 8px; box-shadow: 0 2px 12px #0003;
}
.editor-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.editor-field { display: flex; justify-content: space-between; align-items: center; gap: 6px; min-height: 44px; }
.editor-field input[type="range"] { width: 48%; }
.editor-panel fieldset { margin: 8px 0; border: 1px solid #ddd; }
.editor-actions .joystick-pad { touch-action: none; min-height: 56px; background: #e7eef9; }
</style>
