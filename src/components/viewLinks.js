import { serializeProject } from "./projectStorage.js";

export async function makeViewLink() {
  const project = serializeProject();
  project.images = [];
  project.guides = [];
  if (project.stage) {
    delete project.stage.resource;
    project.stage.backgroundImage = "";
  }
  if (!window.CompressionStream) throw new Error("This browser cannot create viewer links.");
  const stream = new Blob([JSON.stringify(project)]).stream().pipeThrough(new window.CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.length > 20000) throw new Error("This sketch exceeds the viewer-link limit. Share a project file instead.");
  let encoded = "";
  for (const byte of bytes) encoded += String.fromCharCode(byte);
  const url = new URL(location.pathname, location.origin);
  url.hash = "view=" + btoa(encoded).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return url.href;
}

export async function readViewLink() {
  const token = location.hash.startsWith("#view=") ? location.hash.slice(6) : "";
  if (!token) return null;
  if (token.length > 27000 || !/^[\w-]+$/.test(token)) throw new Error("Invalid sketch link.");
  const bytes = Uint8Array.from(atob(token.replace(/-/g, "+").replace(/_/g, "/")), character => character.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new window.DecompressionStream("deflate")).getReader();
  const chunks = [];
  let size = 0;
  for (let result = await reader.read(); !result.done; result = await reader.read()) {
    const { value } = result;
    size += value.length;
    if (size > 4000000) {
      await reader.cancel();
      throw new Error("Sketch link exceeds the viewer limit.");
    }
    chunks.push(value);
  }
  const data = JSON.parse(await new Blob(chunks).text());
  if (data.type !== "penzil-project" || !Array.isArray(data.strokes) || data.strokes.length > 2000) throw new Error("Invalid sketch link.");
  data.images = [];
  data.guides = [];
  if (data.stage) {
    delete data.stage.resource;
    delete data.stage.backgroundImage;
  }
  return data;
}
