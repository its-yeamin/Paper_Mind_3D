<template>
  <nav class="tool-rail" aria-label="Drawing tools">
    <button v-for="tool in tools" :key="tool.id" type="button"
      :aria-pressed="active === tool.id" :title="tool.title || tool.label"
      @click="$emit('choose', tool.id)">
      <img :src="tool.icon" alt="" />
      <span>{{ tool.label }}</span>
    </button>
  </nav>
</template>

<script>
import draw from "../assets/icons/draw.svg";
import erase from "../assets/icons/erase.svg";
import select from "../assets/icons/Cursor.svg";
import shape from "../assets/icons/Canvas-Cube.svg";
import surface from "../assets/icons/canvas.svg";
import brush from "../assets/icons/1dot.svg";
import sculpt from "../assets/icons/MagicWand.svg";
import stage from "../assets/icons/Canvas-Plane.svg";
import shots from "../assets/icons/camera.svg";

const tools = [
  { id: "ink", label: "Ink", title: "Ink (D)", icon: draw },
  { id: "erase", label: "Erase", title: "Erase (E)", icon: erase },
  { id: "select", label: "Select", title: "Select (V)", icon: select },
  { id: "shape", label: "Shape", icon: shape },
  { id: "sculpt", label: "Sculpt", icon: sculpt },
  { id: "surface", label: "Surface", icon: surface },
  { id: "brush", label: "Brush", icon: brush },
  { id: "stage", label: "Scene", icon: stage },
  { id: "shots", label: "Shots", icon: shots },
];

export default {
  props: { active: String },
  emits: ["choose"],
  data() { return { tools }; },
};
</script>
