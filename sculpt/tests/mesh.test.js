import test from 'node:test';
import assert from 'node:assert/strict';
import {SculptMesh} from '../src/mesh/mesh.js';
import {sphere} from '../src/mesh/topology.js';
import {BrushEngine} from '../src/brushes/brush.js';
import {History} from '../src/mesh/history.js';
import {OrbitCamera} from '../src/camera/orbit.js';
import {resampleLevel} from '../src/mesh/resample.js';
const hit=()=>({point:new Float32Array(3),normal:new Float32Array(3)});
const settings={mode:'clay',radius:.3,strength:.6,frontOnly:true};
const ray=(mesh,x=0,y=0)=>{const h=hit();assert(mesh.pick([x,y,4],[0,0,-1],h));return h;};
test('closed indexed sphere: expected counts, finite normals, outward winding',()=>{
  for(const l of [3,4,5,6]){
    const s=sphere(l);assert.equal(s.positions.length/3,10*4**l+2);assert.equal(s.indices.length/3,20*4**l);
    const edges=new Map();
    for(let f=0;f<s.indices.length;f+=3){
      const [a,b,c]=s.indices.subarray(f,f+3);for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=Math.min(u,v)*65536+Math.max(u,v);edges.set(k,(edges.get(k)||0)+1);}
    }
    assert([...edges.values()].every(x=>x===2));
  }
  const m=new SculptMesh(4);for(let v=0;v<m.count;v++){const k=v*3;assert(m.positions[k]*m.normals[k]+m.positions[k+1]*m.normals[k+1]+m.positions[k+2]*m.normals[k+2]>.99);}
});
test('clay changes actual XYZ surface and BVH refits; undo/redo restore exact bytes',()=>{
  const mesh=new SculptMesh(5),history=new History(),brush=new BrushEngine(history),before=mesh.positions.slice(),h=ray(mesh),z=h.point[2];
  history.begin();const changed=brush.dab(mesh,h,settings);assert(changed>10);assert(changed<mesh.count/4);assert(history.end(mesh));
  assert(ray(mesh).point[2]>z+.01);const after=mesh.positions.slice();
  assert(history.undo(mesh));assert.deepEqual(mesh.positions,before);assert(Math.abs(ray(mesh).point[2]-z)<1e-6);
  assert(history.redo(mesh));assert.deepEqual(mesh.positions,after);
  // opposite side remains byte identical
  for(let v=0;v<mesh.count;v++)if(before[v*3+2]<-.1)assert.deepEqual(mesh.positions.subarray(v*3,v*3+3),before.subarray(v*3,v*3+3));
});
test('dig, smooth, grab change localized geometry and keep data finite',()=>{
  const mesh=new SculptMesh(4),h=ray(mesh),hist=new History(),b=new BrushEngine(hist);hist.begin();
  b.dab(mesh,h,{...settings,mode:'dig'});assert(ray(mesh).point[2]<h.point[2]-.01);hist.end(mesh);
  hist.begin();assert(b.dab(mesh,ray(mesh),{...settings,mode:'smooth'})>0);hist.end(mesh);
  hist.begin();assert(b.startGrab(mesh,ray(mesh),{...settings,mode:'grab'})>0);const before=mesh.positions.slice();b.moveGrab(mesh,[.2,.1,0]);assert.notDeepEqual(mesh.positions,before);b.endGrab();hist.end(mesh);
  assert(mesh.positions.every(Number.isFinite)&&mesh.normals.every(Number.isFinite));
});
test('camera casts onto true 3D front and back after rotation',()=>{
  const m=new SculptMesh(3),cam=new OrbitCamera(),dir=new Float32Array(3),h=hit();
  cam.preset('front');cam.update(1);cam.ray(200,200,400,400,dir);assert(m.pick(cam.eye,dir,h));assert(h.point[2]>.99);
  cam.preset('back');cam.update(1);cam.ray(200,200,400,400,dir);assert(m.pick(cam.eye,dir,h));assert(h.point[2]<-.99);
});
test('mesh resolution preserves old vertex coordinates and clean spheres stay spherical',()=>{
  const m=new SculptMesh(3);const next=resampleLevel(m,5),expected=sphere(5).positions;assert.deepEqual(next,expected);
  const h=ray(m),b=new BrushEngine(new History());b.dab(m,h,settings);const elevated=resampleLevel(m,5);
  assert.deepEqual(elevated.slice(0,m.positions.length),m.positions);
  const upgraded=new SculptMesh(5,elevated);assert.deepEqual(resampleLevel(upgraded,3),m.positions);
});
test('high-resolution brush workload benchmark (CPU, not real device FPS)',()=>{
  const m=new SculptMesh(6),b=new BrushEngine(new History());const start=performance.now();let total=0;
  for(let i=0;i<30;i++){const h=ray(m,.06*Math.sin(i),.08*Math.cos(i));total+=b.dab(m,h,{...settings,radius:.22,strength:.1});}
  const average=(performance.now()-start)/30;console.log('40,962 vertices:',average.toFixed(2),'ms per ray + dab; mean touched:',Math.round(total/30));assert(total>0);
});
