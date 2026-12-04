
<template>
  <div
    class="lineSettings"
    v-bind:class="[
      selectedTool != 'draw' ? 'hidden ' : '',
      panelVisible ? 'top' : '',
    ]"
  >
    <div class="toggle" @click="togglePanelVisibility">
      <svg
        width="40"
        height="40"
        viewBox="0 0 40 40"
        :fill="fill ? fillColor : 'none'"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M31.5 20C31.5 26.3513 26.3513 31.5 20 31.5C13.6487 31.5 8.5 26.3513 8.5 20C8.5 13.6487 13.6487 8.5 20 8.5C26.3513 8.5 31.5 13.6487 31.5 20Z"
          :stroke="stroke ? strokeColor : 'none'"
          :stroke-width="strokeWidth / 1.6"
        />
      </svg>
    </div>
    <div class="panel" v-bind:class="[panelVisible ? '' : 'hidden']">
      <line-sliders
        mode="stroke"
        :active="stroke"
        @color="setStrokeColor"
        @active="setStrokeActive"
        @width="setStrokeWidth"
      />
      <line-sliders
        :active="fill"
        mode="fill"
        @color="setFillColor"
        @active="setFillActive"
      />
      <div class="extra-brush-settings">
        <label>Color <input v-model="strokeHex" type="color" @change="strokeColor = strokeHex" /></label>
        <label>Opacity <input v-model.number="opacity" type="range" min="0.05" max="1" step="0.05" /></label>
        <label><input v-model="pressure" type="checkbox" /> Pen pressure</label>
        <label>Pattern <select v-model="pattern"><option value="solid">Solid</option><option value="dash">Dash</option><option value="dot">Dot</option></select></label>
        <label>Material <select v-model="material"><option value="ink">Ink</option><option value="shaded">Shaded</option><option value="glow">Glow</option><option value="cutout">Cutout</option></select></label>
        <button type="button" @click="savePreset">Save brush preset</button>
        <select aria-label="Load brush preset" value="" @change="loadPreset($event)">
          <option value="">Load preset</option>
          <option v-for="(_, index) in presets" :key="index" :value="index">Preset {{ index + 1 }}</option>
        </select>
      </div>
    </div>
  </div>
  <div
    class="click-outside"
    v-if="panelVisible"
    v-bind:style="[panelVisible ? 'z-index: 6' : '']"
    @click="togglePanelVisibility()"
  ></div>
</template>

<script>
import LineSliders from "./LineSliders.vue";
import { Color } from "three";

const PRESETS = "paper-mind-brush-presets";
function readPresets() {
  try { return JSON.parse(localStorage.getItem(PRESETS)) || []; } catch { return []; }
}
// import LineWidthSelector from "./LineWidthSelector.vue";

export default {
  components: { LineSliders },
  name: "Modal",
  data() {
    return {
      stroke: true,
      strokeColor: "#1C1C1E",
      strokeWidth: 5,
      fill: false,
      fillColor: "#000000",
      panelVisible: false,
      strokeHex: "#1c1c1e",
      opacity: 1,
      pressure: true,
      pattern: "solid",
      material: "ink",
      presets: readPresets(),
    };
  },
  props: {
    selectedTool: String,
  },
  emits: ["stroke", "fill"],   
  methods: {
    setStrokeColor: function (val) {
      this.strokeColor = "rgb(" + val.r + "," + val.g + "," + val.b + ")";
      this.strokeHex = "#" + new Color(this.strokeColor).getHexString();
    },
    setStrokeActive: function (val) {
      this.stroke = val.active;
    },
    setStrokeWidth: function (val) {
      this.strokeWidth = val.width;
    },
    setFillColor: function (val) {
      this.fillColor = "rgb(" + val.r + "," + val.g + "," + val.b + ")";
    },
    setFillActive: function (val) {
      this.fill = val.active;
    },
    brushStyle() {
      return {
        show_stroke: this.stroke,
        lineWidth: this.strokeWidth / 500,
        color: this.strokeColor,
        opacity: this.opacity,
        pressure: this.pressure,
        pattern: this.pattern,
        material: this.material,
      };
    },
    emitStroke: function () {
      this.$emit("stroke", this.brushStyle());
    },
    applyBrush(stroke, fill) {
      this.stroke = stroke.show_stroke;
      this.strokeWidth = stroke.lineWidth * 500;
      this.strokeColor = stroke.color;
      this.strokeHex = "#" + new Color(stroke.color).getHexString();
      this.opacity = stroke.opacity ?? 1;
      this.pressure = stroke.pressure !== false;
      this.pattern = stroke.pattern || "solid";
      this.material = stroke.material || "ink";
      if (fill) {
        this.fill = fill.show_fill;
        this.fillColor = fill.color;
      }
    },
    savePreset() {
      this.presets = [...this.presets, { stroke: this.brushStyle(), fill: { show_fill: this.fill, color: this.fillColor } }].slice(-12);
      localStorage.setItem(PRESETS, JSON.stringify(this.presets));
    },
    loadPreset(event) {
      if (event.target.value === "") return;
      const preset = this.presets[Number(event.target.value)];
      if (preset) this.applyBrush(preset.stroke, preset.fill);
      event.target.value = "";
    },
    emitFill: function () {
      this.$emit("fill", { show_fill: this.fill, color: this.fillColor });
    },
    togglePanelVisibility: function () {
      this.panelVisible = !this.panelVisible;
    },
  },
  watch: {
    stroke: function () {
      this.emitStroke();
    },
    strokeWidth: function () {
      this.emitStroke();
    },
    opacity() { this.emitStroke(); },
    pressure() { this.emitStroke(); },
    pattern() { this.emitStroke(); },
    material() { this.emitStroke(); },
    strokeColor: function () {
      this.emitStroke();
    },
    fill: function () {
      this.emitFill();
    },
    fillColor: function () {
      this.emitFill();
    },
  },
  mounted() {
    this.emitStroke();
    this.emitFill();
  },
};
</script>

<style>
.extra-brush-settings { display: flex; flex-direction: column; gap: 4px; padding: 8px; }
.extra-brush-settings label { display: flex; align-items: center; justify-content: space-between; min-height: 36px; gap: 6px; }
.extra-brush-settings button, .extra-brush-settings select { min-height: 38px; }
.lineSettings {
  z-index: 2;
  position: absolute;
  top: 12px;
  left: calc(50% - 192px);
  display: flex;
  flex-direction: column;
  width: 44px;
  height: 44px;
  background-color: white;
  border-radius: 8px;
  gap: 8px;
  filter: drop-shadow(0px 0px 24px rgba(0, 0, 0, 0.08));
}

.toggle {
  display: flex;
  filter: drop-shadow(0px 0px 24px rgba(0, 0, 0, 0.08));
  align-items: center;
  vertical-align: bottom;
  justify-content: center;
  align-content: center;
  text-align: center;
  padding-top: 2px;
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background-color: white;
  filter: drop-shadow(0px 0px 24px rgba(0, 0, 0, 0.08));
  width: fit-content;
  padding: 8px;
  padding-bottom: 12px;
  border-radius: 8px;
  max-height: calc(100dvh - 75px);
  overflow: auto;
}

.top {
  z-index: 10;
}

.click-outside {
  position: absolute;
  width: 100%;
  height: 100%;
  top: 0;
  left: 0;
  background-color: rgba(0, 0, 0, 0.2);
}
</style>
