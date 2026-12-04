// {
//     vertices: [],
//     stroke: { show_stroke: true, force: [0], color: 'red', width: 3 },
//     fill: { show_fill: false, color: 'black' },
//   }

import * as THREE from "three";
import { Earcut } from 'three/src/extras/Earcut.js';
import { MeshLine, MeshLineMaterial, MeshLineRaycast } from "meshline";
import { scene, drawingScene, renderer, camera } from "../App.vue";
import { canvas, currentShape } from "./Canvas.vue";
import { erase } from "./erase.js"
import { mirror } from "./mirror.js"
import { undoManager, undoRedoComponent } from "./UndoRedo.vue"
import { registerSweepStroke } from "./sweepShape.js"
import { currentGroup, drawingSurface, styleStrokeMaterial } from "./stage.js";
import { activeGuide } from "./drawingGuides.js";

// let pencil = new THREE.TextureLoader().load(
//     "/pencilVectorWide.png"
// )
// let texture = new THREE.TextureLoader().load(
//     "/mesh.jpg"
// )
// let texture = new THREE.TextureLoader().load(
//     "/watercolor.jpg"
// )
// texture.wrapS = THREE.RepeatWrapping;
// texture.wrapT = THREE.RepeatWrapping;
// texture.repeat.set(1, 1);

