# Case Sculpt

A local-first, dependency-free 3D sculpting prototype for WebGL 2, WebGL 1 or CPU rendering, designed for touch screens. It is isolated in `/sculpt/`; it does not modify the existing Case Files project.

## Start

Open `sculpt/index.html` through an HTTP(S) server, not a `file://` URL. For example, from the repository root:

```sh
python -m http.server 8000
# open http://localhost:8000/sculpt/
```

When the repository is served by GitHub Pages from the root, visit its `/sculpt/` path. Add to Home Screen in iPad Safari to use standalone mode. After a complete initial online load and successful service-worker installation, the application shell can work offline.

## Controls

- Select clay, dig, grab, or smooth; drag on the surface. All edits operate on actual XYZ vertices of the closed indexed mesh.
- Drag empty canvas space or select Orbit to rotate; mouse wheel zooms. Two fingers pinch to zoom and pan on touch screens.
- Use the view buttons to inspect front, side, back, and top. Select wireframe to see triangulation.
- Resolution levels: 642, 2,562, 10,242 or 40,962 vertices. Increasing resolution interpolates existing sculpt displacements; reducing resolution can discard fine detail. Resolution changes clear per-stroke undo history.
- Local autosave uses IndexedDB; export `.case3d` files for independent backups. Export OBJ for interoperable actual 3D geometry with normals. A project file can be imported again; arbitrary OBJ import is not implemented yet.
- FPS represents observed intervals during active rendering (idle rendering is suspended). CPU time measures CPU frame work, not completed GPU execution. The automatic quality mode lowers pixel density when active frame intervals remain slow.

## Architecture

- `src/mesh/`: indexed icosphere, vertex adjacency, triangle bounding-volume hierarchy (BVH), refits, local normal updates, resampling and sparse undo.
- `src/brushes/`: local radial deformation, smoothing and camera-plane grab.
- `src/core/`: WebGL2 shaders, GPU buffers and dirty-range uploads.
- `src/camera/`, `src/input/`: orbit, exact 3D picking, coalesced pointer samples and multi-touch.
- `src/storage/`: IndexedDB, offline project backups and OBJ export.
- `src/performance/`: active FPS/CPU timing, adaptive rendering scale.
- `src/ui/`: small DOM control bindings.

GPU rendering is preferred. If WebGL is disabled, a CPU-based triangle renderer displays the same genuine indexed mesh, starting at 642 vertices for compatibility; it is slower and less smooth.

No third-party network dependencies, account, analytics, or model uploads. GitHub Pages serves the static application; sculpt data remains in device storage unless the user explicitly exports it. Browser/OS backup settings are independent of the app.

## Tests

```sh
cd sculpt
npm test
```

Node tests check closed topology, normal orientation, raycasts on front/back, localized geometry edits, BVH refits, undo/redo, four brushes and refinement. A CPU-only high-resolution workload provides a development-machine measurement, **not** an iPad GPU/FPS benchmark.

## Current limitations

This is the first performance-focused prototype, not a full character creation suite. It starts with a deformable sphere. Character base meshes, rigging, materials/textures, masks, symmetry, topology remeshing, arbitrary 3D model import and physics are future work. Device/browser-specific performance and Apple Pencil behavior require testing on the actual iPad. Local storage may be cleared by the browser or OS, so use exported backups for important projects.
