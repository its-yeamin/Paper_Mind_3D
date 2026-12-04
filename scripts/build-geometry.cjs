const { spawnSync } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const compiler = process.env.PAPER_MIND_RUSTC || "rustc";
const result = spawnSync(compiler, [
  "--edition=2021", "--crate-type=cdylib", "--target=wasm32-unknown-unknown",
  "-C", "opt-level=3", "-C", "panic=abort", "-C", "strip=symbols",
  "-o", "public/geometry.wasm", "geometry/src/lib.rs",
], { cwd: root, stdio: "inherit" });
if (result.error) {
  process.stderr.write(result.error.message + "\n");
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}
