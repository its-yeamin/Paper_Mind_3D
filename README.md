# Paper Mind 3D

Open [Paper Mind 3D](https://its-yeamin.github.io/Paper_Mind_3D/) in Chrome on your Android tablet and choose **Install app** or **Add to Home screen** from the browser menu. Open the editor online once to cache the app for offline use. The project library and brush presets are stored on the device. Use **Save** for a portable sketch file.

- **Surface** adds a transparent plane, cylinder, or sphere, or lets you sketch, bend, and loft your own guide. Draw on the guide, orbit to see the stroke in depth, and tap **Close guide** to review your ink. The guide stays in the **Active surface** list for reuse. Tap **Ink** to resume drawing on the base canvas.
- **Shape**, **Erase**, **Select**, and **Sculpt** open controls for the active tool. Selection includes duplication and world- or view-relative transforms.
- **Scene** manages stroke groups, the environment, image references, and a drawable OBJ reference.
- **Shots** saves and plays camera views. The share menu exports images or meshes, generates viewer links for small sketches, and opens AR on compatible WebXR devices.
- **View** controls finger drawing and the pen button. Turn off finger drawing to orbit with one finger while keeping the stylus for drawing. Pinch with two fingers to zoom. Pen pressure, hover, and eraser-button behavior are available when the browser reports those inputs.

The workspace is based on Penzil. The Vue and Three.js app handles rendering and input. Lightweight Rust kernels resample curves and calculate brush falloff.

## Development

```sh
npm ci
npm run build
```

When editing `geometry/src/lib.rs`, install Rust and run `rustup target add wasm32-unknown-unknown`, then run `npm run build:geometry`. Commit the rebuilt `public/geometry.wasm` with its source. `npm run deploy` publishes the production build to the existing GitHub Pages branch.

## Upstream project

![Preview of Penzil user interface](preview.png?raw=true "Preview of Penzil user interface")

Penzil is a web application for sketching in 3d, powered by three.js and Vue. It is intended to be a light version of Blender's Grease pencil for the web. Penzil is designed for tablet with a pen, but it should work on desktop as well.

The project is currently on pause and offered as-is. 

## Basic instructions

- You can draw/erase with left mouse button, finger or pen on top of the "3d canvas", the white plane in the 3d scene.
- You can adjust the position of the "3d canvas" with the arrow-heads or the arcs at the center.
- You can move and rotate the camera using the touchpad, two fingers or by pressing the alt key and dragging with the left mouse button. Panning is done with three fingers or by pressing the Spacebar and dragging with the left mouse button.
- You can swap your primary tool between pencil and eraser from the selector at the top.

## Saving, loading and exporting

- Penzil is a fully local application. No servers are involved. Because of the size of the files (and, partially, scope) saving and loading is currently done manually. You can save a .json file with your drawing and restore it with Load. Big files will take a long time to load as the geometries are not optimized yet.
- Penzil exports in a format friendly to Blender's grease pencil but an importer is necessary. The importer doesn't exist yet but I have a Python script that can be run from Blender. If you want to import into Blender, join the Penzil Discord server. You can find the link in the app.
