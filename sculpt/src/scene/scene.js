import {SculptMesh} from '../mesh/mesh.js?v=5';
import {History} from '../mesh/history.js?v=5';
import {SHAPE_NAMES} from '../mesh/primitives.js?v=5';
export const MAX_VERTICES=60000,MAX_OBJECTS=12;
let serial=0;
export function objectId(){return Date.now().toString(36)+'-'+(++serial).toString(36);}
export class SceneObject{
  constructor(mesh,{id=objectId(),name=SHAPE_NAMES[mesh.shape]||'결합 메쉬',position=[0,0,0],rotation=[0,0,0],scale=1}={}){
    this.id=id;this.name=name;this.mesh=mesh;this.position=Array.from(position);this.rotation=Array.from(rotation);this.scale=scale;this.model=new Float32Array(16);this.update();
  }
  update(){
    const [x,y,z]=this.rotation.map(a=>a*Math.PI/180),a=Math.cos(x),b=Math.sin(x),c=Math.cos(y),d=Math.sin(y),e=Math.cos(z),f=Math.sin(z),s=this.scale,m=this.model;
    m.set([(e*c)*s,(f*c)*s,-d*s,0,(e*d*b-f*a)*s,(f*d*b+e*a)*s,c*b*s,0,(e*d*a+f*b)*s,(f*d*a-e*b)*s,c*a*s,0,...this.position,1]);
  }
  world(p,out=new Float32Array(3)){const m=this.model,x=p[0],y=p[1],z=p[2];out[0]=m[0]*x+m[4]*y+m[8]*z+m[12];out[1]=m[1]*x+m[5]*y+m[9]*z+m[13];out[2]=m[2]*x+m[6]*y+m[10]*z+m[14];return out;}
  local(p,out=new Float32Array(3),direction=false){const m=this.model,x=p[0]-(direction?0:m[12]),y=p[1]-(direction?0:m[13]),z=p[2]-(direction?0:m[14]),s=this.scale**2;out[0]=(m[0]*x+m[1]*y+m[2]*z)/s;out[1]=(m[4]*x+m[5]*y+m[6]*z)/s;out[2]=(m[8]*x+m[9]*y+m[10]*z)/s;return out;}
  transform(){return {position:this.position.slice(),rotation:this.rotation.slice(),scale:this.scale};}
  apply(t){this.position=t.position.slice();this.rotation=t.rotation.slice();this.scale=t.scale;this.update();}
}
export class Scene{
  constructor(objects,activeId){this.objects=objects;this.activeId=objects.some(o=>o.id===activeId)?activeId:objects[0].id;this.origin=new Float32Array(3);this.dir=new Float32Array(3);this.scratch={point:new Float32Array(3),normal:new Float32Array(3)};}
  get active(){return this.objects.find(o=>o.id===this.activeId)||this.objects[0];}
  get count(){return this.objects.reduce((n,o)=>n+o.mesh.count,0);}
  snapshot(){return {objects:this.objects.slice(),activeId:this.activeId};}
  restore(s){this.objects=s.objects.slice();this.activeId=s.activeId;}
  pick(origin,dir,hit){
    let best=Infinity,object=null;const temp=this.scratch;
    for(const o of this.objects){o.local(origin,this.origin);o.local(dir,this.dir,true);if(o.mesh.pick(this.origin,this.dir,temp)&&temp.t<best){best=temp.t;object=o;hit.point.set(temp.point);hit.normal.set(temp.normal);hit.t=temp.t;hit.face=temp.face;hit.u=temp.u;hit.v=temp.v;}}
    return object;
  }
}
export function joinObjects(objects,pivot){
  const count=objects.reduce((n,o)=>n+o.mesh.count,0),faces=objects.reduce((n,o)=>n+o.mesh.indices.length,0);
  const p=new Float32Array(count*3),mask=new Float32Array(count),indices=new Uint32Array(faces),v=new Float32Array(3);let k=0,f=0;
  for(const o of objects){const m=o.mesh;for(let j=0;j<m.count;j++){o.world(m.positions.subarray(j*3,j*3+3),v);for(let a=0;a<3;a++)p[(k+j)*3+a]=v[a]-pivot[a];}mask.set(m.mask,k);for(const i of m.indices)indices[f++]=i+k;k+=m.count;}
  return new SceneObject(new SculptMesh(null,p,'joined',mask,indices),{position:pivot,name:'결합 메쉬'});
}
export class SceneHistory{
  constructor(scene){this.scene=scene;this.stroke=new History();this.undoStack=[];this.redoStack=[];this.object=null;}
  begin(){this.object=this.scene.active;this.stroke.begin();}
  record(m,v){this.stroke.record(m,v);}
  end(m){if(!this.stroke.end(m))return false;const entry=this.stroke.undoStack.pop();this.push({kind:'stroke',object:this.object,entry});return true;}
  push(e){this.undoStack.push(e);this.redoStack.length=0;// Bound retained geometry as well as sparse strokes; undo must not keep
    // an unlimited number of high-resolution deleted/combined meshes alive.
    const usage=()=>{const meshes=new Set(this.scene.objects.map(o=>o.mesh));let bytes=0;for(const a of this.undoStack){if(a.object)meshes.add(a.object.mesh);if(a.kind==='scene')for(const v of [...a.before.objects,...a.after.objects])meshes.add(v.mesh);if(a.entry)bytes+=a.entry.ids.byteLength+a.entry.before.byteLength+a.entry.after.byteLength;}return {vertices:[...meshes].reduce((n,m)=>n+m.count,0),bytes};};
    let u=usage();while(this.undoStack.length>1&&(this.undoStack.length>24||u.vertices>180000||u.bytes>24*1024*1024)){this.undoStack.shift();u=usage();}}
  sceneAction(before){this.push({kind:'scene',before,after:this.scene.snapshot()});}
  transformAction(object,before){this.push({kind:'transform',object,before,after:object.transform()});}
  apply(e,which){if(e.kind==='stroke'){this.stroke.apply(e.object.mesh,e.entry,which);this.scene.activeId=e.object.id;}else if(e.kind==='scene')this.scene.restore(e[which]);else{e.object.apply(e[which]);this.scene.activeId=e.object.id;}}
  undo(){const e=this.undoStack.pop();if(!e)return false;this.apply(e,'before');this.redoStack.push(e);return true;}
  redo(){const e=this.redoStack.pop();if(!e)return false;this.apply(e,'after');this.undoStack.push(e);return true;}
  clear(){this.undoStack.length=this.redoStack.length=0;this.stroke.clear();}
}