let draw = {
    l: undefined,
    guideCapture: undefined,
    draw: class {
        constructor(stroke, fill) {
            this.stroke = stroke;
            this.line = new MeshLine();
            this.geometry = new THREE.BufferGeometry();
            this.vertices = new Float32Array([]);
            this.geometry.setAttribute("position", new THREE.BufferAttribute(this.vertices, 3));
            //this.material = materials.has() ? materials.has()
            this.material = new MeshLineMaterial({
                lineWidth: this.stroke.show_stroke ? this.stroke.lineWidth : 0.005,
                sizeAttenuation: 1,
                color: this.stroke.show_stroke ? this.stroke.color : 0xFFFFFF,
                side: THREE.DoubleSide,
                depthTest: false,
                depthWrite: false,
                fog: true,
                wireframe: false,
                alphaTest: 0.9,
                blending: THREE.NormalBlending,
                transparent: true,
                repeat: new THREE.Vector2(1, 1),
                opacity: !this.stroke.show_stroke ? 1 : 1,
            });
            this.mesh = new THREE.Mesh(this.line, this.material);
            this.mesh.renderOrder = 2;
            this.uuid = this.mesh.uuid;

            this.mesh.raycast = MeshLineRaycast;
            this.mesh.layers.set(1);
            this.bufferPoints = new Array();
            this.size = 4;

            this.mesh.userData.vertices = new Array();
            this.mesh.userData.stroke = { show_stroke: stroke.show_stroke, color: stroke.color, lineWidth: stroke.lineWidth };
            this.mesh.userData.group = currentGroup();
            this.mesh.userData.stroke.opacity = stroke.opacity ?? 1;
            this.mesh.userData.stroke.pattern = stroke.pattern || "solid";
            this.mesh.userData.stroke.pressure = stroke.pressure !== false;
            this.mesh.userData.stroke.material = stroke.material || "ink";
            this.material.opacity = stroke.show_stroke ? this.mesh.userData.stroke.opacity : 0;
            this.material.alphaTest = 0;
            this.material.dashArray = stroke.pattern === "dot" ? 0.045 : stroke.pattern === "dash" ? 0.1 : 0;
            this.material.dashRatio = stroke.pattern === "dot" ? 0.72 : 0.44;
            styleStrokeMaterial(this.mesh);
            this.mesh.userData.stroke.force = new Array();
            this.mesh.userData.fill = { show_fill: fill.show_fill, color: fill.color };

            let position = new THREE.Vector3();
            canvas.getWorldPosition(position);
            let quaternion = new THREE.Quaternion();
            canvas.getWorldQuaternion(quaternion);
            let scale = new THREE.Vector3();
            canvas.getWorldScale(scale);

            this.mesh.userData.canvas = { shape: currentShape, position: position, quaternion: quaternion, scale: scale };

            this.fill = fill;
            this.fillGeometry = new THREE.BufferGeometry();
            this.fillVertices = new Float32Array([]);
            this.fillGeometry.setAttribute("position", new THREE.BufferAttribute(this.fillVertices, 3));
            this.uvsX = [];
            this.uvsY = [];
            this.uvs = [];
            this.triangles = new THREE.BufferAttribute(new Uint16Array(Earcut.triangulate(this.fillGeometry.attributes.position.array, null, 3)), 1);
            this.face = null;
            this.fillGeometry.setIndex(this.triangles);
            this.fillMaterial = new THREE.MeshBasicMaterial({
                color: this.fill.color,
                side: THREE.DoubleSide,
                wireframe: false,
                polygonOffset: this.stroke.show_stroke ? true : false,
                polygonOffsetFactor: this.stroke.lineWidth * 1000,
                depthTest: true,
                depthWrite: false,
                polygonOffsetUnits: -1,
                transparent: this.fill.show_fill ? true : false,
                opacity: this.fill.show_fill ? 0.05 : 0,
                fog: true,
                // map: texture
            });
            this.fillMesh = new THREE.Mesh(this.fillGeometry, this.fillMaterial);
            this.fillMesh.renderOrder = 2;
            this.fillMesh.layers.set(1);
        }
        start(mirrorOn) {

            if (this.stroke.show_stroke === false && this.fill.show_fill === false) return

            drawingScene.add(this.mesh);

            if (this.fill.show_fill) {
                this.mesh.add(this.fillMesh)
            }

            switch (mirrorOn) {
                case "x":
                    mirror.object(this.mesh, "x", drawingScene);
                    break;
                case "y":
                    mirror.object(this.mesh, "y", drawingScene);
                    break;
                case "z":
                    mirror.object(this.mesh, "z", drawingScene);
                    break;
                default:
                //it's false, do nothing
            }
            // var v3 = new THREE.Vector3(x, y, z);
            // if (unproject) {
            //     v3.unproject(camera);
            //     this.fillShape.moveTo(v3.x, v3.y)
            // } else {
            //     this.fillShape.moveTo(v3.x, v3.y)
            // }

        }
        move(x, y, z, force, unproject, deferPreview = false) {

            if (this.stroke.show_stroke === false && this.fill.show_fill === false) return
            this.addVertex(x, y, z, force, unproject, deferPreview)
        }
        end_internal(mirrorOn, render, center = true) {
            scene.add(this.mesh);
            drawingScene.clear();

            this.geometry.verticesNeedsUpdate = true;
            this.stroke.show_stroke ? '' : this.mesh.material.opacity = 0;
            this.fill.show_fill ? this.fillMesh.material.transparent = false : '';
            this.fill.show_fill ? this.fillMesh.material.opacity = 1 : '';

            if (center) {
                this.mesh.position.copy(this.mesh.geometry.boundingSphere.center);
                this.geometry.center();
            }
            this.setGeometry("tail");
            this.geometry.needsUpdate = true;

            switch (mirrorOn) {
                case "x":
                    mirror.object(this.mesh, "x", scene);
                    break;
                case "y":
                    mirror.object(this.mesh, "y", scene);
                    break;
                case "z":
                    mirror.object(this.mesh, "z", scene);
                    break;
                default:
                //it's false, do nothing
            }

            let vert = this.geometry.attributes.position.array;
            this.fillGeometry.setAttribute('position', new THREE.BufferAttribute(vert, 3));
            let triangles;

            var planeVector = (new THREE.Vector3(0, 0, 1)).applyQuaternion(this.fillMesh.quaternion);
            var cameraVector = (new THREE.Vector3(0, 0, -1)).applyQuaternion(camera.quaternion);

            if (planeVector.angleTo(cameraVector) > Math.PI / 2) { triangles = new THREE.BufferAttribute(new Uint16Array(Earcut.triangulate(this.fillGeometry.attributes.position.array, null, 3)), 1) } else { triangles = new THREE.BufferAttribute(new Uint16Array(Earcut.triangulate(this.fillGeometry.attributes.position.array, null, 3).reverse()), 1) }
            this.fillGeometry.setIndex(triangles);
            this.fillGeometry.computeBoundingSphere();


            if (render === true) {
                renderer.autoClear = true;
                renderer.render(scene, camera);
            }
        }
        end(mirrorOn) {

            if ((this.stroke.show_stroke === false && this.fill.show_fill === false) ||
                this.geometry.attributes.position.array.length < 6) {
                this.cancel();
                return;
            }

            this.end_internal(mirrorOn, true);

            let uuid = this.uuid;
            let vertices = this.geometry.attributes.position.array;
            let stroke = this.mesh.userData.stroke;
            let fill = this.mesh.userData.fill;
            let position = new THREE.Vector3();
            this.mesh.getWorldPosition(position);
            let quaternion = new THREE.Quaternion();
            this.mesh.getWorldQuaternion(quaternion);
            let scale = new THREE.Vector3();
            this.mesh.getWorldScale(scale);

            let matrix = this.mesh.matrix;
            const canvasData = this.mesh.userData.canvas;
            const group = this.mesh.userData.group;

            undoManager.add({
                undo: function () {
                    erase.deleteObject(scene.getObjectByProperty(
                        "uuid",
                        uuid
                    ))
                    renderer.render(scene, camera);
                },
                redo: function () {
                    draw.fromVertices(
                        vertices,
                        stroke,
                        fill,
                        mirrorOn,
                        uuid,
                        //true
                        position,
                        quaternion,
                        scale,
                        matrix,
                        true,
                        canvasData,
                        group
                    );
                }
            });

            undoRedoComponent.$.ctx.updateUi();
            registerSweepStroke(this.mesh);
            window.dispatchEvent(new CustomEvent("penzil-project-change"));

        }
        addVertex(x, y, z, force, unproject, deferPreview) {

            var v3 = new THREE.Vector3(x, y, z);
            if (unproject) {
                v3.unproject(camera);
            }
            var v4 = new THREE.Vector4(v3.x, v3.y, v3.z, force);
            let raycaster = new THREE.Raycaster();
            raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
            try {
                const surface = drawingSurface(canvas);
                if (surface !== canvas) raycaster.layers.enable(3);
                var intersectedObject = raycaster.intersectObject(surface, true)[0];
                var nt = intersectedObject.point;
                if (this.filteredPoint && this.smoothing > 0) {
                    const filtered = this.filteredPoint.clone().lerp(nt, 1 - this.smoothing);
                    raycaster.setFromCamera(filtered.project(camera), camera);
                    nt = raycaster.intersectObject(surface, true)[0]?.point || nt;
                }
                this.filteredPoint = nt.clone();
                if (this.face === null) {
                    if (
                        (Math.sign(intersectedObject.face.normal.y) === -1 || Object.is(Math.sign(intersectedObject.face.normal.y), -0))
                        ||
                        (Math.sign(intersectedObject.face.normal.z) === -1 || Object.is(Math.sign(intersectedObject.face.normal.z), -0))
                    ) {
                        this.face = 'back'
                    } else {
                        this.face = 'front'
                    }
                }
                let normal = { x: 0, y: 0, z: 0 };
                v4 = new THREE.Vector4(nt.x + normal.x, nt.y + normal.y, nt.z + normal.z, force);
            } catch (err) {
                //expected if the line leaves the 3d canvas
                // console.log(err);
                return
            }

            if (unproject) {
                this.appendToBuffer(v4);
                const pt = this.getAveragePoint(0);
                if (pt) this.recordPoint(pt, pt.w);
            } else {
                this.recordPoint(v3, force);
            }
            if (!deferPreview) this.renderPreview();
        }
        recordPoint(point, pressure) {
            const position = this.geometry.attributes.position;
            this.mesh.userData.vertices.push([point.x, point.y, point.z]);
            this.mesh.userData.stroke.force.push(pressure);
            position.array = this.Float32Concat(position.array, new Float32Array([point.x, point.y, point.z]));
            position.count = position.array.length / 3;
            position.needsUpdate = true;
            if (this.fill.show_fill && position.count >= 3) {
                this.uvsX.push(point.x);
                this.uvsY.push(point.y);
                // Include the first two points when the fill first becomes drawable.
                if (position.count === 3) {
                    this.uvsX.unshift(position.array[0], position.array[3]);
                    this.uvsY.unshift(position.array[1], position.array[4]);
                }
                this.fillGeometry.setAttribute("position", new THREE.BufferAttribute(position.array, 3));
                this.setUvs();
                this.fillGeometry.setIndex(new THREE.BufferAttribute(new Uint16Array(
                    Earcut.triangulate(position.array, null, 3)
                ), 1));
                this.fillGeometry.computeBoundingSphere();
            }
        }
        renderPreview() {
            if (this.geometry.attributes.position.array.length < 6) return;
            this.setGeometry();
            renderer.autoClear = false;
            renderer.clearDepth();
            renderer.render(drawingScene, camera);
        }
        Float32Concat(first, second) {
            var firstLength = first.length,
                result = new Float32Array(firstLength + second.length);

            result.set(first);
            result.set(second, firstLength);

            return result;
        }
        appendToBuffer(pt) {
            this.bufferPoints.push(pt);
            while (this.bufferPoints.length > this.size) {
                this.bufferPoints.shift();
            }
        }
        getAveragePoint(offset) {
            var len = this.bufferPoints.length;
            if (len % 2 === 1 || len >= this.size) {
                var totalX = 0;
                var totalY = 0;
                var totalZ = 0;
                var totalW = 0;
                var pt, i;
                var count = 0;
                for (i = offset; i < len; i++) {
                    count++;
                    pt = this.bufferPoints[i];
                    totalX += pt.x;
                    totalY += pt.y;
                    totalZ += pt.z;
                    totalW += pt.w;
                }
                return {
                    x: totalX / count,
                    y: totalY / count,
                    z: totalZ / count,
                    w: totalW / count,
                };
            }
            return null;
        }
        setGeometry(end) {
            this.line.setPoints(
                this.geometry.attributes.position.array,
                (p) => {
                    let length = this.geometry.attributes.position.array.length / 3;
                    let force = this.mesh.userData.stroke.force;
                    function map(n, start1, stop1, start2, stop2) {
                        return (
                            ((n - start1) / (stop1 - start1)) * (stop2 - start2) + start2
                        );
                    }
                    let index = Math.round(p * (length - 1));
                    let minWidth = 0;
                    let baseWidth = 3;
                    let width = this.stroke.pressure === false ? 0 : (force[index] || 0) * 16;
                    let tailLength = 3;

                    //Beginning of the line
                    if (index < tailLength) {
                        return map(
                            index,
                            minWidth,
                            tailLength,
                            minWidth,
                            baseWidth + width
                        ); //+ width
                    }
                    //End of the line
                    else if (index > length - tailLength && end == "tail") {
                        return map(
                            index,
                            length - tailLength,
                            length - 1,
                            baseWidth + width,
                            minWidth
                        );
                    }
                    //bulk of the line
                    else {
                        return baseWidth + width;
                    }
                }
            );
        }
        setUvs() {
            function map(n, start1, stop1, start2, stop2) {
                return (
                    ((n - start1) / (stop1 - start1)) * (stop2 - start2) + start2
                );
            }

            const uvLowestX = Math.min(...this.uvsX);
            const uvHighestX = Math.max(...this.uvsX);
            const uvLowestY = Math.min(...this.uvsY);
            const uvHighestY = Math.max(...this.uvsY);
            this.uvs = []
            for (let u = 0; u < this.uvsX.length; u++) {
                let x = uvLowestX === uvHighestX ? 0.5 : map(this.uvsX[u], uvLowestX, uvHighestX, 0.01, 0.99)
                let y = uvLowestY === uvHighestY ? 0.5 : map(this.uvsY[u], uvLowestY, uvHighestY, 0.01, 0.99)
                this.uvs.push(x, y);
            }

            this.fillGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
            this.fillGeometry.attributes.uv.needsUpdate = true;
        }
        cancel() {
            drawingScene.remove(this.mesh);
            mirror.eraseMirrorOf(this.mesh);
            this.mesh.material.dispose();
            draw.l = undefined;
            drawingScene.clear();
            renderer.render(drawingScene, camera);
            renderer.autoClear = true;
            renderer.render(scene, camera);
        }
    },
    onStart: function (x, y, z, force, unproject, mirrorOn, stroke, fill, smoothing = 0) {
        this.guideCapture = undefined;
        const surface = unproject && activeGuide();
        if (surface) {
            const ray = new THREE.Raycaster();
            ray.layers.mask = surface.layers.mask;
            this.guideCapture = { surface, ray, stroke, fill, smoothing, mirrorOn, pressure: force };
            this.l = undefined;
            return;
        }
        //this draw acceppts two arguments: stroke and fill. stroke: { show_stroke: bool, color: 'red', lineWidth: 3 }, fill: { show_fill: bool, color: 'black' },
        //I should gate the possibility of drawing something without stroke or fill
        this.l = new this.draw(stroke, fill);
        this.l.smoothing = smoothing;
        this.l.start(mirrorOn);
    },
    onMove: function (x, y, z, force, unproject, deferPreview) {
        if (this.guideCapture) {
            this.projectGuidePoint(x, y, force, deferPreview);
            return;
        }
        if (!this.l) return;
        this.l.move(x, y, z, force, unproject, deferPreview);
    },
    projectGuidePoint(x, y, pressure, deferPreview) {
        const capture = this.guideCapture;
        if (!capture || capture.surface !== activeGuide() ||
            (!capture.stroke.show_stroke && !capture.fill.show_fill)) return;
        const screen = new THREE.Vector2(x, y);
        const hit = candidate => {
            capture.ray.setFromCamera(candidate, camera);
            return capture.ray.intersectObject(capture.surface, false)[0]?.point;
        };
        let point = hit(screen);
        if (!point) {
            // End the visible run so returning to the guide never bridges empty space.
            if (this.l) {
                this.l.renderPreview();
                this.l.end(capture.mirrorOn);
            }
            this.l = undefined;
            capture.screen = undefined;
            capture.point = undefined;
            return;
        }
        if (capture.screen && capture.smoothing && pressure !== undefined) {
            screen.lerp(capture.screen, capture.smoothing);
            point = hit(screen) || point;
        }
        if (capture.point?.distanceToSquared(point) < 1e-10) return;
        if (!this.l) {
            this.l = new this.draw(capture.stroke, capture.fill);
            this.l.mesh.userData.canvas = undefined;
            this.l.start(capture.mirrorOn);
        }
        if (pressure !== undefined) capture.pressure = pressure;
        this.l.recordPoint(point, capture.pressure);
        capture.screen = screen;
        capture.point = point;
        if (!deferPreview) this.l.renderPreview();
    },
    finishGuidePoint(x, y) {
        if (this.guideCapture) this.projectGuidePoint(x, y, undefined, true);
    },
    renderPreview() {
        this.l?.renderPreview();
    },
    onEnd: function (mirrorOn) {
        const wasGuideStroke = this.guideCapture;
        this.guideCapture = undefined;
        if (!this.l) return;
        if (wasGuideStroke) this.l.renderPreview();
        this.l.end(mirrorOn);
        this.l = undefined;
    },
    onEnd_internal: function (mirrorOn, render) {
        if (!this.l) return;
        this.l.end_internal(mirrorOn, render);
    },
    onCancel: function () {
        this.guideCapture = undefined;
        if (this.l) this.l.cancel();
        this.l = undefined;
    },
    fromVertices(vertices, stroke, fill, mirrorOn, uuid, position, quaternion, scale, matrix, render, canvasData, group) {
        if (vertices.length < 6 || !stroke || !fill) return;
        this.onStart(0, 0, 0, 0, false, mirrorOn, stroke, fill);
        this.l.geometry.attributes.position.array = vertices;
        this.l.geometry.attributes.position.count = vertices.length / 3;
        this.l.geometry.attributes.position.needsUpdate = true;

        for (let i = 0; i < vertices.length / 3; i++) {
            let v3 = new THREE.Vector3().fromArray(vertices, i * 3).applyMatrix4(matrix);
            this.l.uvsX.push(v3.x)
            this.l.uvsY.push(v3.y)
        }

        this.l.setUvs();

        this.l.mesh.userData.stroke.force = stroke.force || [];
        this.l.mesh.userData.group = group || "default";
        this.l.mesh.userData.canvas = canvasData;
        this.l.setGeometry();

        if (uuid) { this.l.mesh.uuid = uuid; }
        this.l.end_internal(mirrorOn, false, false);
        if (matrix) {
            this.l.mesh.applyMatrix4(matrix)
        }
        if (position) {
            this.l.mesh.position.set(
                position.x,
                position.y,
                position.z
            );
        }
        if (quaternion) {
            this.l.mesh.quaternion.set(
                quaternion.x ?? quaternion._x,
                quaternion.y ?? quaternion._y,
                quaternion.z ?? quaternion._z,
                quaternion.w ?? quaternion._w
            );
        }
        if (scale) {
            this.l.mesh.scale.set(
                scale.x,
                scale.y,
                scale.z
            );
        }
        scene.add(this.l.mesh)
        registerSweepStroke(this.l.mesh);
        if (render === true) { renderer.render(scene, camera) }
        const mesh = this.l.mesh;
        this.l = undefined;
        return mesh;
    }
}

export { draw }
