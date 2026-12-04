import { Vector3 } from "three";

let wasm;

export async function loadGeometryKernel() {
  try {
    const response = await fetch(`${process.env.BASE_URL}geometry.wasm`);
    if (!response.ok) return;
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
    wasm = instance.exports;
  } catch {
    // The editor continues to work when WebAssembly is unavailable.
  }
}

export function resampleInWasm(points, count) {
  if (!wasm || points.length > wasm.capacity() || count > wasm.capacity()) return null;
  const input = new Float32Array(wasm.memory.buffer, wasm.input_ptr(), points.length * 3);
  for (let i = 0; i < points.length; i++) points[i].toArray(input, i * 3);
  const size = wasm.resample(points.length, count);
  const output = new Float32Array(wasm.memory.buffer, wasm.output_ptr(), size * 3);
  return Array.from({ length: size }, (_, i) => new Vector3().fromArray(output, i * 3));
}

export function brushWeights(screenPoints, x, y, radius) {
  const count = screenPoints.length / 3;
  if (wasm && count <= wasm.capacity()) {
    new Float32Array(wasm.memory.buffer, wasm.input_ptr(), screenPoints.length).set(screenPoints);
    wasm.brush_weights(count, x, y, radius);
    return new Float32Array(wasm.memory.buffer, wasm.output_ptr(), count);
  }
  const weights = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const dx = screenPoints[i * 3] - x;
    const dy = screenPoints[i * 3 + 1] - y;
    const depth = screenPoints[i * 3 + 2];
    const normalized = Math.max(0, 1 - (dx * dx + dy * dy) / (radius * radius));
    if (depth >= -1 && depth <= 1) weights[i] = normalized * normalized;
  }
  return weights;
}
