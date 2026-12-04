<template>
  <button type="button" @click="$refs.file.click()">Import Backup</button>
  <input ref="file" type="file" accept=".penzil,.json,application/json" hidden @change="importBackup" />
  <p v-if="message" class="import-error" role="status">{{ message }}</p>
</template>

<script>
import { createProjectFromBackup } from "../projectStorage.js";

export default {
  emits: ["imported"],
  data() { return { message: "" }; },
  methods: {
    async importBackup(event) {
      const file = event.target.files[0];
      event.target.value = "";
      if (!file) return;
      this.message = "";
      try {
        const project = JSON.parse(await file.text());
        if (!Array.isArray(project) && !Array.isArray(project?.strokes)) {
          throw new Error("Unrecognized backup");
        }
        const name = file.name.replace(/\.(penzil|json)$/i, "");
        await createProjectFromBackup(project, name);
        this.$emit("imported", name);
      } catch {
        this.message = "This backup could not be opened.";
      }
    },
  },
};
</script>

<style scoped>
.import-error { padding: 8px; max-width: 20ch; }
</style>
