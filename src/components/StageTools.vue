<template>
  <div class="stage-tools">
    <button type="button" class="editor-toggle" :aria-expanded="open" @click="$emit('toggle')">Stage</button>
    <section v-if="open" class="editor-panel" aria-label="Stage tools">
      <fieldset>
        <legend>Groups</legend>
        <div class="editor-actions">
          <input v-model.trim="newName" type="text" aria-label="New group name" placeholder="Group name" @keyup.enter="addGroup" />
          <button type="button" @click="addGroup">Add group</button>
        </div>
        <div v-for="group in state.groups" :key="group.id" class="editor-actions group-row">
          <button type="button" :aria-pressed="state.activeGroup === group.id" @click="editGroup('active', group.id)">{{ group.name }}</button>
          <label><input type="checkbox" :checked="group.visible" @change="editGroup('visibility', group.id, $event.target.checked)" /> Show</label>
          <button type="button" @click="editGroup('isolate', group.id)">Solo</button>
        </div>
        <div class="editor-actions">
          <button type="button" @click="editGroup('show')">Show all</button>
          <button type="button" :disabled="!newName" @click="rename">Rename active</button>
          <button type="button" :disabled="state.activeGroup === 'default'" @click="editGroup('merge', state.activeGroup, 'default')">Merge into Sketch</button>
        </div>
      </fieldset>
      <fieldset>
        <legend>Environment</legend>
        <label class="editor-field">Background <input type="color" :value="state.background"
          @change="setEnvironment('background', $event.target.value)" /></label>
        <div class="editor-actions">
          <label><input type="checkbox" :checked="state.fog" @change="setEnvironment('fog', $event.target.checked)" /> Fog</label>
          <label><input type="checkbox" :checked="state.axes" @change="setEnvironment('axes', $event.target.checked)" /> Axes</label>
        </div>
        <label class="editor-field">Lighting <input type="range" min="0" max="2" step="0.05" :value="state.lighting"
          @input="setEnvironment('lighting', Number($event.target.value))" /></label>
      </fieldset>
      <fieldset>
        <legend>References</legend>
        <div class="editor-actions">
          <button type="button" @click="$refs.obj.click()">Import OBJ</button>
          <input ref="obj" type="file" accept=".obj" hidden @change="importObj" />
          <select v-if="state.resource" aria-label="OBJ reference mode" :value="state.resource.mode" @change="setReferenceMode($event.target.value)">
            <option value="draw">Draw on OBJ</option>
            <option value="visible">Show OBJ</option>
            <option value="hidden">Hide OBJ</option>
            <option value="remove">Remove OBJ</option>
          </select>
        </div>
        <div class="editor-actions">
          <button type="button" @click="$refs.image.click()">Load reference image</button>
          <input ref="image" type="file" accept="image/*" hidden @change="importImage" />
          <button v-if="clipboard" type="button" @click="showClipboard = !showClipboard">{{ showClipboard ? "Hide clipboard" : "Show clipboard" }}</button>
        </div>
        <div v-if="clipboard" class="editor-actions">
          <button type="button" @click="setEnvironment('backgroundImage', clipboard)">Set as background</button>
          <button type="button" @click="addToStage">Add to stage</button>
        </div>
        <button v-if="state.backgroundImage" type="button" @click="setEnvironment('backgroundImage', '')">Clear background image</button>
      </fieldset>
      <p v-if="message" role="status">{{ message }}</p>
    </section>
    <aside v-if="showClipboard && clipboard" class="reference-clipboard" aria-label="Reference clipboard">
      <img :src="clipboard" alt="Reference image" :style="{ opacity, width: zoom + '%' }" />
      <label>Zoom <input v-model.number="zoom" type="range" min="50" max="220" /></label>
      <label>Opacity <input v-model.number="opacity" type="range" min="0.1" max="1" step="0.05" /></label>
      <button type="button" @click="showClipboard = false">Close reference</button>
    </aside>
  </div>
</template>

<script>
import { getStage, editGroup, loadReference, setEnvironment, setReferenceMode } from "./stage.js";
import { activateGuide } from "./drawingGuides.js";
import { vm } from "../App.vue";

export default {
  props: { open: Boolean },
  emits: ["toggle"],
  data() {
    return { state: getStage(), newName: "", clipboard: "", showClipboard: false, zoom: 100, opacity: 1, message: "" };
  },
  mounted() { window.addEventListener("paper-mind-stage", this.sync); },
  beforeUnmount() { window.removeEventListener("paper-mind-stage", this.sync); },
  methods: {
    editGroup, setEnvironment,
    setReferenceMode(mode) {
      if (mode === "draw") activateGuide(null);
      setReferenceMode(mode);
    },
    sync() { this.state = getStage(); },
    addGroup() {
      editGroup("add", undefined, this.newName);
      this.newName = "";
    },
    rename() {
      editGroup("rename", this.state.activeGroup, this.newName);
      this.newName = "";
    },
    addToStage() {
      vm.$refs.raycastCanvas.importImageSource(this.clipboard);
      this.message = "Reference image added to the drawing canvas.";
    },
    async importObj(event) {
      const file = event.target.files[0];
      event.target.value = "";
      if (!file) return;
      if (file.size >= 8 * 1024 * 1024) {
        this.message = "Choose an OBJ smaller than 8 MB.";
        return;
      }
      try {
        loadReference({ name: file.name, source: await file.text(), mode: "draw" });
        activateGuide(null);
        this.message = "Draw directly on the imported OBJ.";
      } catch (error) {
        this.message = error.message;
      }
    },
    importImage(event) {
      const file = event.target.files[0];
      event.target.value = "";
      if (!file?.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () => {
        this.clipboard = reader.result;
        this.showClipboard = true;
      };
      reader.readAsDataURL(file);
    },
  },
};
</script>

<style scoped>
.stage-tools { position: absolute; z-index: 8; right: 210px; bottom: 76px; color: #242424; }
.stage-tools button { min-height: 44px; padding: 0 8px; border: 1px solid #ccc; border-radius: 6px; background: #fff; color: inherit; font: inherit; }
.editor-panel { right: -198px; }
.group-row { min-height: 44px; margin: 4px 0; }
.editor-actions input[type="text"] { min-width: 0; flex: 1 1 120px; }
.reference-clipboard { position: fixed; top: 72px; left: 12px; width: min(230px, 42vw); max-height: 45vh; overflow: auto; padding: 8px; background: #fff; border-radius: 8px; box-shadow: 0 2px 12px #0003; }
.reference-clipboard img { display: block; min-width: 50%; }
.reference-clipboard label { display: flex; justify-content: space-between; gap: 4px; align-items: center; min-height: 36px; }
.reference-clipboard input { width: 50%; }
</style>
