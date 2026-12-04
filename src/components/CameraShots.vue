<template>
    <section v-if="open" class="shot-panel" aria-label="Camera sequence">
      <div class="shot-actions">
        <button v-if="!readOnly" type="button" @click="captureShot">Save view</button>
        <button type="button" :disabled="shots.length < 2" @click="playShots(speed, loop)">Play</button>
        <button type="button" @click="stopShots">Stop</button>
        <label>Speed
          <select v-model.number="speed">
            <option :value="0.5">0.5×</option><option :value="1">1×</option><option :value="2">2×</option>
          </select>
        </label>
        <label><input v-model="loop" type="checkbox" /> Loop</label>
      </div>
      <ol v-if="shots.length">
        <li v-for="(_, index) in shots" :key="index">
          <button type="button" @click="showShot(index)">Shot {{ index + 1 }}</button>
          <template v-if="!readOnly">
            <button type="button" :aria-label="'Move shot ' + (index + 1) + ' up'" :disabled="index === 0" @click="moveShot(index, -1)">↑</button>
            <button type="button" :aria-label="'Move shot ' + (index + 1) + ' down'" :disabled="index === shots.length - 1" @click="moveShot(index, 1)">↓</button>
            <button type="button" :aria-label="'Delete shot ' + (index + 1)" @click="removeShot(index)">×</button>
          </template>
        </li>
      </ol>
    </section>
</template>

<script>
import { captureShot, getShots, moveShot, playShots, removeShot, showShot, stopShots } from "./cameraShots.js";

export default {
  props: { open: Boolean, readOnly: Boolean },
  data() {
    return { speed: 1, loop: false, shots: getShots() };
  },
  mounted() {
    window.addEventListener("paper-mind-shots", this.sync);
  },
  beforeUnmount() {
    window.removeEventListener("paper-mind-shots", this.sync);
    stopShots();
  },
  methods: {
    captureShot, moveShot, playShots, removeShot, showShot, stopShots,
    sync() { this.shots = getShots(); },
  },
};
</script>

<style scoped>
.shot-panel ol { padding: 0; margin: 8px 0 0; }
.shot-actions, li { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
li { margin-top: 4px; }
li button:not(:first-child) { width: 44px; }
</style>
