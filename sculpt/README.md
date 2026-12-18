# Case Sculpt — SculptGL engine edition (v0.4)

This replaces the earlier custom Case Sculpt mesh engine with **SculptGL**, an MIT-licensed WebGL sculpting engine by Stéphane Ginier. Upstream revision: [8e45dafc0f7906e5238dfffc1a2df742bd25f29d](https://github.com/stephomi/sculptgl/tree/8e45dafc0f7906e5238dfffc1a2df742bd25f29d). The upstream copyright and full license are retained in `engine/LICENSE`, with dependency licenses under `engine/licenses/`. The upstream engine is archived, not actively maintained. This is an independent fork, not Nomad Sculpt or an official release of SculptGL.

## Run

Visit `/sculpt/` on the existing GitHub Pages site. On iPad Safari, add to the Home Screen after the first successful load. The service worker caches all local app assets, including the alpha textures, materials and lighting. A working WebGL context is required. The earlier v0.3 is preserved in branch `backup/sculpt-v03-before-sculptgl-20261218`.

## What changed

- Native SculptGL brush tools, octree picking, multiresolution, dynamic topology, Surface Nets and marching-cubes voxel remeshing, object transforms, mask, vertex colors, MatCap and PBR.
- Korean quick controls with independently selectable objects, X/Y/Z symmetry and a GPU-rendered mint center guide. Static brush overlap is blended; dynamic topology and the specialized Move/Drag tools still use upstream behavior.
- Default starter mesh and undo memory budget reduced for a mobile-first starting point. The full engine supports larger meshes; actual iPad performance depends on the device and resolution.
- IndexedDB autosave with a distinct database. Legacy v1/v2/v3 Case Sculpt projects are read and converted, while their original local database remains untouched. The former `.case3d` file can be added through '이전 파일'. The old mesh, transforms and protection mask migrate; history does not.
- Native SGL scene export, OBJ/PLY/STL import/export. SGL does not serialize multiresolution history or dynamic topology editing state; it restores the current shape. Per-object symmetry settings are stored with IndexedDB scene metadata.
- Removed Sketchfab and external print upload/export, remote model URL loading, external fonts and analytics. Strict same-origin CSP; no external runtime network dependencies. Local device/OS backup behavior is separate.
- Current scope: 3D sculpting and remeshing. Anatomical presets, rigging, animation timeline, physics, and skinning are not implemented yet.

## Rebuild

```sh
cd sculpt/engine
npm ci
node build.mjs
```

The modular engine source remains in `engine/src` with custom integration under `engine/src/case`; `engine/case-engine-v6.js` is a generated production artifact. Do not hand-edit the bundle. It is versioned to match the offline cache. Serve the repository with a local HTTP server (not `file://`).

## Verification

The first GPU-enabled browser test uses Chromium with software WebGL (SwiftShader). This is not an iPad GPU benchmark.
