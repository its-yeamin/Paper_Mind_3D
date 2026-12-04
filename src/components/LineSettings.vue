<template>
  <div class="brush-inspector">
    <label class="brush-check"><input v-model="stroke.show_stroke" type="checkbox" /> Show stroke</label>
    <label>Stroke color <input :value="hex(stroke.color)" type="color" @input="stroke.color = $event.target.value" /></label>
    <label>Width <input v-model.number="width" type="range" min="1" max="30" step="1" /></label>
    <label>Opacity <input v-model.number="stroke.opacity" type="range" min="0.05" max="1" step="0.05" /></label>
    <label class="brush-check"><input v-model="stroke.pressure" type="checkbox" /> Pen pressure</label>
    <label>Pattern
      <select v-model="stroke.pattern">
        <option value="solid">Solid</option><option value="dash">Dash</option><option value="dot">Dot</option>
      </select>
    </label>
    <label>Material
      <select v-model="stroke.material">
        <option value="ink">Ink</option><option value="shaded">Shaded</option>
        <option value="glow">Glow</option><option value="cutout">Cutout</option>
      </select>
    </label>
    <label class="brush-check"><input v-model="fill.show_fill" type="checkbox" /> Enable fill</label>
    <label v-if="fill.show_fill">Fill color <input :value="hex(fill.color)" type="color" @input="fill.color = $event.target.value" /></label>
    <div class="brush-presets">
      <button type="button" @click="savePreset">Save preset</button>
      <select aria-label="Load brush preset" value="" @change="loadPreset">
        <option value="">Load preset</option>
        <option v-for="(_, index) in presets" :key="index" :value="index">Preset {{ index + 1 }}</option>
      </select>
    </div>
  </div>
</template>

<script>
import { Color } from "three";

const PRESETS = "paper-mind-brush-presets";
const defaultStroke = () => ({ show_stroke: true, color: "#1c1c1e", opacity: 1, pressure: true, pattern: "solid", material: "ink" });
const defaultFill = () => ({ show_fill: false, color: "#000000" });

function readPresets() {
  try {
    const records = JSON.parse(localStorage.getItem(PRESETS));
    return Array.isArray(records) ? records : [];
  } catch {
    return [];
  }
}

export default {
  name: "BrushSettings",
  emits: ["stroke", "fill"],
  data() {
    return { stroke: defaultStroke(), fill: defaultFill(), width: 5, presets: readPresets() };
  },
  computed: {
    brushStyle() { return { ...this.stroke, lineWidth: this.width / 500 }; },
  },
  watch: {
    brushStyle: {
      immediate: true,
      handler(style) { this.$emit("stroke", style); },
    },
    fill: {
      immediate: true,
      deep: true,
      handler(fill) { this.$emit("fill", { ...fill }); },
    },
  },
  methods: {
    hex(color) { return "#" + new Color(color).getHexString(); },
    applyBrush(stroke, fill) {
      const style = defaultStroke();
      for (const key of Object.keys(style)) {
        if (stroke[key] !== undefined) style[key] = stroke[key];
      }
      this.stroke = style;
      this.width = Number.isFinite(stroke.lineWidth) ? stroke.lineWidth * 500 : 5;
      if (fill) this.fill = { ...defaultFill(), ...fill };
    },
    savePreset() {
      this.presets = [...this.presets, { stroke: this.brushStyle, fill: { ...this.fill } }].slice(-12);
      localStorage.setItem(PRESETS, JSON.stringify(this.presets));
    },
    loadPreset(event) {
      if (event.target.value === "") return;
      const preset = this.presets[Number(event.target.value)];
      if (preset?.stroke) this.applyBrush(preset.stroke, preset.fill);
      event.target.value = "";
    },
  },
};
</script>

<style scoped>
.brush-inspector label { display: flex; align-items: center; justify-content: space-between; min-height: 44px; gap: 6px; }
.brush-inspector label.brush-check { justify-content: start; }
.brush-inspector input[type="range"] { width: 48%; }
.brush-presets { display: flex; flex-wrap: wrap; gap: 6px; }
</style>
